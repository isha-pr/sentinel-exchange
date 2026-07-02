import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
  headers: { "Content-Type": "application/json" },
});

export const hospitalsApi = {
  list: (networkId) => api.get("/hospitals", { params: { networkId } }),
  get: (id) => api.get(`/hospitals/${id}`),
  register: (data) => api.post("/hospitals", data),
};

export const signalsApi = {
  list: (params) => api.get("/signals", { params }),
  report: (data) => api.post("/signals", data),
};

export const matchesApi = {
  list: (params) => api.get("/matches", { params }),
  get: (id) => api.get(`/matches/${id}`),
  verify: (id, data) => api.post(`/matches/${id}/verify`, data),
  reject: (id, data) => api.post(`/matches/${id}/reject`, data),
  transfer: (id, data) => api.post(`/matches/${id}/transfer`, data),
};

export const stockApi = {
  record: (data) => api.post("/stock", data),
  forecast: (hospitalId, medicineName) =>
    api.get("/stock/forecast", { params: { hospitalId, medicineName } }),
};

export const dashboardApi = {
  summary: () => api.get("/dashboard/summary"),
  audit: (params) => api.get("/dashboard/audit", { params }),
};

export default api;
