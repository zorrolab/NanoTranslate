"""Pass batches between concurrent HTTP callers and the polling Chrome tab."""

import queue
import threading
import time
from concurrent.futures import Future
from concurrent.futures import TimeoutError as ReplyTimeout

from .protocol import RequestError, translation_result


REPLY_TIMEOUT = 65


class Relay:
    def __init__(self):
        self.jobs = queue.Queue(maxsize=16)
        self.waiters = {}
        self.lock = threading.Lock()
        self.heartbeat = 0
        self.status = {
            "count": 0,
            "last": [],
            "ready": [],
            "mode": "auto",
            "manual": "native",
            "lastRoute": None,
            "lastOK": None,
        }

    def connected(self):
        return self.heartbeat > 0 and time.monotonic() - self.heartbeat < 60

    def snapshot(self, endpoint):
        with self.lock:
            return dict(
                version=2,
                revision="3.1",
                endpoint=endpoint,
                active=len(self.waiters),
                connected=self.connected(),
                **self.status,
            )

    def set_mode(self, data):
        if data.get("mode") not in ("auto", "manual") or data.get("manual") not in (
            "native",
            "nano",
        ):
            raise RequestError(400, "请选择自动路由或手动选择。")
        with self.lock:
            self.heartbeat = time.monotonic()
            self.status.update(mode=data["mode"], manual=data["manual"])

    def set_models(self, data):
        ready = data.get("ready", [])
        if not isinstance(ready, list):
            raise RequestError(400, "Invalid model list")
        with self.lock:
            self.status.update(
                ready=[str(pair)[:30] for pair in ready[:64]],
                detector=data.get("detector") is True,
            )

    def next_job(self, disconnected):
        self.heartbeat = time.monotonic()
        deadline = self.heartbeat + 10
        while time.monotonic() < deadline:
            if disconnected():
                return None
            try:
                job = self.jobs.get(timeout=0.4)
            except queue.Empty:
                continue
            with self.lock:
                waiter = self.waiters.get(job["id"])
                if waiter and not waiter.done():
                    return job
        return {}

    def requeue(self, job):
        """A page reload cancelled the poll after a job was taken."""
        with self.lock:
            waiter = self.waiters.get(job.get("id"))
            if waiter and not waiter.done():
                try:
                    self.jobs.put_nowait(job)
                except queue.Full:
                    waiter.set_result({"error": "队列已满，请重试。"})

    def reply(self, data):
        with self.lock:
            self.heartbeat = time.monotonic()
            waiter = self.waiters.get(str(data.get("id")))
            if waiter is None or waiter.done():
                return {"ok": False, "expired": True}
            waiter.set_result(data)
            return {"ok": True}

    def translate(self, job):
        if not self.connected():
            raise RequestError(503, "请打开本机翻译页并等待就绪。")
        waiter = Future()
        with self.lock:
            self.waiters[job["id"]] = waiter
        try:
            self.jobs.put_nowait(job)
            reply = self.wait_for_reply(job, waiter)
            try:
                result = translation_result(job, reply)
            except RequestError:
                self.record(job, reply, False)
                raise
            self.record(job, reply, True)
            return result
        except queue.Full:
            raise RequestError(429, "队列已满，请降低并发数。") from None
        finally:
            with self.lock:
                self.waiters.pop(job["id"], None)

    def wait_for_reply(self, job, waiter):
        try:
            return waiter.result(timeout=REPLY_TIMEOUT)
        except ReplyTimeout:
            # A reply arriving at the deadline must either be used or be rejected as late.
            with self.lock:
                if not waiter.cancel():
                    return waiter.result()
            self.record(job, {"route": job["engine"]}, False)
            raise RequestError(
                504, "本机翻译超时，请确认 Chrome 翻译页仍在运行。"
            ) from None

    def record(self, job, reply, success):
        with self.lock:
            self.status.update(
                lastRoute=reply.get("route"),
                lastSource=job["routeSource"],
                lastOK=success,
                last=reply.get("engines", []) if success else [],
            )
            if success:
                self.status["count"] += len(job["items"])
