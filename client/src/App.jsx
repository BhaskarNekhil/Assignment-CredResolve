import { useEffect, useMemo, useState } from "react";
import { api } from "./api.js";

const samples = [
  "The collection dashboard is showing incorrect numbers.",
  "We need AI to improve agent productivity.",
  "The system is not allowing agents to call customers after 7 PM."
];

function App() {
  const [cases, setCases] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [selected, setSelected] = useState(null);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const refresh = async (caseId = selectedId) => {
    const rows = await api.listCases();
    setCases(rows);
    if (caseId) setSelected(await api.getCase(caseId));
  };

  useEffect(() => { refresh().catch((err) => setError(err.message)); }, []);
  const current = selected || cases.find((item) => item.id === selectedId);
  const stats = useMemo(() => ({
    open: cases.filter((item) => !["RESOLVED", "ESCALATED"].includes(item.status)).length,
    approvals: cases.filter((item) => item.status === "NEEDS_APPROVAL").length,
    resolved: cases.filter((item) => item.status === "RESOLVED").length
  }), [cases]);

  async function createCase(message) {
    setLoading(true); setError("");
    try {
      const created = await api.createCase(message);
      setSelectedId(created.id); setSelected(created); await refresh(created.id);
    } catch (err) { setError(err.message); } finally { setLoading(false); }
  }

  async function sendMessage(event) {
    event.preventDefault();
    if (!draft.trim() || !current) return;
    setLoading(true); setError("");
    try {
      const updated = await api.sendMessage(current.id, draft.trim());
      setSelected(updated); setDraft(""); await refresh(updated.id);
    } catch (err) { setError(err.message); } finally { setLoading(false); }
  }

  async function selectCase(id) {
    setSelectedId(id); setSelected(await api.getCase(id));
  }

  async function performAction(action) {
    if (!current) return;
    setLoading(true); setError("");
    try {
      const actions = {
        submitApproval: () => api.submitApproval(current.id),
        approve: () => api.approve(current.id),
        reject: () => api.reject(current.id, "Reviewer requested more evidence"),
        validate: () => api.validate(current.id),
        ticket: () => api.createTicket(current.id, current.title, "Follow up on the investigation artifact and proposed resolution.")
      };
      const updated = await actions[action]();
      setSelected(updated);
      await refresh(updated.id);
    } catch (err) { setError(err.message); } finally { setLoading(false); }
  }

  async function createFollowUp(message, dueAt) {
    if (!current || !message.trim()) return;
    setLoading(true); setError("");
    try {
      const updated = await api.createFollowUp(current.id, message.trim(), dueAt || null);
      setSelected(updated); await refresh(updated.id);
    } catch (err) { setError(err.message); } finally { setLoading(false); }
  }

  async function completeFollowUp(followUpId) {
    if (!current) return;
    setLoading(true); setError("");
    try {
      const updated = await api.completeFollowUp(current.id, followUpId);
      setSelected(updated); await refresh(updated.id);
    } catch (err) { setError(err.message); } finally { setLoading(false); }
  }

  async function updateTicketStatus(ticketId, status) {
    if (!current) return;
    setLoading(true); setError("");
    try {
      const updated = await api.updateTicket(current.id, ticketId, status);
      setSelected(updated); await refresh(updated.id);
    } catch (err) { setError(err.message); } finally { setLoading(false); }
  }

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark">✦</span><span>IssuePilot</span></div>
      <button className="new-case" onClick={() => { setSelected(null); setSelectedId(null); }}>+ New case</button>
      <nav><span className="nav-label">WORKSPACE</span><button className="nav-item active">◈ All cases <b>{cases.length}</b></button><button className="nav-item">◌ Evaluations</button></nav>
      <div className="sidebar-note"><strong>Autonomous resolution</strong><p>Clarify. Investigate. Own the outcome.</p></div>
    </aside>
    <main className="main-content">
      <header className="topbar"><div><span className="eyebrow">ENGINEERING OPERATIONS</span><h1>Command center</h1></div><div className="status-dot">● Demo environment</div></header>
      {error && <div className="error-banner">{error}</div>}
      {!current ? <Dashboard stats={stats} samples={samples} onCreate={createCase} cases={cases} onSelect={selectCase} /> : <CaseWorkspace current={current} draft={draft} setDraft={setDraft} onSend={sendMessage} onAction={performAction} onFollowUp={createFollowUp} onCompleteFollowUp={completeFollowUp} onTicketStatus={updateTicketStatus} loading={loading} onBack={() => { setSelected(null); setSelectedId(null); }} />}
    </main>
  </div>;
}

