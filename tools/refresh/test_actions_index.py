"""Offline fixtures for GitHub report selection, integrity and local gap coverage."""

import hashlib
import io
import json
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

from actions_index import (
    REPOSITORY,
    WORKFLOW,
    ReportError,
    actions_index,
    check_feeds,
    extract,
    resolve,
)
from public_report import gap_summary
from refresh import FEEDS


def response(obj):
    return json.dumps(obj).encode()


def feed(code, pages=1, errors=0):
    return dict(code=code, pages_read=pages, errors=errors, url=FEEDS[code]["url"])


def archive(document, extra=False):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED) as payload:
        payload.writestr("coverage.json", response(document))
        payload.writestr("summary.md", "nothing")
        payload.writestr("feeds.csv", "nothing")
        if extra:
            payload.writestr("../untrusted.txt", "nothing")
    body = buffer.getvalue()
    return body, dict(
        name="public-coverage",
        expired=False,
        id=456,
        digest="sha256:" + hashlib.sha256(body).hexdigest(),
        size_in_bytes=len(body),
        workflow_run=dict(id=123),
    )


class Download(unittest.TestCase):
    def setUp(self):
        origin = dict(full_name=REPOSITORY)
        self.run = dict(
            id=123,
            head_branch="main",
            repository=origin,
            head_repository=origin,
            path=WORKFLOW,
            event="workflow_dispatch",
            conclusion="success",
        )
        self.report = dict(
            schema=1, fingerprints={"a" * 64: "b" * 64}, feeds=[feed("bj"), feed("zj", 0, 1)]
        )

    def test_only_trusted_workflow_runs(self):
        for change in [
            dict(conclusion="failure"),
            dict(path=".github/workflows/other.yml"),
            dict(head_branch="testing"),
            dict(head_repository=dict(full_name="example/fork")),
            dict(repository=dict(full_name="other/project")),
            dict(event="pull_request"),
            dict(id=124),
        ]:
            with (
                patch("actions_index.api", return_value=response(self.run | change)),
                self.assertRaises(ReportError),
            ):
                resolve("123")
        with patch("actions_index.api", return_value=response(self.run | dict(event="schedule"))):
            self.assertEqual(resolve("123"), "123")
        for number in ("0", "0123", "3?skip=true", "９", "../01", "0" * 100):
            with patch("actions_index.api") as request, self.assertRaises(ReportError):
                resolve(number)
            request.assert_not_called()

    def test_read_verified_index_and_reuse_offline(self):
        body, meta = archive(self.report)
        runs = [self.run | dict(head_branch="feature"), self.run]
        calls = [response(dict(workflow_runs=runs)), response(dict(artifacts=[meta])), body]
        with (
            tempfile.TemporaryDirectory() as folder,
            patch("actions_index.api", side_effect=calls) as request,
        ):
            root = Path(folder)
            out = actions_index("latest", root, False)
            self.assertEqual(out.name, "123.json")
            self.assertEqual(json.loads(out.read_text()), self.report)
            self.assertEqual(len(list(root.iterdir())), 1)
            self.assertEqual(request.call_args.args, ("artifacts/456/zip",))
            (root / "90.json").write_text("unreadable")
            self.assertEqual(actions_index("latest", root, True), out)
            self.assertEqual(actions_index("123", root, True), out)
            self.assertEqual(request.call_count, 3)
            with self.assertRaises(ReportError):
                actions_index("99", root, True)

    def test_reject_corrupt_extra_expired_or_substituted_artifacts(self):
        body, meta = archive(self.report)
        for content, metadata in [
            (body + b"more", meta),
            (body, meta | dict(digest="sha256:0")),
            archive(self.report, True),
        ]:
            with self.assertRaises(ReportError):
                extract(content, metadata)
        for edit in (
            dict(expired=True),
            dict(workflow_run=dict(id=777)),
            dict(size_in_bytes=80_000_000),
        ):
            calls = [response(self.run), response(dict(artifacts=[meta | edit]))]
            with (
                tempfile.TemporaryDirectory() as folder,
                patch("actions_index.api", side_effect=calls) as request,
            ):
                with self.assertRaises(ReportError):
                    actions_index("123", Path(folder), False)
                self.assertEqual(request.call_count, 2)
                self.assertFalse(list(Path(folder).iterdir()))

    def test_bad_report_does_not_overwrite_cache(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            cache = root / "123.json"
            cache.write_bytes(response(self.report))
            for change in [
                dict(schema=0),
                dict(fingerprints={"bad": "digest"}),
                dict(feeds=[feed("bj") | dict(url="https://unregistered.invalid")]),
                dict(feeds=[]),
            ]:
                body, meta = archive(self.report | change)
                calls = [response(self.run), response(dict(artifacts=[meta])), body]
                with patch("actions_index.api", side_effect=calls), self.assertRaises(ReportError):
                    actions_index("123", root, False)
                self.assertEqual(cache.read_bytes(), response(self.report))
            with patch("actions_index.subprocess.run", side_effect=OSError("sensitive details")):
                with self.assertRaises(ReportError) as error:
                    actions_index("latest", root, False)
                self.assertNotIn("sensitive", str(error.exception))

    def test_invalid_feed_lists(self):
        for rows in (
            [feed("bj", -1)],
            [feed("bj", True)],
            [feed("bj", 1, "0")],
            [feed("bj"), feed("bj")],
            [feed("bj") | dict(code="not-registered")],
        ):
            with self.assertRaises(ReportError):
                check_feeds(rows)

    def test_gap_report_deduplicates_partial_columns_and_excludes_national_from_regions(self):
        before = dict(feeds=[feed("bj", 1, 1), feed("fj", 0, 1), feed("zj", 0, 1), feed("samr")])
        before["feeds"][0]["url"] = "https://untrusted.invalid"
        after = dict(feeds=[feed("bj"), feed("fj"), feed("zj", 0, 1)], offline=True)
        for row in after["feeds"]:
            row["status"] = "已读公告" if row["pages_read"] else "目录未读到"
        summary = gap_summary(before, after)
        self.assertIn("原报告读到 2/4 个栏目，补查另读到 1 个", summary)
        self.assertIn("合并后读到 3/4 个栏目，涉及 2/3 个省级行政区", summary)
        self.assertIn("新读到的地区包括福建", summary)
        self.assertIn("未读到目录的地区包括浙江", summary)
        self.assertNotIn("untrusted", summary)
