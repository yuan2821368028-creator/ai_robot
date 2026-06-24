#!/usr/bin/env python3
"""Extract the 16-byte 企业微信 (WeCom) wxSQLite3 key from the running app's memory.

macOS. RUN WITH sudo:

    sudo python3 scripts/wecom_extract_key.py

It locates the logged-in account's Info.db, finds the 企业微信 process, scans its
memory for a 16-byte key that decrypts Info.db's page 1 (fast 1-AES-block check),
and prints  KEY=<32 hex>  to paste into config.yaml as key_hex.

Prerequisite (macOS hardened runtime): task_for_pid on a hardened app fails even
as root unless SIP is disabled OR the app is re-signed with get-task-allow. If you
see "task_for_pid failed", follow the RE-SIGN note printed at the end.
"""
from __future__ import annotations

import ctypes
import ctypes.util
import glob
import hashlib
import os
import struct
import subprocess
import sys

from Crypto.Cipher import AES

KERN_SUCCESS = 0
VM_REGION_BASIC_INFO_64 = 9
VM_PROT_READ = 0x01


def _modmult(a, b, c, m, s):
    q = s // a
    s = b * (s - a * q) - c * q
    return s + m if s < 0 else s


def _iv1() -> bytes:
    z = 2  # page_no(1) + 1
    init = bytearray(16)
    for i in range(4):
        z = _modmult(52774, 40692, 3791, 2147483399, z)
        init[i * 4:i * 4 + 4] = struct.pack("<I", z & 0xFFFFFFFF)
    return hashlib.md5(init).digest()


_IV1 = _iv1()


def fast_ok(key: bytes, page1: bytes, frag: bytes) -> bool:
    """1-AES-block check: does `key` decrypt page1's header fragment?"""
    pk = hashlib.md5(key + struct.pack("<I", 1) + b"sAlT").digest()
    block0 = page1[8:16] + page1[24:32]      # what page-1 decrypt feeds as its first block
    dec = AES.new(pk, AES.MODE_CBC, _IV1).decrypt(block0)
    return dec[:8] == frag


def find_page1() -> tuple[bytes, str]:
    pat = os.path.expanduser(
        "~/Library/Containers/com.tencent.WeWorkMac/Data/Documents/Profiles/*/Messages1/Info.db"
    )
    for p in sorted(glob.glob(pat), key=os.path.getsize, reverse=True):
        with open(p, "rb") as f:
            return f.read(4096), p
    sys.exit("Info.db not found — is 企业微信 logged in?")


def find_pid() -> int:
    out = subprocess.run(
        ["pgrep", "-f", "企业微信.app/Contents/MacOS/企业微信"],
        capture_output=True, text=True,
    ).stdout.split()
    if not out:
        sys.exit("企业微信 main process not running")
    return int(out[0])


def scan(pid: int, page1: bytes) -> bytes | None:
    frag = page1[16:24]
    libc = ctypes.CDLL(ctypes.util.find_library("c"), use_errno=True)
    libc.task_for_pid.argtypes = [ctypes.c_uint, ctypes.c_int, ctypes.POINTER(ctypes.c_uint)]
    libc.mach_vm_region.argtypes = [
        ctypes.c_uint, ctypes.POINTER(ctypes.c_ulonglong), ctypes.POINTER(ctypes.c_ulonglong),
        ctypes.c_int, ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_uint),
        ctypes.POINTER(ctypes.c_uint),
    ]
    libc.mach_vm_read_overwrite.argtypes = [
        ctypes.c_uint, ctypes.c_ulonglong, ctypes.c_ulonglong, ctypes.c_void_p,
        ctypes.POINTER(ctypes.c_ulonglong),
    ]
    mts = ctypes.c_uint.in_dll(libc, "mach_task_self_").value

    task = ctypes.c_uint(0)
    kr = libc.task_for_pid(mts, pid, ctypes.byref(task))
    if kr != KERN_SUCCESS:
        print(f"\n[!] task_for_pid failed (kr={kr}).")
        print("    macOS blocked memory access. Do ONE of these, then rerun with sudo:")
        print("    A) Re-sign 企业微信 to allow debugging (less drastic):")
        print('       sudo codesign --force --deep --sign - \\')
        print('         --entitlements <(printf \'%s\' \'<?xml version="1.0"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>com.apple.security.get-task-allow</key><true/></dict></plist>\') \\')
        print('         /Applications/企业微信.app')
        print("       then quit & reopen 企业微信, log in, rerun this script with sudo.")
        print("    B) Disable SIP (drastic): boot Recovery -> Terminal -> csrutil disable")
        sys.exit(1)

    addr = ctypes.c_ulonglong(0)
    size = ctypes.c_ulonglong(0)
    info = (ctypes.c_int * 10)()
    cnt = ctypes.c_uint(10)
    obj = ctypes.c_uint(0)
    scanned = 0
    while True:
        kr = libc.mach_vm_region(task, ctypes.byref(addr), ctypes.byref(size),
                                 VM_REGION_BASIC_INFO_64, info, ctypes.byref(cnt),
                                 ctypes.byref(obj))
        if kr != KERN_SUCCESS:
            break
        rs = size.value
        prot = info[2]
        if (prot & VM_PROT_READ) and 0 < rs <= 512 * 1024 * 1024:
            buf = ctypes.create_string_buffer(rs)
            got = ctypes.c_ulonglong(0)
            if libc.mach_vm_read_overwrite(task, addr.value, rs,
                                           ctypes.cast(buf, ctypes.c_void_p),
                                           ctypes.byref(got)) == KERN_SUCCESS:
                data = buf.raw[:got.value]
                scanned += len(data)
                for off in range(0, len(data) - 16, 8):
                    cand = data[off:off + 16]
                    if cand.count(0) > 10:
                        continue
                    if fast_ok(cand, page1, frag):
                        return cand
        addr.value += rs or 0x1000
    print(f"    scanned ~{scanned // (1024*1024)} MB, no key found")
    return None


if __name__ == "__main__":
    page1, dbpath = find_page1()
    pid = find_pid()
    print(f"企业微信 pid={pid}")
    print(f"db={dbpath}")
    key = scan(pid, page1)
    if key:
        # confirm with the full codec
        sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        from wxbot.decrypt import wecom_cipher
        ok = wecom_cipher.is_valid_key(key, page1)
        print(f"\nKEY={key.hex()}   (full-validate: {ok})")
        print("-> put this in config.yaml under the wecom account as: key_hex")
    else:
        print("key not found")
