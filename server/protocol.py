"""Validate plugin requests and shape responses for the plugin and editor."""

import re
import secrets
import time

LANGUAGE = re.compile(r"[a-zA-Z]{2,8}(?:[-_][a-zA-Z0-9]{1,8}){0,3}")
ENGINES = ("auto", "nano", "native", "translator")


class RequestError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def make_job(data, endpoint):
    source = data.get("source_lang", "auto")
    target = data.get("target_lang")
    items = data.get("text_list")

    # Fixed URLs override the body. Only the base URL can follow the page.
    engine = data.get("engine", "auto")
    if endpoint == "preview":
        route_source = "preview"
    elif endpoint == "page":
        route_source = "page" if engine == "auto" else "request"
    else:
        route_source = "endpoint"
        engine = endpoint

    if (
        not isinstance(source, str)
        or not LANGUAGE.fullmatch(source or "auto")
        or not isinstance(target, str)
        or not LANGUAGE.fullmatch(target)
        or target.lower() == "auto"
        or engine not in ENGINES
    ):
        raise RequestError(400, "请检查语言代码和翻译模型。")

    if (
        not isinstance(items, list)
        or not 1 <= len(items) <= 16
        or not all(isinstance(item, str) and len(item) <= 3000 for item in items)
        or sum(map(len, items)) > 8000
    ):
        raise RequestError(
            400, "请按段提交，每批最多 16 段，每段最多 3000 字符，每批最多 8000 字符。"
        )

    return {
        "id": secrets.token_hex(12),
        "source": source or "auto",
        "target": target,
        "items": items,
        "engine": engine,
        "routeSource": route_source,
        # Leave time for the tab to send its reply before the server times out.
        "expires": int(time.time() * 1000) + 63000,
    }


def translation_result(job, reply):
    if reply.get("error"):
        status = 422 if reply.get("code") == "unsupported" else 503
        raise RequestError(status, str(reply["error"])[:220])

    rows = reply.get("translations")
    if (
        not isinstance(rows, list)
        or len(rows) != len(job["items"])
        or not all(
            isinstance(row, dict)
            and isinstance(row.get("text"), str)
            and isinstance(row.get("detected_source_lang"), str)
            for row in rows
        )
    ):
        raise RequestError(502, "本机翻译失败，请查看 Chrome 翻译页。")

    result = {"translations": rows}
    if job["routeSource"] == "preview":
        result.update(
            engines=reply.get("engines", []),
            elapsed=reply.get("elapsed"),
            fallback=reply.get("fallback", False),
        )
    return result
