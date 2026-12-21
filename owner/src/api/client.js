import axios from "axios";

const api = axios.create({
  baseURL: "/api/owner",
  withCredentials: true,
  headers: { "Content-Type": "application/json" },
});

export const ownerApi = {
  status: (email) => api.post("/auth/status", { email }),
  verifySetup: (payload) => api.post("/auth/verify-setup", payload),
  login: (payload) => api.post("/auth/login", payload),
  logout: () => api.post("/auth/logout"),
  forgotRequestOtp: (payload) => api.post("/auth/forgot-password/request-otp", payload),
  forgotReset: (payload) => api.post("/auth/forgot-password/reset", payload),
  me: (token) =>
    api.get("/me", token ? { headers: { Authorization: `Bearer ${token}` } } : undefined),
  dashboard: (token) =>
    api.get("/dashboard", token ? { headers: { Authorization: `Bearer ${token}` } } : undefined),
  changePassword: (data, token) =>
    api.post(
      "/auth/change-password",
      data,
      token ? { headers: { Authorization: `Bearer ${token}` } } : undefined
    ),
};

export default ownerApi;
