"""Optional loopback-only Image Hub bridge for Aiden Engine API.
Not hosted on GitHub Pages. Stores no credentials in the site or browser.
Python standard library only. Run the existing Aiden Engine API separately.
"""
from __future__ import annotations
import argparse, base64, http.server, json, math, os, re, threading, urllib.error, urllib.request
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT=Path(__file__).resolve().parent
MAX_RESPONSE=16*1024*1024
STATIC={"index.html","style.css","hub.js","hub-core.js","browser_images.js","public-catalog.json","vision-mini.js","vision-mini-v1.json","vision-test-contact-sheet.png",*(f"vision-mini-{x}-v1.i16" for x in ("tree","forest","mountains","sunset"))}
STATIC.update({"vision2.js","vision2-v1.json","vision2-samples.png",*(f"vision2-{x}-v1.i8" for x in ("tree","forest","mountains","sunset","lake","desert","ocean","city"))})
ASSET_RE=re.compile(r"assets/(?:images|models)/[a-f0-9]{32}-[A-Za-z0-9_.-]{1,100}")
LOCK=threading.Lock()

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        return None

def image_payload(raw):
    if not isinstance(raw,dict) or set(raw)!={"model","prompt","size","steps","guidance","seed","negative"}:
        raise ValueError("Invalid generation request.")
    m=raw["model"];p=raw["prompt"];s=raw["size"];n=raw["steps"];g=raw["guidance"];seed=raw["seed"];negative=raw["negative"]
    if m not in ("turbo","sdxl") or not isinstance(p,str) or not 1<=len(p.strip())<=2000 or len(p)>2000:raise ValueError("Invalid image model or prompt.")
    if not isinstance(s,str) or not re.fullmatch(r"[0-9]{3,4}x[0-9]{3,4}",s):raise ValueError("Invalid dimensions.")
    w,h=map(int,s.split("x"))
    if not all(512<=x<=1024 and x%64==0 for x in (w,h)):raise ValueError("Use 64-pixel increments from 512 to 1024.")
    if type(n) is not int or not 1<=n<=40 or type(g) not in (int,float) or not math.isfinite(g) or not 0<=g<=12 or type(seed) is not int or not 0<=seed<=4294967295:raise ValueError("Invalid steps, guidance or seed.")
    if not isinstance(negative,str) or len(negative)>1000:raise ValueError("Invalid negative prompt.")
    if m=="turbo" and (s!="512x512" or n>8 or g!=0 or negative.strip()):raise ValueError("Turbo requires 512x512, at most 8 steps, guidance 0 and no negative prompt.")
    return {**raw,"n":1,"response_format":"b64_json"}

class Engine:
    def __init__(self,port,key):
        self.base=f"http://127.0.0.1:{port}/v1"
        self.key=key
        self.opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect())
    def request(self,path,payload=None,timeout=15):
        if not self.key:raise RuntimeError("Set AIDEN_ENGINE_API_KEY or --engine-key-file on the local bridge.")
        if path not in ("models","images/generations"):raise RuntimeError("Unknown engine endpoint.")
        data=None if payload is None else json.dumps(payload).encode()
        request=urllib.request.Request(self.base+"/"+path,data=data,headers={"Authorization":"Bearer "+self.key,"Content-Type":"application/json"})
        try:
            with self.opener.open(request,timeout=timeout) as response:
                raw=response.read(MAX_RESPONSE+1)
            if len(raw)>MAX_RESPONSE:raise ValueError()
            return json.loads(raw)
        except urllib.error.HTTPError as exc:
            raise RuntimeError(f"Aiden Engine returned HTTP {exc.code}. Verify cached models, key and GPU status.") from None
        except (OSError,ValueError,TypeError):
            raise RuntimeError("Cannot contact the local Aiden Engine or its response was invalid.") from None
    def models(self):
        r=self.request("models")
        try:return [x["id"] for x in r["data"] if isinstance(x,dict) and x.get("id") in ("turbo","sdxl")]
        except (TypeError,KeyError):raise RuntimeError("Invalid engine model catalog.") from None
    def generate(self,payload):
        if not LOCK.acquire(blocking=False):raise RuntimeError("An image generation request is already running.")
        try:
            r=self.request("images/generations",payload,timeout=610)
            try:
                value=r["data"][0]["b64_json"]
                if not isinstance(value,str) or len(value)>12*1024*1024:raise ValueError()
                blob=base64.b64decode(value,validate=True)
                if not 0<len(blob)<=8*1024*1024 or not blob.startswith(b"\x89PNG\r\n\x1a\n"):raise ValueError()
                return {"b64_json":value}
            except (TypeError,ValueError,IndexError,KeyError):raise RuntimeError("Engine did not return a supported PNG image.") from None
        finally:LOCK.release()

