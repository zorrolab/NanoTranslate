"""Test the loopback API with a random port, temporary key and simulated Chrome tab."""

import json
import re
import subprocess
import sys
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection
from pathlib import Path
from unittest.mock import patch

from server.app import ROOT, load_key
from server.http import EXTENSION, LocalServer
from server.protocol import RequestError, make_job
from server.relay import Relay

PAYLOAD = {"source_lang": "en", "target_lang": "zh-CN", "text_list": ["Hi"]}


class RelayTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        temp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        key_path = Path(temp.name) / ".nano-local-key"
        key = load_key(key_path)
        cls.server = LocalServer(0, key, ROOT / "web")
        cls.home = cls.server.home
        cls.api = cls.server.api
        thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        thread.start()
        cls.addClassCleanup(cls.server.server_close)
        cls.addClassCleanup(thread.join, timeout=5)
        cls.addClassCleanup(cls.server.shutdown)

    def request(self, path, data=None, origin=None, expected_mime=None):
        conn = HTTPConnection(self.server.host, timeout=5)
        try:
            body = None if data is None else json.dumps(data)
            headers = {
                "Origin": origin or self.server.origin,
                "Content-Type": "application/json",
            }
            conn.request("GET" if body is None else "POST", path, body, headers)
            response = conn.getresponse()
            if expected_mime:
                self.assertEqual(response.headers.get_content_type(), expected_mime)
            return response.status, response.read().decode()
        finally:
            conn.close()

    def test_launcher_from_another_directory(self):
        with tempfile.TemporaryDirectory() as folder:
            command = [sys.executable, ROOT / "NanoTranslate.command", "--help"]
            help_text = subprocess.check_output(command, cwd=folder, text=True)
            self.assertIn("--no-open", help_text)

    def test_preview_metadata(self):
        self.request(self.home + "mode", {"mode": "auto", "manual": "native"})
        with ThreadPoolExecutor(max_workers=1) as pool:
            result = pool.submit(self.request, self.home + "preview", PAYLOAD)
            job = json.loads(self.request(self.home + "next")[1])
            self.assertEqual(job["routeSource"], "preview")
            preview = {
                "translations": [{"text": "你好", "detected_source_lang": "en"}],
                "engines": ["native"],
                "elapsed": 15,
                "fallback": False,
            }
            self.request(self.home + "reply", {"id": job["id"], **preview})
            status, body = result.result()
            self.assertEqual(status, 200)
            self.assertEqual(json.loads(body), preview)

    def test_late_reply_is_rejected(self):
        relay = Relay()
        relay.set_mode({"mode": "auto", "manual": "native"})
        job = make_job(PAYLOAD, "page")
        with (
            patch("server.relay.REPLY_TIMEOUT", 0),
            self.assertRaises(RequestError) as exc,
        ):
            relay.translate(job)
        self.assertEqual(exc.exception.status, 504)
        self.assertEqual(relay.snapshot("page")["active"], 0)
        self.assertEqual(relay.reply({"id": job["id"]}), {"ok": False, "expired": True})

    def test_plugin_key_survives_restart(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / ".nano-local-key"
            first = load_key(path)
            self.assertRegex(first, r"^[0-9a-f]{48}$")
            self.assertEqual(first, load_key(path))
            self.assertEqual(path.stat().st_mode & 0o077, 0)

    def test_worker_resources(self):
        status, html = self.request(self.home)
        self.assertEqual(status, 200)
        self.assertIn(self.server.origin + self.api, html)
        self.assertNotIn("API_URL", html)
        assets = set(re.findall(r'(?:src|href)="([^"]+)"', html))
        self.assertTrue({"src/main.js", "assets/mark.svg", "styles/base.css"} <= assets)
        # ES modules must be served with the right MIME type at each nesting level.
        assets.update(
            p.relative_to(ROOT / "web").as_posix()
            for p in (ROOT / "web/src").rglob("*.js")
        )
        for name in assets:
            with self.subTest(asset=name):
                mime = {
                    ".css": "text/css",
                    ".js": "text/javascript",
                    ".svg": "image/svg+xml",
                }[Path(name).suffix]
                code, body = self.request(self.home + name, expected_mime=mime)
                self.assertEqual(code, 200)
                self.assertTrue(body)

    def test_invalid_batches(self):
        for invalid in [
            {"source_lang": None},
            {"target_lang": "auto"},
            {"engine": "other"},
            {"text_list": ["x"] * 17},
            {"text_list": ["x" * 3001]},
            {"text_list": ["y" * 2700] * 3},
        ]:
            with self.subTest(field=next(iter(invalid))):
                self.assertEqual(self.request(self.api, {**PAYLOAD, **invalid})[0], 400)

    def test_access(self):
        for name in (
            ".nano-local-key",
            "../.nano-local-key",
            "NanoTranslate.command",
            "server/",
            "src/../../server/app.py",
            "src/../src/main.js",
            "unknown.js",
        ):
            with self.subTest(path=name):
                self.assertEqual(self.request(self.home + name)[0], 404)
        self.assertEqual(self.request("/translate/wrong", PAYLOAD)[0], 404)
        self.assertEqual(
            self.request(self.api, PAYLOAD, "https://example.invalid")[0], 403
        )
        self.assertEqual(self.request(self.home + "reply", {}, EXTENSION)[0], 403)
        self.assertEqual(
            self.request(self.api, dict(PAYLOAD, text_list=[]), EXTENSION)[0], 400
        )

    def test_translation(self):
        mode = {"mode": "manual", "manual": "nano"}
        self.assertEqual(self.request(self.home + "mode", mode)[0], 200)
        rows = [{"text": "你好", "detected_source_lang": "en"}]
        with ThreadPoolExecutor(max_workers=1) as pool:
            for suffix, requested, engine, source in [
                ("", "auto", "auto", "page"),
                ("", "nano", "nano", "request"),
                ("/native", "nano", "native", "endpoint"),
                ("/auto", "nano", "auto", "endpoint"),
                ("/nano", "native", "nano", "endpoint"),
                ("/translator", "nano", "native", "endpoint"),
            ]:
                with self.subTest(endpoint=suffix, requested=requested):
                    body = dict(PAYLOAD, engine=requested)
                    result = pool.submit(
                        self.request, self.api + suffix, body, EXTENSION
                    )
                    code, raw = self.request(self.home + "next")
                    self.assertEqual(code, 200)
                    job = json.loads(raw)
                    self.assertEqual(
                        (job["engine"], job["routeSource"]), (engine, source)
                    )
                    self.assertEqual(job["items"], PAYLOAD["text_list"])
                    reply = {"id": job["id"], "translations": rows, "route": engine}
                    self.assertEqual(self.request(self.home + "reply", reply)[0], 200)
                    code, raw = result.result()
                    self.assertEqual(code, 200)
                    self.assertEqual(json.loads(raw), {"translations": rows})
                    self.assertEqual(
                        json.loads(self.request(self.home + "reply", reply)[1]),
                        {"ok": False, "expired": True},
                    )


if __name__ == "__main__":
    unittest.main()
