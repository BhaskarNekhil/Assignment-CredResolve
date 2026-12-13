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

The React client calls the Express API. By default, the API persists cases and audit events to `server/data/issuepilot.json`. Set `DATABASE_MODE=postgres` to use the PostgreSQL connection pool and the `Assignment` database instead. The OpenAI path can request `search_logs`, `inspect_policy`, `query_sample_data`, or `run_tests`; the fallback path keeps the demo deterministic when no key is configured.

## PostgreSQL memory

Create a PostgreSQL database named `Assignment`, then put the local credentials in `server/.env`:

```env
DATABASE_MODE=postgres
PGHOST=127.0.0.1
PGPORT=5432
PGUSER=postgres
PGPASSWORD=your_local_password
PGDATABASE=Assignment
PGPOOL_MAX=10
```

If the `pgvector` extension is installed, IssuePilot enables semantic memory and creates the `case_embeddings` table automatically. If it is not installed, the app still starts with PostgreSQL lexical memory and reports `semanticSearch: false` from `/api/health`. The pool stores conversation messages, facts, decisions, actions, artifacts, and audit events so the agent can reload memory across messages and server restarts.

When an OpenAI key is configured, the agent generates `text-embedding-3-small` embeddings and searches prior case embeddings with cosine similarity. The detector also checks negation words such as `not`, `never`, and `unable`, so opposite requests are not accepted as duplicates only because their embeddings are close.

Duplicate thresholds are configurable through `SEMANTIC_DUPLICATE_THRESHOLD` and `LEXICAL_DUPLICATE_THRESHOLD` in `server/.env`.

## Safety boundaries

This prototype does not make production changes. Tool calls operate only on files under `sandbox/`. Human approval and escalation are represented as workflow states so the interface can demonstrate ownership without pretending to deploy a fix.

