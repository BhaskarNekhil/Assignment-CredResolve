import express from "express";
import cors from "cors";
import { randomUUID } from "node:crypto";
import { config } from "./config.js";
import { addEvent, createCase, getCase, listCases, listEvents, semanticSearchAvailable, storageMode, updateCase } from "./store/index.js";
import { decide } from "./agent.js";
import { canTransition, requireTransition } from "./workflow.js";

const app = express();
app.use(cors({ origin: config.clientOrigin }));
app.use(express.json());

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "issuepilot", storage: storageMode, semanticSearch: semanticSearchAvailable }));
app.get("/api/cases", async (_req, res) => res.json(await listCases()));
app.get("/api/cases/:id", async (req, res) => {
  const record = await getCase(req.params.id);
  if (!record) return res.status(404).json({ error: "Case not found" });
  return res.json({ ...record, timeline: await listEvents(record.id) });
});

app.post("/api/cases", async (req, res, next) => {
  try {
    if (!req.body?.message?.trim()) return res.status(400).json({ error: "message is required" });
    const record = await createCase({ title: req.body.title, message: req.body.message.trim() });
    const decision = await decide(record.messages, record);
    const updated = await updateCase(record.id, (current) => ({
      classification: decision.classification,
      confidence: decision.confidence,
      status: decision.status,
      decisions: [...current.decisions, decision],
      actions: [...current.actions, ...decision.actions],
      artifacts: decision.artifact ? [...current.artifacts, decision.artifact] : current.artifacts,
      messages: [...current.messages, { id: randomUUID(), role: "assistant", content: decision.reply, createdAt: new Date().toISOString() }]
    }));
    await addEvent(record.id, { type: "case_created", summary: "Case created and initial decision generated" });
    return res.status(201).json({ ...updated, decision });
  } catch (error) { return next(error); }
});

app.post("/api/cases/:id/messages", async (req, res, next) => {
  try {
    const record = await getCase(req.params.id);
    if (!record) return res.status(404).json({ error: "Case not found" });
    if (!req.body?.message?.trim()) return res.status(400).json({ error: "message is required" });
    const userMessage = { id: randomUUID(), role: "user", content: req.body.message.trim(), createdAt: new Date().toISOString() };
    const decision = await decide([...record.messages, userMessage], record);
    const updated = await updateCase(record.id, (current) => ({
      status: decision.status,
      classification: decision.classification,
      confidence: decision.confidence,
      decisions: [...current.decisions, decision],
      actions: [...current.actions, ...decision.actions],
      messages: [...current.messages, userMessage, { id: randomUUID(), role: "assistant", content: decision.reply, createdAt: new Date().toISOString() }]
    }));
    await addEvent(record.id, { type: "agent_turn", summary: decision.reply, metadata: { actions: decision.actions } });
    return res.json({ ...updated, decision });
  } catch (error) { return next(error); }
});

app.post("/api/cases/:id/status", async (req, res, next) => {
  try {
    const record = await getCase(req.params.id);
    if (!record) return res.status(404).json({ error: "Case not found" });
    if (!canTransition(record.status, req.body.status)) return res.status(400).json({ error: `Cannot move ${record.status} to ${req.body.status}` });
    requireTransition(record.status, req.body.status);
    const updated = await updateCase(record.id, () => ({ status: req.body.status }));
    await addEvent(record.id, { type: "status_changed", summary: `${record.status} → ${req.body.status}` });
    return res.json(updated);
  } catch (error) { return next(error); }
});

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: "Unexpected server error" });
});

export default app;

