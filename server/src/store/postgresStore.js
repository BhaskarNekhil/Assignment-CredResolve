import { randomUUID } from "node:crypto";
import { pool, withTransaction } from "../database/pool.js";

function mapCase(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    classification: row.classification,
    confidence: row.confidence,
    messages: row.messages || [],
    facts: row.facts || [],
    decisions: row.decisions || [],
    actions: row.actions || [],
    artifacts: row.artifacts || [],
    followUps: row.follow_ups || [],
    blockers: row.blockers || [],
    dependencies: row.dependencies || [],
    approvals: row.approvals || [],
    corrections: row.corrections || [],
    owner: row.owner,
    dueAt: row.due_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export async function listCases() {
  const { rows } = await pool.query("SELECT * FROM cases ORDER BY updated_at DESC");
  return rows.map(mapCase);
}

export async function getCase(caseId) {
  const { rows } = await pool.query("SELECT * FROM cases WHERE id = $1", [caseId]);
  return mapCase(rows[0]);
}

export async function createCase(input) {
  const id = randomUUID();
  const message = { id: randomUUID(), role: "user", content: input.message, createdAt: new Date().toISOString() };
  const now = new Date().toISOString();
  const record = {
    id,
    title: input.title || input.message.slice(0, 70),
    status: "GATHERING_CONTEXT",
    classification: null,
    confidence: null,
    messages: [message],
    facts: [],
    decisions: [],
    actions: [],
    artifacts: [],
    createdAt: now,
    updatedAt: now
  };
  await withTransaction(async (client) => {
    await client.query(`
      INSERT INTO cases (id, title, status, classification, confidence, messages, facts, decisions, actions, artifacts, follow_ups, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb, $10::jsonb, $11::jsonb, $12, $13)
    `, [id, record.title, record.status, null, null, JSON.stringify(record.messages), "[]", "[]", "[]", "[]", "[]", now, now]);
  });
  return record;
}

export async function updateCase(caseId, updater) {
  const current = await getCase(caseId);
  if (!current) return null;
  const updated = { ...current, ...updater(current), updatedAt: new Date().toISOString() };
  await pool.query(`
      UPDATE cases SET title = $2, status = $3, classification = $4, confidence = $5,
      messages = $6::jsonb, facts = $7::jsonb, decisions = $8::jsonb,
      actions = $9::jsonb, artifacts = $10::jsonb, follow_ups = $11::jsonb,
      blockers = $12::jsonb, dependencies = $13::jsonb, approvals = $14::jsonb,
      corrections = $15::jsonb, owner = $16, due_at = $17, updated_at = $18
    WHERE id = $1
  `, [updated.id, updated.title, updated.status, updated.classification, updated.confidence,
    JSON.stringify(updated.messages), JSON.stringify(updated.facts), JSON.stringify(updated.decisions),
    JSON.stringify(updated.actions), JSON.stringify(updated.artifacts), JSON.stringify(updated.followUps || []),
    JSON.stringify(updated.blockers || []), JSON.stringify(updated.dependencies || []), JSON.stringify(updated.approvals || []),
    JSON.stringify(updated.corrections || []), updated.owner || null, updated.dueAt || null, updated.updatedAt]);
  return updated;
}

export async function addEvent(caseId, event) {
  const record = { id: randomUUID(), caseId, createdAt: new Date().toISOString(), ...event };
  await pool.query(`
    INSERT INTO case_events (id, case_id, type, summary, metadata, created_at)
    VALUES ($1, $2, $3, $4, $5::jsonb, $6)
  `, [record.id, caseId, record.type, record.summary, JSON.stringify(record.metadata || {}), record.createdAt]);
  return record;
}

export async function listEvents(caseId) {
  const { rows } = await pool.query("SELECT * FROM case_events WHERE case_id = $1 ORDER BY created_at", [caseId]);
  return rows.map((row) => ({
    id: row.id,
    caseId: row.case_id,
    type: row.type,
    summary: row.summary,
    metadata: row.metadata || {},
    createdAt: row.created_at
  }));
}

function vectorLiteral(embedding) {
  if (!Array.isArray(embedding) || embedding.some((value) => !Number.isFinite(value))) {
    throw new Error("Invalid embedding vector");
  }
  return `[${embedding.join(",")}]`;
}

export async function upsertCaseEmbedding(caseId, embedding, sourceText, model) {
  const now = new Date().toISOString();
  await pool.query(`
    INSERT INTO case_embeddings (case_id, embedding, source_text, model, created_at, updated_at)
    VALUES ($1, $2::vector, $3, $4, $5, $5)
    ON CONFLICT (case_id) DO UPDATE SET embedding = EXCLUDED.embedding,
      source_text = EXCLUDED.source_text, model = EXCLUDED.model, updated_at = EXCLUDED.updated_at
  `, [caseId, vectorLiteral(embedding), sourceText, model, now]);
}

export async function searchSimilarCaseEmbeddings(embedding, excludeCaseId, limit = 5) {
  const { rows } = await pool.query(`
    SELECT c.id, c.title, ce.source_text,
      1 - (ce.embedding <=> $1::vector) AS similarity
    FROM case_embeddings ce
    JOIN cases c ON c.id = ce.case_id
    WHERE c.id <> $2
    ORDER BY ce.embedding <=> $1::vector
    LIMIT $3
  `, [vectorLiteral(embedding), excludeCaseId || "", limit]);
  return rows.map((row) => ({
    caseId: row.id,
    title: row.title,
    sourceText: row.source_text,
    score: Number(Number(row.similarity).toFixed(4))
  }));
}

