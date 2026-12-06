#!/bin/sh
# Container start: bring the database schema and the lessons up to date, then serve the API.
set -e
alembic upgrade head
python -m app.seed.seed
# --proxy-headers + FORWARDED_ALLOW_IPS: in Docker Compose, trust X-Forwarded-For from the nginx container, so
# rate limits see the real client IP. On Render leave FORWARDED_ALLOW_IPS unset: there the API is reached only
# through Vercel (ORIGIN_SECRET) and reads the visitor's IP from Vercel's x-real-ip header instead.
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" \
  --proxy-headers --forwarded-allow-ips "${FORWARDED_ALLOW_IPS:-127.0.0.1}"
