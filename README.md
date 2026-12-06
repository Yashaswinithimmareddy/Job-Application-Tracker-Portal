# Job Application Tracker Portal

A full-stack, modular **Job Application Tracker Portal** built with **Next.js + Tailwind CSS**, **NestJS + Prisma + PostgreSQL**, **BullMQ + Redis** (with `.ics` calendar reminder generation), **FastAPI NLP** (JD keyword extraction & resume match scoring), and **Docker Compose** (including MinIO S3-compatible document storage).

Also includes a **zero-dependency Local Execution Runner** (`local-runner/`) powered by Node.js built-in `node:sqlite` and Python 3 standard library / Flask so the full workflow can be executed and verified immediately on any machine without Docker, PostgreSQL, or Redis.

---

## Architecture & Repository Layout

```text
├── apps/
│   ├── web/            # Next.js (App Router) + Tailwind CSS + Recharts + PWA + Playwright E2E
│   ├── api/            # NestJS + Prisma (PostgreSQL) + JWT Auth + BullMQ/Redis + ICS + S3/Local Docs + Jest
│   └── nlp/            # FastAPI microservice for JD keyword extraction & resume match scoring
├── infra/
│   ├── docker-compose.yml
│   ├── seed.ts
│   └── bookmarklet.js
├── local-runner/       # Standalone local execution runtime (Node node:sqlite + Python NLP + Web UI)
├── data/               # Sample CSV, JD text, resume text, and local SQLite database / uploads
└── outputs/            # Generated execution outputs: ICS files, API snapshots, NLP analysis, KPI reports
```

---

## Implemented Features (Steps 1–10)

1. **Auth & Security (`apps/api/src/auth`)**: JWT authentication (`POST /auth/register`, `POST /auth/login`), bcrypt/scrypt password hashing, Helmet, CORS, DTO validation, rate limiting, and per-user row-level ownership checks.
2. **Prisma Data Model (`apps/api/prisma/schema.prisma`)**: `User`, `Company`, `Contact`, `Application` (`Stage` enum: `SAVED`, `APPLIED`, `OA`, `SCREEN`, `TECH`, `HM`, `OFFER`, `REJECT`, `WITHDRAWN`, `ACCEPTED`), `Task`, `Document`, `Note`.
3. **Applications & Kanban Pipeline (`apps/api/src/applications`, `apps/web/app/dashboard`)**: Full CRUD, quick search & stage/source filtering, stage transitions with status notes (`PATCH /applications/:id/stage`), and interactive Kanban board.
4. **Tasks & ICS Reminders (`apps/api/src/tasks`, `apps/api/src/worker/reminder.worker.ts`)**: BullMQ delayed jobs scheduled 30 minutes prior to task `dueAt` generating RFC 5545 `.ics` calendar invites.
5. **CSV Import & Quick-Add URL Auto-Fill (`apps/api/src/import`)**: Bulk CSV upload (`POST /import/csv`), smart JD/URL heuristic auto-fill (`POST /import/quick-add`), and Chrome bookmarklet (`infra/bookmarklet.js`).
6. **NLP Keyword Extraction & Resume Matcher (`apps/nlp/app.py`)**: Extracts required technical skills from job descriptions (`POST /keywords`) and computes a weighted resume match score + skill gaps (`POST /match`).
7. **Application Detail Drawer (`apps/web/components/AppDetail.tsx`)**: Centralized tasks, notes, contacts, resume/cover document upload, and extracted skills/match score per role.
8. **Reports & Analytics (`apps/api/src/reports`, `apps/web/app/reports`)**: Stage conversion funnel, weekly application velocity chart, response rate, and offer rate KPIs.
9. **Hardening & Deployment (`infra/docker-compose.yml`, `apps/web/public/`)**: MinIO/S3 storage adapter with local fallback, PWA `manifest.webmanifest` + `sw.js`, Jest + Supertest API specs, Playwright E2E specs, and multi-container Docker Compose.

---

## Quick Start

### Option A: Docker Compose (Full Production-Like Stack)

```bash
cp .env.example .env
docker compose -f infra/docker-compose.yml up --build
```

Services:
- Web UI: `http://localhost:3000`
- NestJS API: `http://localhost:3001`
- FastAPI NLP: `http://localhost:8000`
- PostgreSQL: `localhost:5432`
- Redis: `localhost:6379`
- MinIO S3: `http://localhost:9000` (Console: `http://localhost:9001`)

### Option B: Standalone Local Execution (No Docker/Postgres/Redis Required)

Requires **Node.js 22+** and **Python 3.10+**:

```bash
# Run automated end-to-end execution, seed data, generate ICS reminders & analytics outputs
node local-runner/run_e2e.mjs

# Or start the interactive local server (API + NLP + Web Portal)
node local-runner/server.mjs
```

---

## Generated Outputs (`outputs/`)

Running `node local-runner/run_e2e.mjs` produces real execution artifacts in `outputs/`:
- `outputs/api_responses.json` — Live HTTP responses across Auth, Import, Quick-Add, Applications, Tasks, Contacts, Notes, Docs, and Reports
- `outputs/ics_reminders/*.ics` — RFC 5545 calendar reminder files scheduled 30 minutes prior to task deadlines
- `outputs/nlp_analysis.json` — Extracted JD skills, resume match percentages, and missing skill gaps
- `outputs/reports_summary.json` — Stage funnel counts, weekly velocity, and response/offer rates
- `outputs/e2e_verification_report.json` — Assertion summary across all tested endpoints and workflows
- `outputs/execution_log.txt` — Timestamped execution transcript
