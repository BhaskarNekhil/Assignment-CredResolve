import test from "node:test";
import assert from "node:assert/strict";
import { actorFromRequest, can } from "../auth.js";

test("roles distinguish requester and reviewer actions", () => {
  assert.equal(can("requester", ["reviewer", "administrator"]), false);
  assert.equal(can("reviewer", ["reviewer", "administrator"]), true);
});

test("demo requests use operator role while explicit roles are preserved", () => {
  assert.equal(actorFromRequest({ headers: {} }).role, "operator");
  assert.equal(actorFromRequest({ headers: { "x-user-role": "requester" } }).role, "requester");
});

