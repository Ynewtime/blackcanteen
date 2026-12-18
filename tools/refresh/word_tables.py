"""Read Zhengzhou's single-table WPS export. Reject every other binary layout."""

import re
import struct
from io import StringIO

from xlrd.compdoc import CompDoc

from http_source import Unavailable
from tables import field

HEADER = "序号 标称生产企业名称 标称生产企业地址 被抽样单位名称 被抽样单位地址 食品名称 规格型号 商标 生产日期/批号 不合格项目 分类".split()
ALLOWED = {
    "Root Entry",
    "WordDocument",
    "0Table",
    "Data",
    "WpsCustomData",
    "\x05SummaryInformation",
    "\x05DocumentSummaryInformation",
}


def word_rows(path):
    """Inspect bytes in the limited parser process. Never invoke Office or a converter."""
    if path.stat().st_size > 5_000_000:
        raise Unavailable("WPS 附件过大，需核对")
    doc = CompDoc(path.read_bytes(), logfile=StringIO())
    names = {x.name for x in doc.dirlist if x.name}
    if not names <= ALLOWED or not {"WordDocument", "0Table"} <= names:
        raise Unavailable("WPS 附件有其他内容，需核对")
    return flat_table(doc.get_named_stream("WordDocument"), doc.get_named_stream("0Table"))


def flat_table(main, table):
    """Whitelist a single contiguous, unencrypted UTF-16 piece and the exact 11 headers.

    MS-DOC FibBase, FibRgLw97.ccpText and FibRgFcLcb97.fcClx identify the main
    story. Exclude footers, previous edits, properties and any text outside it.
    """
    fail = Unavailable("WPS 文件布局或列名变化，按原文核对")
    if not main or not table or len(main) < 2048:
        raise fail
    if main[:4] != b"\xec\xa5\xc1\x00" or struct.unpack_from("<H", main, 10)[0] != 0x5014:
        raise fail
    if tuple(struct.unpack_from("<H", main, pos)[0] for pos in (32, 62, 152)) != (14, 22, 164):
        raise fail
    start, stop = struct.unpack_from("<II", main, 24)
    count = struct.unpack_from("<I", main, 76)[0]
    pos, size = struct.unpack_from("<II", main, 418)
    if start != 2048 or count > 500000 or not start < start + 2 * count <= stop <= len(main):
        raise fail
    if size != 21 or len(table) < pos + size:
        raise fail
    kind, length, begin, end, reserved, offset, extra = struct.unpack_from("<BIIIHIH", table, pos)
    if (kind, length, begin, reserved, offset, extra) != (2, 16, 0, 0, start, 0):
        raise fail
    if end != (stop - start) // 2:
        raise fail
    body = main[start : start + count * 2].decode("utf-16le")
    if re.search(r"[\x00-\x06\x08-\x0c\x0e-\x1f]", body):
        raise fail
    first, *content = body.split("\x07\x07")
    if not content or content.pop().strip() or not content or len(content) > 1500:
        raise fail
    title, sep, header = first.partition("序号")
    if not re.fullmatch(r"(?:附件[0-9]+\r)?食品安全监督抽检不合格产品信息\r+", title):
        raise fail
    if (sep + header).split("\x07") != HEADER:
        raise fail
    rows = [HEADER]
    for i, block in enumerate(content, 1):
        cells = [field(v.replace("\r", "")) for v in block.split("\x07")]
        if len(cells) != len(HEADER) or cells[0] != str(i) or not cells[9]:
            raise fail
        rows.append(cells)
    return rows
