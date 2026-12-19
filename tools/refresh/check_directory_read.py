"""Try a secondary resolver only for the official Nanning and Dongguan hostnames."""
import json
import subprocess
import ipaddress
import socket
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit
from tempfile import TemporaryDirectory
from pathlib import Path
from http_source import addresses, Reader, Unavailable
import http_source
from refresh import FEEDS
from pages import channel_page, discover


from threading import local
state = local()
feeds = {code:{"url":url} for code,url in {
    "hb-qj": "https://www.hbqj.gov.cn/xxgk/xxgkml/szfbmxxgkml/sscjgj/zfxxgk/fdzdgknr/gysyjs_34501/spypaq/jdjc/",
    "gd-py": "https://www.panyu.gov.cn/ztzx/qmtjzwgkh/spyjjgly/",
    "gd-jm": "https://www.jiangmen.gov.cn/bmpd/jmsscjdglj/zwgk/zdlyxxgk/spypaqxxgk/aqjggzxx/",
    "gd-th": "https://www.thnet.gov.cn/gzjg/qzf/qscjgj/cjxx/",
    "hn-xy": "https://www.xiangyin.gov.cn/31951/58041/",
    "gd-ssl": "https://ssl.dg.gov.cn/xxgk/zdlyxxgk/spypaq/",
    "gd-ch": "https://www.conghua.gov.cn/zwgk/zdlyxxgk/spypaq/cjxx/",
    "tj-nh": "https://www.tjnh.gov.cn/zwgk/zfxxgkqjjg2/scjdglj23/fdzdgknr22/zdmsxx22/spypjg22/",
    "tj-bh": "https://scjgj.tjbh.gov.cn/channels/11957.html",
    "gx-nn": "https://scjgj.nanning.gov.cn/xxgk/zdly/spyp/spcj/",
    "gd-dj": "https://www.dg.gov.cn/daojiao/ztzl/jczwgk/spypjd/"
}.items()}
for k in ['cq','yn','sc','nm-qs','sx','jx','gz','sd-zb','hn-yy','qh','cq-ck','cq-kz','cq-wz','cq-wl','sn-cb','sc-nc']:
    feeds[k]=FEEDS[k]


def recover(host, configured=False):
    if not getattr(state,"fallback",False) or host!=state.host:
        return addresses(host,configured)
    if host in state.memo:
        return state.memo[host]
    for endpoint in ['https://dns.alidns.com/resolve']:
        try:
            resp = subprocess.run(
                ['curl','--disable','--proto','=https','--max-time','8','--max-filesize','65536','--silent','--fail',
                 '--header','Accept: application/dns-json', f'{endpoint}?name={host}&type=A'],
                capture_output=True,timeout=10,check=True)
            data=json.loads(resp.stdout)
            q=data['Question']
            q=q[0] if isinstance(q,list) else q
            if data['Status']!=0 or q['name'].rstrip('.')!=host or data.get('TC'): continue
            allowed={host}
            for answer in data.get('Answer',[]):
                if answer['type']==5 and answer['name'].rstrip('.') in allowed:
                    allowed.add(answer['data'].rstrip('.'))
            ok=[ipaddress.IPv4Address(a['data']) for a in data.get('Answer',[]) if a['type']==1 and a['name'].rstrip('.') in allowed]
            if not ok or not all(t.is_global and not t.is_multicast for t in ok):continue
            try: old=addresses(host,configured).split(',')
            except Unavailable: old=[]
            new=','.join(str(t) for t in ok if str(t) not in old)
            if not new:raise Unavailable("same")
            state.memo[host]=new
            return new
        except Unavailable: raise
        except Exception:continue
    raise Unavailable('dns')

http_source.addresses=recover

def check(code):
    state.fallback=code in FEEDS and code not in ('gd-dj','gx-nn')
    state.host=urlsplit(feeds[code]['url']).hostname
    state.memo={}
    with TemporaryDirectory() as folder:
        r=Reader(Path(folder),feeds=feeds,retry=True)
        spec=feeds[code]
        for attempt in range(2):
            try:
                page=r.read(spec['url'])
                try:
                    data=discover(page)
                    print('catalog:',code,'parsed', len(data[0]), max([a['listed']or'?' for a in data[0]] or ['-']),int(state.fallback),flush=True)
                except Unavailable:
                    print('catalog:',code,'needs-parser',int(state.fallback),flush=True)
                break
            except Unavailable as exc:
                if not state.fallback and str(exc) in ('域名解析失败','下载失败（curl 28）'):
                    state.fallback=True
                    continue
                print('catalog:',code,str(exc) if 'curl' in str(exc) or 'HTTP' in str(exc) or str(exc) in ('dns','same') else type(exc).__name__,flush=True)
                break
            except Exception as exc:
                print('catalog:',code,type(exc).__name__,flush=True)
                break
with ThreadPoolExecutor(4) as pool:
    list(pool.map(check,feeds))
