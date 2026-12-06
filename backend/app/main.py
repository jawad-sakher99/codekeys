from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routers import lessons

app = FastAPI(title="CodeKeys API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origin_list,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)


app.include_router(lessons.router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
