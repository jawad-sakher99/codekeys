"""The whole website from one Render service: the built frontend at /, the API at /api.

One origin for the page and the API, as with Vercel: the login cookie stays first-party, the CSRF header works the
same, and no CORS is needed. Run with `uvicorn app.site:site` (Render sets APP_MODULE). Local dev and Docker Compose
keep running app.main:app, with Vite or nginx serving the frontend.
"""

from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.config import get_settings
from app.main import app as api

# the same headers vercel.json sends, so both sites behave alike
SECURITY_HEADERS = {
    "Content-Security-Policy": (
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
        "font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
    ),
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
}
# Vite puts a content hash in every file name under /assets, so a changed file always gets a new URL
IMMUTABLE = "public, max-age=31536000, immutable"
# index.html (and the other unhashed files) must be checked on every visit, or a new deploy would load old assets
REVALIDATE = "no-cache"


def create_site(static_dir: Path) -> FastAPI:
    static_dir = static_dir.resolve()
    site = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)

    @site.middleware("http")
    async def headers(request: Request, call_next):
        response = await call_next(request)
        response.headers.update(SECURITY_HEADERS)
        if request.url.path.startswith("/assets/") and response.status_code == 200:
            response.headers["Cache-Control"] = IMMUTABLE
        return response

    site.mount("/api", api)
    # a missing hashed asset is a 404, never index.html (that would be cached as JavaScript for a year)
    site.mount("/assets", StaticFiles(directory=static_dir / "assets", check_dir=False), name="assets")

    @site.api_route("/{path:path}", methods=["GET", "HEAD"], include_in_schema=False)
    def frontend(path: str) -> FileResponse:
        file = (static_dir / path).resolve()
        # real files first (favicon, robots.txt); never anything outside the build folder
        if path and file.is_file() and file.is_relative_to(static_dir):
            return FileResponse(file, headers={"Cache-Control": REVALIDATE})
        index = static_dir / "index.html"
        if not index.is_file():
            raise HTTPException(404, "Frontend not built")
        # any other path is a page of the single-page app (/lesson/3, /about): React Router shows it
        return FileResponse(index, headers={"Cache-Control": REVALIDATE})

    return site


site = create_site(Path(get_settings().static_dir))
