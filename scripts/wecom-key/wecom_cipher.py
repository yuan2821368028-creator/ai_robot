"""WeCom (企业微信) DB codec — wxSQLite3 AES-128-CBC.

Ported from the proven Windows 企微 decryptor (ylytdeng/wechat-decrypt,
wxwork_crypto.py). Scheme:
  - 16-byte raw key (extracted from the WXWork / 企业微信 process memory)
  - per page: AES-128-CBC, key = MD5(raw_key + page_no_LE + b"sAlT"),
    IV = sqlite3mc LCG -> MD5; NO HMAC / no reserve
  - page 1 keeps the SQLite header fragment (bytes 16..23) in plaintext, used
    for key validation; its first 16 bytes are restored to "SQLite format 3\\x00"

This is the WINDOWS 企微 scheme. macOS 企微's db header looks different, so it may
NOT match — test against a real key before relying on it on macOS.
"""
from __future__ import annotations

import hashlib
import struct

from Crypto.Cipher import AES

PAGE_SIZE = 4096
KEY_SIZE = 16
SQLITE_HEADER = b"SQLite format 3\x00"
_SALT = b"sAlT"


def _modmult(a, b, c, m, s):
    q = s // a
    s = b * (s - a * q) - c * q
    return s + m if s < 0 else s


def _iv(page_no: int) -> bytes:
    """sqlite3mcGenerateInitialVector()."""
    z = page_no + 1
    init = bytearray(16)
    for i in range(4):
        z = _modmult(52774, 40692, 3791, 2147483399, z)
        init[i * 4:i * 4 + 4] = struct.pack("<I", z & 0xFFFFFFFF)
    return hashlib.md5(init).digest()


def _page_key(raw_key: bytes, page_no: int) -> bytes:
    return hashlib.md5(raw_key + struct.pack("<I", page_no) + _SALT).digest()


def _has_header_fragment(page: bytes) -> bool:
    if len(page) < 24:
        return False
    h = page[16:24]
    ps = (h[0] << 8) | h[1]
    if ps == 1:
        ps = 65536
    return (512 <= ps <= 65536 and (ps & (ps - 1)) == 0
            and h[5] == 0x40 and h[6] == 0x20 and h[7] == 0x20)


def _decrypt_cbc(raw_key: bytes, page_no: int, data: bytes) -> bytes:
    return AES.new(_page_key(raw_key, page_no), AES.MODE_CBC, _iv(page_no)).decrypt(data)


def decrypt_page(raw_key: bytes, page_data: bytes, page_no: int) -> bytes:
    if len(page_data) != PAGE_SIZE:
        raise ValueError("page must be 4096 bytes")
    data = bytearray(page_data)
    if page_no == 1 and _has_header_fragment(data):
        frag = bytes(data[16:24])
        data[16:24] = data[8:16]
        data[16:] = _decrypt_cbc(raw_key, page_no, bytes(data[16:]))
        if bytes(data[16:24]) != frag:
            raise ValueError("wecom key validation failed")
        data[:16] = SQLITE_HEADER
        return bytes(data)
    return _decrypt_cbc(raw_key, page_no, bytes(data))


def _looks_like_page1(page: bytes) -> bool:
    return (page[:16] == SQLITE_HEADER and len(page) >= 108
            and page[100] in (0x02, 0x05, 0x0A, 0x0D))


def is_valid_key(raw_key: bytes, first_page: bytes) -> bool:
    if len(raw_key) != KEY_SIZE or len(first_page) < PAGE_SIZE:
        return False
    try:
        return _looks_like_page1(decrypt_page(raw_key, first_page[:PAGE_SIZE], 1))
    except (ValueError, KeyError):
        return False


def decrypt(raw_key: bytes, raw: bytes) -> bytes:
    out = bytearray()
    n_pages = (len(raw) + PAGE_SIZE - 1) // PAGE_SIZE
    for i in range(1, n_pages + 1):
        page = raw[(i - 1) * PAGE_SIZE:i * PAGE_SIZE]
        if not page:
            break
        if len(page) < PAGE_SIZE:
            page = page + b"\x00" * (PAGE_SIZE - len(page))
        out += decrypt_page(raw_key, page, i)
    return bytes(out)


def decrypt_file(raw_key: bytes, in_path: str, out_path: str) -> None:
    with open(in_path, "rb") as f:
        raw = f.read()
    with open(out_path, "wb") as f:
        f.write(decrypt(raw_key, raw))
