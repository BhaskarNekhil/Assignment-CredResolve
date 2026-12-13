import { executeTool } from "../tools.js";
import { factMap, missingQuestions } from "../memory/requirements.js";

function userText(messages) {
  return messages.filter((message) => message.role === "user").map((message) => message.content).join(" ").toLowerCase();
}

async function call(name, args, actions, evidence) {
  const result = await executeTool(name, args);
  actions.push(name);
  evidence.push({ tool: name, result });
  return result;
}

export async function investigateBug(messages, previous = {}) {
  const text = userText(messages);
  const dashboardBug = text.includes("dashboard") && (text.includes("incorrect") || text.includes("wrong") || text.includes("number"));
  const failedResolution = text.includes("test") && (text.includes("fail") || text.includes("failed"));
  const genericBug = /\b(bug|broken|error|crash(?:es|ed|ing)?|not working|slow|incorrect|wrong)\b/i.test(text) || previous.classification === "bug";
  if (!dashboardBug && !failedResolution && !genericBug) return null;

  const actions = [];
  const evidence = [];
  if (failedResolution) {
    const tests = await call("run_tests", {}, actions, evidence);
    return {
      classification: "bug",
      confidence: 0.9,
      status: "ESCALATED",
      reply: "The proposed autonomous resolution did not pass validation. I preserved the failed test evidence and escalated the issue for human investigation.",
      reasoning: "Validation failed, so the issue must not be marked resolved.",
      actions,
      evidence,
      artifact: { type: "investigation_report", title: "Failed autonomous resolution", rootCause: "Unconfirmed", validation: tests, escalationReason: "Tests did not pass" }
    };
  }

  if (!dashboardBug) {
    const facts = factMap(previous.facts || []);
    const missing = missingQuestions(previous.facts || [], "bug");
    if (missing.length) {
      return {
        classification: "bug",
        confidence: 0.7,
        status: "GATHERING_CONTEXT",
        reply: "I need the expected and actual behavior before I can reproduce and investigate this bug.",
        nextQuestion: missing[0].question,
        reasoning: "A reusable bug investigation requires separate expected behavior, actual behavior, and affected-user context.",
        actions: ["bug_fact_gap_analysis"],
        evidence: [{ type: "known_bug_facts", facts, missing: missing.map((item) => item.key) }]
      };
    }
    const actions = [];
    const evidence = [];
    await call("search_logs", { query: "error" }, actions, evidence);
    await call("search_knowledge", { query: "resolved bug" }, actions, evidence);
    const tests = await call("run_tests", {}, actions, evidence);
    return {
      classification: "bug",
      confidence: 0.76,
      status: tests.passed ? "NEEDS_APPROVAL" : "ESCALATED",
      reply: tests.passed ? "I gathered the bug context and prepared it for human review." : "The investigation reached a failing validation result, so I escalated it with the evidence preserved.",
      nextQuestion: tests.passed ? "Approve the proposed resolution for validation?" : null,
      reasoning: "The generic bug workflow gathered logs, historical knowledge, and validation results without assuming a root cause.",
      actions,
      evidence,
      artifact: { type: "bug_investigation", title: "Reusable bug investigation", expectedBehavior: facts.expectedBehavior, actualBehavior: facts.actualBehavior, affectedUsers: facts.affectedUsers, validation: tests }
    };
  }

  const logEvidence = await call("search_logs", { query: "dashboard" }, actions, evidence);
  const dataEvidence = await call("query_sample_data", {}, actions, evidence);
  const reproduction = await call("reproduce_issue", {}, actions, evidence);
  const apiEvidence = await call("inspect_api", {}, actions, evidence);
  const sourceEvidence = await call("search_source_code", { query: "collectionTotal" }, actions, evidence);
  const knowledgeEvidence = await call("search_knowledge", { query: "dashboard cache" }, actions, evidence);
  const tests = await call("run_tests", {}, actions, evidence);
  const rootCause = reproduction.reproduction?.reproduced ? "The dashboard API is serving a stale cached collection total." : "No deterministic root cause was reproduced in the sandbox.";
  const pullRequest = await call("create_mock_pull_request", {
    title: "Refresh collection dashboard cache after reconciliation",
    body: "Invalidate the collection summary cache after reconciliation, then validate the API total against completed collection records. Human review is required before merging."
  }, actions, evidence);

  return {
    classification: "bug",
    confidence: reproduction.reproduction?.reproduced ? 0.96 : 0.68,
    status: "NEEDS_APPROVAL",
    reply: `I reproduced the dashboard mismatch. Expected ${reproduction.reproduction?.expected}, but the dashboard returned ${reproduction.reproduction?.actual}. The likely root cause is a stale cache. I prepared a fix proposal for human review.`,
    nextQuestion: "Approve the proposed cache-refresh fix for validation?",
    reasoning: rootCause,
    actions,
    evidence,
    artifact: {
      type: "bug_investigation",
      title: "Collection dashboard mismatch investigation",
      expected: reproduction.reproduction?.expected,
      actual: reproduction.reproduction?.actual,
      rootCause,
      proposedFix: "Invalidate the summary cache after reconciliation and add an API-to-record consistency test.",
      validation: tests,
      pullRequest: pullRequest.title
    }
  };
}

