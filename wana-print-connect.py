#!/usr/bin/env python3
"""WANA Print Connect: local ESC/POS raster sender, no server or external services."""
import argparse
import base64
import binascii
import ipaddress
import json
import os
from pathlib import Path
import socket
import struct
import sys
import time
import uuid

ROOT = Path(__file__).resolve().parent
ALLOW = ROOT / ".wana_print_allowed.json"
HISTORY = ROOT / ".wana_print_history.json"
VERSION = "2.0"
MAX_FILE = 6_500_000
MAX_HEIGHT = 8192
MAX_PAGES = 8
NETWORKS = tuple(ipaddress.IPv4Network(value) for value in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"))

def private_ip(value):
    try:
        addr = ipaddress.IPv4Address(value)
        return isinstance(value, str) and str(addr) == value and any(addr in n for n in NETWORKS)
    except (ValueError, TypeError):
        return False

def atomic_json(path, value):
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(value, ensure_ascii=True), encoding="utf-8")
    os.replace(temp, path)

def configure(ips):
    if not ips or len(ips) > 8 or any(not private_ip(value) for value in ips):
        raise ValueError("กรุณาระบุ IP ส่วนตัวของเครื่องพิมพ์ในร้านเท่านั้น")
    atomic_json(ALLOW, sorted(set(ips)))
    print("อนุญาตเฉพาะเครื่องพิมพ์:", ", ".join(sorted(set(ips))), "พอร์ต 9100")

