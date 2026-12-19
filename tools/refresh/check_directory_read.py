"""Check a fixed sample of public directories with the normal HTTPS client."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from http_source import Reader, Unavailable
from pages import discover, channel_page
from public_report import failure_class
from refresh import FEEDS


SAMPLE = ('gd-dj', 'gd-ssl', 'sd-xha', 'hl-jms', 'gx-gl', 'hb-qj', 'hb-tm', 'nm-xlh', 'cq-portal', 'cq-qian')
FEEDS['cq-portal']={'url':'https://www.cq.gov.cn/zwgk/zfxxgkzl/fdzdgknr/jdjc/spyp/'}
FEEDS['cq-qian']={'url':'https://www.qianjiang.gov.cn/bmjd/xzfgzbm/qscjgj/zwgk_49266/gkml/jczwgk_48901/spypjg/jdjc_233742/jcjgjhcz/'}


def check(code):
    url = FEEDS[code]['url']
    host = urlsplit(url).hostname
    with TemporaryDirectory() as temp:
        reader = Reader(Path(temp),feeds=FEEDS,secondary_dns=True,retry=True)
        status, errors = '', ''
        try:
            if code == 'hl-jms':
                rows,_ = channel_page(reader, url, 1)
            else:
                page = reader.read(url)
                status='HTTP-200'
                rows,_=discover(page)
            status=f'parsed-{len(rows)}'
        except Unavailable as e:
            errors=failure_class({'stage':'目录','message':str(e)})
            if '28' in str(e):
                errors=str(e)
        except Exception as e:
            errors=type(e).__name__
        print('catalog:',code,(status or 'failed'),errors.replace(' ','-') or 'ok','secondary' if host in reader.resolved else 'system',flush=True)

with ThreadPoolExecutor(4) as pool:
    list(pool.map(check, SAMPLE))
