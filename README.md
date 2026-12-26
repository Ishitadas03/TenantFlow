# TenantFlow

[![CI](https://github.com/Ishitadas03/TenantFlow/actions/workflows/ci.yml/badge.svg)](https://github.com/Ishitadas03/TenantFlow/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-black.svg)](LICENSE)
![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript 5.8](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)

**TenantFlow** is a full-stack, multi-tenant SaaS operations platform combining a **React + TypeScript** web application with a hardened **FastAPI + PostgreSQL + Redis** backend. It gives every organization a strictly isolated workspace for projects, drag-and-drop Kanban task boards, email-based team invitations, role-based access control, file attachments, signed webhooks, activity logs, and subscription billing.

- **Live Deployment**: [tenantflow-api-main.vercel.app](https://tenantflow-api-main.vercel.app)
- **API Documentation**: `/docs` (Interactive OpenAPI / Swagger UI)

> **Attribution:** The core backend foundation (`app/`, `alembic/`, `tests/`, Docker/Compose, CI) originates from [`snakyv/tenantflow-api`](https://github.com/snakyv/tenantflow-api) by **Vitalii Zadorozhnyi** (MIT License). The React + TypeScript web application (`frontend/`), authentication & session hardening, email delivery integration (Gmail SMTP TLS + Resend), and Vercel multi-service deployment were built by **Ishita Das**. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

---

## Key Capabilities

### Multi-Tenant Workspace & Delivery
- **Isolated Organizations**: Users can belong to multiple organizations and switch workspaces instantly. Organization ownership is enforced at both the API dependency layer and PostgreSQL composite foreign keys.
- **Projects & Interactive Kanban Board**: Create, rename, archive, and delete projects; manage tasks across **To Do**, **In Progress**, **Done**, and **Cancelled** with drag-and-drop, clickable empty columns, and full task editing.
- **Direct File Attachments**: Presigned S3/MinIO upload and download URLs scoped per organization and project.
- **Team Invitations & Role Governance**: Invite teammates by email (with branded HTML/plain-text emails via Gmail SMTP or Resend, plus one-click copyable invite links), revoke pending invites, accept via `?invite=<token>`, and manage roles.
- **Signed Event Webhooks**: Register webhook endpoints for domain events (`project.*`, `task.*`, `member.invited`), inspect delivery attempts, and retry failed deliveries.
- **Activity Log & Billing**: Organization-scoped audit trail and Stripe checkout / billing portal integration.

### Security & Reliability
- **Hardened Authentication**: Argon2id password hashing with constant-time dummy verification (preventing timing-based email enumeration) and transparent parameter rehashing.
- **XSS-Resistant Sessions**: The web client keeps short-lived HS256 JWT access tokens strictly in memory (never in `localStorage`) and uses an `HttpOnly`, `SameSite=Lax` refresh cookie (`tf_refresh_token`) paired with a double-submit `X-CSRF-Token` header.
- **Refresh-Token Family Revocation**: Refresh tokens are stored only as SHA-256 fingerprints, rotated on every use with row locking (`FOR UPDATE`), and bound to a `family_id`. Replaying a revoked token revokes the entire token family in an independent committed transaction.
- **Proxy-Aware Rate Limiting**: Redis token-bucket rate limiting on `/auth/login`, `/auth/register`, and `/auth/refresh`, with `TRUST_PROXY_HEADERS` / `VERCEL=1` support extracting the rightmost `X-Forwarded-For` hop.
- **Request Idempotency**: PostgreSQL-backed `Idempotency-Key` enforcement on create endpoints prevents duplicate mutations under retries.

---

## Architecture

TenantFlow is structured as a **single-origin web app + modular-monolith backend**. Both the frontend and backend ship together under one domain (`vercel.json` in production, Vite proxy locally), so requests never cross origins and session cookies stay secure.

### 1. System Architecture

```mermaid
flowchart TB
    subgraph Client["1. Client & Routing Layer"]
        Browser["User Browser"]
        Edge["Vercel Edge / Vite Dev Proxy<br/>Routes /api & /health to Backend, /* to Frontend"]
        SPA["React 19 + TypeScript SPA<br/>Kanban Board, Team Invites, Activity, Billing"]
        Browser --> Edge --> SPA
    end

    subgraph Backend["2. FastAPI Modular Monolith (Python 3.12)"]
        Gateway["Middleware & Security<br/>Request ID, Security Headers, Rate Limiter, Auth + RBAC"]
        Domain["Domain Modules<br/>Organizations, Projects, Tasks, Files, Webhooks, Audit, Billing"]
        Idemp["Idempotency Guard<br/>Prevents duplicate creates on retries"]
        Gateway --> Domain
        Domain --> Idemp
    end

    subgraph Data["3. Persistence & Caching"]
        PG[("PostgreSQL 18 / Neon<br/>Users, Orgs, Projects, Tasks, Audit, Tokens")]
        Redis[("Redis 8 / Upstash<br/>Rate Limits & Task Queue")]
    end

    subgraph Integrations["4. External & Background Services"]
        Email["Email Delivery<br/>Gmail SMTP (TLS) / Resend / Mailpit"]
        S3["Object Storage<br/>MinIO / S3 Presigned URLs"]
        Stripe["Stripe Billing<br/>Checkout & Customer Portal"]
        Celery["Celery Worker (Local / Docker)<br/>Async Webhooks & Cleanup"]
    end

    SPA -->|"Same-origin JSON + Cookies"| Gateway
    Domain -->|"Async SQLAlchemy"| PG
    Gateway -->|"Token Bucket"| Redis
    Domain -->|"Direct HTTPS / SMTP"| Email
    Domain -->|"Presigned PUT / GET"| S3
    SPA -.->|"Direct File Upload"| S3
    Domain -->|"Checkout & Webhooks"| Stripe
    Domain -->|"Enqueue Jobs"| Redis --> Celery
```

### 2. Authentication & Session Flow

Access tokens live **only in browser memory** (never in `localStorage`), while long-lived refresh tokens stay in an **`HttpOnly` cookie** protected by a **double-submit CSRF token**:

```mermaid
sequenceDiagram
    actor User
    participant SPA as React SPA (Memory)
    participant API as FastAPI Auth
    participant DB as PostgreSQL

    User->>SPA: Sign in (email + password)
    SPA->>API: POST /api/v1/auth/login
    API->>DB: Verify Argon2id hash & store SHA-256 refresh fingerprint
    API-->>SPA: 200 OK (access_token in JSON + HttpOnly refresh cookie + CSRF cookie)

    Note over SPA,API: Normal API requests send Bearer access_token
    SPA->>API: GET /api/v1/organizations (Authorization: Bearer ...)
    API-->>SPA: 200 OK (or 401 when 15-min token expires)

    Note over SPA,API: Transparent refresh with CSRF check + token rotation
    SPA->>API: POST /api/v1/auth/refresh (Cookie + X-CSRF-Token header)
    API->>DB: Rotate refresh token in family_id (revoke family if replayed)
    API-->>SPA: 200 OK (new access_token + rotated HttpOnly cookie)
```

### 3. Multi-Tenant Data Model

Every workspace resource is tied to `organization_id` with database-level foreign keys so data cannot leak across tenants:

```mermaid
erDiagram
    USER ||--o{ ORGANIZATION_MEMBERSHIP : "joins as role"
    ORGANIZATION ||--o{ ORGANIZATION_MEMBERSHIP : "has members"
    ORGANIZATION ||--o{ INVITATION : "sends invites"
    ORGANIZATION ||--o{ PROJECT : "owns"
    PROJECT ||--o{ TASK : "contains"
    ORGANIZATION ||--o{ ATTACHMENT : "stores files"
    ORGANIZATION ||--o{ WEBHOOK_ENDPOINT : "configures"
    ORGANIZATION ||--o{ AUDIT_LOG : "records"
    ORGANIZATION ||--|| SUBSCRIPTION : "subscribes"
    USER ||--o{ REFRESH_TOKEN : "holds sessions"
```

---

## Technology Stack

### Frontend
| Technology | Version | Role in TenantFlow |
|---|---|---|
| **React** | `19.0` | Component-based UI for the landing page, auth flow, Kanban board, team management, and billing |
| **TypeScript** | `5.8` | Strict compile-time type safety matching backend API request/response contracts |
| **Vite** | `6.x` | Fast dev server with `/api` and `/health` reverse proxy and optimized production bundling |
| **Lucide React** | `0.511` | Clean, tree-shaken vector iconography |
| **Vitest** | `5.1` | Unit tests for token refresh, CSRF headers, idempotency keys, and API error parsing |

### Backend & API
| Technology | Version | Role in TenantFlow |
|---|---|---|
| **Python** | `3.12` | Core backend runtime |
| **FastAPI** | `0.141` | High-performance async REST API with automatic OpenAPI (`/docs`) schema generation |
| **Pydantic v2** | `2.13` | Strict request/response validation, email validation, and environment settings management |
| **SQLAlchemy (Async)** | `2.0` | Non-blocking ORM queries with `NullPool` support for Vercel serverless functions |
| **Alembic** | `1.19` | Versioned, transactional PostgreSQL schema migrations |

### Security & Authentication
| Technology | Role in TenantFlow |
|---|---|
| **Argon2id (`argon2-cffi`)** | Memory-hard password hashing with constant-time dummy checks & automatic rehashing |
| **PyJWT (`HS256`)** | Short-lived (15 min) signed access tokens with `iss`, `aud`, `exp`, and `jti` validation |
| **`HttpOnly` Cookies + CSRF** | Browser session persistence without exposing refresh tokens to JavaScript / XSS |
| **Redis Token Bucket** | Distributed per-IP rate limiting on login, registration, and token refresh |

### Database, Caching & Integrations
| Technology | Local Dev | Production (Vercel) | Purpose |
|---|---|---|---|
| **PostgreSQL** | Docker (`postgres:18.6`) | **Neon Postgres** | Primary relational database for tenants, tasks, audit logs, and token families |
| **Redis** | Docker (`redis:8.10`) | **Upstash Redis** (`rediss://`) | Distributed rate limiting and Celery task broker |
| **Email** | **Mailpit** (`:8025`) | **Gmail SMTP (`STARTTLS`)** or **Resend API** | Branded HTML + plain-text workspace invitation emails |
| **Object Storage** | **MinIO** (`:9000`) | S3-compatible bucket | Presigned direct-to-storage file uploads and downloads |
| **Billing** | Stripe Test Mode | Stripe | Subscription plans, Checkout sessions, and Customer Portal |
| **Observability** | Prometheus / OpenTelemetry | Structured JSON Logs | Request tracing (`X-Request-ID`) and `/metrics` endpoint |

---

## Role Permissions Matrix

| Permission | Owner | Admin | Member | Viewer |
|---|:---:|:---:|:---:|:---:|
| View projects & tasks | ✓ | ✓ | ✓ | ✓ |
| Create / edit projects & tasks | ✓ | ✓ | ✓ | — |
| Upload project attachments | ✓ | ✓ | ✓ | — |
| Delete projects | ✓ | ✓ | — | — |
| Invite & manage team members | ✓ | ✓ | — | — |
| Manage webhooks & view activity log | ✓ | ✓ | — | — |
| Manage billing & organization | ✓ | — | — | — |

---

## Local Development Setup

### Prerequisites
- **Python 3.12**
- **Node.js 20+**
- **Docker Desktop** (for PostgreSQL, Redis, MinIO, and Mailpit)

### 1. Backend Environment & Dependencies
```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\pip.exe install -e ".[dev]"
Copy-Item .env.example .env
```

Generate two **separate** random secrets for `JWT_SECRET` and `WEBHOOK_ENCRYPTION_KEY` in `.env`:
```powershell
.\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(48))"
```

### 2. Start Infrastructure & Run Migrations
```powershell
docker compose -f compose.dev.yml up -d --wait postgres redis minio mailpit
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\python.exe scripts/init_minio.py
```

### 3. Start Backend API, Worker & Frontend
```powershell
# Terminal 1 — FastAPI API (http://127.0.0.1:8000)
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000

# Terminal 2 — Celery worker (Windows requires --pool=solo)
.\.venv\Scripts\celery.exe -A app.workers.celery_app:celery_app worker --loglevel=INFO --pool=solo

# Terminal 3 — React + Vite frontend (http://127.0.0.1:5173)
cd frontend
npm install
npm run dev
```

| Local Service | URL |
|---|---|
| Web Application | `http://127.0.0.1:5173` |
| Swagger / OpenAPI UI | `http://127.0.0.1:8000/docs` |
| Mailpit Email Inbox | `http://127.0.0.1:8025` |
| MinIO Console | `http://127.0.0.1:9001` |

---

## Environment Variables

All defaults and placeholders live in [`.env.example`](.env.example) and [`frontend/.env.example`](frontend/.env.example).

| Variable | Purpose | Production Requirement |
|---|---|---|
| `APP_ENV` | `development`, `test`, or `production` | Set to `production` |
| `DATABASE_URL` | PostgreSQL connection string (`normalize_async_database_url` handles Neon `postgresql://...sslmode=require`) | Required |
| `REDIS_URL` | Redis / Upstash (`redis://` or `rediss://`) | Required |
| `JWT_SECRET` | Signing key for HS256 access tokens | ≥ 32 random chars (non-default) |
| `WEBHOOK_ENCRYPTION_KEY` | Fernet key for encrypting webhook secrets | ≥ 32 random chars, **must differ** from `JWT_SECRET` |
| `WEBHOOK_ALLOW_PRIVATE_TARGETS` | SSRF guard for webhook URLs | Must be `false` |
| `TRUST_PROXY_HEADERS` | Use rightmost `X-Forwarded-For` hop for rate limits | `true` (auto-enabled on `VERCEL=1`) |
| `APP_PUBLIC_URL` | Base URL used in invitation email links | `https://your-domain.vercel.app` |
| `MAIL_HOST`, `MAIL_PORT`, `MAIL_USE_TLS`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM` | Authenticated SMTP (e.g., Gmail `smtp.gmail.com:587`) | Optional (or use `RESEND_API_KEY`) |
| `RESEND_API_KEY` | Resend HTTP API key for transactional invites | Optional |
| `STRIPE_*` | Stripe secret, webhook secret, and price IDs | Optional |

---

## Testing & Quality Checks

```powershell
# Backend lint, static type checking, and unit + security suites
.\.venv\Scripts\ruff.exe check .
.\.venv\Scripts\mypy.exe app tests
.\.venv\Scripts\python.exe -m pytest tests/unit tests/security -q
.\.venv\Scripts\pip-audit.exe --skip-editable

# Backend integration & E2E suites (requires PostgreSQL + Redis; flushes configured Redis DB)
$env:RUN_INTEGRATION = "1"
.\.venv\Scripts\python.exe -m pytest tests/integration tests/e2e

# Frontend typecheck, unit tests, and production build
cd frontend
npm run typecheck
npm test
npm run build
```

Verified baseline in this repository:
- `ruff check .` — all checks passed
- `mypy app tests` — 0 issues across 95 source files
- `pytest tests/unit tests/security` — **63 passed**
- `vitest run` — **7 passed** (`frontend/src/api.test.ts`)
- `vite build` — clean production bundle

---

## Deployment (Vercel)

[`vercel.json`](vercel.json) configures a unified **Vercel Services** deployment with the Vite SPA (`frontend/`) and FastAPI (`app.main:app`):

1. Provision managed **Neon PostgreSQL** and **Upstash Redis** (or external equivalents) and link them to your Vercel project.
2. Run database migrations against your production `DATABASE_URL`:
   ```powershell
   .\.venv\Scripts\alembic.exe upgrade head
   ```
3. Set the required production environment variables in Vercel (`APP_ENV=production`, `JWT_SECRET`, `WEBHOOK_ENCRYPTION_KEY`, `WEBHOOK_ALLOW_PRIVATE_TARGETS=false`, `TRUST_PROXY_HEADERS=true`, `APP_PUBLIC_URL`, and SMTP/Resend keys).
4. Deploy:
   ```powershell
   vercel deploy --prod
   ```

> **Serverless notes:** Email invitations send directly over HTTPS (Resend) or TLS SMTP on Vercel without requiring a Celery worker. Background outbound webhook retries and local MinIO presigned uploads require external worker/S3 services in production.

---

## Repository Structure

```text
├── app/
│   ├── core/            # Config, JWT/Argon2 security, RBAC permissions, middleware, exceptions
│   ├── db/              # SQLAlchemy 2 async models, session & Neon URL normalization
│   ├── infra/           # Redis client, token-bucket rate limiter, DB idempotency
│   ├── integrations/    # Email (Resend + TLS SMTP), S3/MinIO storage, Stripe client
│   ├── modules/         # auth, organizations, projects, tasks, files, webhooks, audit, billing
│   ├── observability/   # Prometheus metrics, request timing, OpenTelemetry tracing
│   ├── workers/         # Celery app & tasks (invitations, webhooks, cleanup)
│   └── main.py          # FastAPI entrypoint, CORS, exception handlers, /health/*
├── alembic/             # Database migrations
├── frontend/
│   ├── src/
│   │   ├── components/  # AuthView (landing + auth), ProjectsTasksView, TeamView, WebhooksView, AuditBillingView, ErrorBoundary
│   │   ├── api.ts       # In-memory JWT + HttpOnly cookie refresh + CSRF + Idempotency-Key client
│   │   ├── styles.css   # Periwinkle, jet-black, electric-yellow & white design system
│   │   └── types.ts     # TypeScript domain contracts
│   └── vite.config.ts
├── tests/               # unit/, security/, integration/, e2e/
├── compose.yml          # Full Docker stack
├── compose.dev.yml      # Local backing services (Postgres, Redis, MinIO, Mailpit)
├── vercel.json          # Vercel Services multi-service routing
├── LICENSE              # MIT License (Vitalii Zadorozhnyi & Ishita Das)
└── NOTICE               # Upstream and derivative attribution
```

---

## License & Acknowledgements

Licensed under the **MIT License**. See [LICENSE](LICENSE) and [NOTICE](NOTICE) for full copyright and attribution details.
- Backend architecture & core API: **Vitalii Zadorozhnyi** ([`snakyv/tenantflow-api`](https://github.com/snakyv/tenantflow-api))
- Web frontend, security hardening, email integration & Vercel deployment: **Ishita Das**
