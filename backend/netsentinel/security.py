import hmac

from fastapi import Request
from fastapi.responses import JSONResponse

from .config import Settings

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
HEADERS = {
    "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Resource-Policy": "same-origin",
}
MAX_BODY_BYTES = 64 * 1024


def allowed_hosts(settings: Settings) -> set[str]:
    return {f"127.0.0.1:{settings.port}", f"localhost:{settings.port}"}


def allowed_origins(settings: Settings) -> set[str]:
    origins = {f"http://{host}" for host in allowed_hosts(settings)}
    return origins | {"http://127.0.0.1:5173", "http://localhost:5173"}


def reject(status: int, message: str) -> JSONResponse:
    return JSONResponse({"detail": message}, status_code=status, headers=HEADERS)


def install(app, settings: Settings) -> None:
    token = settings.ensure_token()
    hosts = allowed_hosts(settings)
    origins = allowed_origins(settings)

    @app.middleware("http")
    async def guard(request: Request, call_next):
        if request.headers.get("host") not in hosts:
            return reject(400, "Unrecognised host header.")
        if request.url.path.startswith("/api/"):
            supplied = request.headers.get("x-netsentinel-token", "")
            if not hmac.compare_digest(supplied.encode(), token.encode()):
                return reject(401, "Missing or wrong session token. Open the link printed when NetSentinel starts.")
            if request.method not in SAFE_METHODS:
                origin = request.headers.get("origin")
                if origin is not None and origin not in origins:
                    return reject(403, "Request came from another origin.")
                length = request.headers.get("content-length", "0")
                if "transfer-encoding" in request.headers or not length.isdigit() or int(length) > MAX_BODY_BYTES:
                    return reject(413, "Request body is too large.")
        response = await call_next(request)
        for name, value in HEADERS.items():
            response.headers[name] = value
        return response
