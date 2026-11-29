"use client";

import { useState } from "react";
import { useAuth } from "../../../providers/auth-provider";
import { getAuthError } from "../../../components/auth/auth-error";

export default function AdminFirstPasswordChangePage() {
  const { changePassword } = useAuth();
  const [form, setForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: ""
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (form.newPassword !== form.confirmPassword) {
      setError("Mật khẩu xác nhận chưa trùng khớp.");
      return;
    }

    setLoading(true);
    try {
      await changePassword(form.currentPassword, form.newPassword);
      window.location.replace("/admin/dashboard");
    } catch (submitError) {
      setError(getAuthError(submitError, "Không thể đổi mật khẩu. Vui lòng kiểm tra lại."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#f6fbf2] p-5">
      <section className="w-full max-w-lg rounded-3xl border border-[#dfe8dd] bg-white p-8 shadow-xl">
        <p className="text-xs font-bold uppercase tracking-widest text-[#006948]">Bảo mật tài khoản</p>
        <h1 className="mt-3 text-2xl font-black text-[#182018]">Đổi mật khẩu tạm</h1>
        <p className="mt-2 text-sm text-[#66736a]">
          Hãy tạo mật khẩu riêng trước khi tiếp tục sử dụng khu vực quản trị.
        </p>
        {error && <div role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        <form className="mt-6 space-y-4" onSubmit={submit}>
          <label className="block text-xs font-bold text-[#536156]">
            Mật khẩu tạm
            <input
              required
              type="password"
              autoComplete="current-password"
              className="mt-2 w-full rounded-xl border border-[#cbd8cc] px-4 py-3 text-sm"
              value={form.currentPassword}
              onChange={(event) => setForm({ ...form, currentPassword: event.target.value })}
            />
          </label>
          <label className="block text-xs font-bold text-[#536156]">
            Mật khẩu mới
            <input
              required
              minLength={8}
              type="password"
              autoComplete="new-password"
              className="mt-2 w-full rounded-xl border border-[#cbd8cc] px-4 py-3 text-sm"
              value={form.newPassword}
              onChange={(event) => setForm({ ...form, newPassword: event.target.value })}
            />
          </label>
          <label className="block text-xs font-bold text-[#536156]">
            Xác nhận mật khẩu mới
            <input
              required
              minLength={8}
              type="password"
              autoComplete="new-password"
              className="mt-2 w-full rounded-xl border border-[#cbd8cc] px-4 py-3 text-sm"
              value={form.confirmPassword}
              onChange={(event) => setForm({ ...form, confirmPassword: event.target.value })}
            />
          </label>
          <button
            disabled={loading}
            className="w-full rounded-xl bg-[#006948] py-3 text-sm font-bold text-white disabled:opacity-60"
          >
            {loading ? "Đang cập nhật..." : "Đổi mật khẩu và tiếp tục"}
          </button>
        </form>
      </section>
    </main>
  );
}
