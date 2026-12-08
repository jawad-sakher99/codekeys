# CodeKeys API: FastAPI app, middleware and routers (deployed on Render, behind Vercel).
import hmac
import logging

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.routers import about, admin, auth, feedback, leaderboard, lessons, progress, typing_test

# in production (behind Vercel) the interactive docs and the schema are not published
_public_docs = not get_settings().origin_secret
app = FastAPI(
    title="CodeKeys API",
    docs_url="/docs" if _public_docs else None,
    redoc_url="/redoc" if _public_docs else None,
    openapi_url="/openapi.json" if _public_docs else None,
)

# No CORS middleware on purpose: the browser reaches the API through the frontend's own origin
# (/api, proxied by Vite locally and by Vercel in production), so cross-origin requests are never allowed.

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
CSRF_HEADER = "x-requested-with"
CSRF_VALUE = "codekeys"


@app.middleware("http")
async def require_csrf_header(request: Request, call_next):
    """CSRF defense (with SameSite=Lax cookies): every state-changing request must carry a custom header.

    A plain HTML form or a cross-site fetch cannot add this header without a CORS preflight,
    and this API answers no preflight, so only our own frontend can send it.
    """
    if request.method not in SAFE_METHODS and request.headers.get(CSRF_HEADER) != CSRF_VALUE:
        return JSONResponse({"detail": "Missing X-Requested-With header"}, status_code=403)
    return await call_next(request)


@app.middleware("http")
async def require_origin_secret(request: Request, call_next):
    """In production every request must come through Vercel, which adds a secret header (see vercel.json).

    Registered after the CSRF check, so it runs first. /health stays open for the host's health check.
    """
    secret = get_settings().origin_secret
    if secret and request.url.path != "/health":
        sent = request.headers.get("x-origin-secret", "")
        if not hmac.compare_digest(sent.encode(), secret.encode()):  # constant time: no guessing byte by byte
            return JSONResponse({"detail": "Not found"}, status_code=404)
    return await call_next(request)


@app.middleware("http")
async def ip_header_probe(request: Request, call_next):
    """TEMPORARY (removed after one check): which client-IP headers Render's proxy sends, as labels, never IPs.
    A planted 1.2.3.4 shows as "spoof", every other address as a letter (same address = same letter)."""
    if request.url.path == "/health" and "ipcheck" in request.query_params:
        labels: dict[str, str] = {"1.2.3.4": "spoof"}

        def label(ip: str) -> str:
            return labels.setdefault(ip.strip(), "abcdefgh"[len(labels) - 1])

        names = (
            "x-forwarded-for",
            "x-real-ip",
            "true-client-ip",
            "cf-connecting-ip",
            "forwarded",
            "x-vercel-forwarded-for",
        )
        shape = {n: [label(v) for v in request.headers[n].split(",")] for n in names if n in request.headers}
        shape["peer"] = [label(request.client.host if request.client else "none")]
        logging.getLogger("ipcheck").warning("ipcheck %s", shape)
    return await call_next(request)


app.include_router(lessons.router)
app.include_router(auth.router)
app.include_router(progress.router)
app.include_router(typing_test.router)
app.include_router(leaderboard.router)
app.include_router(about.router)
app.include_router(feedback.router)
app.include_router(admin.router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
