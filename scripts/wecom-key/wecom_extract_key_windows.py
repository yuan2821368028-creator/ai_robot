#!/usr/bin/env python3
"""Extract the 16-byte 企业微信 (WeCom) wxSQLite3 key from WXWork.exe memory — Windows.

No SIP / no re-signing needed (unlike macOS): Windows ReadProcessMemory just works.

Run in an **Administrator** cmd, from the project dir, with 企业微信 logged in:

    cd C:\\wxbot-windows\\project
    python scripts\\wecom_extract_key_windows.py            # auto-find db
    python scripts\\wecom_extract_key_windows.py <Info.db>   # or point at the db

On success prints  KEY=<32 hex>  -> put in config.yaml as the wecom account's key_hex.
"""
from __future__ import annotations

import glob
import os
import sys


from Crypto.Cipher import AES

import wecom_cipher as wc
import winmem

_IV1 = wc._iv(1)


def fast_ok(cand: bytes, page1: bytes) -> bool:
    """1-AES-block check: does cand decrypt page1's header fragment?"""
    dec = AES.new(wc._page_key(cand, 1), AES.MODE_CBC, _IV1).decrypt(page1[8:16] + page1[24:32])
    return dec[:8] == page1[16:24]


def find_page1(arg: str | None) -> tuple[bytes, str]:
    if arg:
        with open(arg, "rb") as f:
            return f.read(4096), arg
    home = os.path.expanduser("~")
    roots = [
        os.path.join(home, "Documents", "WXWork"),
        os.path.join(home, "Documents", "WeWork"),
        "C:\\WXWork",
    ]
    for root in roots:
        for p in sorted(glob.glob(os.path.join(root, "**", "*.db"), recursive=True),
                        key=lambda x: os.path.getsize(x) if os.path.exists(x) else 0,
                        reverse=True):
            try:
                with open(p, "rb") as f:
                    page1 = f.read(4096)
            except OSError:
                continue
            if len(page1) >= 4096 and wc._has_header_fragment(page1):
                return page1, p
    sys.exit("未找到企微加密库。请把 Info.db 路径作为参数传入: "
             "python scripts\\wecom_extract_key_windows.py <path-to-db>")


if __name__ == "__main__":
    arg = sys.argv[1] if len(sys.argv) > 1 else None
    page1, dbpath = find_page1(arg)
    print(f"db = {dbpath}")
    print("scanning WXWork.exe memory (may take a few minutes)...")
    key = winmem.find_key("WXWork.exe", 16, page1, fast_ok, step=8)
    if key and wc.is_valid_key(key, page1):
        print(f"\nKEY={key.hex()}")
        print("-> put this in config.yaml under the wecom account as: key_hex")
    elif key:
        print(f"\nfound candidate {key.hex()} but full validation failed - try step=4")
    else:
        print("\nkey not found. Make sure 企业微信 is running & logged in; "
              "try running as Administrator.")
