import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { guardToolCall } from "./guardrails.js";
import { toolTelemetry } from "./observability.js";

const sandbox = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..", "sandbox");

async function readSandbox(relativePath) {
  return fs.readFile(path.join(sandbox, relativePath), "utf8");
}

function numbersFromLog(text, key) {
  const match = text.match(new RegExp(`${key}=(\\d+)`));
  return match ? Number(match[1]) : null;
}

async function inspectDashboard() {
  const [log, records] = await Promise.all([
    readSandbox("logs/dashboard.log"),
    readSandbox("data/collections.json")
  ]);
  const collectionRecords = JSON.parse(records);
  const expected = collectionRecords
    .filter((item) => item.status === "completed")
    .reduce((total, item) => total + item.amount, 0);
  const actual = numbersFromLog(log, "collection_total");
  return {
    expected,
    actual,
    difference: expected - actual,
    reproduced: expected !== actual,
    signal: expected !== actual ? "dashboard cache is stale" : "no mismatch found"
  };
}

async function searchKnowledge(query) {
  const knowledge = JSON.parse(await readSandbox("knowledge/index.json"));
  const terms = String(query || "").toLowerCase().split(/\s+/).filter(Boolean);
  return knowledge.filter((item) => {
    const haystack = `${item.title} ${item.content}`.toLowerCase();
    return terms.some((term) => haystack.includes(term));
  });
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
  },
  {
    type: "function",
    name: "inspect_dashboard",
    description: "Compare dashboard output with completed collection records.",
    strict: true,
    parameters: { type: "object", properties: {}, required: [], additionalProperties: false }
  },
  {
    type: "function",
    name: "reproduce_issue",
    description: "Reproduce the collection dashboard mismatch in the sandbox.",
    strict: true,
    parameters: { type: "object", properties: {}, required: [], additionalProperties: false }
  },
  {
    type: "function",
    name: "inspect_api",
    description: "Inspect the sandbox dashboard API response.",
    strict: true,
    parameters: { type: "object", properties: {}, required: [], additionalProperties: false }
  },
  {
    type: "function",
    name: "search_source_code",
    description: "Search authorised sandbox source code for a keyword.",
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
    name: "search_knowledge",
    description: "Search historical bugs, product documents, policies, and human feedback.",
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
    name: "create_mock_pull_request",
    description: "Create a local pull-request proposal for human review; never changes production.",
    strict: true,
    parameters: {
      type: "object",
      properties: { title: { type: "string" }, body: { type: "string" } },
      required: ["title", "body"],
      additionalProperties: false
    }
  }
];

async function executeToolUnsafe(name, args = {}) {
  guardToolCall(name, args);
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
  if (name === "inspect_dashboard") return inspectDashboard();
  if (name === "reproduce_issue") return { reproduction: await inspectDashboard(), steps: ["load dashboard API", "compare completed records", "observe stale total"] };
  if (name === "inspect_api") return JSON.parse(await readSandbox("api/dashboard.json"));
  if (name === "search_source_code") {
    const source = await readSandbox("source/dashboard.js");
    const query = String(args.query || "").toLowerCase();
    return { query, matches: source.split("\n").map((line, index) => ({ line: index + 1, text: line })).filter((item) => item.text.toLowerCase().includes(query)) };
  }
  if (name === "search_knowledge") return searchKnowledge(args.query);
  if (name === "create_mock_pull_request") return { created: true, provider: "local-sandbox", title: args.title, body: args.body, reviewRequired: true };
  if (name === "run_tests") {
    const reproduction = await inspectDashboard();
    return { passed: !reproduction.reproduced, tests: [{ name: "dashboard totals", passed: !reproduction.reproduced, expected: reproduction.expected, actual: reproduction.actual }, "calling policy", "agent escalation"] };
  }
  throw new Error(`Tool not available: ${name}`);
}

export async function executeTool(name, args = {}) {
  const startedAt = performance.now();
  try {
    const result = await executeToolUnsafe(name, args);
    toolTelemetry(name, startedAt, true);
    return result;
  } catch (error) {
    toolTelemetry(name, startedAt, false, error);
    throw error;
  }
}

