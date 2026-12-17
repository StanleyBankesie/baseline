import axios from "axios";

export function getTenantToken() {
  return sessionStorage.getItem("tenant_portal_token") || localStorage.getItem("tenant_portal_token");
}

export function saveTenantToken(token, rememberMe) {
  sessionStorage.removeItem("tenant_portal_token");
  localStorage.removeItem("tenant_portal_token");
  (rememberMe ? localStorage : sessionStorage).setItem("tenant_portal_token", token);
}

export function clearTenantToken() {
  sessionStorage.removeItem("tenant_portal_token");
  localStorage.removeItem("tenant_portal_token");
}

const tenantApi = axios.create({
  baseURL: "/api/tenant",
  withCredentials: true,
  timeout: 30000,
});

tenantApi.interceptors.request.use((config) => {
  const token = getTenantToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

tenantApi.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      error.response?.status === 401 &&
      window.location.pathname.startsWith("/tenant/") &&
      window.location.pathname !== "/tenant/login"
    ) {
      clearTenantToken();
      window.location.href = "/tenant/login";
    }
    return Promise.reject(error);
  }
);

export default tenantApi;
