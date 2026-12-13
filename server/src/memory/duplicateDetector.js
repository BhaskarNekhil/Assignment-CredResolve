import { listCases } from "../store/index.js";

const stopWords = new Set([
  "a", "an", "and", "are", "be", "the", "this", "that", "to", "of", "in", "on", "for", "is", "it", "we", "need", "please", "our", "with", "not"
]);

export function tokenize(text) {
  return new Set(String(text || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").split(" ").filter((word) => word.length > 2 && !stopWords.has(word)));
}

export function similarity(left, right) {
  const leftTokens = tokenize(left);
  const rightTokens = tokenize(right);
  if (!leftTokens.size || !rightTokens.size) return 0;
  const overlap = [...leftTokens].filter((token) => rightTokens.has(token)).length;
  return (2 * overlap) / (leftTokens.size + rightTokens.size);
}

function caseText(record) {
  const userMessages = (record.messages || []).filter((message) => message.role === "user").map((message) => message.content);
  return [record.title, ...userMessages].join(" ");
}

export async function findDuplicateCase(messages, excludeCaseId) {
  const requestText = messages.filter((message) => message.role === "user").map((message) => message.content).join(" ");
  const requestTokens = tokenize(requestText);
  if (requestTokens.size < 3) return null;
  const candidates = await listCases();
  const matches = candidates
    .filter((record) => record.id !== excludeCaseId)
    .map((record) => ({ record, score: similarity(requestText, caseText(record)) }))
    .filter(({ score }) => score >= 0.55)
    .sort((a, b) => b.score - a.score);
  const match = matches[0];
  if (!match) return null;
  return { caseId: match.record.id, title: match.record.title, score: Number(match.score.toFixed(2)) };
}