def handler_class(root,engine,port):
    host=f"127.0.0.1:{port}"
    origin="http://"+host
    class Handler(http.server.SimpleHTTPRequestHandler):
        def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(root),**kwargs)
        def log_message(self,format,*args):
            # Request bodies and keys never logged. Paths exclude query strings.
            pass
        def end_headers(self):
            self.send_header("X-Content-Type-Options","nosniff")
            self.send_header("Cache-Control","no-store")
            self.send_header("Referrer-Policy","no-referrer")
            self.send_header("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; connect-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
            super().end_headers()
        def result(self,status,data):
            raw=json.dumps(data).encode("utf-8");self.send_response(status);self.send_header("Content-Type","application/json");self.send_header("Content-Length",str(len(raw)));self.end_headers();self.wfile.write(raw)
        def host_ok(self):
            if self.headers.get("Host")!=host:
                self.result(403,{"error":"Open the printed loopback URL."});return False
            return True
        def static_ok(self):
            path=unquote(urlsplit(self.path).path).lstrip("/") or "index.html"
            if path not in STATIC and not ASSET_RE.fullmatch(path):
                self.send_error(404);return False
            target=(root/path).resolve()
            if not target.is_relative_to(root.resolve()) or not target.is_file():
                self.send_error(404);return False
            return True
        def do_GET(self):
            if not self.host_ok():return
            if self.path=="/api/engine/models":
                try:self.result(200,{"models":engine.models()})
                except RuntimeError as exc:self.result(503,{"error":str(exc)})
            elif self.static_ok():super().do_GET()
        def do_HEAD(self):
            if self.host_ok() and self.static_ok():super().do_HEAD()
        def do_POST(self):
            if not self.host_ok():return
            if self.path!="/api/engine/generate":self.result(404,{"error":"Unknown route."});return
            if self.headers.get("Origin")!=origin or self.headers.get("X-Aiden-Hub")!="1" or self.headers.get("Content-Type","").split(";")[0]!="application/json":
                self.result(403,{"error":"Only same-origin Image Hub requests are allowed."});return
            try:
                size=int(self.headers.get("Content-Length","0"))
                if not 0<size<=20000:raise ValueError("Invalid request size.")
                self.connection.settimeout(20)
                raw=json.loads(self.rfile.read(size))
                payload=image_payload(raw)
            except (ValueError,TypeError,OSError,OverflowError):
                self.result(422,{"error":"Invalid generation parameters."});return
            try:self.result(200,engine.generate(payload))
            except RuntimeError as exc:self.result(503,{"error":str(exc)})
        def list_directory(self,path):
            self.send_error(404)
    return Handler

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--port",type=int,default=8766)
    p.add_argument("--engine-port",type=int,default=8080)
    p.add_argument("--engine-key-file",type=Path)
    a=p.parse_args()
    if not all(1024<=x<=65535 for x in (a.port,a.engine_port)) or a.port==a.engine_port:raise SystemExit("Choose distinct ports from 1024 to 65535.")
    key=(a.engine_key_file.read_text(encoding="utf-8").strip() if a.engine_key_file else os.getenv("AIDEN_ENGINE_API_KEY",os.getenv("NEXORA_ENGINE_API_KEY","")).strip())
    if key and (not 24<=len(key)<=512 or any(ord(c)<33 or ord(c)>126 for c in key)):raise SystemExit("Engine key is invalid.")
    engine=Engine(a.engine_port,key)
    print(f"Open http://127.0.0.1:{a.port}/ — GPU engine {'configured' if key else 'not configured; procedural mode available'}",flush=True)
    with http.server.ThreadingHTTPServer(("127.0.0.1",a.port),handler_class(ROOT,engine,a.port)) as server:
        try:server.serve_forever()
        except KeyboardInterrupt:pass
if __name__=="__main__":main()
