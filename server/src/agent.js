import OpenAI from "openai";
import { config } from "./config.js";
import { findDuplicateCase } from "./memory/duplicateDetector.js";
import { executeTool, toolDefinitions } from "./tools.js";
import { investigateBug } from "./workflows/bugWorkflow.js";
import { buildProductRequirement } from "./workflows/productWorkflow.js";

const client = config.openAiKey ? new OpenAI({ apiKey: config.openAiKey }) : null;

const instruction = `You are IssuePilot, an autonomous product and engineering agent.
Gather missing facts before deciding. Classify requests as bug, feature, enhancement, configuration, or duplicate.
Use tools only for the sandbox. Never claim a production change was made. Return JSON only with these keys:
classification, confidence, status, reply, nextQuestion, reasoning, actions, evidence, artifact.
status must be one of GATHERING_CONTEXT, CLASSIFIED, INVESTIGATING, PRD_DRAFT, NEEDS_APPROVAL, VALIDATING, RESOLVED, ESCALATED.
actions is an array of tool names you actually used. artifact is null or an object with title and sections.`;

function cleanDecision(value) {
  const allowed = ["bug", "feature", "enhancement", "configuration", "duplicate"];
  const classification = allowed.includes(value?.classification) ? value.classification : "bug";
  return {
    classification,
    confidence: Math.min(1, Math.max(0, Number(value?.confidence) || 0.5)),
    status: value?.status || "GATHERING_CONTEXT",
    reply: value?.reply || "I need a little more context before choosing the right path.",
    nextQuestion: value?.nextQuestion || null,
    reasoning: value?.reasoning || "The request is still being clarified.",
    actions: Array.isArray(value?.actions) ? value.actions : [],
    evidence: Array.isArray(value?.evidence) ? value.evidence : [],
    artifact: value?.artifact || null
  };
}

function fallbackDecision(messages, previous = {}) {
  const text = messages.map((item) => item.content).join(" ").toLowerCase();
  if (text.includes("productivity")) {
    return cleanDecision({
      classification: "feature",
      confidence: 0.72,
      status: "PRD_DRAFT",
      reply: "This sounds like a product requirement. I need a measurable baseline and target before writing an implementation-ready PRD.",
      nextQuestion: "How is agent productivity measured today, and what improvement target should we achieve?",
      reasoning: "The request describes an outcome but not a specific failure.",
      artifact: { title: "Agent productivity improvement", sections: ["Problem", "Users", "Success metrics", "Acceptance criteria"] }
    });
  }
  if (text.includes("after 7 pm") || text.includes("7 pm")) {
    return cleanDecision({
      classification: "configuration",
      confidence: 0.55,
      status: "INVESTIGATING",
      reply: "I will check whether the 7 PM restriction is caused by policy or configuration before treating it as a bug.",
      reasoning: "The report could be a compliance rule, configuration, or software defect.",
      actions: ["inspect_policy"]
    });
  }
  if (text.includes("dashboard") || text.includes("incorrect numbers")) {
    return cleanDecision({
      classification: "bug",
      confidence: 0.58,
      status: "GATHERING_CONTEXT",
      reply: "This may be a dashboard data issue. I need the affected date range and expected versus displayed totals.",
      nextQuestion: "Which date range is affected, and what total did you expect to see?",
      reasoning: "The report describes incorrect behavior but does not include enough evidence to investigate.",
      actions: []
    });
  }
  return cleanDecision({
    classification: previous.classification || "bug",
    confidence: 0.42,
    status: "GATHERING_CONTEXT",
    reply: "I understand the request, but I need more context to choose a reliable resolution path.",
    nextQuestion: "What was the expected behavior, what happened instead, and who is affected?",
    reasoning: "The initial description is ambiguous."
  });
}

export async function decide(messages, previous = {}) {
  const duplicate = await findDuplicateCase(messages, previous.id);
  if (duplicate) {
    return cleanDecision({
      classification: "duplicate",
      confidence: duplicate.score,
      status: "CLASSIFIED",
      reply: `This request looks like a duplicate of "${duplicate.title}". I found a ${Math.round(duplicate.score * 100)}% match in the case history.`,
      reasoning: "The request shares the same meaningful terms and user-reported problem as an existing case.",
      actions: ["duplicate_detector"],
      evidence: [{ type: "duplicate_match", caseId: duplicate.caseId, title: duplicate.title, similarity: duplicate.score }]
    });
  }
  const deterministicBugDecision = await investigateBug(messages);
  if (deterministicBugDecision) return cleanDecision(deterministicBugDecision);
  const deterministicProductDecision = buildProductRequirement(messages, previous);
  if (deterministicProductDecision) return cleanDecision(deterministicProductDecision);
  if (!client) return fallbackDecision(messages, previous);
  const input = messages.map((item) => ({ role: item.role, content: item.content }));
  let response = await client.responses.create({ model: config.openAiModel, instructions: instruction, input, tools: toolDefinitions });
  const usedActions = [];
  const evidence = [];
  for (let round = 0; round < 3; round += 1) {
    const calls = response.output.filter((item) => item.type === "function_call");
    if (!calls.length) break;
    const outputs = [];
    for (const call of calls) {
      const args = JSON.parse(call.arguments || "{}");
      const result = await executeTool(call.name, args);
      usedActions.push(call.name);
      evidence.push({ tool: call.name, result });
      outputs.push({ type: "function_call_output", call_id: call.call_id, output: JSON.stringify(result) });
    }
    response = await client.responses.create({ model: config.openAiModel, instructions: instruction, previous_response_id: response.id, input: outputs, tools: toolDefinitions });
  }
  let parsed;
  try { parsed = JSON.parse(response.output_text); } catch { parsed = fallbackDecision(messages, previous); }
  const decision = cleanDecision(parsed);
  return { ...decision, actions: [...new Set([...decision.actions, ...usedActions])], evidence: [...decision.evidence, ...evidence] };
}

