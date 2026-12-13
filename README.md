# IssuePilot

IssuePilot is a no-Docker React and Express prototype for the Autonomous AI Product & Engineering Agent assignment. It gathers context, classifies requests, investigates sandbox evidence, and preserves an auditable case timeline.

## Run locally

Requirements: Node.js 20 or newer.

```bash
npm install
npm run install:all
copy .env.example server/.env
npm run dev
```

Open `http://localhost:5173`. The API runs at `http://localhost:5000`.

The app works in demo mode without an API key. To use OpenAI, add `OPENAI_API_KEY` to `server/.env`. The backend uses the OpenAI Responses API and exposes only read-only sandbox tools to the agent.

## Demonstration scenarios

The dashboard contains quick-start prompts for the ambiguous dashboard bug, productivity requirement, and after-hours calling policy. The sandbox contains logs, sample collection data, and an approved policy file.

## Architecture

The React client calls the Express API. The API persists cases and audit events to `server/data/issuepilot.json`, invokes the agent orchestrator, and applies guarded workflow transitions. The OpenAI path can request `search_logs`, `inspect_policy`, `query_sample_data`, or `run_tests`; the fallback path keeps the demo deterministic when no key is configured.

## Safety boundaries

This prototype does not make production changes. Tool calls operate only on files under `sandbox/`. Human approval and escalation are represented as workflow states so the interface can demonstrate ownership without pretending to deploy a fix.

