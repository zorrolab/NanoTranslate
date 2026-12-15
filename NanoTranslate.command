#!/usr/bin/python3
"""macOS localhost relay for Immersive Translate and Chrome Translator and Gemini Nano."""
import json, os, sys, queue, select, secrets, threading, re, time, subprocess
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

host = '127.0.0.1'
port = 18474 if '--test-port' in sys.argv else 18473
origin = 'http://%s:%d' % (host,port)
extension = 'chrome-extension://bpoadfkcbjbfhfodiogcnhhhpibjhbnh'
# The extension endpoint is stable. Browser-worker credentials change on every start.
folder = Path(__file__).resolve().parent
keyfile = folder / '.nano-local-key'
if not keyfile.exists():
    with os.fdopen(os.open(str(keyfile), os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as f:
        f.write(secrets.token_hex(24))
key = keyfile.read_text().strip()
if not re.fullmatch('[a-f0-9]{48}',key): sys.exit('本地密钥文件格式不正确。')
api = '/translate/'+key
endpoints = {api:'page',api+'/auto':'auto',api+'/nano':'nano',api+'/native':'native',api+'/translator':'native'}
worker = '/worker/'+secrets.token_hex(24)
home = worker+'/'
tasks = queue.Queue(maxsize=16)
active = {}
heartbeat = 0
status={'count':0,'last':[],'ready':[],'mode':'auto','manual':'native','lastRoute':None,'lastOK':None}
langpattern=re.compile(r'^[a-zA-Z]{2,8}(?:[-_][a-zA-Z0-9]{1,8}){0,3}$')
class Bridge(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def allowed(self):
        return self.headers.get('Host')==f'{host}:{port}' and self.headers.get('Origin','') in ('',origin,extension)
    def respond(self,code,obj,typ='application/json'):
        data=(json.dumps(obj, ensure_ascii=False) if typ=='application/json' else obj).encode()
        self.send_response(code)
        if self.headers.get('Origin')==extension:
            self.send_header('Access-Control-Allow-Origin',extension)
            self.send_header('Access-Control-Allow-Methods','POST, OPTIONS')
            self.send_header('Access-Control-Allow-Headers','Content-Type, Accept, Authorization')
            self.send_header('Access-Control-Allow-Private-Network','true')
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Content-Security-Policy',"default-src 'none'; connect-src 'self'; style-src 'self'; img-src 'self'; script-src 'self'; base-uri 'none'; frame-ancestors 'none'")
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Type',typ+'; charset=utf-8')
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        try: self.wfile.write(data)
        except (ConnectionError,TimeoutError):
            if self.path==home+'next':raise
    def fail(self,code,msg):return self.respond(code,{'error':msg})
    def do_OPTIONS(self):
        if not self.allowed() or self.path not in endpoints:return self.fail(403,'Forbidden')
        self.respond(204,'','text/plain')
    def do_GET(self):
        global heartbeat
        if not self.allowed():return self.fail(403,'Forbidden')
        if self.path==home:
            return self.respond(200,(folder/'index.html').read_text().replace('API_URL',origin+api),'text/html')
        if self.path.endswith('/status') and self.path[:-7] in endpoints:
            return self.respond(200,dict(version=2,revision='3.1',endpoint=endpoints[self.path[:-7]],active=len(active),connected=0<heartbeat and time.monotonic()-heartbeat<60,**status))
        if self.path==home+'style.css':return self.respond(200,(folder/'style.css').read_text(),'text/css')
        if self.path==home+'mark.svg':return self.respond(200,(folder/'mark.svg').read_text(),'image/svg+xml')
        if self.path in (home+'desk.js',home+'nano.js',home+'routing.js',home+'engines.js',home+'policy.js'):
            return self.respond(200,(folder/self.path.split('/')[-1]).read_text(),'text/javascript')
        if self.path==home+'next':
            # A reload cancels the old long poll. Never give that socket a new batch.
            heartbeat=time.monotonic()
            deadline=heartbeat+10
            while time.monotonic()<deadline:
                if select.select([self.connection],[],[],0)[0]:return
                try:job=tasks.get(timeout=.4)
                except queue.Empty:continue
                if job['id'] not in active:continue
                if select.select([self.connection],[],[],0)[0]:
                    try:tasks.put_nowait(job)
                    except queue.Full:
                        waiting=active.get(job['id'])
                        if waiting and waiting.empty():waiting.put_nowait({'error':'队列已满，请重试。'})
                    return
                try:return self.respond(200,job)
                except ConnectionError:
                    if job['id'] in active:
                        try:tasks.put_nowait(job)
                        except queue.Full:pass
                    return
            return self.respond(200,{})
        return self.fail(404,'Not found')
    def do_POST(self):
        global heartbeat
        if not self.allowed():return self.fail(403,'Forbidden')
        preview=self.path==home+'preview'
        if self.path.startswith(home) and self.headers.get('Origin','')==extension:return self.fail(403,'Forbidden')
        if not preview and self.path not in endpoints and self.path not in (home+'reply',home+'state',home+'mode'):return self.fail(404,'Not found')
        try:
            count=int(self.headers.get('Content-Length','0'))
            if not 0<count<=256*1024:raise ValueError()
            self.connection.settimeout(6)
            data=json.loads(self.rfile.read(count))
            if not isinstance(data,dict):raise ValueError()
        except (ValueError,TimeoutError,RecursionError):
            return self.fail(400,'Invalid JSON')
        if self.path==home+'mode':
            heartbeat=time.monotonic()
            if data.get('mode') not in ('auto','manual') or data.get('manual') not in ('native','nano'):
                return self.fail(400,'请选择自动路由或手动选择。')
            status.update(mode=data['mode'],manual=data['manual'])
            return self.respond(200,{'ok':True})
        if self.path==home+'state':
            status['ready']=[str(x)[:30] for x in (data.get('ready') or [])[:64]]
            status['detector']=data.get('detector') is True
            return self.respond(200,{'ok':True})
        if self.path==home+'reply':
            heartbeat=time.monotonic()
            waiter=active.get(str(data.get('id')))
            if not waiter or not waiter.empty():
                return self.respond(200,{'ok':False,'expired':True})
            waiter.put_nowait(data)
            return self.respond(200,{'ok':True})
        src,dst,items=data.get('source_lang','auto'),data.get('target_lang'),data.get('text_list')
        selected='page' if preview else endpoints[self.path]
        engine=data.get('engine','auto') if selected=='page' else selected
        source='preview' if preview else 'endpoint' if selected!='page' else ('page' if engine=='auto' else 'request')
        if not isinstance(src,str) or not isinstance(dst,str) or not langpattern.fullmatch(src or 'auto') or not langpattern.fullmatch(dst) or dst.lower()=='auto' or engine not in ('auto','nano','native','translator'):
            return self.fail(400,'请检查语言代码和翻译模型。')
        if not isinstance(items,list) or not 1<=len(items)<=16 or not all(isinstance(x,str) and len(x)<=3000 for x in items) or sum(map(len,items))>8000:
            return self.fail(400,'请按段提交，每批最多 16 段，每段最多 3000 字符，每批最多 8000 字符。')
        if not heartbeat or time.monotonic()-heartbeat>60:
            return self.fail(503,'请打开本机翻译页并等待就绪。')
        tag=secrets.token_hex(12)
        waiter=active[tag]=queue.Queue(maxsize=1)
        try:
            tasks.put_nowait(dict(id=tag,source=src or 'auto',target=dst,items=items,engine=engine,routeSource=source,expires=int(time.time()*1000)+63000))
            reply=waiter.get(timeout=65)
            rows=reply.get('translations')
            status.update(lastRoute=reply.get('route'),lastSource=source,lastOK=False,last=[])
            if reply.get('error'):
                return self.fail(422 if reply.get('code')=='unsupported' else 503, str(reply['error'])[:220])
            if not isinstance(rows,list) or len(rows)!=len(items) or not all(isinstance(r,dict) and isinstance(r.get('text'),str) and isinstance(r.get('detected_source_lang'),str) for r in rows):
                return self.fail(502,'本机翻译失败，请查看 Chrome 翻译页。')
            status.update(last=reply.get('engines',[]),lastOK=True)
            status['count']+=len(rows)
            result={'translations':rows}
            if preview:
                result.update(engines=reply.get('engines',[]),elapsed=reply.get('elapsed'),fallback=reply.get('fallback',False))
            self.respond(200,result)
        except queue.Full:self.fail(429,'队列已满，请降低并发数。')
        except queue.Empty:
            status.update(lastRoute=engine,lastSource=source,lastOK=False,last=[])
            self.fail(504,'本机翻译超时，请确认 Chrome 翻译页仍在运行。')
        finally:active.pop(tag,None)
try:
    server=ThreadingHTTPServer((host,port),Bridge)
except OSError:
    sys.exit('无法使用本机端口 18473。请检查是否已经启动本程序。')
print('本机翻译 v3.1 · Chrome Translator + Gemini Nano',flush=True)
print('请保持此窗口和 Chrome 翻译页打开。按 Control+C 退出。',flush=True)
print('Chrome 翻译页',origin+home,flush=True)
if '--no-open' not in sys.argv:
    subprocess.run(['/usr/bin/open','-a','Google Chrome',origin+home],check=False)
try:server.serve_forever()
except KeyboardInterrupt:pass
finally:server.server_close()
