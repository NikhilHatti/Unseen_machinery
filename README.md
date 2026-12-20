# KaryaSetu (Unseen Machinery)

> **Every request. Every step. Visible.**

KaryaSetu is an offline-first employee request and approval workflow platform built with **React**, **TypeScript**, **Tailwind CSS**, **Express**, and **MongoDB**. It models the fictional **Meridian Components Pvt Ltd** organisation (120 employees, 7 departments) with policy-aware routing, real-time SLA tracking, human-in-the-loop approvals, and full auditability.

---

## Key Features

### 1. Role-Based Workspaces (Backend-Enforced)
- **Employee**: `Dashboard`, `New Request`, `My Requests`, `Notifications` — submit requests, track current approvers, and reply/resubmit when clarification is requested. Organisation policies, budgets, global audit logs, and approval actions are hidden and blocked on the server.
- **Approver**: `Dashboard`, `Approval Queue`, `Waiting Room`, `Decision History`, `Notifications` — review assigned requests with one-click **Approve**, **Reject**, and **Request Clarification** actions plus decision notes.
- **Admin**: `Overview`, `All Workflows`, `Waiting Room`, `Policies & Team`, `Audit Logs`, `Insights`, `Budgets` — monitor organisation metrics, manage policies/vendors/budgets, balance approver workloads, and export CSV audit trails.
- **Judging Demo Mode**: Normal sign-in locks users to their authenticated role. Check **Judging Demo Mode** on the login page to enable the role switcher for demos.

### 2. Smart Request Detection & Priority Identification (Offline)
- Rule-based natural-language parser converts plain-English emails or notes into structured fields without any cloud API key (`3 laptops`, `five monitors`, `50k`, `2 lakh`, `by next Friday`, `urgent`, `because ...`).
- Detects whether an email explicitly contains a priority signal or defaulted to `Normal`, highlights missing required fields, and never invents missing values like cost centres.
- Optional **Gemini AI Extract** runs only when clicked and `GEMINI_API_KEY` is configured.

### 3. Local Voice Request Input (`whisper.cpp`)
- Click **Speak Request** on the New Request page to record speech in the browser (16 kHz mono WAV).
- Transcribes locally via `whisper.cpp` (`POST /api/speech/transcribe`), populates the Incoming Request box, runs Smart Request Detection, and requires human review before submission.

### 4. Pre-Flight Shadow Simulation & Personalized Approval Forecast
- **Shadow Simulation**: Predicts total completion time, flags the slowest/bottleneck step against historical workflow runs, calculates SLA breach risk, and recommends policy-compliant fast-track alternatives (e.g., switching from an unapproved vendor to a pre-approved vendor under `POL-VND-04`).
- **Approval Forecast**: Displays estimated approval time range, **Delay Risk**, **Budget Risk** (checked against live remaining department budgets), expected approver chain, personalized suggestions, and confidence level (`High`, `Medium`, or `Limited history available`).

### 5. Interactive Waiting Room
- Live operational queue displaying real ticking wait timers, SLA progress bars (**Emerald** < 50%, **Amber** 50–85%, **Coral** > 85%), stuck-at badges, clickable policy trace rules, **Nudge / Escalate**, expandable **Inspect Wait** step timeline, and one-click **Approve / Reject**.

### 6. Automatic Approval Escalation & SLA Monitor
- Every human approval step stores persistent `startedAt` and `dueAt` timestamps in MongoDB.
- A background backend monitor runs every 30 seconds (even when no browser is open):
  - Sends a one-time pre-deadline reminder at **75%** of the SLA window.
  - Automatically escalates overdue requests to an eligible **backup approver** (or next authorised manager) with status **Escalated to Backup**, notifies both the requester and new approver, prevents duplicate escalations, and logs full audit details (`POL-DEL-06`).

