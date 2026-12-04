# Contractor Grievance Portal

Contractors on a road project raise grievances against the client. Officers must resolve them within
working-day deadlines. A missed deadline moves the grievance up a level on its own.

**Stack:** Next.js 16 (App Router, TypeScript) · MongoDB (official driver) · Tailwind CSS 4 · Vitest.
Built to deploy on **Vercel** with **MongoDB Atlas**.

---

## 1. Run it locally

```bash
npm install
cp .env.example .env.local      # then fill in MONGODB_URI and AUTH_SECRET
npm run dev                     # http://localhost:3000
```

On first visit the app sees an empty database and offers **Load demo data** (or run `npm run seed`).
Every demo account uses the password **`demo1234`**:

| Email | Role |
|---|---|
| admin@portal.test | Admin |
| abc@contractor.test, abc2@contractor.test | Contractor, ABC Infra (PKG-01) |
| xyz@contractor.test | Contractor, XYZ Constructions (PKG-02) |
| pe1@portal.test / pe2@portal.test | Level 1 package engineers (PKG-01 / PKG-02) |
| ape@portal.test | Level 1 alternate |
| pd@portal.test / dpd@portal.test | Level 2 Project Director / alternate |
| ce@portal.test / se@portal.test | Level 3 Chief Engineer / alternate |

`npm run seed -- --reset` wipes every collection and reloads the demo data.

## 2. Deploy to Vercel

