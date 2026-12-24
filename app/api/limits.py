"""Rejects oversized requests before anything reads them into memory."""

from starlette.datastructures import Headers
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

MAX_REQUEST_BYTES = 2_000_000


class RequestSizeLimit:
    def __init__(self, app: ASGIApp) -> None:
        self._app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if rejection := _check(scope):
            await rejection(scope, receive, send)
        else:
            await self._app(scope, receive, send)


def _check(scope: Scope) -> JSONResponse | None:
    if scope["type"] != "http":
        return None
    headers = Headers(scope=scope)
    # The server cuts the body off at the declared length, so the header can be trusted.
    if "transfer-encoding" in headers:
        return JSONResponse({"detail": "The request must declare its size."}, status_code=411)
    if int(headers.get("content-length", 0)) > MAX_REQUEST_BYTES:
        limit_mb = MAX_REQUEST_BYTES // 1_000_000
        return JSONResponse(
            {"detail": f"The file is too large. The limit is {limit_mb} MB."}, status_code=413
        )
    return None
