"""Pure-ASGI guards for uploads and served media.

BodyLimitMiddleware: caps request bodies on upload routes before Starlette spools the multipart body to disk.
Requires Content-Length (browsers send it for FormData), rejects oversize declared bodies with 413 and stops
reading if a client sends more bytes than it declared.

MediaHeadersMiddleware: files served from local /media get `X-Content-Type-Options: nosniff` and
`Content-Security-Policy: sandbox`, so an uploaded file can never run script on the API origin.
"""
import json

MB = 1024 * 1024
DEFAULT_LIMITS: dict[str, int] = {"/v1/media/batch": 60 * MB, "/v1/media": 25 * MB}


class BodyTooLarge(Exception):
    pass


async def _reply(send, status: int, detail: str) -> None:
    body = json.dumps({"detail": detail}).encode()
    await send({"type": "http.response.start", "status": status,
                "headers": [(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())]})
    await send({"type": "http.response.body", "body": body})


class BodyLimitMiddleware:
    def __init__(self, app, limits: dict[str, int] | None = None):
        self.app = app
        # longest prefix first so /v1/media/batch wins over /v1/media
        self.limits = sorted((limits or DEFAULT_LIMITS).items(), key=lambda kv: -len(kv[0]))

    def _limit_for(self, path: str) -> int | None:
        for prefix, limit in self.limits:
            if path == prefix or path.startswith(prefix + "/"):
                return limit
        return None

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope.get("method") not in ("POST", "PUT", "PATCH"):
            return await self.app(scope, receive, send)
        limit = self._limit_for(scope.get("path", ""))
        if limit is None:
            return await self.app(scope, receive, send)
        headers = dict(scope.get("headers") or [])
        raw_len = headers.get(b"content-length")
        if raw_len is None:
            return await _reply(send, 411, "Upload size unknown (Content-Length required)")
        try:
            declared = int(raw_len)
        except ValueError:
            return await _reply(send, 400, "Invalid Content-Length")
        if declared > limit:
            return await _reply(send, 413, f"Upload is larger than {limit // MB} MB in total")
        received = 0

        async def limited_receive():
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > declared or received > limit:
                    raise BodyTooLarge()
            return message

        try:
            await self.app(scope, limited_receive, send)
        except BodyTooLarge:
            await _reply(send, 413, "Upload is larger than declared")


class MediaHeadersMiddleware:
    def __init__(self, app, prefix: str):
        self.app = app
        self.prefix = prefix.rstrip("/") + "/"

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or not scope.get("path", "").startswith(self.prefix):
            return await self.app(scope, receive, send)

        async def send_with_headers(message):
            if message["type"] == "http.response.start":
                message = {**message, "headers": list(message.get("headers", [])) + [
                    (b"x-content-type-options", b"nosniff"), (b"content-security-policy", b"sandbox")]}
            await send(message)

        await self.app(scope, receive, send_with_headers)
