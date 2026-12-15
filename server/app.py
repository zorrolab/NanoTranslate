"""Start the loopback server and open the translation page."""

import argparse
import os
import re
import secrets
import subprocess
from pathlib import Path

from .http import LocalServer

ROOT = Path(__file__).resolve().parents[1]


def load_key(path):
    # Keep the plugin URL stable across restarts and upgrades.
    if not path.exists():
        flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL
        with os.fdopen(os.open(path, flags, 0o600), "w") as file:
            file.write(secrets.token_hex(24))
    key = path.read_text(encoding="utf-8").strip()
    if not re.fullmatch("[a-f0-9]{48}", key):
        raise SystemExit("本地密钥文件格式不正确。")
    return key


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--no-open",
        action="store_true",
        help="Print the page URL without opening Chrome",
    )
    parser.add_argument(
        "--test-port", action="store_true", help="Listen on port 18474 instead of 18473"
    )
    args = parser.parse_args()

    port = 18474 if args.test_port else 18473
    key = load_key(ROOT / ".nano-local-key")
    try:
        server = LocalServer(port, key, ROOT / "web")
    except OSError:
        raise SystemExit(
            f"无法使用本机端口 {port}。请检查是否已经启动本程序。"
        ) from None

    with server:
        url = server.origin + server.home
        print("本机翻译 v3.1 · Chrome Translator + Gemini Nano", flush=True)
        print("请保持此窗口和 Chrome 翻译页打开。按 Control+C 退出。", flush=True)
        print("Chrome 翻译页", url, flush=True)
        if not args.no_open:
            subprocess.run(["/usr/bin/open", "-a", "Google Chrome", url], check=False)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
