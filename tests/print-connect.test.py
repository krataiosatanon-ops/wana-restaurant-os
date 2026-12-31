import base64, importlib.util, json, pathlib, struct, tempfile, time, unittest, uuid
from unittest.mock import patch

spec=importlib.util.spec_from_file_location("connect",pathlib.Path(__file__).resolve().parents[1]/"wana-print-connect.py")
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

def fixture(ip="192.168.1.222",h=100):
    data=bytes([0x80,0x01])*(576//16)*h
    return {"format":"wana-print-v1","id":str(uuid.uuid4()),"created":int(time.time()),"ip":ip,"port":9100,"cut":True,"pages":[{"width":576,"height":h,"raster":base64.b64encode(data).decode()}]},data
def parse(job,allow={"192.168.1.222"}):
    return m.parse_job(json.dumps(job).encode(),allow)
class Tests(unittest.TestCase):
    def test_private_ip(self):
        for ip in ["10.0.0.1","172.16.0.1","172.31.1.1","192.168.1.222"]: self.assertTrue(m.private_ip(ip))
        for ip in ["127.0.0.1","8.8.8.8","169.254.1.1","192.168.001.1","172.32.1.1","192.168.1.222:9100"]: self.assertFalse(m.private_ip(ip))
    def test_validation(self):
        job,data=fixture();j,pages=parse(job);self.assertEqual(pages,[(576,100,data)])
        for key,value in [("ip","192.168.1.1"),("port",80),("created",0),("cut","true"),("format","other")]:
            bad=dict(job,**{key:value})
            with self.assertRaises(ValueError): parse(bad)
        bad=dict(job,pages=[dict(job["pages"][0],height=101)])
        with self.assertRaises(ValueError): parse(bad)
    def test_escpos(self):
        job,data=fixture();_,pages=parse(job);parts=list(m.packets(*pages[0],True))
        self.assertEqual(parts[0],b"\x1b@")
        self.assertEqual(parts[1][:8],b"\x1dv0\x00"+struct.pack("<HH",72,96))
        self.assertEqual(parts[2][:8],b"\x1dv0\x00"+struct.pack("<HH",72,4))
        self.assertEqual(parts[1][8:]+parts[2][8:],data)
        self.assertEqual(parts[-1],b"\x1dV\x00")
        self.assertNotIn(b"\x1dV\x00",list(m.packets(*pages[0],False)))
    def test_send_connection_and_dedup(self):
        job,_=fixture();_,pages=parse(job)
        sent=[]
        class Dummy:
            def __enter__(self):return self
            def __exit__(self,*args):pass
            def settimeout(self,n):pass
            def sendall(self,data):sent.append(data)
            def shutdown(self,mode):pass
        def connect(address,timeout):
            self.assertEqual(address,("192.168.1.222",9100))
            return Dummy()
        m.transmit(job,pages,connect)
        self.assertEqual(sent,list(m.packets(*pages[0],True)))
        with tempfile.TemporaryDirectory() as d, patch.object(m,"HISTORY",pathlib.Path(d)/"history.json"):
            m.reserve(job["id"])
            with self.assertRaises(ValueError):m.reserve(job["id"])
if __name__=="__main__":unittest.main()