1. **MongoDB Atlas:** create a free cluster. Under *Database Access* add a user. Under *Network Access*
   allow `0.0.0.0/0` (Vercel's IPs are not fixed). Copy the `mongodb+srv://…` connection string.
2. Push this folder to a GitHub repository and import it in Vercel (framework is detected automatically).
3. In Vercel › Project › Settings › Environment Variables add:
   - `MONGODB_URI`: the Atlas string
   - `MONGODB_DB`: `grievance_portal`
   - `AUTH_SECRET`: a long random string (`openssl rand -hex 32`)
   - `CRON_SECRET`: another random string
   - `ENABLE_TEST_CLOCK`: `true` **only** on the demo/evaluation deployment
4. Deploy, open the site and click **Load demo data**.
5. **Escalation without anyone opening the app** (see §4): `vercel.json` registers a Vercel Cron job.
   On the Hobby plan Vercel runs it at most once a day, so also add two GitHub repository secrets,
   `APP_URL` (your Vercel URL) and `CRON_SECRET`, and copy `deploy/github-escalation-cron.yml` to
   `.github/workflows/escalation-cron.yml`. That workflow calls the sweep every 5 minutes. On Vercel Pro you
   can change the schedule in `vercel.json` to `*/5 * * * *` instead.

## 3. Tests

```bash
npm test
```

* `tests/workcal.test.ts`: working-day calculator. Sundays; 2nd and 4th Saturdays (1st, 3rd and 5th
  are working days); database holidays; the 18:00 cut-off; pauses; IST vs UTC; and the working-hours
  mode for Variant B.
* `tests/sla.test.ts`: SLA rules. Deadlines at each level, escalation timing, breach after Level 3,
  no escalation while paused, Variants A and C, and duplicate detection.
* `tests/escalation.db.test.ts`: end-to-end against a real MongoDB. L1 → L2 → L3 → Breached as the
  test clock moves; **8 sweeps in parallel escalate exactly once** (one audit row, one set of
  notifications); clock pause and deadline shift; routing edits that affect only new grievances;
  Variant D alternates; internal notes never reaching the contractor; auto-close; duplicates.
  It starts an in-memory MongoDB through `mongodb-memory-server` (it downloads `mongod` the first
  time) or uses `MONGODB_TEST_URI` if set. If neither works, the suite is skipped with a warning.

## 4. How the requirements are met

| # | Requirement | Where / how |
|---|---|---|
| 1 | Routing table | `routing` collection (package + category → officer for L1, L2, L3), edited at *Admin › Routing*. At submission the three officers are **copied onto the grievance** (`routed`), so a later routing edit never changes an existing grievance. |
| 2 | Working-day SLA | `lib/workcal.ts` (pure functions, all IST). L1 must acknowledge in 2 and resolve in 7 working days; L2 and L3 get 5 each (configurable in *Settings*). After 18:00 IST, or on a non-working day, counting starts on the next working day. A deadline is the **end of the Nth working day** after the start day: raised Mon 10:00 → acknowledge by end of Wed. |
| 3 | Clock pause | *Ask contractor for info* sets status Awaiting contractor and stops the clock. When the contractor replies, the deadline moves forward by the working days paused. Both the **original and the current** deadline are stored and shown, along with every pause. |
| 4 | Automatic escalation | `runSweep()` in `lib/grievances.ts`, driven by Vercel Cron and GitHub Actions through `/api/cron/escalate`, plus a throttled sweep on page loads and a per-grievance check before any action. State lives only in MongoDB, so a restart loses nothing. **Never twice:** every change is a compare-and-set on the grievance's `version` (and `nextDueAt`). With several servers racing, exactly one update matches. Notification and audit rows also carry deterministic unique keys. After Level 3 the grievance is marked **Breached** and stays workable. |
| 5 | Test clock | `lib/clock.ts`. Every timestamp goes through `now()`, which adds an offset stored in MongoDB, so every server copy agrees. *Admin › Test clock* offers +1 h … +2 weeks, an exact IST time and a reset; each change runs the sweep immediately. Active in `next dev`, or when `ENABLE_TEST_CLOCK=true`. |
| 6 | Private notes | Internal notes and internal files are flagged `internal: true`. Every contractor-facing read filters them **in the MongoDB query** and again in code: detail page, `/api/grievances/[id]`, `/api/attachments/[id]` (returns 404), history, the Excel export (built from grievance documents only), the PDF letter and notifications (contractors are never notified). |
| 7 | Duplicates | While the contractor types a subject, the form checks the same company + package + category in the last 30 days for a similar subject (word overlap or character-bigram similarity ≥ 0.5; different bill/RFI numbers count as different). It offers **Link to this one instead**, which adds the details and files to the earlier grievance. The server enforces the same check (HTTP 409). |
| 8 | Notifications | `outbox` collection: one email row and one in-app row per recipient for every status change, escalation, breach and auto-close. Shown at *Notifications* (In-app / Email outbox tabs, unread count in the header). No real email is sent. |
| 9 | Dashboard | Open grievances by level × category; ageing buckets 0–7 / 8–15 / 16–30 / 30+ working days; breach rate per officer (finished assignments that ended in escalation or breach); average resolution time in working days. |
| 10 | Audit trail | `audit` collection: who, what, field, old value, new value, when. Covers grievances (field-level diff on every change) and every admin change (users, packages, routing, holidays, leave, settings, test clock). Shown per grievance and at *Admin › Audit log*. |
| ★ | Stretch | PDF acknowledgement letter with the grievance number (`/api/grievances/[id]/ack-letter`); 1–5 satisfaction rating at closure; Excel export of the register. |

**Status flow:** Submitted → Acknowledged → Under review ⇄ Awaiting contractor → Resolved → Closed
(contractor accepts) or Reopened (contractor disputes within 10 working days). A resolved grievance
with no reply for 10 working days closes on its own.

### Variants

All four are implemented. Switch on the one you were assigned at *Admin › Settings*:

* **A:** amount over ₹25,00,000 (configurable) starts at Level 2 with a 5-day deadline.
* **B:** SLA counted in working hours (09:30–18:00) instead of working days. 1 working day = 8.5 h,
  so L1 acknowledge = 17 working hours. Pauses are measured in working minutes.
* **C:** one reopen only. A second dispute goes straight to Level 3 with a 3-working-day deadline;
  a third is refused.
* **D:** *Admin › Leave* records officer leave with a named alternate. A grievance that arrives or
  escalates during the leave goes to the alternate. The officer chain and history show
  "Arjun Mehta (alternate for Ravi Kumar, on leave)".

## 5. Five-minute demo script

1. Sign in as **abc@contractor.test** and raise a *Payment delay* on PKG-01. Then start typing the
   same subject again and see the duplicate warning.
2. Sign in as **admin** › *Test clock* › **+1 week**. The log shows "escalated 1". The grievance is now
   with Priya Nair (L2), and the officer chain shows Ravi Kumar "missed deadline → escalated".
3. Sign in as **pd@portal.test**: acknowledge, add an internal note, *Ask contractor for info*.
   The clock pauses.
4. Admin › **+1 week**: no escalation, because the clock is paused. Contractor replies: the current
   deadline moves forward by the paused working days, and the original stays visible.
5. Admin › **+2 weeks** twice: L3, then Breached. Check *Dashboard*, *Notifications* and *Audit log*.
6. Sign in as the contractor: the internal note appears nowhere, in the page or in the Excel export.

## 6. Project layout

```
lib/workcal.ts        working-day / working-hour calculator (pure)
lib/sla.ts            SLA rules: create, escalate, pause/resume, reopen (pure)
lib/grievances.ts     services: create, actions, sweep, visibility
lib/clock.ts          application clock + test clock
lib/audit.ts, notify.ts, stats.ts, exporters.ts, seed.ts
app/(app)/…           pages (grievances, dashboard, notifications, admin/*)
app/api/…             REST endpoints used by the pages, cron and exports
tests/                Vitest suites
```

Attachments are stored inside MongoDB (Vercel has no persistent disk). Vercel caps a request body at
about 4.5 MB, so each upload is limited to 4 MB in total.
