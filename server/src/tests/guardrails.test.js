import test from "node:test";
import assert from "node:assert/strict";
import { guardDecision, guardToolCall, validateInput } from "../guardrails.js";

test("input guardrail rejects empty and oversized requests", () => {
  assert.equal(validateInput(" ").ok, false);
  assert.equal(validateInput("x".repeat(6001)).ok, false);
});

test("tool guardrail blocks unregistered tools", () => {
  assert.throws(() => guardToolCall("delete_production_data"), /Blocked tool call/);
});

test("output guardrail prevents unsupported resolved claims", () => {
  const decision = guardDecision({ status: "RESOLVED", reply: "The issue was deployed to production.", actions: [] });
  assert.equal(decision.status, "NEEDS_APPROVAL");
});

