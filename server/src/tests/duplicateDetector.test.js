import test from "node:test";
import assert from "node:assert/strict";
import { similarity } from "../memory/duplicateDetector.js";

test("similar requests receive a high similarity score", () => {
  const score = similarity(
    "Customers are not receiving WhatsApp messages",
    "Customers are not receiving WhatsApp messages from the dialer"
  );
  assert.ok(score >= 0.8);
});

test("different requests receive a low similarity score", () => {
  const score = similarity("The collection dashboard shows incorrect numbers", "The dialer is very slow");
  assert.ok(score < 0.3);
});

