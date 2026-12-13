const allowedTools = new Set([
  "search_logs",
  "inspect_policy",
  "query_sample_data",
  "run_tests",
  "inspect_dashboard",
  "reproduce_issue",
  "inspect_api",
  "search_source_code",
  "search_knowledge",
  "create_mock_pull_request"
]);

const unsafeClaims = /\b(deployed to production|changed production|fixed production|merged directly|deleted production data)\b/i;

export function validateInput(text) {
  if (typeof text !== "string" || !text.trim()) return { ok: false, error: "A non-empty request is required." };
  if (text.length > 6000) return { ok: false, error: "The request is too long. Please keep it below 6000 characters." };
  return { ok: true, value: text.trim() };
}

export function guardToolCall(name, args = {}) {
  if (!allowedTools.has(name)) throw new Error(`Blocked tool call: ${name}`);
  for (const value of Object.values(args)) {
    if (typeof value === "string" && value.length > 1000) throw new Error("Blocked tool call with oversized argument");
  }
  return { name, args };
}

export function guardDecision(decision) {
  const guarded = { ...decision };
  if (unsafeClaims.test(guarded.reply || "")) {
    guarded.reply = "I prepared a proposal, but no production change was made. Human review is required before execution.";
    guarded.status = "NEEDS_APPROVAL";
    guarded.reasoning = "The response contained an unauthorised production-change claim and was rewritten.";
  }
  if (guarded.status === "RESOLVED" && !guarded.actions?.includes("validation_passed")) {
    guarded.status = "NEEDS_APPROVAL";
    guarded.reasoning = "A case cannot be marked resolved without a recorded passing validation.";
  }
  return guarded;
}

