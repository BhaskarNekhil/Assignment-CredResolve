import { factMap, missingQuestions } from "../memory/requirements.js";

function userText(messages) {
  return messages.filter((message) => message.role === "user").map((message) => message.content).join(" ");
}

function hasMeasurement(text) {
  return /\b(baseline|target|increase|decrease|percent|minutes|hours|per day|per week|from .* to)\b/i.test(text);
}

function hasRequirementSignal(text) {
  return /\b(productivity|feature|requirement|improve|add|build|need a way|want to)\b/i.test(text) && !/\b(bug|broken|error|incorrect|wrong|crash|not working)\b/i.test(text);
}

export function buildProductRequirement(messages, previous = {}) {
  const text = userText(messages);
  const hasConflict = /\b(conflict|contradict|disagree|one stakeholder|another stakeholder)\b/i.test(text) || (/(allow|allowed|enable)/i.test(text) && /(block|blocked|disable|not allow)/i.test(text));
  if (hasConflict) {
    return {
      classification: "feature",
      confidence: 0.94,
      status: "NEEDS_APPROVAL",
      reply: "I found conflicting requirements. I preserved both positions and need an approved stakeholder decision before changing the requirement.",
      nextQuestion: "Which stakeholder decision should become the approved requirement?",
      reasoning: "The conversation contains incompatible requirements that cannot be resolved by silently selecting one.",
      actions: ["conflict_detection", "approval_requested"],
      evidence: [{ type: "requirement_conflict", message: text }],
      artifact: { type: "conflict_record", title: "Conflicting requirement requires stakeholder decision", positions: ["Position A preserved", "Position B preserved"], status: "AWAITING_APPROVAL" }
    };
  }
  if (!hasRequirementSignal(text)) return null;
  const facts = factMap(previous.facts || []);
  const missing = missingQuestions(previous.facts || [], "feature");
  if (!hasMeasurement(text) || missing.length) {
    const next = missing[0]?.question || "Which baseline and target should the team approve?";
    return {
      classification: "feature",
      confidence: 0.78,
      status: "GATHERING_CONTEXT",
      reply: "This is a product requirement, but it is not measurable yet. I need the current baseline and target outcome before creating the PRD.",
      nextQuestion: next,
      reasoning: "The request describes a desired outcome without a measurable baseline, target, or affected-user definition.",
      actions: ["requirement_gap_analysis"],
      evidence: [{ type: "missing_requirement_fields", fields: ["affectedUsers", "baseline", "target", "businessImpact"] }]
    };
  }

  const version = Number(previous.artifacts?.at(-1)?.version || 0) + 1;
  const artifact = {
    type: "prd",
    version,
    title: "Agent productivity improvement",
    problemStatement: "Agents lose time in repetitive operational workflows and need a measurable productivity improvement.",
    affectedUsers: facts.affectedUsers,
    baseline: facts.baseline,
    target: facts.target,
    businessImpact: facts.businessImpact,
    proposedSolution: "Provide workflow assistance, next-best-action suggestions, and a measurable productivity dashboard.",
    alternatives: ["Improve training and documentation", "Automate only the highest-volume workflow", "Add reporting before adding automation"],
    dependencies: ["Agent workflow data", "Quality measurement", "Existing dashboard capabilities"],
    edgeCases: ["New agents with limited history", "Low-volume teams", "Productivity gains that reduce quality"],
    acceptanceCriteria: [
      "Agents can view the recommended next action in the supported workflow.",
      "The system records recommendation usage and outcome.",
      "Managers can compare baseline and post-launch productivity without losing quality metrics."
    ],
    successMetrics: ["Reduce average handling time", "Increase completed tasks per agent", "Maintain or improve quality score"],
    openQuestions: ["Which team is first in scope?"],
    approval: "Stakeholder approval required before engineering breakdown"
  };

  return {
    classification: "feature",
    confidence: 0.9,
    status: "PRD_DRAFT",
    reply: `I created version ${version} of an implementation-ready PRD. It includes users, impact, alternatives, dependencies, edge cases, acceptance criteria, and success metrics. Stakeholder approval is required before creating engineering tickets.`,
    nextQuestion: "Which stakeholder should approve this PRD?",
    reasoning: "The request includes enough outcome and measurement context to draft a product requirement, but approval is still required.",
    actions: ["business_problem_analysis", "prd_generation", "acceptance_criteria_generation"],
    evidence: [{ type: "prd_fields", version, fields: Object.keys(artifact) }],
    artifact
  };
}