function Dashboard({ stats, samples, onCreate, cases, onSelect }) {
  const [newQuestion, setNewQuestion] = useState("");
  function submitQuestion(event) {
    event.preventDefault();
    if (!newQuestion.trim()) return;
    onCreate(newQuestion.trim());
    setNewQuestion("");
  }

  return <section className="dashboard"><div className="hero"><div><span className="eyebrow">GOOD MORNING, OPERATOR</span><h2>Turn messy requests into <em>clear outcomes.</em></h2><p>Describe a business or engineering problem and let the agent gather context, choose a path, and follow through.</p></div><div className="hero-orbit">✦</div></div><div className="stat-grid"><Stat label="Open cases" value={stats.open} /><Stat label="Awaiting approval" value={stats.approvals} /><Stat label="Resolved" value={stats.resolved} /></div><div className="dashboard-grid"><div className="card quick-start"><div className="card-heading"><div><span className="eyebrow">NEW REQUEST</span><h3>What needs attention?</h3></div></div><form className="new-question-form" onSubmit={submitQuestion}><textarea value={newQuestion} onChange={(event) => setNewQuestion(event.target.value)} placeholder="Describe a bug, requirement, or operational issue…" rows="4" /><button type="submit" disabled={!newQuestion.trim()}>Ask IssuePilot ↗</button></form><span className="sample-label">TRY A SAMPLE</span>{samples.map((sample) => <button className="sample-button" key={sample} onClick={() => onCreate(sample)}><span>↗</span>{sample}<b>→</b></button>)}</div><div className="card recent"><div className="card-heading"><div><span className="eyebrow">RECENT ACTIVITY</span><h3>Cases</h3></div></div>{cases.length ? cases.slice(0, 5).map((item) => <button className="recent-row" key={item.id} onClick={() => onSelect(item.id)}><span className="case-icon">{item.classification === "feature" ? "◆" : "⚠"}</span><span><strong>{item.title}</strong><small>{item.status.replaceAll("_", " ")}</small></span><b>→</b></button>) : <div className="empty-state">No cases yet. Start with a sample request.</div>}</div></div></section>;
}

function Stat({ label, value }) { return <div className="stat"><span>{label}</span><strong>{value}</strong></div>; }

function CaseWorkspace({ current, draft, setDraft, onSend, onAction, onFollowUp, onCompleteFollowUp, onTicketStatus, loading, onBack }) {
  const latest = current.decisions?.at(-1);
  return <section className="workspace"><button className="back-button" onClick={onBack}>← Back to command center</button><div className="workspace-header"><div><span className="eyebrow">CASE {current.id.slice(0, 8).toUpperCase()}</span><h2>{current.title}</h2></div><span className={`status-pill ${current.status.toLowerCase()}`}>{current.status.replaceAll("_", " ")}</span></div><div className="workspace-grid"><div className="card conversation"><div className="card-heading"><div><span className="eyebrow">ACTIVE CONVERSATION</span><h3>Agent workspace</h3></div><span className="live-indicator">● Live</span></div><div className="messages">{current.messages.map((message) => <div className={`message ${message.role}`} key={message.id}><div className="avatar">{message.role === "user" ? "Y" : "✦"}</div><div><span className="message-role">{message.role === "user" ? "You" : "IssuePilot"}</span><p>{message.content}</p></div></div>)}{loading && <div className="agent-thinking"><span className="spinner" /> Agent is thinking and checking context…</div>}</div><form className="composer" onSubmit={onSend}><input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Add context or answer the agent…" disabled={loading} /><button disabled={loading || !draft.trim()}>Send ↗</button></form></div><aside className="case-sidebar"><div className="card insight-card"><span className="eyebrow">CLASSIFICATION</span><div className="classification"><span className="classification-icon">{current.classification === "feature" ? "◆" : "⚠"}</span><div><h3>{current.classification || "Unclassified"}</h3><small>{Math.round((current.confidence || 0) * 100)}% confidence</small></div></div><div className="confidence"><span style={{ width: `${(current.confidence || 0) * 100}%` }} /></div>{latest?.reasoning && <p className="reasoning">{latest.reasoning}</p>}</div><div className="card insight-card"><span className="eyebrow">NEXT ACTION</span><h3>{latest?.nextQuestion || "Review the investigation timeline"}</h3>{latest?.actions?.length ? <div className="action-list">{latest.actions.map((action) => <span key={action}>✓ {action.replaceAll("_", " ")}</span>)}</div> : <p className="muted">The agent will ask for the next missing fact.</p>}</div></aside></div><WorkflowActions current={current} onAction={onAction} onFollowUp={onFollowUp} onCompleteFollowUp={onCompleteFollowUp} onTicketStatus={onTicketStatus} /><div className="card timeline-card"><div className="card-heading"><div><span className="eyebrow">AUDIT TRAIL</span><h3>Decision timeline</h3></div></div>{(current.timeline || []).map((event) => <div className="timeline-row" key={event.id}><span className="timeline-dot" /><div><strong>{event.summary}</strong><small>{event.type.replaceAll("_", " ")} · {new Date(event.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</small></div></div>)}</div></section>;
}

