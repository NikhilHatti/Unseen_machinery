# KaryaSetu (Unseen Machinery)

KaryaSetu is an offline-first React, TypeScript, Express, and MongoDB workflow platform for policy-aware request routing, human approvals, budget reservation, vendor checks, shadow simulation, and process insights.

## Prerequisites (Offline Local Setup)

- **Node.js** (v18+ recommended)
- **MongoDB Community Server** installed locally (`mongod`)

No MongoDB Atlas or cloud services are required.

## Installation & Startup

1. Install dependencies:

```bash
npm install
```

2. Create a `.env` file in the project root (or copy `.env.example`):

```env
MONGODB_URI=mongodb://127.0.0.1:27017/flowledger
PORT=3000
```

3. Start your local MongoDB server (`mongod`), then start KaryaSetu:

```bash
npm run dev
```

4. Open `http://localhost:3000`.

On first launch, KaryaSetu automatically seeds the empty MongoDB database (`users`, `requests`, `policies`, `auditLogs`, `notifications`, `budgets`, and `vendors`) with fictional **Meridian Components Pvt Ltd** demo data. All new requests, approvals, rejections, notifications, policy updates, and budget changes persist across server restarts.

### Demo Accounts (4+ character password)

- **Employee**: `rohan.desai@meridian.in`
- **Approver**: `lakshmi.iyer@meridian.in` or `priya.nair@meridian.in`
- **Admin**: `arjun.mehta@meridian.in`

Set `GEMINI_API_KEY` in `.env` only if you want Gemini extraction. Rule-based parsing and Shadow Simulation work completely offline without any API key.

## Offline Voice Input (`whisper.cpp`)

To enable the **Speak Request** microphone button completely offline:

1. Download or build `whisper-cli` from [whisper.cpp](https://github.com/ggml-org/whisper.cpp) and place it in `./whisper/whisper-cli.exe` (or on your `PATH`, or set `WHISPER_BIN` in `.env`).
2. Download an offline GGML model (e.g. `ggml-base.en.bin` or `ggml-tiny.en.bin`) into `./models/` (or set `WHISPER_MODEL` in `.env`).

