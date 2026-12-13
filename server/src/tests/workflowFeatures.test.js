import test from "node:test";
import assert from "node:assert/strict";
import { buildProductRequirement } from "../workflows/productWorkflow.js";

test("product workflow creates an implementation-ready PRD when measured context exists", () => {
  const decision = buildProductRequirement([{ role: "user", content: "Improve productivity from 20 tasks per day to 30 tasks per day for support agents. The impact is reducing handling time." }], { facts: [
    { key: "affectedUsers", value: "support agents" },
    { key: "baseline", value: "20 tasks per day" },
    { key: "target", value: "30 tasks per day" },
    { key: "businessImpact", value: "reducing handling time" }
  ] });
  assert.equal(decision.status, "PRD_DRAFT");
  assert.ok(decision.artifact.acceptanceCriteria.length >= 3);
  assert.ok(decision.artifact.successMetrics.length >= 2);
});

test("new requirement information updates the PRD without losing prior decisions", () => {
  const decision = buildProductRequirement([{ role: "user", content: "Improve productivity from 20 tasks per day to 30 tasks per day for support agents. The impact is reducing handling time." }], {
    facts: [
      { key: "affectedUsers", value: "support agents" },
      { key: "baseline", value: "20 tasks per day" },
      { key: "target", value: "30 tasks per day" },
      { key: "businessImpact", value: "reducing handling time" }
    ],
    artifacts: [{ version: 1, title: "Earlier approved direction" }]
  });
  assert.equal(decision.artifact.version, 2);
  assert.equal(decision.artifact.baseline, "20 tasks per day");
});

test("conflicting stakeholder requirements require approval", () => {
  const decision = buildProductRequirement([{ role: "user", content: "One stakeholder wants calls allowed after 7 PM, another stakeholder says calls must be blocked after 7 PM." }]);
  assert.equal(decision.status, "NEEDS_APPROVAL");
  assert.equal(decision.artifact.type, "conflict_record");
});

