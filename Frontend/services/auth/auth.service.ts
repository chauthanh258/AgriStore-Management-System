import apiClient from "../../lib/axios/client";
import type {
  AuthResponse,
  ChangePasswordRequest,
  ForgotPasswordRequest,
  PasswordResetResponse,
  RegisterRequest,
  RegisterResponse,
  ResetPasswordRequest
} from "../../types/api";

export type AuthPortal = "user" | "admin";

function getPortalStorageKeys(portal: AuthPortal) {
  return {
    accessToken: `agristore_${portal}_access_token`,
    session: `agristore_${portal}_auth_session`
  };
}

export async function login(email: string, password: string, portal: AuthPortal) {
  const response = await apiClient.post<AuthResponse>(`/api/auth/${portal}/login`, { email, password });
  if (typeof window !== "undefined") {
    const keys = getPortalStorageKeys(portal);
    window.localStorage.setItem(keys.accessToken, response.data.accessToken);
    window.localStorage.setItem(keys.session, JSON.stringify(response.data));
  }
  return response.data;
}

export async function logout(portal: AuthPortal) {
  try {
    await apiClient.post(`/api/auth/${portal}/logout`);
  } finally {
    if (typeof window !== "undefined") {
      const keys = getPortalStorageKeys(portal);
      window.localStorage.removeItem(keys.accessToken);
      window.localStorage.removeItem(keys.session);
    }
  }
}

export async function register(request: RegisterRequest) {
  const response = await apiClient.post<RegisterResponse>("/api/auth/register", request);
  return response.data;
}

export async function refreshSession(portal: AuthPortal) {
  const response = await apiClient.post<AuthResponse>(`/api/auth/${portal}/refresh`);
  if (typeof window !== "undefined") {
    const keys = getPortalStorageKeys(portal);
    window.localStorage.setItem(keys.accessToken, response.data.accessToken);
    window.localStorage.setItem(keys.session, JSON.stringify(response.data));
  }

  return response.data;
}

export async function changePassword(request: ChangePasswordRequest) {
  await apiClient.post<PasswordResetResponse>("/api/auth/change-password", request);
}

export async function forgotPassword(request: ForgotPasswordRequest) {
  const response = await apiClient.post<PasswordResetResponse>("/api/auth/forgot-password", request);
  return response.data;
}

export async function resetPassword(request: ResetPasswordRequest) {
  const response = await apiClient.post<PasswordResetResponse>("/api/auth/reset-password", request);
  return response.data;
}
