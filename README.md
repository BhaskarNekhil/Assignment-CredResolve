# IssuePilot

IssuePilot is a no-Docker React and Express platform for autonomous product and engineering operations. A user submits a natural-language issue or requirement, and the agent gathers context, classifies it, searches memory, investigates authorised sandbox evidence, proposes a resolution or PRD, requests approval, validates the result, and continues tracking ownership.

## Run locally

Requirements: Node.js 20 or newer, PostgreSQL for persistent memory, and `pgvector` for semantic search.

```powershell
Set-Location "C:\Users\jaish\OneDrive\Desktop\Assignment"
git pull origin main
npm install
npm run install:all
if (!(Test-Path ".\server\.env")) { Copy-Item ".\.env.example" ".\server\.env" }
notepad ".\server\.env"
npm run dev
```

Open the React application at `http://localhost:5173`. The Express API runs at `http://localhost:5000`.

Run the checks:

```powershell
npm test --prefix server
npm run evaluate
npm run build --prefix client
```

## Environment configuration

```env
PORT=5000
CLIENT_ORIGIN=http://localhost:5173

OPENAI_API_KEY=your_openai_key
OPENAI_MODEL=gpt-4.1-mini
OPENAI_EMBEDDING_MODEL=text-embedding-3-small
OPENAI_EMBEDDING_DIMENSIONS=1536

DATABASE_MODE=postgres
PGHOST=127.0.0.1
PGPORT=5432
PGUSER=postgres
PGPASSWORD=your_postgres_password
PGDATABASE=Assignment
PGPOOL_MAX=10

SEMANTIC_DUPLICATE_THRESHOLD=0.82
LEXICAL_DUPLICATE_THRESHOLD=0.55
```

If `pgvector` is unavailable, the application still starts with PostgreSQL lexical memory and reports `semanticSearch: false` from `/api/health`.

## Complete architecture

```text
React client
    │ HTTP/JSON
    ▼
Express API
    │
    ├── Input guardrails
    ├── Case services
    ├── Workflow state machine
    ├── Agent orchestrator
    │      ├── OpenAI Responses API
    │      ├── Structured decision parser
    │      └── Output guardrails
    ├── Deterministic workflows
    │      ├── Bug investigation
    │      └── Product requirement management
    ├── Tool registry
    │      ├── Logs
    │      ├── API responses
    │      ├── Sample records
    │      ├── Source code
    │      ├── Tests
    │      └── Knowledge search
    └── PostgreSQL connection pool
           ├── Case memory
           ├── Audit events
           ├── Follow-ups
           └── pgvector embeddings
```

## Client architecture

The React client provides:

- Command-center dashboard
- New-question text box
- Case conversation view
- Classification and confidence panel
- Evidence and decision timeline
- Approval and rejection actions
- Validation and reopening actions
- Engineering-ticket action
- Recent cases and case status

The client communicates with Express through `client/src/api.js`. It never calls OpenAI directly; the API key remains on the server.
It also exposes follow-up creation/completion and ticket status updates so ownership continues after classification.

## Server architecture

The Express server receives requests, validates input, loads case memory, invokes the agent or deterministic workflow, persists decisions, and returns the updated case.

Main workflow:

```text
User request
→ Input guardrail
→ Case memory retrieval
→ Duplicate search
→ Classification
→ Bug or product workflow
→ Tool execution
→ Output guardrail
→ Approval or escalation
→ Validation
→ Resolved, reopened, or escalated
```

The API records request IDs, tool duration/success, actor role, decisions, approvals, corrections, blockers, dependencies, follow-ups, tickets, and status changes. The default demo actor is an operator; production identity should be supplied by an authenticated gateway through the role headers used by the route checks.

Supported workflow states:

```text
GATHERING_CONTEXT
CLASSIFIED
INVESTIGATING
PRD_DRAFT
NEEDS_APPROVAL
VALIDATING
RESOLVED
REOPENED
ESCALATED
```

## Database architecture

PostgreSQL stores the long-term agent memory:

| Table | Purpose |
|---|---|
| `cases` | Conversations, facts, decisions, actions, artifacts, and follow-ups |
| `case_events` | Auditable timeline of decisions and actions |
| `case_embeddings` | Semantic vectors for similarity search |

The connection pool is configured in `server/src/database/pool.js`. The schema is created during server startup.

## Similarity searching

Similarity searching detects duplicate or recurring requests.

The process is:

```text
New request
→ Combine title and user messages
→ Generate OpenAI embedding
→ Store vector in PostgreSQL
→ Search nearest previous vectors
→ Apply similarity threshold
→ Check negation and contradiction
→ Classify as duplicate or new request
```

