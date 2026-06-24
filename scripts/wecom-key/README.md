# 企微解密 Key 提取工具

企业微信本地库用 wxSQLite3(AES-128-CBC)加密。解密 key 是 **16 字节**,**驻留在企微客户端进程内存里**,且**每次企微(重)启动都会变** —— 企微重启后需重新提取。

> 仅用于读取**你自己机器上、你自己登录的**企微数据。

## 原理
扫描企微客户端进程内存,逐 16 字节候选去尝试解开本地库 page 1 的头部片段(1 个 AES block 的快速校验),命中即为 key。

## 依赖
```bash
pip install -r requirements.txt   # pycryptodome
```

## 用法

### Windows(推荐:稳定,无需关 SIP)
ReadProcessMemory 直接可用。**管理员 cmd**,企业微信已登录:
```cmd
python wecom_extract_key_windows.py              :: 自动找加密库
python wecom_extract_key_windows.py <Info.db>    :: 或指定库路径
```
成功输出 `KEY=<32位hex>`。

> macOS 用户常用 Parallels 跑一个 Windows + 企微来提取(企微数据可经 `C:\Mac\Home` 共享进 VM)。

### macOS 本机(较折腾)
```bash
sudo python3 wecom_extract_key.py
```
扫描"企业微信"进程内存。**坑**:macOS 加固运行时(hardened runtime)会让 `task_for_pid` 即便 root 也失败,除非 **关闭 SIP**,或用 `get-task-allow` **重签企业微信.app**(侵入性,可能影响正常使用)。所以实践中多在 Windows 侧提取。

## 拿到 key 之后
1. **填进 Web 控制台** → 设置 → 企微解密 → "解密 Key(hex)";同页填"数据目录"(指向该企微安装的 `.../Data`,含 message.db / user.db)。
2. **或文件方式**:把 hex 写进一个文件,设环境变量 `WECOM_KEY_FILE` 指向它 —— bot 每轮轮询会重读,便于轮换 / 定时刷新。

## 注意
- key 必须对应"数据目录"所指的那个企微安装(Mac 本机企微 与 Windows 企微 各有各的 key)。
- 企微重启 → 旧 key 失效 → 重新提取(可写定时任务跑提取脚本并更新 `WECOM_KEY_FILE`)。

## 文件
| 文件 | 作用 |
|---|---|
| `wecom_extract_key_windows.py` | Windows ReadProcessMemory 提取(入口) |
| `wecom_extract_key.py` | macOS Mach-VM 提取(入口,需 SIP/重签) |
| `wecom_cipher.py` | wxSQLite3 AES-128 codec(page key / IV / 校验) |
| `winmem.py` | Windows 进程内存扫描 |
