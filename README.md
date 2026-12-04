# Contractor Grievance Redressal Portal

A full-stack Contractor Grievance Redressal Web Application built for road and infrastructure projects. Contractors submit package-linked grievances that are routed across a 3-tier escalation hierarchy (`Package Engineer → Project Director → Chief Engineer`), tracked against an IST working-day SLA engine, paused automatically while awaiting contractor clarifications, and audited at the field level.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Problem Statement](#2-problem-statement)
3. [Features](#3-features)
4. [Technology Stack & Rationale](#4-technology-stack--rationale)
5. [System Architecture](#5-system-architecture)
6. [Project Folder Structure](#6-project-folder-structure)
7. [Database Schema & ER Diagram](#7-database-schema--er-diagram)
8. [Installation Requirements](#8-installation-requirements)
9. [Environment Variable Setup](#9-environment-variable-setup)
10. [One-Command Startup (Docker Compose)](#10-one-command-startup-docker-compose)
11. [Demo Accounts & Sample Data](#11-demo-accounts--sample-data)
12. [Application Screenshots](#12-application-screenshots)
13. [API Documentation](#13-api-documentation)
14. [Business Rules, SLA Calculations & Assumptions](#14-business-rules-sla-calculations--assumptions)
15. [Security & Authorization](#15-security--authorization)
16. [Automated Testing](#16-automated-testing)
17. [Deployment (Vercel + MongoDB Atlas)](#17-deployment-vercel--mongodb-atlas)
18. [Known Limitations & Edge Cases](#18-known-limitations--edge-cases)
19. [Future Improvements](#19-future-improvements)

---

## 1. Project Overview

The Contractor Grievance Portal manages contractual and site grievances (payment delays, RFI/inspection delays, drawing approvals, land/site hindrances, utility shifting, extension of time) from initial submission to resolution, acceptance, or automated closure. All deadlines, pauses, escalations, and timestamps are calculated in **Indian Standard Time (`Asia/Kolkata`, UTC+05:30)** using a deterministic working-day calendar stored in MongoDB.

---

## 2. Problem Statement

On multi-package highway and infrastructure projects, contractor grievances frequently stall when:
- Submissions are routed informally via email without package/category accountability.
- Deadlines ignore local working calendars (Sundays, 2nd & 4th Saturdays, national holidays, 18:00 IST cutoff).
- Clocks keep running even when an officer is waiting on missing contractor documents.
- Escalations rely on manual follow-ups rather than restart-safe background jobs.
- Internal officer deliberations risk leaking to external contractors.

This system enforces deterministic routing, pause-aware SLAs, idempotent automated escalation, strict contractor isolation, and immutable field-level auditing.

---

## 3. Features

- **Package & Category Routing (`routing`)**: Maps `(packageId, category)` to Level 1, Level 2, and Level 3 officers, snapshotting routed officers onto each grievance at creation so later routing changes never alter in-flight tickets.
- **IST Working-Day & Working-Hour SLA Engine (`lib/workcal.ts`, `lib/sla.ts`)**:
  - Default SLAs: L1 Acknowledge `2` working days, L1 Resolve `7` working days, L2 `5` working days, L3 `5` working days.
  - Excludes Sundays, 2nd & 4th Saturdays, and database-configured holidays.
  - Enforces the `18:00 IST` daily submission cutoff.
  - Supports **Variant A** (high-value threshold skips L1), **Variant B** (09:30–18:00 working-hours SLA), **Variant C** (single normal reopen; 2nd dispute escalates straight to L3 with a 3-working-day SLA), and **Variant D** (leave & alternate officer routing).
- **Clock Pause & Resume**: Requesting information from a contractor pauses the SLA clock (`Awaiting contractor`) and shifts both acknowledgement and resolution deadlines forward by the elapsed working time once the contractor replies, preserving original deadlines.
- **Idempotent Automatic Escalation**: Driven by `/api/cron/escalate` (Vercel Cron / GitHub Actions / Docker cron sidecar), throttled page sweeps (`maybeSweep()`), and pre-action checks (`sweepOne()`), protected by optimistic locking (`version` + `nextDueAt` CAS) and deterministic unique keys so concurrent sweeps never double-escalate.
- **Test Clock (`lib/clock.ts`)**: Admin time-travel controls in MongoDB to simulate future IST timestamps and immediately trigger escalation sweeps in demo/dev deployments.
- **Internal Notes & Attachment Privacy**: Internal notes and internal files (`internal: true`) are filtered inside MongoDB queries and code across UI pages, API endpoints, attachment downloads (`404` for contractors), audit history, PDF letters, and Excel exports.
- **Duplicate Grievance Detection (`lib/similarity.ts`)**: Live subject similarity checking (word Jaccard + character-bigram Sørensen–Dice with numeric bill/RFI differentiation) across the same contractor company, package, and category within the configurable window (default 30 calendar days), offering one-click linking.
- **Notifications (`outbox`)**: Writes in-app and queued email records for status transitions, escalations, breaches, and auto-closures.
- **Executive Dashboard (`lib/stats.ts`)**: Displays KPI totals, category and ageing bucket charts, open grievances by level × category, officer SLA breach rates, and average working-day resolution time.
- **PDF & Excel Exports (`lib/exporters.ts`)**: Generates formal A4 PDF acknowledgement letters (`/api/grievances/[id]/ack-letter`) and multi-column Excel grievance registers (`/api/export/register`).
- **Immutable Audit Trail (`lib/audit.ts`)**: Field-level diffs (`oldValue`, `newValue`, `actorId`, `at`) on all grievance and admin changes; read-only via UI and `GET /api/admin/audit`.

---

## 4. Technology Stack & Rationale

| Layer | Technology | Why It Was Chosen |
|---|---|---|
| Framework | **Next.js 16 (App Router, TypeScript)** | Unified full-stack SSR React Server Components + REST route handlers with zero separate backend deployment overhead on Vercel. |
| Styling | **Tailwind CSS 4** | Utility-first CSS with `@theme` design tokens, crisp responsive layouts, and print media styling without runtime CSS-in-JS overhead. |
| Database | **MongoDB (`mongodb` v6 official driver)** | Schema flexibility for embedded `assignments`, `pauses`, and `routed` snapshots alongside atomic single-document CAS (`version` + `$inc`) and sparse/partial unique indexes. |
| Auth | **JWT (`jose` HS256) + `bcryptjs`** | Edge-compatible, stateless signed `httpOnly` session cookies validated against active MongoDB user records on every request. |
| Exports | **`exceljs` & `pdf-lib`** | Pure JS/TS generation of `.xlsx` registers and A4 `.pdf` acknowledgement letters inside serverless functions without native binaries. |
| Testing | **Vitest & `mongodb-memory-server`** | Fast TypeScript unit testing for pure calendar/SLA/security logic plus real MongoDB concurrency integration tests. |

---

## 5. System Architecture

```mermaid
flowchart TB
  subgraph Client["Browser (React / Next.js App Router)"]
    UI["App Pages: /grievances, /dashboard, /notifications, /admin/*"]
    Forms["Client Components: ActionPanel, NewGrievanceForm, AdminForm, LoginForm"]
  end

  subgraph NextServer["Next.js Server (SSR + Route Handlers)"]
    Auth["lib/auth.ts (JWT cookie + active user RBAC)"]
    API["app/api/* (REST JSON & FormData endpoints)"]
    Domain["Business Logic: lib/grievances.ts, lib/sla.ts, lib/workcal.ts, lib/similarity.ts"]
    Aux["Cross-cutting: lib/clock.ts, lib/audit.ts, lib/notify.ts, lib/exporters.ts, lib/stats.ts"]
  end

  subgraph Schedulers["External & Local Schedulers"]
    VCron["Vercel Cron (vercel.json)"]
    GHAction["GitHub Actions (deploy/github-escalation-cron.yml)"]
    DCron["Docker Cron Sidecar (docker-compose.yml)"]
  end

  subgraph Mongo["MongoDB (Atlas or Local Container)"]
    DB[("12 Collections: users, packages, routing, holidays, leaves, grievances, messages, attachments, outbox, audit, settings, counters")]
  end

  UI -->|"SSR Server Components"| Auth
  Forms -->|"fetch JSON / FormData"| API
  Auth --> Domain
  API --> Auth
  API --> Domain
  Domain --> Aux
  Domain -->|"CAS updates & filtered queries"| DB
  Aux -->|"audit, outbox, clock, stats"| DB
  VCron -->|"GET/POST /api/cron/escalate (Bearer CRON_SECRET)"| API
  GHAction -->|"POST /api/cron/escalate (Bearer CRON_SECRET)"| API
  DCron -->|"POST /api/cron/escalate (Bearer CRON_SECRET)"| API
```

### Layer Responsibilities

- **Frontend (`app/(app)/*`, `app/login`, `app/setup`, `components/*`)**: Server Components fetch role-filtered data directly via `pageUser()`; Client Components handle interactive forms, duplicate checks, file uploads, and optimistic refreshes.
- **API Layer (`app/api/*`)**: Thin wrappers using `route()` (`lib/http.ts`) to map `HttpError` (`400`, `401`, `403`, `404`, `409`) to JSON responses, validate payloads, enforce `requireUser(...roles)`, and delegate to `lib/*`.
- **Business Logic (`lib/workcal.ts`, `lib/sla.ts`, `lib/grievances.ts`)**: `workcal.ts` and `sla.ts` are 100% pure functions with no DB imports; `grievances.ts` coordinates persistence, optimistic concurrency (`version` CAS), routing snapshots, escalation sweeps, and visibility filtering.
- **Clock (`lib/clock.ts`)**: Centralizes all time reads (`now()`) using an offset stored in `settings._id = "clock"` when `testClockEnabled()` is active.

---

## 6. Project Folder Structure

```text
.
├── app/
│   ├── (app)/                      # Authenticated workspace shell
│   │   ├── admin/                  # Admin pages: users, packages, routing, holidays, leaves, settings, audit, clock
│   │   ├── dashboard/              # Officer/Admin analytics dashboard
│   │   ├── grievances/             # List, new submission form, and [id] detail + ActionPanel
│   │   ├── notifications/          # In-app & email outbox viewer
│   │   └── layout.tsx              # Sidebar shell, unread count, throttled sweep
│   ├── api/                        # REST API routes (auth, grievances, attachments, export, cron, admin, setup)
│   ├── login/                      # Split-screen login + non-prod demo quick-login
│   ├── setup/                      # Initial empty-database seeding UI
│   ├── globals.css                 # Tailwind CSS 4 theme tokens & print styles
│   └── layout.tsx                  # Root HTML metadata
├── components/                     # AppShell, Icons, AdminForm, ActionWidgets, ui badges/headers, fetch client
├── deploy/
│   └── github-escalation-cron.yml  # 5-minute GitHub Actions cron template
├── lib/
│   ├── audit.ts                    # Field-level diff audit writer
│   ├── auth.ts                     # JWT cookies, bcryptjs, requireUser/pageUser
│   ├── clock.ts                    # IST-aware application & test clock
│   ├── config.ts                   # Config & holiday calendar loaders
│   ├── db.ts                       # MongoClient pooling & index provisioning
│   ├── exporters.ts                # Excel register & PDF acknowledgement generator
│   ├── format.ts                   # IST date formatting helper
│   ├── grievances.ts               # Core service layer, CAS commits, escalation sweep
│   ├── http.ts                     # Error classes & route/input helpers
│   ├── notify.ts                   # Idempotent outbox notification writer
│   ├── plain.ts                    # BSON-to-JSON serializer
│   ├── seed.ts                     # Idempotent demo dataset seeder
│   ├── similarity.ts               # Jaccard + Dice duplicate subject matcher
│   ├── sla.ts                      # Pure SLA planning & state transition rules
│   ├── stats.ts                    # Dashboard aggregations
│   ├── types.ts                    # Shared TypeScript interfaces & constants
│   └── workcal.ts                  # Pure IST working-day / working-hour calculator
├── scripts/
│   ├── docker-entrypoint.sh        # Container boot auto-seed + Next.js start
│   └── seed.ts                     # CLI seed script (`npm run seed`)
├── tests/
│   ├── escalation.db.test.ts       # MongoDB end-to-end escalation & concurrency tests
│   ├── security-and-api.test.ts    # RBAC, isolation, privacy, upload & API route tests
│   ├── sla.test.ts                 # Pure SLA rule & transition unit tests
│   └── workcal.test.ts             # Working-day/hour calendar unit tests
├── Dockerfile                      # Multi-stage production container build
├── docker-compose.yml              # One-command app + MongoDB + cron sidecar stack
├── vercel.json                     # Vercel daily cron schedule
└── package.json
```

---

## 7. Database Schema & ER Diagram

All 12 collections reside in the database configured by `MONGODB_DB` (default `grievance_portal`). Indexes are created automatically on first connection in `ensureIndexes()` (`lib/db.ts`).

```mermaid
erDiagram
  users ||--o{ leaves : "officerId / alternateId"
  users ||--o{ grievances : "contractorId / currentOfficerId"
  users ||--o{ outbox : "userId"
  users ||--o{ audit : "actorId"
  packages ||--o{ routing : "packageId"
  packages ||--o{ grievances : "packageId"
  routing }o--|| users : "level1 / level2 / level3"
  grievances ||--o{ messages : "grievanceId"
  grievances ||--o{ attachments : "grievanceId"
  grievances ||--o{ outbox : "grievanceId"
  grievances ||--o{ audit : "grievanceId"
  messages }o--o{ attachments : "attachmentIds"

  users {
    ObjectId _id PK
    string email UK
    string name
    string role "contractor|officer|admin"
    string company "nullable"
    string designation "nullable"
    ObjectId alternateId FK "nullable"
    string passwordHash
    boolean active
    Date createdAt
  }
  packages {
    ObjectId _id PK
    string code UK
    string name
    string company
    boolean active
  }
  routing {
    ObjectId _id PK
    ObjectId packageId FK
    string category "UK with packageId"
    ObjectId level1 FK
    ObjectId level2 FK
    ObjectId level3 FK
    Date updatedAt
  }
  holidays {
    ObjectId _id PK
    string date UK "YYYY-MM-DD IST"
    string name
  }
  leaves {
    ObjectId _id PK
    ObjectId officerId FK
    string from "YYYY-MM-DD"
    string to "YYYY-MM-DD"
    ObjectId alternateId FK
    string reason
  }
  grievances {
    ObjectId _id PK
    string number UK "GRV-YYYY-NNNNN"
    ObjectId contractorId FK
    string company
    ObjectId packageId FK
    string packageCode
    string category
    string status
    number level "1|2|3"
    ObjectId currentOfficerId FK
    Date nextDueAt
    Date autoCloseAt
    boolean breached
    number version "CAS lock"
  }
  messages {
    ObjectId _id PK
    ObjectId grievanceId FK
    ObjectId authorId FK
    string kind
    boolean internal
    string body
    ObjectId[] attachmentIds
    Date createdAt
  }
  attachments {
    ObjectId _id PK
    ObjectId grievanceId FK
    string filename
    string contentType
    number size
    Binary data
    boolean internal
    ObjectId uploadedBy FK
    Date uploadedAt
  }
  outbox {
    ObjectId _id PK
    string key UK "partial string"
    ObjectId userId FK
    string channel "email|in_app"
    string event
    ObjectId grievanceId FK
    boolean read
    string status "queued|sent"
    Date createdAt
  }
  audit {
    ObjectId _id PK
    string key UK "partial string"
    Date at
    ObjectId actorId FK "nullable for system"
    string actorRole "contractor|officer|admin|system"
    string entity
    string entityId
    ObjectId grievanceId FK "nullable"
    string action
    string field "nullable"
    any oldValue
    any newValue
    boolean internal
  }
  settings {
    string _id PK "config|clock|sweep-lease"
  }
  counters {
    string _id PK "grievance-YYYY"
    number seq
  }
```

### Collection Reference

| Collection | Purpose | Key Fields & Types | Indexes & Unique Constraints | Security Considerations |
|---|---|---|---|---|
| `users` | Portal accounts & role metadata | `_id: ObjectId`, `email: string`, `name: string`, `role: "contractor" \| "officer" \| "admin"`, `company?: string \| null`, `designation?: string \| null`, `alternateId?: ObjectId \| null`, `passwordHash: string`, `active: boolean`, `createdAt: Date` | `{ email: 1 }` (**unique**) | `passwordHash` is bcrypt-hashed (`cost=10`) and projected out of API/UI reads. Deactivated users (`active: false`) are rejected in `getSession()`. |
| `packages` | Road work contract packages | `_id: ObjectId`, `code: string`, `name: string`, `company: string`, `active: boolean` | `{ code: 1 }` (**unique**) | Contractors can only submit grievances against active packages matching their own `company`. |
| `routing` | Officer hierarchy per package & category | `_id: ObjectId`, `packageId: ObjectId`, `category: Category`, `level1: ObjectId`, `level2: ObjectId`, `level3: ObjectId`, `updatedAt: Date` | `{ packageId: 1, category: 1 }` (**unique**) | Admin-only write access. Copied onto grievances at creation (`routed`). |
| `holidays` | Non-working public holidays (IST) | `_id: ObjectId`, `date: string (YYYY-MM-DD)`, `name: string` | `{ date: 1 }` (**unique**) | Admin-only management; read by `getCalendar()`. |
| `leaves` | Officer leave periods & alternates (Variant D) | `_id: ObjectId`, `officerId: ObjectId`, `from: string`, `to: string`, `alternateId: ObjectId`, `reason?: string` | `{ officerId: 1, from: 1 }` | Admin-only; both `officerId` and `alternateId` must be active officers/admins. |
| `grievances` | Core grievance tickets, SLA state & assignments | `_id: ObjectId`, `number: string`, `contractorId: ObjectId`, `contractorName: string`, `company: string`, `packageId: ObjectId`, `packageCode: string`, `packageName: string`, `category: Category`, `subject: string`, `description: string`, `amount: number \| null`, `reference: string \| null`, `status: Status`, `level: 1\|2\|3`, `routed: Array`, `currentOfficerId: ObjectId`, `currentOfficerName: string`, `assignments: Assignment[]`, `slaUnit: "days"\|"hours"`, `ack: Deadline\|null`, `resolve: Deadline`, `nextDueAt: Date\|null`, `pausedAt: Date\|null`, `pauses: Pause[]`, `acknowledgedAt: Date\|null`, `breached: boolean`, `breachedAt: Date\|null`, `resolvedAt: Date\|null`, `firstResolvedAt: Date\|null`, `resolvedAtLevel: Level\|null`, `autoCloseAt: Date\|null`, `closedAt: Date\|null`, `autoClosed: boolean`, `reopenCount: number`, `rating: number\|null`, `ratingComment: string\|null`, `linkedGrievanceIds: ObjectId[]`, `createdAt: Date`, `updatedAt: Date`, `version: number` | `{ number: 1 }` (**unique**), `{ nextDueAt: 1 }`, `{ status: 1, autoCloseAt: 1 }`, `{ company: 1, createdAt: -1 }`, `{ "assignments.officerId": 1 }` | Enforces company-level isolation (`visibilityFilter`), optimistic locking via `version`, and never stores internal notes directly. |
| `messages` | Public conversation & internal officer notes | `_id: ObjectId`, `grievanceId: ObjectId`, `authorId: ObjectId`, `authorName: string`, `authorRole: Role`, `kind: MessageKind`, `internal: boolean`, `body: string`, `attachmentIds: ObjectId[]`, `createdAt: Date` | `{ grievanceId: 1, createdAt: 1 }` | Contractor queries filter `{ internal: false }` in MongoDB and in code. |
| `attachments` | Binary file uploads (up to 4 MB total/upload) | `_id: ObjectId`, `grievanceId: ObjectId`, `filename: string`, `contentType: string`, `size: number`, `data: Binary`, `internal: boolean`, `uploadedBy: ObjectId`, `uploadedByName: string`, `uploadedAt: Date` | `{ grievanceId: 1 }` | Contractors receive `404` for `internal: true` files; downloads include `nosniff`, `attachment`, and sandbox CSP headers. |
| `outbox` | Queued email & in-app notification records | `_id: ObjectId`, `key?: string`, `userId: ObjectId`, `to: string`, `channel: "email"\|"in_app"`, `event: string`, `subject: string`, `body: string`, `grievanceId?: ObjectId\|null`, `grievanceNumber?: string\|null`, `createdAt: Date`, `read: boolean`, `status: "queued"\|"sent"` | `{ userId: 1, createdAt: -1 }`, `{ key: 1 }` (**unique**, partial string filter) | Deterministic `key` prevents duplicate notifications on concurrent escalation sweeps; users can only read/mark their own rows (except admin `all=1` view). |
| `audit` | Immutable field-level audit log | `_id: ObjectId`, `key?: string`, `at: Date`, `actorId: ObjectId\|null`, `actorName: string`, `actorRole: Role\|"system"`, `entity: string`, `entityId: string`, `grievanceId?: ObjectId\|null`, `action: string`, `field: string\|null`, `oldValue: unknown`, `newValue: unknown`, `internal: boolean` | `{ grievanceId: 1, at: 1 }`, `{ at: -1 }`, `{ key: 1 }` (**unique**, partial string filter) | No update or delete API endpoints exist. Contractor grievance history filters `internal: false`. |
| `settings` | Singleton docs for config, test clock, sweep lease | `_id: "config" \| "clock" \| "sweep-lease"`, plus config/offset/lease fields | Primary `_id` | Admin-only read/write via `/api/admin/settings` and `/api/admin/clock`. |
| `counters` | Atomic annual grievance number sequence | `_id: "grievance-YYYY"`, `seq: number` | Primary `_id` | Incremented atomically with `findOneAndUpdate($inc)`. |

---

## 8. Installation Requirements

- **Node.js** `>= 20` (tested with Node `v22` in Docker)
- **npm** `>= 10`
- **MongoDB** `7.x` (local instance, Docker container, or MongoDB Atlas cluster)
- **Docker & Docker Compose** (optional, required only for one-command containerized startup)

---

## 9. Environment Variable Setup

Copy `.env.example` to `.env.local` for local development (never commit `.env.local`):

```bash
cp .env.example .env.local
```

| Variable | Required | Default | Description |
|---|---|---|---|
| `MONGODB_URI` | Yes | — | MongoDB connection string (e.g. `mongodb://127.0.0.1:27017` or Atlas `mongodb+srv://...`) |
| `MONGODB_DB` | No | `grievance_portal` | Target MongoDB database name |
| `AUTH_SECRET` | Yes (prod) | `dev-only-secret-change-me` (dev only) | Long random secret (`openssl rand -hex 32`) used to sign HS256 JWT cookies; required in production |
| `CRON_SECRET` | Yes (cron) | — | Bearer token authenticating `/api/cron/escalate` requests |
| `ENABLE_TEST_CLOCK` | No | `false` in prod, auto-on in `next dev` | Set to `"true"` to enable `/admin/clock` and demo quick-login cards in production/evaluation builds |

---

## 10. One-Command Startup (Docker Compose)

The repository includes `Dockerfile`, `docker-compose.yml`, `.dockerignore`, and `scripts/docker-entrypoint.sh` to start the application, MongoDB, automatic demo seeding, and a 60-second background escalation cron sidecar with one command:

```bash
docker compose up --build
```

What this starts:
1. **`mongo`** (`mongo:7`): Persists database data in the `mongo_data` Docker volume and passes healthchecks before starting the app.
2. **`app`**: Builds the Next.js production app, automatically runs `npx tsx scripts/seed.ts` on startup (idempotent—seeds only if `users` is empty), and serves the portal on `http://localhost:3000`.
3. **`escalation-cron`**: Lightweight `curl` loop calling `POST http://app:3000/api/cron/escalate` every 60 seconds with `CRON_SECRET` so SLA escalations and auto-closures execute even when no browser is open.

To stop without deleting data:
```bash
docker compose down
```

To stop and wipe the database volume for a clean reset:
```bash
docker compose down -v
```

### Local Non-Docker Startup

```bash
npm install
cp .env.example .env.local   # Configure MONGODB_URI, AUTH_SECRET, CRON_SECRET
npm run seed                 # Optional: or click "Load demo data" on /setup
npm run dev                  # http://localhost:3000
```

---

## 11. Demo Accounts & Sample Data

Seeding (`npm run seed` or `/setup`) loads 11 users, 2 packages (`PKG-01`, `PKG-02`), full routing across all 7 categories, and fixed Indian national holidays for 2026–2027. Every demo account uses password **`demo1234`**:

| Email | Role | Company / Designation |
|---|---|---|
| `admin@portal.test` | Admin | System Administrator |
| `abc@contractor.test` | Contractor | ABC Infra Pvt Ltd (`PKG-01`) |
| `abc2@contractor.test` | Contractor | ABC Infra Pvt Ltd (`PKG-01`) |
| `xyz@contractor.test` | Contractor | XYZ Constructions Ltd (`PKG-02`) |
| `pe1@portal.test` | Officer (L1) | Package Engineer, `PKG-01` (alternate: `ape@portal.test`) |
| `pe2@portal.test` | Officer (L1) | Package Engineer, `PKG-02` (alternate: `ape@portal.test`) |
| `ape@portal.test` | Officer | Assistant Package Engineer (L1 alternate) |
| `pd@portal.test` | Officer (L2) | Project Director (alternate: `dpd@portal.test`) |
| `dpd@portal.test` | Officer | Deputy Project Director (L2 alternate) |
| `ce@portal.test` | Officer (L3) | Chief Engineer (alternate: `se@portal.test`) |
| `se@portal.test` | Officer | Superintending Engineer (L3 alternate) |

Reset demo data at any time locally:
```bash
npm run seed -- --reset
```

---

## 12. Application Screenshots

To include real screenshots in your submission:
1. Start the application (`docker compose up --build` or `npm run dev`) and sign in via `/login`.
2. Capture screenshots from the live browser into `docs/screenshots/` (e.g., `login.png`, `grievances-list.png`, `grievance-detail.png`, `dashboard.png`, `admin-clock.png`).
3. Embed them here using standard Markdown image syntax, for example:
   ```markdown
   ![Executive Dashboard](docs/screenshots/dashboard.png)
   ```

---

## 13. API Documentation

All JSON errors follow `{ "error": "<message>" }` with standard HTTP codes (`400`, `401`, `403`, `404`, `409`, `500`).

| Method & Path | Auth Role | Request Body / Params | Response / Notes |
|---|---|---|---|
| `POST /api/auth/login` | Public | `{ email, password }` | Sets `httpOnly` `gp_session` JWT cookie; returns `{ ok: true, role }`. |
| `POST /api/auth/logout` | Public | — | Clears `gp_session` cookie. |
| `POST /api/setup/seed` | Public (empty DB only) | — | Seeds demo data; returns `409` once any user exists. |
| `GET /api/grievances` | Any authenticated | — | Runs `maybeSweep()`, returns role-filtered grievances (limit 500). |
| `POST /api/grievances` | `contractor` | `multipart/form-data` (`packageId`, `category`, `subject`, `description`, `amount?`, `reference?`, `linkToId?`, `ignoreDuplicates?`, `files[]`) | Validates ≤ 4 MB combined upload, checks duplicates (`409`), creates grievance or links submission. |
| `GET /api/grievances/duplicates` | `contractor` | Query: `packageId`, `category`, `subject` | Returns matching grievances within `duplicateWindowDays`. |
| `GET /api/grievances/[id]` | Visible user | Path `id` | Sweeps grievance, returns `{ grievance, messages, attachments, history }` (public-only for contractors). |
| `POST /api/grievances/[id]/actions` | Visible user | `multipart/form-data` (`action`, `body?`, `rating?`, `files[]`) | Executes `acknowledge`, `start_review`, `request_info`, `contractor_reply`, `comment`, `internal_note`, `resolve`, `accept`, `dispute`, `rate`. |
| `GET /api/grievances/[id]/ack-letter` | Visible user | Path `id` | Returns `application/pdf` acknowledgement letter once acknowledged. |
| `GET /api/attachments/[id]` | Visible user | Path `id` | Streams attachment with `nosniff` & sandbox CSP; returns `404` to contractors on internal files. |
| `GET /api/export/register` | Any authenticated | — | Downloads `.xlsx` register scoped to caller's visibility (never includes internal note content). |
| `GET /api/dashboard` | `officer`, `admin` | — | Returns KPI totals, category/level matrix, ageing buckets, officer breach rates, avg resolution time. |
| `GET /api/notifications` | Any authenticated | — | Lists caller's latest 300 `outbox` rows. |
| `POST /api/notifications` | Any authenticated | `{ ids?: string[], all?: boolean }` | Marks caller's in-app notifications read. |
| `GET/POST /api/cron/escalate` | `Bearer CRON_SECRET` or `admin` | — | Runs `runSweep()`, returning `{ escalated, breached, closed, at }`. |
| `GET/POST /api/admin/users` | `admin` | `POST`: `{ name, email, password, role, company?, designation?, alternateId? }` | Lists users (no hashes) / creates user with email & alternate validation. |
| `PATCH /api/admin/users/[id]` | `admin` | `{ name?, designation?, company?, role?, active?, alternateId?, password? }` | Updates user; prevents self-deactivation and self-alternate loops. |
| `POST /api/admin/packages` | `admin` | `{ code, name, company }` | Creates active package (`code` uppercase, 2–40 chars). |
| `PATCH /api/admin/packages/[id]` | `admin` | `{ name?, company?, active? }` | Updates package metadata or active status. |
| `PUT /api/admin/routing` | `admin` | `{ packageId, category, level1, level2, level3 }` | Upserts routing (`category: "*"` applies to all 7 categories). |
| `POST/DELETE /api/admin/holidays` | `admin` | `POST`: `{ date, name }`, `DELETE`: `?id=` | Adds or removes IST holiday dates (`YYYY-MM-DD`). |
| `POST/DELETE /api/admin/leaves` | `admin` | `POST`: `{ officerId, alternateId, from, to, reason? }`, `DELETE`: `?id=` | Records/deletes leave periods for active officers/admins. |
| `GET/PUT /api/admin/settings` | `admin` | `Config` JSON | Reads/updates Variants A–D and SLA/window thresholds (`1–365`). |
| `GET /api/admin/audit` | `admin` | Query: `entity?`, `page?` | Read-only paginated audit log (`100` rows/page). No write/delete methods exist. |
| `GET/POST /api/admin/clock` | `admin` | `POST`: `{ set? \| addMinutes? \| reset? }` | Manages simulated IST clock (only active when test clock is enabled) and immediately runs `runSweep()`. |

---

## 14. Business Rules, SLA Calculations & Assumptions

### Implemented Rules

1. **Timezone & Working Days (`lib/workcal.ts`)**:
   - All date calculations use `Asia/Kolkata` (`UTC+05:30`, no DST).
   - Non-working days: all **Sundays**, **2nd and 4th Saturdays** of each month, and dates stored in `holidays`. (1st, 3rd, and 5th Saturdays are working days.)
2. **18:00 IST Cutoff & Day-Mode Deadlines**:
   - Grievances submitted on a working day at or before `18:00:00` IST start counting from that day; submissions after `18:00` IST or on a non-working day start counting on the next working day.
   - Day-mode deadlines expire at `23:59:59.999 IST` of the Nth working day after the start day.
3. **Working-Hours Mode — Variant B (`09:30–18:00 IST`)**:
   - Counts working minutes within `09:30–18:00` (`510` minutes = `1` working day). Pauses are measured in exact working minutes between `pausedAt` and `resumedAt`.
4. **Pause & Resume (`Awaiting contractor`)**:
   - Calling `request_info` stops the clock (`nextDueAt = null`) and records `pausedAt`.
   - When the contractor replies (`contractor_reply`), `pausedAmount()` calculates elapsed working days (or working minutes in Variant B) and shifts both `ack.dueAt` and `resolve.dueAt` forward while preserving `originalDueAt`.
   - Same-day pause and resume in day mode adds `0` working days.
5. **Escalation & Breach**:
   - A deadline is missed strictly after it passes (`now > due`).
   - Missed L1 acknowledgement or resolution escalates to L2 with a fresh 5-working-day deadline from `now`.
   - Missed L2 resolution escalates to L3 with a fresh 5-working-day deadline from `now`.
   - Missed L3 resolution marks `breached: true`, sets `breachedAt`, stops `nextDueAt`, notifies admins/contractor/officer, and keeps the grievance actionable for final resolution.
6. **Reopen, Auto-Close & Variant C**:
   - Resolving sets `autoCloseAt` to `10` working days ahead (always working days, even if Variant B is on).
   - Contractors may accept (with optional 1–5 rating) or dispute within `reopenWindowDays` (`10` working days).
   - Without Variant C, disputes return to `resolvedAtLevel` with unlimited reopens. With Variant C, a 2nd dispute escalates straight to Level 3 with `reopenL3` (`3` working days), and a 3rd dispute is refused.
7. **Concurrent Requests**:
   - Grievance updates use optimistic concurrency (`{ _id, version }` + `$inc: { version: 1 }`), returning HTTP `409` on user race conflicts and silently skipping in background sweeps (`quietOnConflict: true`).
   - Escalation/auto-close audit and outbox writes include deterministic `key` values backed by unique MongoDB partial indexes.
8. **Duplicate Detection**:
   - Checks same `company`, `packageId`, and `category` within `duplicateWindowDays` (`30` calendar days). Similarity `max(jaccard, dice) >= 0.5` triggers a duplicate match, halved when both subjects contain non-overlapping numeric tokens (e.g., `RA bill 14` vs `RA bill 15`).

### Assumptions Requiring Confirmation for Production Use

- **External Email Delivery**: The `outbox` collection records emails with `status: "queued"` for evaluation; an SMTP/SES/Resend worker must be attached to actually transmit emails externally.
- **Attachment Virus Scanning & Size**: Files up to 4 MB combined per upload are stored directly in MongoDB `Binary` fields to keep Vercel stateless; larger engineering drawings or AV scanning would require object storage (e.g., S3) and signed URLs.
- **Escalation Catch-Up Window**: When the test clock or a delayed cron jumps far ahead across multiple levels in one sweep, each escalated tier starts its fresh SLA from the sweep timestamp `at` rather than backdating missed intermediate tiers.

---

## 15. Security & Authorization

- **Password Hashing**: `bcryptjs` with cost factor `10`.
- **Session Cookies**: HS256 JWTs signed via `jose` (`AUTH_SECRET`), `httpOnly: true`, `sameSite: "lax"`, `secure: true` in production, `12h` expiry. `getSession()` verifies user existence and `active: true` in MongoDB on every request.
- **Role-Based Access Control**:
  - `contractor`: Company-isolated (`{ company: user.company }`), can only create/view/reply/comment/accept/dispute/rate their company's grievances.
  - `officer`: Views grievances where they appear in `assignments.officerId`; only `currentOfficerId` (or `admin`) can execute officer state transitions (`acknowledge`, `start_review`, `request_info`, `resolve`, `comment`). Any assigned/staff officer can add internal notes.
  - `admin`: Full configuration, routing, user management, audit log, and test clock access.
- **Internal Note Isolation**: Filtered at the MongoDB query level (`{ internal: false }`) and in application code across pages, JSON APIs, attachment downloads (`404`), audit logs, Excel exports, and PDF letters.
- **Download & Cron Hardening**: Attachments serve with `X-Content-Type-Options: nosniff`, `Content-Disposition: attachment`, and `Content-Security-Policy: default-src 'none'; sandbox`. `/api/cron/escalate` validates `CRON_SECRET` via `crypto.timingSafeEqual` or an active admin session.

---

## 16. Automated Testing

Run the full test suite and typechecker:

```bash
npm run typecheck
npm test
```

### Test Suites

| File | Scope | Database Required |
|---|---|---|
| `tests/workcal.test.ts` | Sundays, 2nd/4th Saturdays, holidays, IST vs UTC, 18:00 cutoff, pauses, Variant B working hours, ageing | No |
| `tests/sla.test.ts` | Creation SLAs, Variant A/C, escalation & breach planning, pause/resume, status transitions, duplicate similarity | No |
| `tests/security-and-api.test.ts` | RBAC (`401`/`403`), inactive/forged JWT rejection, contractor isolation, internal-note/attachment/Excel privacy, 4 MB combined upload limit, `CRON_SECRET` auth, audit immutability, admin payload validation | No (mocked DB & `next/headers`) |
| `tests/escalation.db.test.ts` | End-to-end L1→L2→L3→Breach, 8 concurrent sweeps escalating once, pause/resume, routing immutability, Variant D leave alternates, internal notes, auto-close, duplicates, contractor isolation, Variant C reopen | Yes (`MONGODB_TEST_URI` or `mongodb-memory-server`) |

### Latest Verified Results

- **`npm run typecheck`** (`tsc --noEmit`): **Passed** (`exit 0`).
- **`npm test`** (`vitest run`): **55 passed | 10 skipped (65 total)**
  - `tests/workcal.test.ts`: **26 passed**
  - `tests/sla.test.ts`: **20 passed**
  - `tests/security-and-api.test.ts`: **9 passed**
  - `tests/escalation.db.test.ts`: **10 skipped** in sandbox because `mongodb-memory-server` could not open `package.json` above the workspace boundary (`EPERM`); run with `MONGODB_TEST_URI` pointing to a running MongoDB instance (e.g. `mongodb://127.0.0.1:27017`) to execute all 10 integration tests:
    ```bash
    MONGODB_TEST_URI=mongodb://127.0.0.1:27017 npm test
    ```

---

## 17. Deployment (Vercel + MongoDB Atlas)

1. **MongoDB Atlas**: Create a cluster, add a database user, and allow Vercel's egress (`0.0.0.0/0` in Network Access). Copy your `mongodb+srv://...` URI.
2. **Vercel Import**: Import the repository in Vercel (`Next.js` detected automatically).
3. **Environment Variables** in Vercel Project Settings:
   - `MONGODB_URI`
   - `MONGODB_DB=grievance_portal`
   - `AUTH_SECRET` (generate with `openssl rand -hex 32`)
   - `CRON_SECRET` (generate with `openssl rand -hex 32`)
   - `ENABLE_TEST_CLOCK=true` (**only** on demo/evaluation deployments; omit or set `false` in real production)
4. **Seed**: Visit `/setup` after first deploy and click **Load demo data**.
5. **Scheduled Escalation**:
   - `vercel.json` schedules `/api/cron/escalate` daily (`0 0 * * *`, Hobby plan limit).
   - For **5-minute escalations**, copy `deploy/github-escalation-cron.yml` to `.github/workflows/escalation-cron.yml` and set GitHub repository secrets `APP_URL` and `CRON_SECRET`.

---

## 18. Known Limitations & Edge Cases

- **No External Email Transport**: Notifications are stored in MongoDB `outbox` (`status: "queued"`) rather than dispatched over SMTP.
- **No In-App Login Rate Limiting**: Repeated failed logins are not throttled at the route level (rely on platform/WAF rate limiting in production).
- **Attachment Storage Ceiling**: MongoDB 16 MB BSON limit and Vercel ~4.5 MB payload cap restrict uploads to 4 MB combined per submission/action.
- **Deactivated Routed Officers**: If an officer is deactivated after a routing rule is saved, `resolveAssignee()` only switches to an alternate when Variant D leave is active; admins should update routing rules when officers leave permanently.

---

## 19. Future Improvements

- Wire `outbox` `channel: "email"` documents to an asynchronous SMTP / Resend / AWS SES worker with retry tracking.
- Offload attachments to S3 / Cloudflare R2 via pre-signed URLs to support large CAD drawings and antivirus scanning.
- Add login brute-force throttling / account lockout and optional SSO/OAuth for internal officers.
- Add multi-column server-side pagination and CSV/PDF summary reports on `/grievances`.
