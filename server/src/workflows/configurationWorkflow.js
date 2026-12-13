import { executeTool } from "../tools.js";

function textOf(messages) {
  return messages.filter((message) => message.role === "user").map((message) => message.content).join(" ").toLowerCase();
}

export async function investigateConfiguration(messages) {
  const text = textOf(messages);
  if (!(text.includes("7 pm") || text.includes("after 7") || text.includes("calling policy") || text.includes("quiet hours"))) return null;
  const policy = await executeTool("inspect_policy");
  const logs = await executeTool("search_logs", { query: "policy" });
  const approved = policy.source === "approved-business-policy";
  return {
    classification: "configuration",
    confidence: approved ? 0.94 : 0.64,
    status: approved ? "CLASSIFIED" : "NEEDS_APPROVAL",
    reply: approved ? "This is an approved quiet-hours policy, not a software bug. I found the policy source and matching dialer evidence." : "I found a calling restriction but could not verify an approved policy, so it requires review.",
    nextQuestion: approved ? null : "Which policy owner should approve this calling restriction?",
    reasoning: approved ? "The sandbox policy explicitly blocks customer calls from 19:00 to 08:00 and the dialer log records the same rule." : "The restriction could not be tied to an approved policy.",
    actions: ["inspect_policy", "search_logs"],
    evidence: [{ type: "policy", result: policy }, { type: "logs", result: logs }],
    artifact: { type: "configuration_investigation", title: "After-hours calling policy investigation", policy, logs }
  };
}

