# TenantFlow

A multi-tenant SaaS workspace: a **React + TypeScript web client** on top of the **TenantFlow FastAPI backend**.
Organisations are fully isolated tenants with role-based access, projects, a Kanban task board, file attachments, signed webhooks, an audit log and Stripe test-mode billing.

> **Attribution.** The backend in this repository is the open-source
> [`snakyv/tenantflow-api`](https://github.com/snakyv/tenantflow-api) project by **Vitalii Zadorozhnyi**, used under the MIT License and **not modified** here.
> The web frontend, the Vercel deployment configuration and this documentation were added by **Ishita Das**.
> See [Acknowledgements](#acknowledgements) and [NOTICE](NOTICE).

## Screenshots

| Sign in | Workspace overview | Projects and Kanban |
|---|---|---|
| _screenshot placeholder_ | _screenshot placeholder_ | _screenshot placeholder_ |

| Team and RBAC | Webhooks | Audit log |
|---|---|---|
| _screenshot placeholder_ | _screenshot placeholder_ | _screenshot placeholder_ |

## What is in this repository

| Part | Origin | Location |
|---|---|---|
| FastAPI backend, Alembic migrations, Celery workers, tests, Docker/Compose, CI | Upstream (MIT, unmodified) | `app/`, `alembic/`, `tests/`, `scripts/`, `ops/`, `docs/`, `compose*.yml`, `Dockerfile`, `.github/` |
| Web client (React 19, Vite 6, TypeScript, Vitest) | **Added by Ishita Das** | `frontend/` |
| Vercel multi-service deployment config | **Added by Ishita Das** | `vercel.json`, `.vercelignore` |
| Documentation, NOTICE, `.gitignore` additions | **Added by Ishita Das** | `README.md`, `NOTICE`, `.gitignore` |

## Features

**Web client**
- Sign in / register with live backend health indicator
- Automatic access-token refresh on `401` and automatic `Idempotency-Key` headers on create requests
- Organisation switcher and creation (slug auto-generated)
- Projects: create, rename, archive/reactivate, delete, file upload (S3/MinIO presigned) and download
- Kanban task board (To Do / In Progress / Done / Cancelled): create, edit, change status, delete
- Team: members, invitations, role changes, invitation acceptance, RBAC matrix
- Webhooks: endpoints, one-time signing secret, delivery history and retry
- Audit log and billing (Stripe test-mode checkout / portal)
- Accessibility: labelled form controls, dialog roles, Escape to close, ARIA live alerts, visible focus, reduced-motion support
- Error boundary, scrollable tables for narrow screens

**Backend (upstream)** — tenant isolation, RBAC, JWT + rotating refresh tokens, PostgreSQL idempotency, Redis rate limiting, Celery jobs, HMAC-signed webhooks, S3-compatible storage, Stripe, Prometheus and OpenTelemetry. All backend endpoints are documented interactively at /docs.

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript 5.8, Vite 6, lucide-react, Vitest |
| Backend | Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2 (async), Alembic |
| Data and infra | PostgreSQL 18, Redis 8, Celery 5, MinIO (S3), Mailpit |
| Billing / observability | Stripe (test mode), Prometheus, OpenTelemetry, Jaeger |
| Hosting | Vercel (Services: Vite SPA + FastAPI) |

## Architecture

```mermaid
flowchart LR
    B[Browser] --> FE[React SPA]
    FE -->|/api, /health| API[FastAPI]
    API --> PG[(PostgreSQL)]
    API --> R[(Redis)]
    R --> W[Celery worker]
    W --> MAIL[Mailpit / SMTP]
    W --> HOOKS[Signed webhooks]
    API --> S3[MinIO / S3]
    FE -->|presigned PUT/GET| S3
    API --> STRIPE[Stripe test mode]
```

The SPA talks to the API through same-origin paths: Vite's dev proxy locally and Vercel rewrites in production, so no CORS configuration is needed. Set `VITE_API_BASE_URL` (see `frontend/.env.example`) only if the API lives on another origin, and then add the SPA origin to `APP_CORS_ORIGINS`.

## Quick start (local, Windows / PowerShell)

Prerequisites: Python 3.12, Node.js 20+, Docker Desktop.

```powershell
# 1. Backend environment
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e ".[dev]"
Copy-Item .env.example .env
# Edit .env: set JWT_SECRET and WEBHOOK_ENCRYPTION_KEY to two *different* random values:
#   python -c "import secrets; print(secrets.token_urlsafe(48))"

# 2. Infrastructure (PostgreSQL, Redis, MinIO, Mailpit)
docker compose -f compose.dev.yml up -d --wait

# 3. Database and storage
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\python.exe scripts/init_minio.py

# 4. Run the API (and, for emails/webhooks, a worker)
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
.\.venv\Scripts\celery.exe -A app.workers.celery_app:celery_app worker --loglevel=INFO --pool=solo

# 5. Run the web client
cd frontend
npm install
npm run dev          # http://127.0.0.1:5173 (proxies /api and /health to :8000)
```

Useful URLs: web app `http://127.0.0.1:5173`, Swagger UI `http://127.0.0.1:8000/docs`, Mailpit `http://127.0.0.1:8025`, MinIO console `http://127.0.0.1:9001`.

> **Port conflicts.** If `6379` or `9000` is already used by another container, change the host port in `compose.dev.yml` (or run that service separately) and update `REDIS_URL` / `MINIO_*` in `.env` to match.

## Environment variables

Backend variables are listed with safe placeholders in [`.env.example`](.env.example). The security-relevant ones:

| Variable | Notes |
|---|---|
| `JWT_SECRET` | ≥ 32 random characters; rejected in production if left at the default |
| `WEBHOOK_ENCRYPTION_KEY` | ≥ 32 random characters; **must differ** from `JWT_SECRET` |
| `DATABASE_URL` | `postgresql+asyncpg://…` |
| `REDIS_URL` | Rate limiting and Celery broker |
| `APP_ENV` | `production` enables strict secret validation and HSTS |
| `WEBHOOK_ALLOW_PRIVATE_TARGETS` | Must be `false` in production (SSRF guard) |
| `STRIPE_*` | Optional; billing endpoints need Stripe test keys |

Never commit `.env`; it is git-ignored.

## API documentation

Interactive OpenAPI docs are served at `/docs` (Swagger UI) and `/openapi.json`. Route groups under `/api/v1`:

| Group | Examples |
|---|---|
| Auth | `POST /auth/register`, `/auth/login`, `/auth/token`, `/auth/refresh`, `/auth/logout`, `GET /auth/me` |
| Organisations | `GET/POST /organizations`, `…/{id}/members`, `…/{id}/invitations`, `/organizations/invitations/accept` |
| Projects | `GET/POST /organizations/{id}/projects`, `PATCH/DELETE …/{project_id}` |
| Tasks | `GET/POST /organizations/{id}/tasks`, `PATCH/DELETE …/{task_id}` |
| Files | `POST …/files/presign`, `GET …/files/{attachment_id}/download` |
| Webhooks | `…/webhooks`, `…/webhooks/deliveries`, `…/deliveries/{id}/retry` |
| Audit / Billing | `GET …/audit`, `…/billing/*` |

Create endpoints require an `Idempotency-Key` header (the web client sets one automatically). Errors use `{"error": {"code", "message", "request_id", "details?"}}`.

## Database setup

Schema changes go through Alembic only (no `create_all`). `alembic upgrade head` creates the schema; the initial revision is `20260817_0001`.

## Authentication overview

- Passwords are hashed with Argon2id; unknown-email logins run a constant-cost dummy Argon2 check and logins transparently rehash outdated parameters.
- Access tokens are short-lived (15 min) HS256 JWTs with issuer, audience, expiry, `jti` and a token-type check.
- Refresh tokens are random, stored only as SHA-256 fingerprints, rotated on every use, and bound to a `family_id`. Replaying a revoked refresh token revokes the entire token family in an independent committed transaction.
- Logout invalidates the entire refresh-token family and clears auth cookies.
- Login, registration, and token refresh are rate limited per client IP with a Redis token bucket, supporting trusted-proxy IP extraction (`TRUST_PROXY_HEADERS=true` or `VERCEL=1`).
- Authorisation is enforced server-side by a role/permission matrix (owner, admin, member, viewer); the UI only hides controls.
- The web client keeps the access token strictly in memory (never in `localStorage`) and uses an `HttpOnly` refresh cookie (`tf_refresh_token`) paired with a double-submit `X-CSRF-Token` header (`tf_csrf_token`) for session refresh and logout. API/Swagger clients can still pass `refresh_token` in the JSON body.

## Testing

```powershell
# Backend: lint, types, unit + security tests (no services needed)
.\.venv\Scripts\ruff.exe check .
.\.venv\Scripts\mypy.exe app
.\.venv\Scripts\python.exe -m pytest tests/unit tests/security

# Backend integration / e2e (needs PostgreSQL + Redis; use a throw-away database,
# the suite flushes the configured Redis DB)
$env:RUN_INTEGRATION = "1"
.\.venv\Scripts\python.exe -m pytest tests/integration tests/e2e

# Frontend
cd frontend
npm run typecheck
npm test
npm run build
```

## Deployment (Vercel)

`vercel.json` declares two [Vercel Services](https://vercel.com/docs/services) (Beta): the Vite SPA (`frontend/`) and the FastAPI app (`app.main:app`). `/api/*`, `/health/*`, `/docs` and `/openapi.json` route to the API; everything else serves the SPA.

```bash
vercel deploy --prod
```

For a working production deployment you must also provide, as Vercel environment variables:
`DATABASE_URL` (managed PostgreSQL, then run `alembic upgrade head` against it), `REDIS_URL`, `JWT_SECRET`, `WEBHOOK_ENCRYPTION_KEY`, `APP_ENV=production`, `WEBHOOK_ALLOW_PRIVATE_TARGETS=false`.

Serverless limits: Celery workers, MinIO and an SMTP sink are not provided by Vercel, so invitation emails, outbound webhooks and file uploads need external equivalents (a hosted worker, S3-compatible storage and an SMTP provider) to work there.

## Known limitations

- Access tokens remain valid until their 15-minute expiry after logout (stateless JWT design); refresh tokens and their families are revoked immediately.
- Serverless deployment on Vercel requires managed PostgreSQL and Redis (and external worker/S3/SMTP services for Celery, MinIO, and email).
- The frontend has API-client unit tests (`vitest`) rather than full browser end-to-end tests.

## Acknowledgements

- **Backend:** [`snakyv/tenantflow-api`](https://github.com/snakyv/tenantflow-api) © 2026 Vitalii Zadorozhnyi, MIT License. The original copyright and permission notice is preserved in [LICENSE](LICENSE).
- **Frontend, deployment configuration and documentation:** © 2026 Ishita Das, MIT License.
- Third-party libraries retain their own licenses.

## License

MIT. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

