from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.routers import auth, leaderboard, lessons, progress, typing_test

app = FastAPI(title="CodeKeys API")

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


app.include_router(lessons.router)
app.include_router(auth.router)
app.include_router(progress.router)
app.include_router(typing_test.router)
app.include_router(leaderboard.router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
