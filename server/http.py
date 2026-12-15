"""Serve a private worker page and the plugin's loopback API."""

import json
import secrets
import select
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from .protocol import RequestError, make_job
from .relay import Relay

EXTENSION = "chrome-extension://bpoadfkcbjbfhfodiogcnhhhpibjhbnh"
CONTENT_POLICY = (
    "default-src 'none'; connect-src 'self'; style-src 'self'; img-src 'self'; "
    "script-src 'self'; base-uri 'none'; frame-ancestors 'none'"
)
ASSETS = {
    "src": (".js", "text/javascript"),
    "styles": (".css", "text/css"),
    "assets": (".svg", "image/svg+xml"),
}


class LocalServer(ThreadingHTTPServer):
    def __init__(self, port, key, web_root):
        self.relay = Relay()
        self.api = f"/translate/{key}"
        self.endpoints = {
            self.api: "page",
            self.api + "/auto": "auto",
            self.api + "/nano": "nano",
            self.api + "/native": "native",
            self.api + "/translator": "native",
        }
        # A new secret on every start keeps old tabs from polling this instance.
        self.home = f"/worker/{secrets.token_hex(24)}/"
        self.index = web_root / "index.html"
        self.assets = {}
        # Requests only look up known assets. Never join a URL to a filesystem path.
        for directory, (suffix, mime) in ASSETS.items():
            for path in (web_root / directory).rglob("*" + suffix):
                relative = path.relative_to(web_root)
                if any(part.startswith(".") for part in relative.parts):
                    continue
                if path.is_file() and path.resolve() == path:
                    self.assets[self.home + relative.as_posix()] = (path, mime)
        super().__init__(("127.0.0.1", port), LocalHandler)
        self.host = f"127.0.0.1:{self.server_port}"
        self.origin = f"http://{self.host}"


class LocalHandler(BaseHTTPRequestHandler):
    server: LocalServer

    def handle(self):
        try:
            super().handle()
        except (ConnectionError, TimeoutError):
            # The browser may close a tab while a response is in flight.
            pass

    def log_message(self, *args):
        # HTTP paths contain local credentials.
        pass

    def allowed(self):
        return self.headers.get("Host") == self.server.host and self.headers.get(
            "Origin", ""
        ) in ("", self.server.origin, EXTENSION)

    def respond(self, code, value, mime="application/json"):
        if mime == "application/json":
            value = json.dumps(value, ensure_ascii=False)
        data = value.encode("utf-8")
        self.send_response(code)
        if self.headers.get("Origin") == EXTENSION:
            self.send_header("Access-Control-Allow-Origin", EXTENSION)
            self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
            self.send_header(
                "Access-Control-Allow-Headers", "Content-Type, Accept, Authorization"
            )
            self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", CONTENT_POLICY)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def fail(self, code, message):
        self.respond(code, {"error": message})

    def do_OPTIONS(self):
        if not self.allowed() or self.path not in self.server.endpoints:
            return self.fail(403, "Forbidden")
        self.respond(204, "", "text/plain")

    def do_GET(self):
        if not self.allowed():
            return self.fail(403, "Forbidden")
        server = self.server
        if self.path == server.home:
            html = server.index.read_text(encoding="utf-8")
            return self.respond(
                200, html.replace("API_URL", server.origin + server.api), "text/html"
            )
        if self.path in server.assets:
            path, mime = server.assets[self.path]
            return self.respond(200, path.read_text(encoding="utf-8"), mime)
        if self.path == server.home + "next":
            return self.poll()
        if self.path.endswith("/status"):
            endpoint = server.endpoints.get(self.path.removesuffix("/status"))
            if endpoint:
                return self.respond(200, server.relay.snapshot(endpoint))
        self.fail(404, "Not found")

    def poll(self):
        def disconnected():
            return bool(select.select([self.connection], [], [], 0)[0])

        relay = self.server.relay
        job = relay.next_job(disconnected)
        if job is None:
            return
        if disconnected():
            return relay.requeue(job)
        try:
            self.respond(200, job)
        except (ConnectionError, TimeoutError):
            relay.requeue(job)

    def read_json(self):
        try:
            count = int(self.headers.get("Content-Length", "0"))
            if not 0 < count <= 256 * 1024:
                raise ValueError
            self.connection.settimeout(6)
            data = json.loads(self.rfile.read(count))
            if not isinstance(data, dict):
                raise ValueError
            return data
        except (ValueError, TimeoutError, RecursionError):
            raise RequestError(400, "Invalid JSON") from None

    def do_POST(self):
        if not self.allowed():
            return self.fail(403, "Forbidden")
        try:
            result = self.dispatch()
        except RequestError as exc:
            return self.fail(exc.status, str(exc))
        self.respond(200, result)

    def dispatch(self):
        relay = self.server.relay
        endpoint = self.server.endpoints.get(self.path)
        if endpoint:
            return relay.translate(make_job(self.read_json(), endpoint))

        if self.path.startswith(self.server.home):
            if self.headers.get("Origin") == EXTENSION:
                raise RequestError(403, "Forbidden")
            action = self.path.removeprefix(self.server.home)
            if action == "mode":
                relay.set_mode(self.read_json())
                return {"ok": True}
            if action == "state":
                relay.set_models(self.read_json())
                return {"ok": True}
            if action == "reply":
                return relay.reply(self.read_json())
            if action == "preview":
                return relay.translate(make_job(self.read_json(), "preview"))
        raise RequestError(404, "Not found")