### 7. Load-Aware Approver Workload & Auto-Delegation
- Tracks pending queue depth, approaching deadlines, and average response time per approver (**Low / Medium / High**).
- Flags overloaded approvers against a configurable queue threshold and recommends eligible backup approvers within approval limits.
- Admin confirmation executes workload redistribution, notifies both approvers, and records the delegation in `auditLogs`.

### 8. Local MongoDB Persistence
- Uses the official `mongodb` Node.js driver with collections for `users`, `requests`, `policies`, `auditLogs`, `notifications`, `budgets`, `vendors`, and `settings`.
- Automatically seeds minimal fictional demo data (**2 active workflows**) only when the database is empty.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, `lucide-react`, `recharts`, `motion`, `gsap`, `animejs`
- **Backend**: Node.js, Express 4, `tsx`, MongoDB (`mongodb` driver)
- **Offline Speech**: `whisper.cpp` (`whisper-cli`) + GGML model (optional)
- **Optional Cloud AI**: `@google/genai` (only used when explicitly invoked)

---

## Local Offline Setup

### Prerequisites
- **Node.js** v18+
- **MongoDB Community Server** (`mongod`) running locally

No MongoDB Atlas or cloud service is required.

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment (`.env`)
Copy `.env.example` to `.env` in the project root (the server also checks `../.env` and `src/.env` as fallbacks):

```env
# Local MongoDB connection string (default offline instance)
MONGODB_URI=mongodb://127.0.0.1:27017/flowledger

# Server port (optional, defaults to 3000)
PORT=3000

# Optional: local whisper.cpp binary & GGML model for offline voice input
# WHISPER_BIN=./whisper/Release/whisper-cli.exe
# WHISPER_MODEL=./models/ggml-base.en.bin

# Optional: enables "Optional AI Extract" (rule-based parsing works without it)
# GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
```

### 3. Optional: Offline Voice Transcription (`whisper.cpp`)
1. Download or build `whisper-cli` from [whisper.cpp releases](https://github.com/ggml-org/whisper.cpp/releases) and place it in `./whisper/Release/whisper-cli.exe` (or set `WHISPER_BIN`).
2. Download a GGML model (e.g., `ggml-base.en.bin`) into `./models/` (or set `WHISPER_MODEL`).

*(Note: `models/`, `whisper/`, `.data/`, and `.env` are excluded from git via `.gitignore`.)*

### 4. Start MongoDB & Run the App
```bash
# Ensure local MongoDB (mongod) is running on 127.0.0.1:27017
npm run dev
```

Open **http://localhost:3000**.

---

## Demo Accounts

Use any password with **4+ characters**:

| Role | Email | Purpose |
| :--- | :--- | :--- |
| **Employee** | `rohan.desai@meridian.in` | Submit & track Engineering requests |
| **Employee** | `neha.kulkarni@meridian.in` | Engineering Developer |
| **Employee** | `imran.shaikh@meridian.in` | Operations Coordinator |
| **Employee** | `kiran.patil@meridian.in` | Admin Coordinator |
| **Approver** | `kavita.rao@example.com` | Department Manager Review (Step 1) |
| **Approver** | `priya.sharma@example.com` | Finance Sign-Off (requests > ₹50,000) |
| **Approver** | `arjun.nair@example.com` | Unlisted Vendor Compliance Check |
| **Approver** | `meera.kulkarni@example.com` | Security Sign-Off (sensitive data) |
| **Approver** | `vikram.desai@example.com` | Executive Authorization (requests > ₹2,50,000) |
| **Admin** | `arjun.mehta@meridian.in` | Director — full overview, policies, budgets, workload & logs |
| **Admin** | `audit@meridian.in` | Governance Auditor |

---

## Scripts

```bash
npm run dev      # Start Express + Vite dev server on http://localhost:3000
npm run lint     # Type-check with TypeScript (tsc --noEmit)
npm run build    # Build production bundle into dist/
npm start        # Run server in production mode
npx tsx --test src/shared/workflowEngine.test.ts  # Run workflow engine unit tests
```
