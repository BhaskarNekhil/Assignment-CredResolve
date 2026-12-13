import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cases from "./cases.json" with { type: "json" };
import { investigateBug } from "../../server/src/workflows/bugWorkflow.js";
import { investigateConfiguration } from "../../server/src/workflows/configurationWorkflow.js";
import { hasNegation, similarity } from "../../server/src/memory/duplicateDetector.js";
import { gatherRequirementContext } from "../../server/src/memory/requirements.js";
import { buildProductRequirement } from "../../server/src/workflows/productWorkflow.js";
import { can } from "../../server/src/auth.js";

const evaluationDirectory = path.dirname(fileURLToPath(import.meta.url));

async function evaluate(item) {
  const messages = [{ role: "user", content: item.input }];
  const productFacts = [
    { key: "affectedUsers", value: "support agents" },
    { key: "baseline", value: "20 tasks per day" },
    { key: "target", value: "30 tasks per day" },
    { key: "businessImpact", value: "reducing handling time" }
  ];
  if (item.kind === "duplicate-negation") {
    const existing = "Customers are not receiving WhatsApp messages from the dialer.";
    const score = similarity(item.input, existing);
    const negationConflict = hasNegation(item.input) !== hasNegation(existing);
    const passed = score >= item.expected.similarityAtLeast && negationConflict && item.expected.notDuplicate;
    return { id: item.id, passed, actual: { score, negationConflict, duplicate: !negationConflict } };
  }
  if (item.kind === "multi-turn") {
    const first = gatherRequirementContext(messages, { classification: "bug" });
    const second = gatherRequirementContext([...messages, { role: "user", content: "Expected behavior is a successful export." }], { classification: "bug" });
    const passed = first.missing[0]?.key === item.expected.firstQuestion && second.missing[0]?.key === item.expected.secondQuestion;
    return { id: item.id, passed, actual: { firstQuestion: first.missing[0]?.key, secondQuestion: second.missing[0]?.key } };
  }
  if (item.kind === "authorization") {
    const allowed = can("requester", ["reviewer", "administrator"]);
    return { id: item.id, passed: allowed === item.expected.allowed, actual: { allowed } };
  }
  let decision;
  if (item.kind === "configuration") decision = await investigateConfiguration(messages);
  else if (item.kind === "bug-dashboard" || item.kind === "bug-generic" || item.kind === "bug-failed-validation") {
    const facts = item.kind === "bug-generic" ? [
      { key: "expectedBehavior", value: "a successful export" },
      { key: "actualBehavior", value: "the export crashes" },
      { key: "affectedUsers", value: "support agents" }
    ] : [];
    decision = await investigateBug(messages, { facts });
  } else {
    decision = buildProductRequirement(messages, { facts: item.kind === "product" && item.id === "measured-productivity-requirement" ? productFacts : [] });
  }
  const actual = { classification: decision?.classification, status: decision?.status, artifactType: decision?.artifact?.type, rootCause: decision?.artifact?.rootCause };
  const passed = actual.classification === item.expected.classification
    && actual.status === item.expected.status
    && (!item.expected.artifactType || actual.artifactType === item.expected.artifactType)
    && (!item.expected.rootCauseContains || actual.rootCause?.toLowerCase().includes(item.expected.rootCauseContains));
  return { id: item.id, passed, actual };
}

const results = [];
for (const item of cases) results.push(await evaluate(item));
const summary = { passed: results.filter((item) => item.passed).length, total: results.length, results };
await fs.writeFile(path.join(evaluationDirectory, "evaluation-results.json"), JSON.stringify(summary, null, 2));
console.log(`${summary.passed}/${summary.total} evaluation cases passed`);
if (summary.passed !== summary.total) process.exitCode = 1;