The default embedding model is `text-embedding-3-small`. Its 1536-number vector is stored in:

```sql
case_embeddings.embedding vector(1536)
```

PostgreSQL uses pgvector cosine distance for nearest-neighbour searching:

```sql
ORDER BY embedding <=> query_embedding
```

The application converts that distance into a similarity score. The default semantic duplicate threshold is `0.82` and the lexical fallback threshold is `0.55`.

Embeddings alone are not trusted blindly. The detector also checks negation words such as `not`, `never`, `unable`, and `failed`, so these are not incorrectly treated as duplicates:

```text
Customers are receiving WhatsApp messages.
Customers are not receiving WhatsApp messages.
```

## Agent tools

The agent can request deterministic tools for:

- Searching application logs
- Inspecting approved policy configuration
- Querying sample collection records
- Reproducing the dashboard mismatch
- Inspecting the dashboard API response
- Searching authorised source code
- Running sandbox validation tests
- Searching historical knowledge
- Creating a local pull-request proposal

Tools operate only on files under `sandbox/`. The bug workflow uses these tools to compare expected and actual values, reproduce the issue, identify the stale-cache root cause, prepare a fix proposal, and request human approval.

## Product requirement workflow

For product requests, the agent creates a structured PRD containing:

- Problem statement
- Affected users
- Business impact
- Proposed solution
- Alternatives
- Dependencies
- Edge cases
- Acceptance criteria
- Success metrics
- Open questions
- Stakeholder approval status

Conflicting stakeholder requirements are preserved as a conflict record instead of silently overwriting earlier decisions.

## Ownership and follow-ups

The API supports:

```text
POST   /api/cases/:id/submit-approval
POST   /api/cases/:id/approve
POST   /api/cases/:id/reject
POST   /api/cases/:id/validate
POST   /api/cases/:id/reopen
POST   /api/cases/:id/tickets
PATCH  /api/cases/:id/tickets/:ticketId
POST   /api/cases/:id/follow-ups
POST   /api/cases/:id/follow-ups/:followUpId/complete
```

Every action creates an audit event. Failed validation reopens the case instead of marking it resolved.

## Guardrails

Guardrails are applied at three boundaries:

1. Input: rejects empty or oversized requests.
2. Tools: allows only registered sandbox tools and limits argument size.
3. Output: prevents unsupported production-change claims and rejects `RESOLVED` without passing validation.

The agent returns a concise evidence-based reasoning summary. It does not expose private chain-of-thought.

## Documentation and limitations

- [`docs/evaluation.md`](docs/evaluation.md) describes the deterministic assignment cases and expected outcomes.
- [`docs/demo-script.md`](docs/demo-script.md) provides the local end-to-end walkthrough.
- [`docs/limitations.md`](docs/limitations.md) lists sandbox, OpenAI, pgvector, identity, and integration limitations.

## Folder structure

Descriptions use three words for each major folder.

```text
issuepilot/
├── client/                         # React user interface
│   └── src/                        # Frontend source files
│       ├── App.jsx                 # Main interface component
│       ├── api.js                  # Backend request helper
│       ├── main.jsx                # React application entry
│       └── styles.css              # Visual design styles
│
├── server/                         # Express application server
│   └── src/                        # Backend source files
│       ├── database/               # PostgreSQL schema setup
│       ├── memory/                 # Semantic memory retrieval
│       ├── store/                  # Persistent data access
│       ├── workflows/              # Deterministic workflow logic
│       ├── tests/                  # Backend behavior tests
│       ├── agent.js                # AI orchestration logic
│       ├── tools.js                # Sandbox tool registry
│       ├── guardrails.js           # Boundary validation logic
│       ├── workflow.js             # Case state transitions
│       └── app.js                  # Express route configuration
│
├── sandbox/                        # Safe mock integrations
│   ├── logs/                       # Sample application logs
│   ├── data/                       # Sample database records
│   ├── api/                        # Sample API responses
│   ├── source/                     # Sample application source
│   ├── config/                     # Sample policy configuration
│   └── knowledge/                  # Historical knowledge documents
│
├── tests/evaluation/               # Assignment evaluation suite
└── docs/                           # Architecture evaluation guides
```

## Evaluation

Run:

```powershell
npm run evaluate
```

The evaluation covers dashboard bug investigation, measured PRD generation, and conflicting stakeholder requirements. Results are written to `tests/evaluation/evaluation-results.json`.

The full suite also checks generic and failed-validation bug paths, configuration-vs-bug classification, incomplete requirements, multi-turn question avoidance, negation-aware duplicate handling, and authorization failures. See [`docs/evaluation.md`](docs/evaluation.md) for the complete scenario script.

