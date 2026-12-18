"""Read a completed main-branch national report. No GitHub credentials enter the collector."""

import hashlib
import io
import json
import os
import re
import subprocess
import zipfile
import zlib

from public_report import read_previous, validated_fingerprints
from refresh import FEEDS
from reports import store

REPOSITORY = "Ynewtime/blackcanteen"
WORKFLOW = ".github/workflows/national.yml"
ID = re.compile(r"[1-9]\d{0,17}", re.ASCII)
MAX_SIZE = 8_000_000


class ReportError(ValueError):
    """Safe to show without exposing an API response or temporary URL."""


def api(endpoint):
    try:
        return subprocess.run(
            ["gh", "api", "--hostname", "github.com", f"repos/{REPOSITORY}/actions/{endpoint}"],
            env={**os.environ, "GH_PROMPT_DISABLED": "1", "GH_PAGER": "cat"},
            capture_output=True,
            check=True,
            timeout=60,
        ).stdout
    except (OSError, subprocess.SubprocessError):
        raise ReportError(
            "未能读取 GitHub Actions。请检查 gh 登录和网络，或下载 public-coverage 后用 --replay。"
        ) from None


def run_id(value):
    if not ID.fullmatch(str(value)):
        raise ReportError("请输入有效的 GitHub 运行编号。")
    return str(value)


def resolve(requested):
    if requested == "latest":
        runs = json.loads(api("workflows/national.yml/runs?branch=main&status=success&per_page=20"))[
            "workflow_runs"
        ]
    else:
        runs = [json.loads(api(f"runs/{run_id(requested)}"))]
    for run in runs:
        if (
            run["repository"]["full_name"] == REPOSITORY
            and run["head_repository"]["full_name"] == REPOSITORY
            and run["head_branch"] == "main"
            and run["path"] == WORKFLOW
            and run["event"] in {"workflow_dispatch", "schedule"}
            and run["conclusion"] == "success"
            and (requested == "latest" or str(run["id"]) == requested)
        ):
            return run_id(run["id"])
    raise ReportError("未找到主分支上成功完成的全国核对。")


def extract(content, meta):
    if (
        len(content) != meta["size_in_bytes"]
        or meta["digest"] != "sha256:" + hashlib.sha256(content).hexdigest()
    ):
        raise ReportError("GitHub 报告的长度或 SHA-256 不匹配。")
    with zipfile.ZipFile(io.BytesIO(content)) as data:
        if sorted(data.namelist()) != ["coverage.json", "feeds.csv", "summary.md"]:
            raise ReportError("公开报告的文件清单发生变化。")
        # No archive member is extracted to disk, nor is any link followed.
        item = data.getinfo("coverage.json")
        if item.file_size > MAX_SIZE or item.compress_type not in (
            zipfile.ZIP_STORED,
            zipfile.ZIP_DEFLATED,
        ):
            raise ReportError("公开索引大小或压缩格式异常。")
        return data.read(item)


def fetch(number):
    artifacts = json.loads(api(f"runs/{number}/artifacts?name=public-coverage"))["artifacts"]
    items = [
        a
        for a in artifacts
        if a["name"] == "public-coverage"
        and a["expired"] is False
        and str(a["workflow_run"]["id"]) == number
        and type(a["size_in_bytes"]) is int
        and 0 < a["size_in_bytes"] <= MAX_SIZE
    ]
    if len(items) != 1:
        raise ReportError("未找到唯一有效的 public-coverage，报告可能已过期。")
    meta = items[0]
    return extract(api(f"artifacts/{run_id(meta['id'])}/zip"), meta)


def check_feeds(rows, *, match_urls=True):
    if not isinstance(rows, list) or not rows or len(rows) > len(FEEDS):
        raise ReportError("请同步主分支的栏目清单后再试。")
    seen = set()
    for row in rows:
        code = row["code"]
        if code in seen or code not in FEEDS or (match_urls and row["url"] != FEEDS[code]["url"]):
            raise ReportError("报告栏目与本地清单不一致，请同步主分支后重试。")
        if not all(type(row[k]) is int and row[k] >= 0 for k in ("pages_read", "errors")):
            raise ReportError("栏目读取数异常。")
        seen.add(code)


def actions_index(requested, folder, offline):
    """An offline replay uses the newest saved run by ID, never a live API."""
    try:
        if offline:
            if requested == "latest":
                cached = [p for p in folder.glob("*.json") if ID.fullmatch(p.stem)]
                if not cached:
                    raise ReportError("没有本地 GitHub 索引，请先联网读取一次。")
                requested = max(cached, key=lambda p: int(p.stem)).stem
            destination = folder / f"{run_id(requested)}.json"
            read_previous(destination)
            check_feeds(json.loads(destination.read_text(encoding="utf-8"))["feeds"])
            return destination
        number = resolve(requested)
        body = fetch(number)
        report = json.loads(body.decode("utf-8"))
        validated_fingerprints(report)
        check_feeds(report["feeds"])
        folder.mkdir(parents=True, exist_ok=True)
        destination = folder / f"{number}.json"
        store(destination, report)
        return destination
    except ReportError:
        raise
    except (
        AttributeError,
        KeyError,
        OSError,
        ValueError,
        TypeError,
        RecursionError,
        zipfile.BadZipFile,
        RuntimeError,
        zlib.error,
        EOFError,
    ):
        raise ReportError("公开索引缺失、损坏或格式有变，请检查运行报告。") from None
