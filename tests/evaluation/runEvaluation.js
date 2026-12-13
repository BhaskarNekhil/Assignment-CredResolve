import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cases from "./cases.json" with { type: "json" };
import { investigateBug } from "../../server/src/workflows/bugWorkflow.js";
import { buildProductRequirement } from "../../server/src/workflows/productWorkflow.js";

const evaluationDirectory = path.dirname(fileURLToPath(import.meta.url));

async function evaluate(item) {
  const messages = [{ role: "user", content: item.input }];
  const decision = item.id === "ambiguous-dashboard-bug"
    ? await investigateBug(messages)
    : buildProductRequirement(messages, { facts: item.id === "measured-productivity-requirement" ? [
      { key: "affectedUsers", value: "support agents" },
      { key: "baseline", value: "20 tasks per day" },
      { key: "target", value: "30 tasks per day" },
      { key: "businessImpact", value: "reducing handling time" }
    ] : [] });
  const passed = decision?.classification === item.expected.classification && decision?.status === item.expected.status;
  return { id: item.id, passed, actual: { classification: decision?.classification, status: decision?.status } };
}

const results = [];
for (const item of cases) results.push(await evaluate(item));
const summary = { passed: results.filter((item) => item.passed).length, total: results.length, results };
await fs.writeFile(path.join(evaluationDirectory, "evaluation-results.json"), JSON.stringify(summary, null, 2));
console.log(`${summary.passed}/${summary.total} evaluation cases passed`);
if (summary.passed !== summary.total) process.exitCode = 1;

