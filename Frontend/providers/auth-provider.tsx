"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { changePassword as changePasswordRequest, login as loginRequest, logout as logoutRequest, refreshSession, register as registerRequest } from "../services/auth/auth.service";
import type { AuthPortal } from "../services/auth/auth.service";
import { getCurrentPermissions } from "../services/roles/permission.service";
import type { AuthResponse, RegisterRequest, RegisterResponse } from "../types/api";

interface AuthContextValue {
  session: AuthResponse | null;
  loading: boolean;
  login: (email: string, password: string, portal: AuthPortal) => Promise<AuthResponse>;
  register: (request: RegisterRequest) => Promise<RegisterResponse>;
  logout: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  updateSession: (patch: Partial<AuthResponse>) => void;
  hasRole: (...roles: string[]) => boolean;
  hasPermission: (permissionCode: string) => boolean;
  permissionError: string | null;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function getSessionStorageKey(portal: AuthPortal) {
  return `agristore_${portal}_auth_session`;
}

function readStoredSession(portal: AuthPortal) {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(getSessionStorageKey(portal));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthResponse;
  } catch {
    window.localStorage.removeItem(getSessionStorageKey(portal));
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const portal: AuthPortal = pathname?.startsWith("/admin") ? "admin" : "user";
  const [session, setSession] = useState<AuthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [permissionCodes, setPermissionCodes] = useState<string[]>([]);
  const [permissionUserId, setPermissionUserId] = useState<string | null>(null);
  const [permissionError, setPermissionError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const restore = async () => {
      setSession(null);
      setPermissionCodes([]);
      setPermissionUserId(null);
      setPermissionError(null);
      setLoading(true);
      const stored = readStoredSession(portal);
      if (stored) {
        if (active) setSession(stored);
        if (active) setLoading(false);
        return;
      }
      try {
        const refreshed = await refreshSession(portal);
        if (active) setSession(refreshed);
      } catch {
        if (active) setSession(null);
      } finally {
        if (active) setLoading(false);
      }
    };
    void restore();
    return () => { active = false; };
  }, [portal]);

  useEffect(() => {
    const userId = session?.userId;
    const accessToken = session?.accessToken;
    if (!userId || !accessToken || session?.mustChangePassword) return;
    let active = true;
    void getCurrentPermissions()
      .then((codes) => {
        if (!active) return;
        setPermissionCodes(codes);
        setPermissionUserId(userId);
        setPermissionError(null);
      })
      .catch(() => {
        if (!active) return;
        setPermissionCodes([]);
        setPermissionUserId(userId);
        setPermissionError("Không thể tải danh sách permission hiện tại.");
      });
    return () => { active = false; };
  }, [session?.accessToken, session?.mustChangePassword, session?.userId]);

  const login = useCallback(async (email: string, password: string, loginPortal: AuthPortal) => {
    const nextSession = await loginRequest(email, password, loginPortal);
    setPermissionCodes([]);
    setPermissionUserId(null);
    setPermissionError(null);
    setSession(nextSession);
    return nextSession;
  }, []);

  const register = useCallback((request: RegisterRequest) => registerRequest(request), []);

  const logout = useCallback(async () => {
    try {
      await logoutRequest(portal);
    } finally {
      setPermissionCodes([]);
      setPermissionUserId(null);
      setPermissionError(null);
      setSession(null);
    }
  }, [portal]);
  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    await changePasswordRequest({ currentPassword, newPassword });
    setSession((current) => {
      if (!current) return current;
      const next = { ...current, mustChangePassword: false };
      window.localStorage.setItem(getSessionStorageKey(portal), JSON.stringify(next));
      return next;
    });
  }, [portal]);
  const updateSession = useCallback((patch: Partial<AuthResponse>) => {
    setSession((current) => {
      if (!current) return current;
      const next = { ...current, ...patch };
      window.localStorage.setItem(getSessionStorageKey(portal), JSON.stringify(next));
      return next;
    });
  }, [portal]);

  const hasRole = useCallback((...roles: string[]) => Boolean(session?.roles.some((role) => roles.includes(role))), [session]);
  const hasPermission = useCallback(
    (permissionCode: string) => Boolean(
      session &&
      permissionUserId === session.userId &&
      permissionCodes.includes(permissionCode)
    ),
    [permissionCodes, permissionUserId, session]
  );
  const value = useMemo(() => ({
    session,
    loading,
    login,
    register,
    logout,
    changePassword,
    updateSession,
    hasRole,
    hasPermission,
    permissionError
  }), [changePassword, hasPermission, hasRole, loading, login, logout, permissionError, register, session, updateSession]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth phải được sử dụng bên trong AuthProvider.");
  return context;
}
