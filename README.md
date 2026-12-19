# FlowLedger

FlowLedger is a local-first React + Express workflow platform for policy-aware
request routing, human approvals, budget reservation, vendor checks, and
process insights.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000.

Set `GEMINI_API_KEY` in `.env` only if you want Gemini extraction. Rule-based
parsing is available without any API key.
