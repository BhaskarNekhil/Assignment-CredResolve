const factPatterns = [
  ["expectedBehavior", /expected(?: behavior)?(?: is| was|:)?\s*([^.!?]+)/i],
  ["actualBehavior", /(?:actually happened|actual(?: behavior)?|instead)(?: is| was|:)?\s*([^.!?]+)/i],
  ["affectedUsers", /(?:affects?|for|used by)\s+([^.!?]+)/i],
  ["businessImpact", /(?:impact|because|causing|costs?)\s+([^.!?]+)/i],
  ["reproductionSteps", /(?:steps? to reproduce|reproduce)\s*:?\s*([^.!?]+)/i],
  ["owner", /(?:owner|responsible person|assigned to)\s*:?\s*([^.!?]+)/i],
  ["dueDate", /(?:due|deadline)\s*(?:date|on)?\s*:?\s*([^.!?]+)/i]
];

function clean(value) {
  return value?.trim().replace(/\s+/g, " ") || null;
}

export function extractFacts(messages) {
  const facts = [];
  for (const message of messages.filter((item) => item.role === "user")) {
    const text = message.content || "";
    for (const [key, pattern] of factPatterns) {
      const match = text.match(pattern);
      const value = clean(match?.[1]);
      if (value) facts.push({ key, value, sourceMessageId: message.id, updatedAt: new Date().toISOString() });
    }
    const measurement = text.match(/from\s+([\d,.]+(?:\s+\w+)?)\s+to\s+([\d,.]+(?:\s+\w+)?)/i);
    if (measurement) {
      facts.push({ key: "baseline", value: clean(measurement[1]), sourceMessageId: message.id, updatedAt: new Date().toISOString() });
      facts.push({ key: "target", value: clean(measurement[2]), sourceMessageId: message.id, updatedAt: new Date().toISOString() });
    }
    const stakeholder = text.match(/(?:one stakeholder|another stakeholder|stakeholder [a-z]+)\s+([^.!?]+)/i);
    if (stakeholder) facts.push({ key: "stakeholderStatement", value: clean(stakeholder[0]), sourceMessageId: message.id, updatedAt: new Date().toISOString() });
  }
  return facts;
}

export function mergeFacts(existing = [], extracted = []) {
  const merged = new Map(existing.map((fact) => [fact.key, fact]));
  for (const fact of extracted) merged.set(fact.key, fact);
  return [...merged.values()];
}

export function factMap(facts = []) {
  return Object.fromEntries(facts.map((fact) => [fact.key, fact.value]));
}

export function missingQuestions(facts = [], classification) {
  const known = factMap(facts);
  if (classification === "bug") {
    const questions = [];
    if (!known.expectedBehavior) questions.push({ key: "expectedBehavior", question: "What should have happened?" });
    if (!known.actualBehavior) questions.push({ key: "actualBehavior", question: "What happened instead?" });
    if (!known.affectedUsers) questions.push({ key: "affectedUsers", question: "Who is affected by this issue?" });
    return questions;
  }
  if (["feature", "enhancement"].includes(classification)) {
    const questions = [];
    if (!known.affectedUsers) questions.push({ key: "affectedUsers", question: "Which users are affected?" });
    if (!known.baseline) questions.push({ key: "baseline", question: "What is the current baseline?" });
    if (!known.target) questions.push({ key: "target", question: "What measurable target should we achieve?" });
    if (!known.businessImpact) questions.push({ key: "businessImpact", question: "What business impact should this address?" });
    return questions;
  }
  return [];
}

export function gatherRequirementContext(messages, previous = {}) {
  const extracted = extractFacts(messages);
  const facts = mergeFacts(previous.facts || [], extracted);
  return { facts, missing: missingQuestions(facts, previous.classification) };
}

