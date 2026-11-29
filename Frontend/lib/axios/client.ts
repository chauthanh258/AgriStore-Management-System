import axios from "axios";

function getAuthPortal(): "user" | "admin" {
  return typeof window !== "undefined" && window.location.pathname.startsWith("/admin")
    ? "admin"
    : "user";
}

function getAccessTokenKey(portal: "user" | "admin") {
  return `agristore_${portal}_access_token`;
}

export const apiClient = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5274",
  withCredentials: true,
  headers: { "Content-Type": "application/json" },
});

apiClient.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const token = window.localStorage.getItem(getAccessTokenKey(getAuthPortal()));
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config as (typeof error.config & { _retry?: boolean }) | undefined;
    if (
      error.response?.status !== 401 ||
      !config ||
      config._retry ||
      config.url?.includes("/refresh") ||
      config.url?.includes("/login")
    ) {
      return Promise.reject(error);
    }
    config._retry = true;
    const portal = getAuthPortal();
    try {
      const refresh = await apiClient.post<{ accessToken: string }>(`/api/auth/${portal}/refresh`);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(getAccessTokenKey(portal), refresh.data.accessToken);
      }
      return apiClient(config);
    } catch (refreshError) {
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(getAccessTokenKey(portal));
        window.localStorage.removeItem(`agristore_${portal}_auth_session`);
        window.location.pathname = portal === "admin" ? "/admin/login" : "/dang-nhap";
      }
      return Promise.reject(refreshError);
    }
  },
);

export default apiClient;
