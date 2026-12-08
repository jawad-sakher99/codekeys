# CodeKeys API image. Build context: the repo root (docker compose and Render both use it).
# On Render the same image also serves the frontend (APP_MODULE=app.site:site, see render.yaml);
# Docker Compose runs only the API here and serves the frontend with nginx (frontend/Dockerfile).

# stage 1: the frontend; the browser calls /api on its own origin
FROM node:22-alpine AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ .
RUN VITE_API_URL=/api npm run build

# stage 2: the API
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    STATIC_DIR=/app/static

WORKDIR /app
# dependencies first: this layer is cached until requirements.txt changes
COPY backend/requirements.txt .
RUN pip install -r requirements.txt

COPY backend/alembic.ini backend/start.sh ./
COPY backend/alembic ./alembic
COPY backend/app ./app
COPY --from=web /web/dist ./static

# never run as root inside the container
RUN useradd --create-home --uid 10001 api && chmod +x start.sh
USER api

EXPOSE 8000
CMD ["./start.sh"]