function WorkflowActions({ current, onAction, onFollowUp, onCompleteFollowUp, onTicketStatus }) {
  const [followUp, setFollowUp] = useState("");
  const [dueAt, setDueAt] = useState("");
  const isApprovalReady = ["PRD_DRAFT", "INVESTIGATING"].includes(current.status);
  function submitFollowUp(event) {
    event.preventDefault();
    if (!followUp.trim()) return;
    onFollowUp(followUp, dueAt);
    setFollowUp(""); setDueAt("");
  }
  return <div className="ownership-stack"><div className="card workflow-actions"><div><span className="eyebrow">OWNERSHIP</span><h3>Continue the case</h3><p className="muted">Actions are recorded in the audit trail.</p></div><div className="action-buttons">{isApprovalReady && <button onClick={() => onAction("submitApproval")}>Request approval</button>}{current.status === "NEEDS_APPROVAL" && <><button onClick={() => onAction("approve")}>Approve for validation</button><button className="secondary" onClick={() => onAction("reject")}>Reject and reopen</button></>}{current.status === "VALIDATING" && <button onClick={() => onAction("validate")}>Run validation</button>}{["ESCALATED", "REOPENED", "RESOLVED"].includes(current.status) && <button className="secondary" onClick={() => onAction("ticket")}>Create engineering ticket</button>}</div></div><div className="ownership-grid"><div className="card followup-card"><div className="card-heading"><div><span className="eyebrow">FOLLOW-UPS</span><h3>Keep ownership visible</h3></div></div><form className="followup-form" onSubmit={submitFollowUp}><input value={followUp} onChange={(event) => setFollowUp(event.target.value)} placeholder="Add a blocker, owner check, or next step" /><div className="followup-row"><input type="date" value={dueAt} onChange={(event) => setDueAt(event.target.value)} /><button type="submit" disabled={!followUp.trim()}>Add follow-up</button></div></form>{(current.followUps || []).map((item) => <label className={`followup-item ${item.completed ? "completed" : ""}`} key={item.id}><input type="checkbox" checked={Boolean(item.completed)} onChange={() => !item.completed && onCompleteFollowUp(item.id)} /><span>{item.message}<small>{item.dueAt ? `Due ${new Date(item.dueAt).toLocaleDateString()}` : "No due date"}</small></span></label>)}</div><div className="card ticket-card"><div className="card-heading"><div><span className="eyebrow">ENGINEERING HANDOFF</span><h3>Tickets</h3></div></div>{(current.tickets || []).length ? current.tickets.map((ticket) => <div className="ticket-row" key={ticket.id}><div><strong>{ticket.title}</strong><small>{ticket.status.replaceAll("_", " ")}</small></div><select value={ticket.status} onChange={(event) => onTicketStatus(ticket.id, event.target.value)}><option value="OPEN">Open</option><option value="IN_PROGRESS">In progress</option><option value="BLOCKED">Blocked</option><option value="DONE">Done</option></select></div>) : <p className="muted">No engineering ticket created yet.</p>}</div></div></div>;
}

export default App;

