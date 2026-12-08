#!/bin/sh
# Container start: bring the database schema and the lessons up to date, then serve the API.
set -e
alembic upgrade head
python -m app.seed.seed
# APP_MODULE: app.main:app = the API only (Docker Compose, nginx serves the frontend); app.site:site = frontend + API
# under /api (Render). --proxy-headers + FORWARDED_ALLOW_IPS: in Docker Compose, trust X-Forwarded-For from the nginx
# container, so rate limits see the real client IP. On Render leave FORWARDED_ALLOW_IPS unset: there auth._client_ip
# reads the edge's own header (CF-Connecting-IP, or Vercel's with the origin secret) instead.
exec uvicorn "${APP_MODULE:-app.main:app}" --host 0.0.0.0 --port "${PORT:-8000}" \
  --proxy-headers --forwarded-allow-ips "${FORWARDED_ALLOW_IPS:-127.0.0.1}"
