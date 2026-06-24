"""Windows process-memory key scanner (Windows only).

Enumerate the target process's committed read/write regions and slide a key-sized
window over them; a candidate is accepted when validate(candidate, first_page) is
True. Scans ALL processes matching the name (WeChat/WXWork often run several).

Only imported on win32 (see KeyWatcher._scan_memory).
"""
from __future__ import annotations

import ctypes
from collections.abc import Callable
from ctypes import wintypes

Validate = Callable[[bytes, bytes], bool]

PROCESS_QUERY_INFORMATION = 0x0400
PROCESS_VM_READ = 0x0010
MEM_COMMIT = 0x1000
PAGE_READWRITE = 0x04
PAGE_WRITECOPY = 0x08
TH32CS_SNAPPROCESS = 0x00000002
_READABLE = (PAGE_READWRITE, PAGE_WRITECOPY)


class _MEMORY_BASIC_INFORMATION(ctypes.Structure):
    _fields_ = [
        ("BaseAddress", ctypes.c_void_p),
        ("AllocationBase", ctypes.c_void_p),
        ("AllocationProtect", wintypes.DWORD),
        ("RegionSize", ctypes.c_size_t),
        ("State", wintypes.DWORD),
        ("Protect", wintypes.DWORD),
        ("Type", wintypes.DWORD),
    ]


class _PROCESSENTRY32(ctypes.Structure):
    _fields_ = [
        ("dwSize", wintypes.DWORD),
        ("cntUsage", wintypes.DWORD),
        ("th32ProcessID", wintypes.DWORD),
        ("th32DefaultHeapID", ctypes.POINTER(ctypes.c_ulong)),
        ("th32ModuleID", wintypes.DWORD),
        ("cntThreads", wintypes.DWORD),
        ("th32ParentProcessID", wintypes.DWORD),
        ("pcPriClassBase", ctypes.c_long),
        ("dwFlags", wintypes.DWORD),
        ("szExeFile", ctypes.c_char * 260),
    ]


def _pids_of(process_name: str) -> list[int]:
    k32 = ctypes.windll.kernel32
    snap = k32.CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0)
    entry = _PROCESSENTRY32()
    entry.dwSize = ctypes.sizeof(_PROCESSENTRY32)
    target = process_name.encode("ascii").lower()
    pids: list[int] = []
    if k32.Process32First(snap, ctypes.byref(entry)):
        while True:
            if entry.szExeFile.lower() == target:
                pids.append(entry.th32ProcessID)
            if not k32.Process32Next(snap, ctypes.byref(entry)):
                break
    k32.CloseHandle(snap)
    return pids


def _scan_pid(pid: int, key_len: int, first_page: bytes,
              validate: Validate, step: int) -> bytes | None:
    k32 = ctypes.windll.kernel32
    handle = k32.OpenProcess(PROCESS_QUERY_INFORMATION | PROCESS_VM_READ, False, pid)
    if not handle:
        return None
    try:
        mbi = _MEMORY_BASIC_INFORMATION()
        addr = 0
        max_addr = 0x7FFFFFFF0000
        while addr < max_addr:
            if not k32.VirtualQueryEx(handle, ctypes.c_void_p(addr),
                                      ctypes.byref(mbi), ctypes.sizeof(mbi)):
                break
            region = mbi.RegionSize
            if mbi.State == MEM_COMMIT and mbi.Protect in _READABLE:
                buf = ctypes.create_string_buffer(region)
                read = ctypes.c_size_t(0)
                if k32.ReadProcessMemory(handle, ctypes.c_void_p(mbi.BaseAddress),
                                         buf, region, ctypes.byref(read)):
                    data = buf.raw[: read.value]
                    for off in range(0, len(data) - key_len, step):
                        cand = data[off:off + key_len]
                        if cand.count(0) > key_len // 2:        # skip mostly-zero
                            continue
                        if validate(cand, first_page):
                            return cand
            addr += region or 0x1000
        return None
    finally:
        k32.CloseHandle(handle)


def find_key(process_name: str, key_len: int, first_page: bytes,
             validate: Validate, step: int = 4) -> bytes | None:
    pids = _pids_of(process_name)
    if not pids:
        print(f"  no process named {process_name}")
        return None
    for pid in pids:
        print(f"  scanning {process_name} pid {pid} ...", flush=True)
        key = _scan_pid(pid, key_len, first_page, validate, step)
        if key:
            return key
    return None
