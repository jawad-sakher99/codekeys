#!/bin/sh
# Container start: bring the database schema and the lessons up to date, then serve the API.
set -e
alembic upgrade head
python -m app.seed.seed
# --proxy-headers + FORWARDED_ALLOW_IPS: trust X-Forwarded-For only from the proxy in front of us,
# so rate limits see the real client IP. Set FORWARDED_ALLOW_IPS to the proxy's address (never "*" on a public host).
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" \
  --proxy-headers --forwarded-allow-ips "${FORWARDED_ALLOW_IPS:-127.0.0.1}"
