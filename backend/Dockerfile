# CodeKeys API: FastAPI on uvicorn. Used by docker compose (profile "app") and by Render.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app
# dependencies first: this layer is cached until requirements.txt changes
COPY requirements.txt .
RUN pip install -r requirements.txt

COPY alembic.ini start.sh ./
COPY alembic ./alembic
COPY app ./app

# never run as root inside the container
RUN useradd --create-home --uid 10001 api && chmod +x start.sh
USER api

EXPOSE 8000
CMD ["./start.sh"]
