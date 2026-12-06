# CodeKeys

[![CI](https://github.com/jawad-sakher99/codekeys/actions/workflows/ci.yml/badge.svg)](https://github.com/jawad-sakher99/codekeys/actions/workflows/ci.yml)

A typing trainer for programmers: practise typing real **Git & GitHub CLI**, terminal, SQL and Python code,
with a one-line explanation of every line you type.

> Work in progress. Screenshots, features and the live link come later.

## Stack

| Part | Tech |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS, Vitest |
| Backend | FastAPI (Python 3.12), pytest |
| Database | PostgreSQL 16 (Docker for local dev) |

## Run locally

Requirements: Docker Desktop, Python 3.12, Node.js 22+.

```bash
cp .env.example .env            # once, then set JWT_SECRET (see the comment in .env)
docker compose up -d            # PostgreSQL on localhost:5434

# backend (terminal 2)
cd backend
py -3.12 -m venv .venv          # once (macOS/Linux: python3.12 -m venv .venv)
.venv/Scripts/pip install -r requirements-dev.txt   # macOS/Linux: .venv/bin/pip
.venv/Scripts/alembic upgrade head                  # create/upgrade the tables
.venv/Scripts/python -m app.seed.seed               # load the lessons (safe to re-run)
.venv/Scripts/uvicorn app.main:app --reload --reload-dir app

# frontend (terminal 3)
cd frontend
npm install                     # once
npm run dev                     # http://localhost:5175
```

The browser only talks to the frontend's origin: Vite forwards `/api/*` to the API on port 8000.
That keeps the login cookie first-party (see *Security* below).

### Or: the whole app in Docker

```bash
cp .env.example .env            # once, then set JWT_SECRET
docker compose --profile app up --build    # http://localhost:8080
```

The API container runs the migrations and loads the lessons on start; nginx serves the React build and
forwards `/api` to the API.

## Tests and lint

```bash
# backend (needs the database from docker compose)
cd backend
.venv/Scripts/python -m pytest
.venv/Scripts/ruff check . && .venv/Scripts/ruff format --check .

# frontend
cd frontend
npm test
npm run lint && npx tsc -b
```
