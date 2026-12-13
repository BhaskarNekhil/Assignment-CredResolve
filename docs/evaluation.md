# Evaluation

Run the deterministic evaluation suite from the repository root:

```powershell
npm run evaluate
```

The suite is isolated from PostgreSQL and OpenAI. It exercises the same deterministic workflows used by the server and writes `tests/evaluation/evaluation-results.json` (an ignored generated file).

The current cases cover:

- Dashboard bug reproduction, stale-cache root cause, evidence, tests, and mock pull request
- Generic bug investigation and failed-validation escalation
- After-hours calling policy classification as configuration rather than a bug
- Measured productivity requirement and implementation-ready PRD
- Incomplete requirements and question progression across turns
- Conflicting stakeholder positions preserved for approval
- Negation-aware duplicate checking
- Requester authorization failure for reviewer-only actions

The evaluation deliberately does not claim that a local fixture is a production integration. Live PostgreSQL, OpenAI responses, and external pull-request providers require separate integration tests with their credentials and service environments.

## Assignment scenario walkthrough

1. Create a case with `The collection dashboard is showing incorrect numbers.` The agent runs sandbox evidence checks and produces a proposed fix, not a production change.
2. Create a case with `We need AI to improve agent productivity.` The agent asks for affected users, baseline, target, and business impact. Reply with real values such as `Support agents; current baseline is 20 tasks per day; target is 30; impact is reducing handling time.`
3. Create a case with `The system is not allowing agents to call customers after 7 PM.` The agent checks the calling policy and classifies an approved rule as configuration.
4. Create a case containing two incompatible stakeholder statements. The agent preserves both positions and waits for approval.
5. Create a case with `The proposed fix was tested and failed validation.` The agent escalates with failed-test evidence and does not mark it resolved.

