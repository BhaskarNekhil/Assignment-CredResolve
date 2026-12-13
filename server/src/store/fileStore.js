import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

const dataDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../data");
const dataFile = path.join(dataDirectory, "issuepilot.json");

const emptyDatabase = { cases: [], events: [] };

async function ensureDatabase() {
  await fs.mkdir(dataDirectory, { recursive: true });
  try {
    await fs.access(dataFile);
  } catch {
    await fs.writeFile(dataFile, JSON.stringify(emptyDatabase, null, 2));
  }
}

async function readDatabase() {
  await ensureDatabase();
  return JSON.parse(await fs.readFile(dataFile, "utf8"));
}

async function writeDatabase(database) {
  await ensureDatabase();
  await fs.writeFile(dataFile, JSON.stringify(database, null, 2));
}

export async function listCases() {
  const database = await readDatabase();
  return database.cases.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getCase(caseId) {
  const database = await readDatabase();
  return database.cases.find((item) => item.id === caseId) || null;
}

export async function createCase(input) {
  const database = await readDatabase();
  const now = new Date().toISOString();
  const record = {
    id: randomUUID(),
    title: input.title || input.message.slice(0, 70),
    status: "GATHERING_CONTEXT",
    classification: null,
    confidence: null,
    messages: [{ id: randomUUID(), role: "user", content: input.message, createdAt: now }],
    facts: [],
    decisions: [],
    actions: [],
    artifacts: [],
    followUps: [],
    blockers: [],
    dependencies: [],
    approvals: [],
    corrections: [],
    owner: null,
    dueAt: null,
    createdAt: now,
    updatedAt: now
  };
  database.cases.push(record);
  await writeDatabase(database);
  return record;
}

export async function updateCase(caseId, updater) {
  const database = await readDatabase();
  const index = database.cases.findIndex((item) => item.id === caseId);
  if (index === -1) return null;
  const current = database.cases[index];
  const updated = { ...current, ...updater(current), updatedAt: new Date().toISOString() };
  database.cases[index] = updated;
  await writeDatabase(database);
  return updated;
}

export async function addEvent(caseId, event) {
  const database = await readDatabase();
  const record = { id: randomUUID(), caseId, createdAt: new Date().toISOString(), ...event };
  database.events.push(record);
  await writeDatabase(database);
  return record;
}

export async function listEvents(caseId) {
  const database = await readDatabase();
  return database.events.filter((event) => event.caseId === caseId);
}

export async function upsertCaseEmbedding() {
  return undefined;
}

export async function searchSimilarCaseEmbeddings() {
  return [];
}

