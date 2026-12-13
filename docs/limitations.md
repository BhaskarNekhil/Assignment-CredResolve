# Known limitations

- The sandbox tools are deterministic fixtures. They demonstrate the workflow contract but are not live log, source-code, database, or pull-request integrations.
- Without `OPENAI_API_KEY`, the application uses deterministic routing and fallback responses. With a key, OpenAI can handle requests that do not match a deterministic workflow.
- Semantic duplicate search uses pgvector only when the extension is installed and embeddings are available. Otherwise the application falls back to lexical similarity with negation protection.
- The default demo actor is an operator so the UI can exercise the workflow. Set `x-user-role` in an authenticated gateway before production use; the route-level role checks are not a complete identity provider.
- The current local database schema stores facts, artifacts, corrections, approvals, follow-ups, blockers, dependencies, and audit events. It does not yet provide tenant isolation, encryption policy, retention jobs, or external ticket-provider synchronization.
- A mock pull request is a local artifact for human review. It is not pushed to GitHub automatically.
