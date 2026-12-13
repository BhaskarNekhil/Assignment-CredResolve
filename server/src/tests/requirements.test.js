import test from "node:test";
import assert from "node:assert/strict";
import { gatherRequirementContext, missingQuestions } from "../memory/requirements.js";

test("requirement gathering remembers answered facts and avoids repeated questions", () => {
  const first = gatherRequirementContext([{ id: "m1", role: "user", content: "Expected behavior is a successful export." }]);
  assert.equal(first.missing.some((item) => item.key === "expectedBehavior"), false);
  assert.equal(first.missing.some((item) => item.key === "actualBehavior"), false);
  assert.equal(missingQuestions(first.facts, "bug")[0].key, "actualBehavior");
});

