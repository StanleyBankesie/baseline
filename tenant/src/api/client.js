import axios from "axios";

const api = axios.create({
  baseURL: "/api",
  headers: {
    "Content-Type": "application/json",
  },
});

const API_BASE = "/tenant";

export const tenantApi = {
  authStatus: (data) => api.post(`${API_BASE}/auth/status`, data),
  googleConfig: () => api.get(`${API_BASE}/auth/google-config`),
  googleLogin: (data) => api.post(`${API_BASE}/auth/google`, data),
  googleVerifySetup: (data) => api.post(`${API_BASE}/auth/google/verify-setup`, data),
  // First-time verification + password setup
  verifySetup: (data) => api.post(`${API_BASE}/auth/verify-setup`, data),
  // Normal login with customer_name (username) + password
  login: (data) => api.post(`${API_BASE}/auth/login`, data),
  changePassword: (data, token) =>
    api.post(`${API_BASE}/auth/change-password`, data, { headers: { Authorization: `Bearer ${token}` } }),
  me: (token) => api.get(`${API_BASE}/me`, { headers: { Authorization: `Bearer ${token}` } }),
  forgotRequestOtp: (data) => api.post(`${API_BASE}/auth/forgot-password/request-otp`, data),
  forgotReset: (data) => api.post(`${API_BASE}/auth/forgot-password/reset`, data),
  dashboard: (token) => api.get(`${API_BASE}/dashboard`, { headers: { Authorization: `Bearer ${token}` } }),
  listBills: (token) => api.get(`${API_BASE}/bills`, { headers: { Authorization: `Bearer ${token}` } }),
  getBill: (billId, token) =>
    api.get(`${API_BASE}/bills/${billId}`, { headers: { Authorization: `Bearer ${token}` } }),
  paystackInitialize: (data, token) =>
    api.post(`${API_BASE}/paystack/initialize`, data, { headers: { Authorization: `Bearer ${token}` } }),
  paystackVerify: (reference, token) =>
    api.get(`${API_BASE}/paystack/verify?reference=${reference}`, { headers: { Authorization: `Bearer ${token}` } }),
};

export default tenantApi;
