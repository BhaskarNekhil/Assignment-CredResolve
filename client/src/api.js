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
  changeStatus: (id, status) => request(`/cases/${id}/status`, { method: "POST", body: JSON.stringify({ status }) })
};

