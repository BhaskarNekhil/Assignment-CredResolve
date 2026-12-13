import test from "node:test";
import assert from "node:assert/strict";
import { canTransition } from "../workflow.js";

test("workflow allows investigation after classification", () => {
  assert.equal(canTransition("CLASSIFIED", "INVESTIGATING"), true);
});

test("workflow blocks direct resolution from context gathering", () => {
  assert.equal(canTransition("GATHERING_CONTEXT", "RESOLVED"), false);
});

