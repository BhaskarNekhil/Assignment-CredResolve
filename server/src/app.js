import express from "express";
import cors from "cors";
import { randomUUID } from "node:crypto";
import { config } from "./config.js";
import { addEvent, createCase, getCase, listCases, listEvents, semanticSearchAvailable, storageMode, updateCase } from "./store/index.js";
import { decide } from "./agent.js";
import { executeTool } from "./tools.js";
import { validateInput } from "./guardrails.js";
import { canTransition, requireTransition } from "./workflow.js";
import { requireRole } from "./auth.js";
import { requestTelemetry } from "./observability.js";

const app = express();
app.use(cors({ origin: config.clientOrigin }));
app.use(express.json());
app.use(requestTelemetry);

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "issuepilot", storage: storageMode, semanticSearch: semanticSearchAvailable }));
app.get("/api/cases", async (_req, res) => res.json(await listCases()));
app.get("/api/cases/:id", async (req, res) => {
  const record = await getCase(req.params.id);
  if (!record) return res.status(404).json({ error: "Case not found" });
  return res.json({ ...record, timeline: await listEvents(record.id) });
});

app.post("/api/cases", async (req, res, next) => {
  try {
    const input = validateInput(req.body?.message);
    if (!input.ok) return res.status(400).json({ error: input.error });
    const record = await createCase({ title: req.body.title, message: input.value });
    const decision = await decide(record.messages, record);
    const updated = await updateCase(record.id, (current) => ({
      classification: decision.classification,
      confidence: decision.confidence,
      status: decision.status,
      decisions: [...current.decisions, decision],
      actions: [...current.actions, ...decision.actions],
      facts: decision.facts || current.facts,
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
    const input = validateInput(req.body?.message);
    if (!input.ok) return res.status(400).json({ error: input.error });
    const userMessage = { id: randomUUID(), role: "user", content: input.value, createdAt: new Date().toISOString() };
    const decision = await decide([...record.messages, userMessage], record);
    const updated = await updateCase(record.id, (current) => ({
      status: decision.status,
      classification: decision.classification,
      confidence: decision.confidence,
      decisions: [...current.decisions, decision],
      actions: [...current.actions, ...decision.actions],
      facts: decision.facts || current.facts,
      artifacts: decision.artifact ? [...current.artifacts, decision.artifact] : current.artifacts,
      messages: [...current.messages, userMessage, { id: randomUUID(), role: "assistant", content: decision.reply, createdAt: new Date().toISOString() }]
    }));
    await addEvent(record.id, { type: "agent_turn", summary: decision.reply, metadata: { actions: decision.actions } });
    return res.json({ ...updated, decision });
  } catch (error) { return next(error); }
});

app.post("/api/cases/:id/submit-approval", requireRole("operator", "administrator"), async (req, res, next) => {
  try {
    const record = await getCase(req.params.id);
    if (!record) return res.status(404).json({ error: "Case not found" });
    if (!canTransition(record.status, "NEEDS_APPROVAL")) return res.status(400).json({ error: `Cannot submit ${record.status} for approval` });
    const updated = await updateCase(record.id, (current) => ({ status: "NEEDS_APPROVAL", actions: [...current.actions, "approval_requested"], approvals: [...(current.approvals || []), { type: "requested", actor: req.actor, createdAt: new Date().toISOString() }] }));
    await addEvent(record.id, { type: "approval_requested", summary: "Human approval requested" });
    return res.json(updated);
  } catch (error) { return next(error); }
});

app.post("/api/cases/:id/approve", requireRole("reviewer", "administrator"), async (req, res, next) => {
  try {
    const record = await getCase(req.params.id);
    if (!record) return res.status(404).json({ error: "Case not found" });
    if (!canTransition(record.status, "VALIDATING")) return res.status(400).json({ error: `Cannot approve a case in ${record.status}` });
    const updated = await updateCase(record.id, (current) => ({ status: "VALIDATING", actions: [...current.actions, "approval_approved"], approvals: [...(current.approvals || []), { type: "approved", actor: req.actor, createdAt: new Date().toISOString() }] }));
    await addEvent(record.id, { type: "approval_granted", summary: "Human approval granted; validation started" });
    return res.json(updated);
  } catch (error) { return next(error); }
});

app.post("/api/cases/:id/reject", requireRole("reviewer", "administrator"), async (req, res, next) => {
  try {
    const record = await getCase(req.params.id);
    if (!record) return res.status(404).json({ error: "Case not found" });
    if (!canTransition(record.status, "REOPENED")) return res.status(400).json({ error: `Cannot reject a case in ${record.status}` });
    const reason = req.body?.reason || "Human reviewer requested more investigation";
    const updated = await updateCase(record.id, (current) => ({ status: "REOPENED", actions: [...current.actions, "approval_rejected"], approvals: [...(current.approvals || []), { type: "rejected", actor: req.actor, reason, createdAt: new Date().toISOString() }], decisions: [...current.decisions, { type: "rejection", reason }] }));
    await addEvent(record.id, { type: "approval_rejected", summary: reason });
    return res.json(updated);
  } catch (error) { return next(error); }
});

app.post("/api/cases/:id/validate", requireRole("operator", "reviewer", "administrator"), async (req, res, next) => {
  try {
    const record = await getCase(req.params.id);
    if (!record) return res.status(404).json({ error: "Case not found" });
    if (record.status !== "VALIDATING") return res.status(400).json({ error: "Case must be in VALIDATING state" });
    const result = await executeTool("run_tests");
    const nextStatus = result.passed ? "RESOLVED" : "REOPENED";
    const updated = await updateCase(record.id, (current) => ({
      status: nextStatus,
      actions: [...current.actions, result.passed ? "validation_passed" : "validation_failed"],
      artifacts: [...current.artifacts, { type: "validation_report", result }]
    }));
    await addEvent(record.id, { type: "validation_completed", summary: result.passed ? "Validation passed; case resolved" : "Validation failed; case reopened", metadata: result });
    return res.json({ ...updated, validation: result });
  } catch (error) { return next(error); }
});

app.post("/api/cases/:id/tickets", requireRole("operator", "administrator"), async (req, res, next) => {
  try {
    const record = await getCase(req.params.id);
    if (!record) return res.status(404).json({ error: "Case not found" });
    const ticket = { type: "engineering_ticket", id: `ENG-${randomUUID().slice(0, 8).toUpperCase()}`, title: req.body?.title || record.title, description: req.body?.description || "Generated from the approved case investigation", status: "OPEN" };
    const updated = await updateCase(record.id, (current) => ({ artifacts: [...current.artifacts, ticket], actions: [...current.actions, "engineering_ticket_created"] }));
    await addEvent(record.id, { type: "ticket_created", summary: `${ticket.id} created for human engineering follow-up` });
    return res.status(201).json({ ...updated, ticket });
  } catch (error) { return next(error); }
});

app.post("/api/cases/:id/follow-ups", requireRole("operator", "administrator"), async (req, res, next) => {
  try {
    const record = await getCase(req.params.id);
    if (!record) return res.status(404).json({ error: "Case not found" });
    if (!req.body?.message?.trim()) return res.status(400).json({ error: "message is required" });
    const followUp = { id: randomUUID(), message: req.body.message.trim(), owner: req.body.owner || "IssuePilot", dueAt: req.body.dueAt || null, status: "PENDING", createdAt: new Date().toISOString() };
    const updated = await updateCase(record.id, (current) => ({ followUps: [...(current.followUps || []), followUp], actions: [...current.actions, "follow_up_created"] }));
    await addEvent(record.id, { type: "follow_up_created", summary: followUp.message, metadata: followUp });
    return res.status(201).json({ ...updated, followUp });
  } catch (error) { return next(error); }
});

app.patch("/api/cases/:id/tickets/:ticketId", requireRole("operator", "administrator"), async (req, res, next) => {
  try {
    const record = await getCase(req.params.id);
    if (!record) return res.status(404).json({ error: "Case not found" });
    const allowed = ["OPEN", "IN_PROGRESS", "BLOCKED", "DONE"];
    if (!allowed.includes(req.body?.status)) return res.status(400).json({ error: "Invalid ticket status" });
    let changed = false;
    const artifacts = record.artifacts.map((artifact) => {
      if (artifact.id !== req.params.ticketId) return artifact;
      changed = true;
      return { ...artifact, status: req.body.status, updatedAt: new Date().toISOString() };
    });
    if (!changed) return res.status(404).json({ error: "Ticket not found" });
    const updated = await updateCase(record.id, () => ({ artifacts, actions: [...record.actions, `ticket_${req.body.status.toLowerCase()}`] }));
    await addEvent(record.id, { type: "ticket_status_changed", summary: `${req.params.ticketId} moved to ${req.body.status}` });
    return res.json(updated);
  } catch (error) { return next(error); }
});

app.post("/api/cases/:id/follow-ups/:followUpId/complete", requireRole("operator", "administrator"), async (req, res, next) => {
  try {
    const record = await getCase(req.params.id);
    if (!record) return res.status(404).json({ error: "Case not found" });
    let changed = false;
    const followUps = (record.followUps || []).map((followUp) => {
      if (followUp.id !== req.params.followUpId) return followUp;
      changed = true;
      return { ...followUp, status: "COMPLETED", completedAt: new Date().toISOString() };
    });
    if (!changed) return res.status(404).json({ error: "Follow-up not found" });
    const updated = await updateCase(record.id, () => ({ followUps, actions: [...record.actions, "follow_up_completed"] }));
    await addEvent(record.id, { type: "follow_up_completed", summary: "Follow-up completed" });
    return res.json(updated);
  } catch (error) { return next(error); }
});

app.post("/api/cases/:id/reopen", requireRole("operator", "reviewer", "administrator"), async (req, res, next) => {
  try {
    const record = await getCase(req.params.id);
    if (!record) return res.status(404).json({ error: "Case not found" });
    if (!canTransition(record.status, "REOPENED")) return res.status(400).json({ error: `Cannot reopen a case in ${record.status}` });
    const reason = req.body?.reason || "The delivered solution did not address the original problem";
    const updated = await updateCase(record.id, (current) => ({ status: "REOPENED", actions: [...current.actions, "case_reopened"], decisions: [...current.decisions, { type: "reopen", reason }] }));
    await addEvent(record.id, { type: "case_reopened", summary: reason });
    return res.json(updated);
  } catch (error) { return next(error); }
});

app.patch("/api/cases/:id/ownership", requireRole("operator", "administrator"), async (req, res, next) => {
  try {
    const record = await getCase(req.params.id);
    if (!record) return res.status(404).json({ error: "Case not found" });
    const updated = await updateCase(record.id, (current) => ({
      owner: req.body?.owner ?? current.owner,
      dueAt: req.body?.dueAt ?? current.dueAt,
      blockers: req.body?.blockers ?? current.blockers,
      dependencies: req.body?.dependencies ?? current.dependencies,
      actions: [...current.actions, "ownership_updated"]
    }));
    await addEvent(record.id, { type: "ownership_updated", summary: "Owner, due date, blockers, or dependencies updated", metadata: req.body });
    return res.json(updated);
  } catch (error) { return next(error); }
});

app.post("/api/cases/:id/corrections", requireRole("reviewer", "administrator"), async (req, res, next) => {
  try {
    const record = await getCase(req.params.id);
    if (!record) return res.status(404).json({ error: "Case not found" });
    if (!req.body?.correction?.trim()) return res.status(400).json({ error: "correction is required" });
    const correction = { id: randomUUID(), correction: req.body.correction.trim(), actor: req.actor, createdAt: new Date().toISOString() };
    const updated = await updateCase(record.id, (current) => ({ corrections: [...(current.corrections || []), correction], decisions: [...current.decisions, { type: "human_correction", correction }] }));
    await addEvent(record.id, { type: "human_correction", summary: correction.correction, metadata: correction });
    return res.status(201).json({ ...updated, correction });
  } catch (error) { return next(error); }
});

app.post("/api/cases/:id/status", requireRole("operator", "reviewer", "administrator"), async (req, res, next) => {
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

