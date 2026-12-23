import importlib.util, json, threading, tempfile, unittest, urllib.request, urllib.error, socket, base64
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from local_hub import handler_class,image_payload,Engine
ROOT=Path(__file__).resolve().parents[1]
class MockEngine:
    def __init__(self):self.calls=[]
    def models(self):return ["turbo","sdxl"]
    def generate(self,payload):self.calls.append(payload);return {"b64_json":"iVBORw0KGgo="}
class TestBridge(unittest.TestCase):
    def setUp(self):
        self.engine=MockEngine()
        with socket.socket() as s:s.bind(("127.0.0.1",0));self.port=s.getsockname()[1]
        self.server=__import__("http.server").server.ThreadingHTTPServer(("127.0.0.1",self.port),handler_class(ROOT,self.engine,self.port))
        self.thread=threading.Thread(target=self.server.serve_forever,daemon=True);self.thread.start()
        self.base=f"http://127.0.0.1:{self.port}"
        self.payload={"model":"sdxl","prompt":"A forest","size":"768x1024","steps":25,"guidance":5,"seed":42,"negative":""}
    def tearDown(self):self.server.shutdown();self.server.server_close();self.thread.join()
    def get(self,path,headers=None):
        return urllib.request.urlopen(urllib.request.Request(self.base+path,headers=headers or {}),timeout=5)
    def post(self,body,origin=None):
        req=urllib.request.Request(self.base+"/api/engine/generate",data=json.dumps(body).encode(),headers={"Origin":origin or self.base,"Content-Type":"application/json","X-Aiden-Hub":"1"})
        return urllib.request.urlopen(req,timeout=5)
    def test_static(self):
        with self.get("/") as r:self.assertIn(b"Aiden Image Hub 1.1",r.read())
        for p in ("style.css","hub-core.js","hub.js","browser_images.js","public-catalog.json","vision-mini.js","vision-mini-v1.json","vision-test-contact-sheet.png"):
            with self.get("/"+p+"?v=1") as r:self.assertTrue(r.read())
        catalog=json.loads((ROOT/"public-catalog.json").read_text())
        for x in catalog["images"]+catalog["models"]:
            with self.get("/"+x["path"]) as r:self.assertEqual(len(r.read()),x["bytes"])
        import hashlib
        with self.get("/vision-mini-v1.json") as r: manifest=json.load(r)
        for model in manifest["models"]:
            with self.get("/"+model["weight_file"]) as r:
                data=r.read();self.assertEqual(len(data),model["bytes"]);self.assertEqual(hashlib.sha256(data).hexdigest(),model["sha256"])
        for p in ("/local_hub.py","/tests/test_bridge.py","/../README.md"):
            with self.assertRaises(urllib.error.HTTPError) as e:self.get(p)
            self.assertEqual(e.exception.code,404)
    def test_models_and_generate(self):
        with self.get("/api/engine/models") as r:self.assertEqual(json.load(r)["models"],["turbo","sdxl"])
        with self.post(self.payload) as r:self.assertIn("b64_json",json.load(r))
        self.assertEqual(self.engine.calls[0]["seed"],42);self.assertEqual(self.engine.calls[0]["n"],1)
    def test_security(self):
        with self.assertRaises(urllib.error.HTTPError) as e:self.get("/",{"Host":"malicious.example"})
        self.assertEqual(e.exception.code,403)
        with self.assertRaises(urllib.error.HTTPError) as e:self.post(self.payload,"https://malicious.example")
        self.assertEqual(e.exception.code,403)
        for b in ({**self.payload,"model":"turbo"},{**self.payload,"size":"2048x2048"},{**self.payload,"steps":41},{**self.payload,"url":"https://evil.example"}, {**self.payload,"seed":True}):
            with self.assertRaises(urllib.error.HTTPError) as e:self.post(b)
            self.assertEqual(e.exception.code,422)
        self.assertFalse(self.engine.calls)
    def test_key_absent(self):
        with self.assertRaisesRegex(RuntimeError,"Set AIDEN_ENGINE_API_KEY"):Engine(8080,"").models()
if __name__=="__main__":unittest.main()
