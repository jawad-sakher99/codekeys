# CodeKeys API: FastAPI app, middleware and routers. In production app.site serves it under /api, next to the
# frontend; Vercel (the backup site) proxies /api to the same place.
from fastapi import Depends, FastAPI, Request
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.deps import current_user
from app.guest import visitor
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


# Public: auth, /health, the About bio (GET), sending feedback, and what guests may read (app.guest): lessons and
# tests of the free language, and the leaderboard. Everything else needs a login; tests/test_login_required.py
# reads every route from the OpenAPI schema, so a new route cannot become public by accident.
login_required = [Depends(current_user)]
guests_welcome = [Depends(visitor)]  # rate-limits guests, refuses blocked accounts
app.include_router(auth.router)
app.include_router(about.router)  # GET public; PUT is admin-only inside
app.include_router(feedback.router)
app.include_router(lessons.router, dependencies=guests_welcome)
app.include_router(progress.router, dependencies=login_required)
app.include_router(typing_test.router, dependencies=guests_welcome)  # starting and saving need a login inside
app.include_router(leaderboard.router, dependencies=guests_welcome)
app.include_router(admin.router)  # admin_user: 401 for guests, 403 for normal users


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
