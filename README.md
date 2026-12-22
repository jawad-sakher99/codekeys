# CodeKeys

[![CI](https://github.com/jawad-sakher99/codekeys/actions/workflows/ci.yml/badge.svg)](https://github.com/jawad-sakher99/codekeys/actions/workflows/ci.yml)

A typing trainer for programmers. You practise typing real **Git & GitHub CLI**, **terminal**, **SQL**,
**Python** and **C++** code instead of English sentences, and after every line a one-line card explains what you just typed.

**Live demo:** https://codekeys-api-6ojh.onrender.com
(backup mirror: https://codekeys-teal.vercel.app)

The site is on Render's free plan, so the first visit after a quiet period can take up to about a minute.

![Typing a lesson: a typo is fixed with Backspace, then the explanation card appears](docs/images/demo.gif)

## Features

- **Progressive lessons**: 5 languages, 74 lessons, 713 lines. Levels go from symbols (`-m`, `|`, `::`) to
  commands and full lines. A lesson unlocks when you pass the previous one with 90% accuracy, and you earn
  1 to 3 stars for accuracy.
- **An explanation card after every line**: the timer pauses while you read it, so reading never lowers your WPM.
- **Code-aware typing engine**: Enter is part of the text (shown as ↵), auto-indent fills leading spaces for
  free, Tab fills indentation, and errors stay until you fix them with Backspace.
- **Timed test mode**: 30 s or 60 s of random lines from one language. The clock never pauses and the server
  times the test.
- **Try it without an account**: guests get every Git & GitHub CLI lesson, Git timed tests and a read-only
  leaderboard. Their progress stays in the browser and moves to the account on sign-up or login (best result per
  lesson). The other languages show as locked until then.
- **Progress**: best WPM per language, an accuracy-over-time chart and your 10 most-missed keys.
- **Leaderboard** per language: the best 60 s test per person at 90%+ accuracy. Only results the server has
  checked are ranked. Admins and blocked accounts never appear in it.
- **About page and feedback**: the author's bio (editable in place by the admin) and a feedback form, public like
  the login page, with an optional phone number for a reply. The admin has an inbox with an unread badge.
- **Admin tools**: a user list (sign-up date, attempts, last activity; 50 per page) where the admin can block,
  unblock or permanently delete an account (each behind a confirm dialog), and every lesson unlocked for the
  admin so the content can be checked (enforced on the server too).
- **Accessible**: no keyboard trap, skip link, WCAG AA contrast, and axe-core reports no violations on any page.
  Phones and tablets without a keyboard see a clear message instead of a typing screen they cannot use.

| Timed test | Progress |
|---|---|
| ![Timed test](docs/images/test.png) | ![Progress page](docs/images/progress.png) |
| **Explanation card** | **Leaderboard** |
| ![Lesson with explanation card](docs/images/lesson.png) | ![Leaderboard](docs/images/leaderboard.png) |

## Tech stack and why

| Part | Choice | Why |
|---|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS | Typed components; Vite gives an instant dev server and the `/api` proxy |
| Typing engine | Plain TypeScript functions | No React and no clock inside, so it is easy to unit-test (Vitest) |
| Backend | FastAPI (Python 3.12) | Request and response validation with Pydantic, plus automatic OpenAPI docs at `/docs` |
| Database | PostgreSQL 16, SQLAlchemy 2, Alembic | Constraints in the database itself, JSONB, `DISTINCT ON` and window functions for the leaderboard; versioned migrations |
| Auth | bcrypt + JWT in an httpOnly cookie | The token cannot be read by JavaScript (see *Security*) |
| Tests | pytest (≈350 tests, real Postgres), Vitest + Testing Library (≈60) | The backend tests run the real migrations on a test database |
| Quality | ruff, oxlint, GitHub Actions | Lint, types, tests and build on every push and pull request |
| Run | Docker Compose | `docker compose --profile app up` starts the whole app |
| Hosting | Render (web + API in one service), Vercel (mirror), Neon (database) | Free tiers ([docs/DEPLOY.md](docs/DEPLOY.md)) |

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        UI["React app<br/>typing engine, pages"]
    end
    subgraph Web["Render: app.site (Vercel mirror, nginx / Vite locally)"]
        Static["static build at /"]
        Proxy["/api/*"]
    end
    subgraph API["FastAPI"]
        Routers["auth · lessons · progress<br/>test · leaderboard"]
        Sec["CSRF header check<br/>rate limits · JWT"]
    end
    DB[("Neon: PostgreSQL 16<br/>languages · lessons · items<br/>users · attempts")]
    Content["JSON lesson files"] -- "seed (idempotent)" --> DB
    UI -- "same origin: /api, httpOnly cookie" --> Proxy
    UI --- Static
    Proxy --> Sec --> Routers -- "SQLAlchemy" --> DB
```

The browser only ever talks to its own origin, so the login cookie stays first-party and no CORS is needed.
On Render one service serves both the React build and the API under `/api` (`backend/app/site.py`).
The Vercel mirror (a backup; `vercel.app` is blocked on some networks, which is why Render is the main site) proxies
`/api/*` to that service with a secret header, which tells the API it may trust Vercel's visitor-IP header.

How a timed test is checked: the browser computes WPM, and the server checks that the numbers are possible.

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as API
    B->>A: GET /languages/git/test?seconds=60
    A-->>B: random lines + signed items ticket
    Note over B: first key
    B->>A: POST /tests/start (items ticket)
    A-->>B: run ticket: user, server start time, one-time id
    Note over B: 60 s of typing, clock never pauses
    B->>A: POST /tests/attempts (run ticket, wpm, accuracy...)
    A->>A: same user? 60 s really passed? WPM fits the text?<br/>numbers consistent? ticket not used before?
    A-->>B: 201 saved (verified) or 422 / 409
```

## Security

- **Passwords**: bcrypt hashes only. Logins are rate-limited per IP and per account (only failed attempts count,
  so nobody can lock someone else out). A failed login never says whether the username or the password was
  wrong. Sign-up does say when a username is taken, which every sign-up form must; it is rate-limited per IP and has
  the same hidden honeypot field as the feedback form.
- **Guest access is decided on the server**: guests can read Git lessons and tests and the leaderboard; any other
  language answers 401, and so does every route outside a short public list. A test reads every route from the
  OpenAPI schema and checks it as a guest, so a new route cannot be public by accident. Guest reads are
  rate-limited per IP. Imported guest progress is validated and saved as unverified: it unlocks lessons and gives
  stars, but never reaches the leaderboard, the statistics or the streak.
- **Session**: a JWT in an `httpOnly`, `SameSite=Lax` cookie (`Secure` in production). Page scripts cannot
  read it, so an XSS bug cannot steal the session.
- **CSRF**: every state-changing request must carry the `X-Requested-With: codekeys` header. A form on another
  site cannot set that header, and no CORS is enabled, so a cross-site script cannot send it either.
- **Server-side checks**: lesson results must match the lesson's length and the lesson must be unlocked.
  Test results need a one-time run ticket bound to the user, and the server measures the time itself.
  Every token type carries a `typ` claim, so a test ticket can never be used as a login cookie.
- **Admin role**: granted only by a command-line script (`python -m app.scripts.make_admin <username>`), never
  through the API. Every admin route checks the role on the server (a router-level dependency) and answers 401
  to guests and 403 to normal users. Feedback is send-only for everyone else: no endpoint lets a non-admin read it.
- **Moderation**: a block is checked where every request loads its user, not only at login, so a blocked user
  is refused (and their cookie removed) on their very next request. Login says "This account is blocked" only
  after a correct password, so it does not reveal which accounts are blocked. Admins cannot block or delete
  themselves or another admin. Deleting an account removes its attempts (`ON DELETE CASCADE`) and keeps its
  feedback, marked "deleted user".
  Admin answers are sent with `Cache-Control: no-store`, and the user list selects named columns only, so no
  email or password hash can reach it.
- **Feedback form**: rate-limited per IP and site-wide, a hidden honeypot field drops bot posts, messages and phone
  numbers are never logged, and all user text is rendered as plain text (no HTML), with `dir="auto"` per line.
- **Database**: SQLAlchemy only (no string-built SQL). CHECK constraints back up the Pydantic limits.
- **Web server**: a Content-Security-Policy (scripts only from the site itself), `X-Frame-Options: DENY`,
  `nosniff`. Containers run as non-root users. CI actions are pinned by commit SHA and kept up to date by Dependabot.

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

### Or: the whole app in Docker

```bash
cp .env.example .env            # once, then set JWT_SECRET
docker compose --profile app up --build    # http://localhost:8080
```

The API container runs the migrations and loads the lessons on start. nginx serves the React build and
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

## Project structure

```
backend/
  app/
    main.py            FastAPI app, CSRF middleware, routers
    site.py            production entry on Render: the built frontend at /, the API at /api
    security.py        bcrypt, JWT (login, test tickets), rate limiter
    models.py          SQLAlchemy tables
    routers/           auth, lessons, progress, typing_test, leaderboard, about, feedback, admin
    scripts/           make_admin (the only way to grant the admin role)
    seed/content/      the lessons, as JSON (one file per language)
  alembic/versions/    database migrations
  tests/               pytest, against a real PostgreSQL test database
frontend/
  src/engine/          typing engine + metrics (pure TypeScript)
  src/components/      typing screen, timed test, results, chart, RequireAuth (who may open a page), SignUpPrompt
  src/pages/           home, lessons, lesson, test, progress, leaderboard, auth, about, admin feedback, admin users
docs/DEPLOY.md         deploy to Render + Neon (+ the Vercel mirror), step by step
```
