# Architecture

```text
React command center
        |
Express case API
        |
Case service + workflow state machine
        |
OpenAI agent orchestrator ---- sandbox tools
        |
JSON file persistence + audit events
```

The agent receives the complete case conversation and prior decisions. It returns a structured decision containing classification, confidence, next question, reasoning, actions, evidence, and an optional product artifact. When OpenAI is not configured, a deterministic fallback demonstrates the same state transitions.

Cases move through `GATHERING_CONTEXT`, `CLASSIFIED`, `INVESTIGATING`, `PRD_DRAFT`, `NEEDS_APPROVAL`, `VALIDATING`, `RESOLVED`, or `ESCALATED`. Invalid transitions are rejected by the backend.

