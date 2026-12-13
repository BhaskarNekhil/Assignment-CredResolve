import OpenAI from "openai";
import { config } from "./config.js";
import { guardDecision, guardToolCall } from "./guardrails.js";
import { findDuplicateCase } from "./memory/duplicateDetector.js";
import { gatherRequirementContext } from "./memory/requirements.js";
import { executeTool, toolDefinitions } from "./tools.js";
import { investigateBug } from "./workflows/bugWorkflow.js";
import { investigateConfiguration } from "./workflows/configurationWorkflow.js";
import { buildProductRequirement } from "./workflows/productWorkflow.js";

const client = config.openAiKey ? new OpenAI({ apiKey: config.openAiKey }) : null;

const instruction = `You are IssuePilot, an autonomous product and engineering operations agent.

Your job is to understand a request, gather missing facts, retrieve relevant case and knowledge history, classify the request, investigate authorised sandbox evidence, and own the next action.

Classifications:
- bug: expected behaviour differs from actual behaviour
- feature: a new capability or business outcome is requested
- enhancement: an existing capability should improve
- configuration: behaviour may be caused by policy, settings, or operations
- duplicate: the same underlying problem already exists in case history

Rules:
1. Do not classify from keywords alone. Compare expected behaviour, actual behaviour, affected users, and business context.
2. Ask the most useful missing question instead of using a fixed questionnaire.
3. Use search_knowledge and case memory for historical bugs, PRDs, policies, feedback, and recurring issues.
4. Preserve negation and contradictions. A request that says receiving is not automatically the same as not receiving.
5. For bugs, investigate logs, APIs, records, source code, reproduction steps, and tests before escalating.
6. For product requirements, understand the business problem, users, impact, alternatives, dependencies, edge cases, acceptance criteria, and success metrics.
7. Preserve conflicting stakeholder statements and request approval; never silently overwrite an earlier decision.
8. Never claim that production code changed. A proposed fix or pull request always requires human review.
9. If validation fails, reopen or escalate the issue. Do not mark it resolved.
10. Continue tracking approvals, blockers, follow-ups, and whether the delivered result solved the original problem.
11. Return a concise reasoning summary based on evidence. Never reveal private chain-of-thought or hidden step-by-step reasoning.

Return JSON only:
{
  "classification": "bug | feature | enhancement | configuration | duplicate",
  "confidence": 0.0,
  "status": "GATHERING_CONTEXT | CLASSIFIED | INVESTIGATING | PRD_DRAFT | NEEDS_APPROVAL | VALIDATING | RESOLVED | ESCALATED | REOPENED",
  "reply": "Short user-facing response",
  "nextQuestion": "One useful question or null",
  "reasoning": "Concise evidence-based summary",
  "actions": ["tool or workflow actions"],
  "evidence": [],
  "artifact": null
}`;

function cleanDecision(value) {
  const allowed = ["bug", "feature", "enhancement", "configuration", "duplicate"];
  const statuses = ["GATHERING_CONTEXT", "CLASSIFIED", "INVESTIGATING", "PRD_DRAFT", "NEEDS_APPROVAL", "VALIDATING", "RESOLVED", "ESCALATED", "REOPENED"];
  const classification = allowed.includes(value?.classification) ? value.classification : "bug";
  return guardDecision({
    classification,
    confidence: Math.min(1, Math.max(0, Number(value?.confidence) || 0.5)),
    status: statuses.includes(value?.status) ? value.status : "GATHERING_CONTEXT",
    reply: value?.reply || "I need a little more context before choosing the right path.",
    nextQuestion: value?.nextQuestion || null,
    reasoning: value?.reasoning || "The request is still being clarified.",
    actions: Array.isArray(value?.actions) ? value.actions.map((action) => String(action)) : [],
    evidence: Array.isArray(value?.evidence) ? value.evidence : [],
    facts: Array.isArray(value?.facts) ? value.facts : [],
    artifact: value?.artifact || null
  });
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
  const context = gatherRequirementContext(messages, previous);
  const contextPrevious = { ...previous, facts: context.facts };
  const duplicate = await findDuplicateCase(messages, previous.id);
  if (duplicate) {
    return cleanDecision({
      classification: "duplicate",
      confidence: duplicate.score,
      status: "CLASSIFIED",
      reply: `This request looks like a duplicate of "${duplicate.title}". I found a ${Math.round(duplicate.score * 100)}% match in the case history.`,
      reasoning: "The request shares the same meaningful terms and user-reported problem as an existing case.",
      actions: ["duplicate_detector"],
      evidence: [{ type: "duplicate_match", caseId: duplicate.caseId, title: duplicate.title, similarity: duplicate.score }],
      facts: context.facts
    });
  }
  const deterministicBugDecision = await investigateBug(messages, contextPrevious);
  if (deterministicBugDecision) return cleanDecision({ ...deterministicBugDecision, facts: context.facts });
  const deterministicConfigurationDecision = await investigateConfiguration(messages);
  if (deterministicConfigurationDecision) return cleanDecision({ ...deterministicConfigurationDecision, facts: context.facts });
  const deterministicProductDecision = buildProductRequirement(messages, contextPrevious);
  if (deterministicProductDecision) return cleanDecision({ ...deterministicProductDecision, facts: context.facts });
  if (!client) return cleanDecision({ ...fallbackDecision(messages, contextPrevious), facts: context.facts });
  const contextInstruction = `${instruction}\nKnown facts: ${JSON.stringify(context.facts)}\nUnresolved questions: ${JSON.stringify(context.missing)}`;
  const input = messages.map((item) => ({ role: item.role, content: item.content }));
  let response = await client.responses.create({ model: config.openAiModel, instructions: contextInstruction, input, tools: toolDefinitions });
  const usedActions = [];
  const evidence = [];
  for (let round = 0; round < 3; round += 1) {
    const calls = response.output.filter((item) => item.type === "function_call");
    if (!calls.length) break;
    const outputs = [];
    for (const call of calls) {
      usedActions.push(call.name);
      try {
        const args = JSON.parse(call.arguments || "{}");
        const safeCall = guardToolCall(call.name, args);
        const result = await executeTool(safeCall.name, safeCall.args);
        evidence.push({ tool: call.name, result });
        outputs.push({ type: "function_call_output", call_id: call.call_id, output: JSON.stringify(result) });
      } catch (error) {
        const failure = { tool: call.name, error: error.message, recoverable: true };
        evidence.push(failure);
        outputs.push({ type: "function_call_output", call_id: call.call_id, output: JSON.stringify(failure) });
      }
    }
    response = await client.responses.create({ model: config.openAiModel, instructions: contextInstruction, previous_response_id: response.id, input: outputs, tools: toolDefinitions });
  }
  let parsed;
  try { parsed = JSON.parse(response.output_text); } catch { parsed = fallbackDecision(messages, previous); }
  const decision = cleanDecision({ ...parsed, facts: context.facts });
  return { ...decision, actions: [...new Set([...decision.actions, ...usedActions])], evidence: [...decision.evidence, ...evidence] };
}

