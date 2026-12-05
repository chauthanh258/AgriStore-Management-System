"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "../../providers/auth-provider";
import { AdminShell } from "../admin/admin-shell";
import { getAdminRoutePermissions, isAdminOnlyRoute } from "../../lib/admin-permissions";

export function AdminGuard({ children }: { children: React.ReactNode }) {
  const {
    loading,
    session,
    hasRole,
    hasPermission,
    permissionLoading,
    permissionError
  } = useAuth();
  const pathname = usePathname();
  const isLoginPage = pathname === "/admin/login";
  const isPasswordChangePage = pathname === "/admin/doi-mat-khau";
  const isDashboardPage = pathname === "/admin/dashboard";
  const isAdminOnlyPage = isAdminOnlyRoute(pathname);
  const requiredPermissions = getAdminRoutePermissions(pathname);
  const hasRoutePermission = requiredPermissions === null ||
    (
      (requiredPermissions?.some(hasPermission) ?? false) &&
      (!isAdminOnlyPage || hasRole("Admin"))
    );

  useEffect(() => {
    if (!loading && !session && !isLoginPage) {
      const returnUrl = `${window.location.pathname}${window.location.search}`;
      window.location.replace(
        `/admin/login?returnUrl=${encodeURIComponent(returnUrl)}`
      );
    }
    if (!loading && session && isLoginPage) {
      window.location.replace(
        session.mustChangePassword ? "/admin/doi-mat-khau" : "/admin/dashboard"
      );
    }
    if (!loading && session?.mustChangePassword && !isPasswordChangePage) {
      window.location.replace("/admin/doi-mat-khau");
    }
    if (
      !loading &&
      session &&
      !session.mustChangePassword &&
      hasRole("Admin", "Manager", "Staff") &&
      requiredPermissions !== null &&
      !permissionLoading &&
      !permissionError &&
      !hasRoutePermission &&
      !isDashboardPage
    ) {
      window.location.replace("/admin/dashboard");
    }
  }, [
    hasRole,
    hasRoutePermission,
    isDashboardPage,
    isLoginPage,
    isAdminOnlyPage,
    isPasswordChangePage,
    loading,
    permissionError,
    permissionLoading,
    requiredPermissions,
    session
  ]);

  if (loading || (!session && !isLoginPage))
    return (
      <div className="grid min-h-screen place-items-center bg-[#f6fbf2] text-sm text-[#66736a]">
        Đang kiểm tra phiên đăng nhập...
      </div>
    );
  if (isLoginPage && !session) return children;
  if (!hasRole("Admin", "Manager", "Staff"))
    return (
      <div className="grid min-h-screen place-items-center bg-[#f6fbf2] p-6">
        <div className="max-w-md rounded-3xl border border-[#dfe8dd] bg-white p-8 text-center shadow-xl">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[#fee2e2] text-2xl">
            ⊘
          </div>
          <h1 className="mt-4 text-xl font-bold">
            Bạn không có quyền truy cập
          </h1>
          <p className="mt-2 text-sm text-[#66736a]">
            Khu vực quản trị chỉ dành cho tài khoản nhân viên AgriStore.
          </p>
          <Link
            href="/"
            className="mt-6 inline-block rounded-xl bg-[#006948] px-5 py-3 text-xs font-bold text-white"
          >
            Về trang chủ
          </Link>
        </div>
      </div>
    );
  if (session?.mustChangePassword) {
    return isPasswordChangePage ? children : null;
  }
  if (isPasswordChangePage) return children;
  if (isLoginPage) return null;
  if (requiredPermissions !== null && permissionLoading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#f6fbf2] text-sm text-[#66736a]">
        Đang kiểm tra permission...
      </div>
    );
  }
  if (requiredPermissions !== null && permissionError) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#f6fbf2] p-6">
        <div className="max-w-md rounded-3xl border border-[#dfe8dd] bg-white p-8 text-center shadow-xl">
          <h1 className="text-xl font-bold">Không thể kiểm tra quyền truy cập</h1>
          <p role="alert" className="mt-2 text-sm text-[#66736a]">
            {permissionError}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 rounded-xl bg-[#006948] px-5 py-3 text-xs font-bold text-white"
          >
            Thử tải lại
          </button>
        </div>
      </div>
    );
  }
  if (requiredPermissions !== null && !hasRoutePermission) {
    if (!isDashboardPage) {
      return (
        <div className="grid min-h-screen place-items-center bg-[#f6fbf2] text-sm text-[#66736a]">
          Đang chuyển về trang tổng quan...
        </div>
      );
    }
    return (
      <div className="grid min-h-screen place-items-center bg-[#f6fbf2] p-6">
        <div className="max-w-md rounded-3xl border border-[#dfe8dd] bg-white p-8 text-center shadow-xl">
          <h1 className="text-xl font-bold">Bạn không có quyền truy cập</h1>
          <p className="mt-2 text-sm text-[#66736a]">
            Tài khoản hiện tại không có permission để xem trang tổng quan.
          </p>
          <Link
            href="/admin/thong-tin-ca-nhan"
            className="mt-6 inline-block rounded-xl bg-[#006948] px-5 py-3 text-xs font-bold text-white"
          >
            Xem thông tin cá nhân
          </Link>
        </div>
      </div>
    );
  }
  return <AdminShell>{children}</AdminShell>;
}
