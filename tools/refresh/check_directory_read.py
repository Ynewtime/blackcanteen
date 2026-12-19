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


def recover(host, configured=False):
    try:
        return addresses(host, configured)
    except Unavailable as exc:
        if str(exc) != '域名解析失败' or host not in {'scjgj.nanning.gov.cn','www.dg.gov.cn'}:
            raise
    for endpoint in ['https://dns.google/resolve', 'https://cloudflare-dns.com/dns-query']:
        try:
            resp = subprocess.run(
                ['curl','--disable','--proto','=https','--max-time','8','--max-filesize','65536','--silent','--fail',
                 '--header','Accept: application/dns-json', f'{endpoint}?name={host}&type=A'],
                capture_output=True,timeout=10,check=True)
            data=json.loads(resp.stdout)
            print('dns',host,urlsplit(endpoint).hostname,data.get('Status') if type(data.get('Status')) is int else 'failed',flush=True)
            assert data['Status']==0 and data['Question'][0]['name'].rstrip('.')==host
            if data.get('TC'):continue
            allowed={host}
            for answer in data.get('Answer',[]):
                if answer['type']==5 and answer['name'].rstrip('.') in allowed:
                    allowed.add(answer['data'].rstrip('.'))
            ok=[ipaddress.IPv4Address(a['data']) for a in data.get('Answer',[]) if a['type']==1 and a['name'].rstrip('.') in allowed]
            if ok and all(t.is_global and not t.is_multicast for t in ok):return ','.join(str(t) for t in ok)
        except Exception as exc:
            print('dns unavailable',type(exc).__name__,flush=True)
    raise Unavailable('域名解析失败')

http_source.addresses = recover

def check(code):
    with TemporaryDirectory() as folder:
        r=Reader(Path(folder),feeds=FEEDS,retry=True)
        spec=FEEDS[code]
        try:
            data=channel_page(r,spec['url'],1)if spec.get('format')=='channel' else discover(r.read(spec['url']))
            print('catalog:',code,'parsed',len(data[0]),flush=True)
        except Unavailable as exc:
            print('catalog:',code,str(exc) if 'curl' in str(exc) or 'HTTP' in str(exc) else type(exc).__name__,flush=True)
        except Exception as exc:
            print('catalog:',code,type(exc).__name__,flush=True)
with ThreadPoolExecutor(3) as pool:
    list(pool.map(check,['hl-jms','gx-nn','gd-dj']))
