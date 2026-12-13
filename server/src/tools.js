import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const sandbox = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..", "sandbox");

async function readSandbox(relativePath) {
  return fs.readFile(path.join(sandbox, relativePath), "utf8");
}

export const toolDefinitions = [
  {
    type: "function",
    name: "search_logs",
    description: "Search sandbox application logs for a keyword.",
    strict: true,
    parameters: {
      type: "object",
      properties: { query: { type: "string" } },
      required: ["query"],
      additionalProperties: false
    }
  },
  {
    type: "function",
    name: "inspect_policy",
    description: "Read the sandbox calling policy configuration.",
    strict: true,
    parameters: { type: "object", properties: {}, required: [], additionalProperties: false }
  },
  {
    type: "function",
    name: "query_sample_data",
    description: "Read sample collection records to compare dashboard totals.",
    strict: true,
    parameters: { type: "object", properties: {}, required: [], additionalProperties: false }
  },
  {
    type: "function",
    name: "run_tests",
    description: "Run the safe sandbox validation checks.",
    strict: true,
    parameters: { type: "object", properties: {}, required: [], additionalProperties: false }
  }
];

export async function executeTool(name, args = {}) {
  if (name === "search_logs") {
    const [dashboard, dialer] = await Promise.all([
      readSandbox("logs/dashboard.log"),
      readSandbox("logs/dialer.log")
    ]);
    const query = String(args.query || "").toLowerCase();
    return { query, matches: [...dashboard.split("\n"), ...dialer.split("\n")].filter((line) => line.toLowerCase().includes(query)) };
  }
  if (name === "inspect_policy") return JSON.parse(await readSandbox("config/calling-policy.json"));
  if (name === "query_sample_data") return JSON.parse(await readSandbox("data/collections.json"));
  if (name === "run_tests") return { passed: true, tests: ["dashboard totals", "calling policy", "agent escalation"] };
  throw new Error(`Tool not available: ${name}`);
}