def authorized():
    try:
        values = json.loads(ALLOW.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        raise ValueError("ยังไม่ได้ตั้งค่าเครื่องพิมพ์ ใช้ --allow IP ก่อน")
    if not isinstance(values, list) or not values or any(not private_ip(v) for v in values):
        raise ValueError("ข้อมูล IP ที่อนุญาตไม่ถูกต้อง")
    return set(values)

def parse_job(raw, allowed, now=None):
    if not raw or len(raw) > MAX_FILE:
        raise ValueError("ไฟล์งานมีขนาดไม่ถูกต้อง")
    job = json.loads(raw)
    if not isinstance(job, dict) or set(job) != {"format", "id", "created", "ip", "port", "cut", "pages"}:
        raise ValueError("ไฟล์ไม่ใช่งาน WANA Print")
    if job["format"] != "wana-print-v1" or type(job["port"]) is not int or job["port"] != 9100:
        raise ValueError("รูปแบบงานหรือพอร์ตไม่รองรับ")
    if not private_ip(job["ip"]) or job["ip"] not in allowed:
        raise ValueError("IP นี้ไม่ได้รับอนุญาตบน iPad")
    if type(job["cut"]) is not bool:
        raise ValueError("ค่าตัดกระดาษไม่ถูกต้อง")
    try:
        if str(uuid.UUID(job["id"])) != job["id"]:
            raise ValueError()
    except (TypeError, ValueError, AttributeError):
        raise ValueError("เลขงานไม่ถูกต้อง")
    now = time.time() if now is None else now
    if type(job["created"]) is not int or not now - 900 <= job["created"] <= now + 60:
        raise ValueError("ไฟล์งานหมดอายุแล้ว ให้เปิดใบพิมพ์ใหม่")
    pages = job["pages"]
    if not isinstance(pages, list) or not 1 <= len(pages) <= MAX_PAGES:
        raise ValueError("จำนวนใบพิมพ์ไม่ถูกต้อง")
    decoded = []
    for page in pages:
        if not isinstance(page, dict) or set(page) != {"width", "height", "raster"}:
            raise ValueError("รูปแบบใบพิมพ์ไม่ถูกต้อง")
        w,h = page["width"],page["height"]
        if type(w) is not int or type(h) is not int or w not in (512,576) or not 1 <= h <= MAX_HEIGHT:
            raise ValueError("ขนาดใบพิมพ์ไม่รองรับ")
        if not isinstance(page["raster"], str):
            raise ValueError("ข้อมูลภาพไม่ถูกต้อง")
        try:
            data = base64.b64decode(page["raster"], validate=True)
        except (ValueError, binascii.Error):
            raise ValueError("ข้อมูลภาพไม่ถูกต้อง")
        if len(data) != (w//8)*h:
            raise ValueError("ข้อมูลภาพไม่ครบ")
        decoded.append((w,h,data))
    return job,decoded

def parse_batch(raw, allowed, now=None):
    # Validate the entire file, including both allow-listed destinations, before transmitting.
    if not raw or len(raw) > MAX_FILE:
        raise ValueError("ไฟล์งานมีขนาดไม่ถูกต้อง")
    payload = json.loads(raw)
    if not isinstance(payload, dict):
        raise ValueError("ไฟล์ไม่ใช่งาน WANA Print")
    if payload.get("format") == "wana-print-v1":
        job, pages = parse_job(raw, allowed, now)
        return job["id"], [(job, pages)]
    if set(payload) != {"format", "id", "created", "jobs"} or payload["format"] != "wana-print-v2":
        raise ValueError("รูปแบบงานไม่รองรับ")
    jobs = payload["jobs"]
    if not isinstance(jobs, list) or not 1 <= len(jobs) <= 2:
        raise ValueError("จำนวนเครื่องพิมพ์ไม่ถูกต้อง")
    targets, seen, page_count = [], set(), 0
    for target in jobs:
        if not isinstance(target, dict) or set(target) != {"ip","port","cut","pages"}:
            raise ValueError("รูปแบบปลายทางไม่ถูกต้อง")
        wrapped = dict(target, format="wana-print-v1", id=payload["id"], created=payload["created"])
        job, pages = parse_job(json.dumps(wrapped).encode("utf-8"), allowed, now)
        if job["ip"] in seen:
            raise ValueError("เครื่องพิมพ์ซ้ำในงานเดียว")
        seen.add(job["ip"])
        page_count += len(pages)
        if page_count > MAX_PAGES:
            raise ValueError("จำนวนใบพิมพ์รวมเกินขนาดที่รองรับ")
        targets.append((job, pages))
    return payload["id"], targets

def packets(w,h,data,cut):
    """ESC @ + fixed GS v 0 raster strips; file data is never shell commands."""
    yield b"\x1b@"
    stride=w//8
    for start in range(0,h,96):
        count=min(96,h-start)
        yield b"\x1dv0\x00"+struct.pack("<HH",stride,count)+data[start*stride:(start+count)*stride]
    yield b"\x1bd\x04"  # feed 4 lines
    if cut:
        yield b"\x1dV\x00"  # full cut

def reserve(job_id):
    # Mark before transmission; never automatically retry a possibly printed job.
    try:
        history = json.loads(HISTORY.read_text(encoding="utf-8"))
        if not isinstance(history, dict):
            raise ValueError()
    except FileNotFoundError:
        history = {}
    except (OSError, ValueError):
        raise ValueError("อ่านประวัติงานไม่ได้ กรุณาตรวจตัวช่วยก่อนพิมพ์")
    now = int(time.time())
    history = {key: val for key,val in history.items() if type(val) is int and now-86400 <= val <= now+60}
    if job_id in history:
        raise ValueError("งานนี้เคยเริ่มส่งแล้ว ตรวจเครื่องก่อนสร้างงานใหม่")
    history[job_id] = now
    atomic_json(HISTORY, history)

def transmit(job, pages, connect=socket.create_connection):
    with connect((job["ip"],9100), timeout=8) as connection:
        connection.settimeout(20)
        for w,h,data in pages:
            for packet in packets(w,h,data,job["cut"]):
                connection.sendall(packet)
        connection.shutdown(socket.SHUT_WR)

def send(path, consume=False):
    # A lock prevents overlapping shortcuts on the same device.
    lock=ROOT/".wana_print.lock"
    try:
        fd=os.open(lock,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
    except FileExistsError:
        raise ValueError("มีงานพิมพ์กำลังทำงานอยู่ หากแอปปิดระหว่างส่งให้ตรวจเครื่องก่อนล้างล็อก")
    os.close(fd)
    try:
        with path.open("rb") as src:
            raw=src.read(MAX_FILE+1)
        job_id,targets=parse_batch(raw,authorized())
        reserve(job_id)
        failed=[]
        for job,pages in targets:
            try:
                transmit(job,pages)
            except (OSError,TimeoutError) as error:
                failed.append(job["ip"])
                print("เครื่อง",job["ip"],"ส่งไม่สำเร็จหรือส่งได้บางส่วน:",error,flush=True)
                # Attempt the other validated printer, never retry this destination automatically.
                continue
            print("ส่งข้อมูลไปยังเครื่องพิมพ์",job["ip"],"จำนวน",len(pages),"ใบแล้ว",flush=True)
        print("ยังไม่ยืนยันว่ากระดาษออกจริง — กรุณาตรวจที่เครื่อง")
        if failed:
            raise ValueError("ตรวจเครื่องที่ส่งไม่สำเร็จ: "+", ".join(failed)+" ก่อนเลือกพิมพ์ซ้ำเฉพาะเครื่องนั้น")
    finally:
        if consume and path.name=="wana-print-job.txt":
            try:
                path.unlink()
            except FileNotFoundError:
                pass
        lock.unlink(missing_ok=True)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--version",action="version",version="WANA Print Connect "+VERSION)
    commands=parser.add_mutually_exclusive_group(required=True)
    commands.add_argument("--allow",nargs="+",metavar="IP")
    commands.add_argument("--send",type=Path,metavar="FILE")
    parser.add_argument("--consume",action="store_true",help="Delete the dedicated temporary job copy after attempting a send")
    args=parser.parse_args()
    try:
        if args.allow:
            configure(args.allow)
        else:
            send(args.send,args.consume)
    except (OSError,ValueError) as error:
        print("WANA Print Connect:",str(error),file=sys.stderr)
        return 1
    return 0

if __name__=="__main__":
    sys.exit(main())
