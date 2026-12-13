export const STATES = {
  GATHERING_CONTEXT: "GATHERING_CONTEXT",
  CLASSIFIED: "CLASSIFIED",
  INVESTIGATING: "INVESTIGATING",
  PRD_DRAFT: "PRD_DRAFT",
  NEEDS_APPROVAL: "NEEDS_APPROVAL",
  VALIDATING: "VALIDATING",
  RESOLVED: "RESOLVED",
  ESCALATED: "ESCALATED",
  REOPENED: "REOPENED"
};

const transitions = {
  GATHERING_CONTEXT: ["CLASSIFIED", "REOPENED"],
  CLASSIFIED: ["INVESTIGATING", "PRD_DRAFT", "ESCALATED"],
  INVESTIGATING: ["NEEDS_APPROVAL", "VALIDATING", "ESCALATED"],
  PRD_DRAFT: ["NEEDS_APPROVAL", "ESCALATED"],
  NEEDS_APPROVAL: ["VALIDATING", "ESCALATED", "REOPENED"],
  VALIDATING: ["RESOLVED", "REOPENED", "ESCALATED"],
  RESOLVED: ["REOPENED"],
  ESCALATED: ["REOPENED"],
  REOPENED: ["GATHERING_CONTEXT"]
};

export function canTransition(from, to) {
  return transitions[from]?.includes(to) || false;
}

export function requireTransition(from, to) {
  if (!canTransition(from, to)) {
    throw new Error(`Invalid case transition: ${from} -> ${to}`);
  }
  return to;
}

