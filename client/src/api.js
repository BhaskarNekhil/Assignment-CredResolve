const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

async function request(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "Request failed");
  return body;
}

export const api = {
  listCases: () => request("/cases"),
  getCase: (id) => request(`/cases/${id}`),
  createCase: (message) => request("/cases", { method: "POST", body: JSON.stringify({ message }) }),
  sendMessage: (id, message) => request(`/cases/${id}/messages`, { method: "POST", body: JSON.stringify({ message }) }),
  changeStatus: (id, status) => request(`/cases/${id}/status`, { method: "POST", body: JSON.stringify({ status }) }),
  submitApproval: (id) => request(`/cases/${id}/submit-approval`, { method: "POST" }),
  approve: (id) => request(`/cases/${id}/approve`, { method: "POST" }),
  reject: (id, reason) => request(`/cases/${id}/reject`, { method: "POST", body: JSON.stringify({ reason }) }),
  validate: (id) => request(`/cases/${id}/validate`, { method: "POST" }),
  createTicket: (id, title, description) => request(`/cases/${id}/tickets`, { method: "POST", body: JSON.stringify({ title, description }) }),
  createFollowUp: (id, message, dueAt) => request(`/cases/${id}/follow-ups`, { method: "POST", body: JSON.stringify({ message, dueAt }) }),
  completeFollowUp: (id, followUpId) => request(`/cases/${id}/follow-ups/${followUpId}/complete`, { method: "POST" }),
  updateTicket: (id, ticketId, status) => request(`/cases/${id}/tickets/${ticketId}`, { method: "PATCH", body: JSON.stringify({ status }) })
};

