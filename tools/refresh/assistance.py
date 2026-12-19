"""A bounded, URL-free handoff between hosted runners for the same run."""

import json
from urllib.parse import urlsplit

from http_source import SECONDARY_DNS
from public_report import HEX, ISSUES, TIMEOUT_PHASES, TRANSIENT, aggregate, checked_day
from refresh import FEEDS

# Independent publishers, with observed successes on Ubuntu when macOS timed out.
# Do not split a publisher between the two jobs or send raw evidence via Actions.
HOSTS = SECONDARY_DNS | {
    "www.jms.gov.cn",
    "www.xihaian.gov.cn",
    "amr.qingdao.gov.cn",
    "www.hbqj.gov.cn",
    "www.tianmen.gov.cn",
}
CODES = tuple(k for k, f in FEEDS.items() if urlsplit(f["url"]).hostname in HOSTS)
MAX_BYTES = 60_000
COUNTERS = frozenset(
    "notices disposal text_only corrections manual holds passes inline earlier matches unmatched "
    "reopened found selected skipped pages_read retried recovered repaired errors".split()
)


def valid(row, window):
    if not isinstance(row, dict) or row.keys() != {"metrics", "latest", "flags", "entries"}:
        return False
    m = row["metrics"]
    if (
        not isinstance(m, dict)
        or m.keys() - COUNTERS
        or any(type(v) is not int or not 0 <= v <= 100_000_000 for v in m.values())
    ):
        return False
    if not (
        1 <= m["pages_read"] <= window["pages"]
        and m["retried"] == m["recovered"] <= 1
        and m["repaired"] <= 1
        and m["selected"] + m["skipped"] <= m["found"]
        and (not m["skipped"] or m["selected"] == window["limit"])
        and m.get("notices", 0) <= m["selected"] <= min(m["found"], window["limit"])
        and checked_day(row["latest"]) == row["latest"]
        and isinstance(row["flags"], list)
        and bool(m["skipped"]) == ("条数受限" in row["flags"])
        and all(isinstance(f, str) for f in row["flags"])
        and isinstance(row["entries"], list)
    ):
        return False
    # Partial reads only survive as a last resort. Never transfer arbitrary
    # error text, denials, certificate failures or parse errors.
    failures = set(row["flags"]) - set(ISSUES.values())
    if failures.intersection(TIMEOUT_PHASES) and "curl 28" not in failures:
        return False
    if failures - TRANSIENT - set(TIMEOUT_PHASES) or bool(failures) != bool(m.get("errors")):
        return False
    articles = set()
    for entry in row["entries"]:
        if not isinstance(entry, list) or len(entry) != 3:
            return False
        key, checksum, article = entry
        if not (HEX.fullmatch(key) and HEX.fullmatch(checksum) and type(article) is bool):
            return False
        if article:
            articles.add(key)
    return len(articles) == m.get("notices", 0)


def offer(report, options):
    """Only fresh reads in the same configured scope as the main job."""

    def encode(rows):
        return json.dumps(dict(window=options, rows=rows), separators=(",", ":"))

    rows = {}
    if not report["offline"]:
        # Fit whole feeds in a single bounded job output. A large publisher must
        # never crowd out all the smaller ones or cause a truncated handoff.
        for code, data in sorted(
            aggregate(report).items(),
            key=lambda pair: (bool(pair[1]["metrics"].get("errors")), len(pair[1]["entries"])),
        ):
            if code in CODES and valid(data, options) and len(encode(rows | {code: data})) <= MAX_BYTES:
                rows[code] = data
    return encode(rows)


def accept(value, options):
    """Treat job outputs as data. Any anomaly falls back to ordinary collection."""
    if not value or len(value) > MAX_BYTES:
        return {}
    try:
        data = json.loads(value)
        if data["window"] != options or data.keys() != {"window", "rows"}:
            return {}
        rows = data["rows"]
        if not isinstance(rows, dict) or rows.keys() - set(CODES):
            return {}
        if all(valid(row, options) for row in rows.values()):
            return rows
    except (KeyError, TypeError, ValueError, RecursionError):
        pass
    return {}


def combine(primary, backup, options):
    """Choose one attempt per directory. Never add retries together."""

    def quality(row):
        m = row["metrics"]
        return (not m.get("errors"), m.get("notices", 0), m["pages_read"], -m.get("errors", 0))

    result = accept(primary, options)
    for code, row in accept(backup, options).items():
        if code not in result or quality(row) > quality(result[code]):
            result[code] = row
    return result
