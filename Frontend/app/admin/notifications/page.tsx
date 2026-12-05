"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Bell, Edit, ExternalLink, Plus, Trash2 } from "lucide-react";
import { AdminModal, DataTable, IconButton, PageHeader, StatusBadge } from "../../../components/admin/admin-ui";
import { useAuth } from "../../../providers/auth-provider";
import { getSafeNotificationActionUrl } from "../../../components/notifications/notification-bell";
import { getApiErrorMessage } from "../../../lib/axios/errors";
import { useRealtimeEvents } from "../../../providers/realtime-provider";
import {
  createAdminNotification,
  deleteAdminNotification,
  getAdminNotifications,
  getMyNotifications,
  markNotificationRead,
  updateAdminNotification
} from "../../../services/notifications/notification.service";
import type {
  CreateNotificationRequest,
  Notification,
  UpdateNotificationRequest
} from "../../../types/notifications";

const pageSize = 20;
interface NotificationForm {
  userId: string;
  title: string;
  content: string;
  type: string;
  isRead: boolean;
}
const emptyForm: NotificationForm = { userId: "", title: "", content: "", type: "system", isRead: false };
const inputClassName = "mt-1 w-full rounded-lg border border-[#dfe8dd] bg-white p-3 text-sm font-normal";

export default function AdminNotificationsPage() {
  const router = useRouter();
  const { hasRole, hasPermission, permissionError, permissionLoading } = useAuth();
  const canManageAll = hasRole("Admin");
  const canAccessOperations = hasRole("Admin", "Manager", "Staff") &&
    hasPermission("operations.manage");
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [form, setForm] = useState<NotificationForm>(emptyForm);
  const [editing, setEditing] = useState<Notification | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const loadNotifications = useCallback(async () => {
    if (!canAccessOperations) {
      setLoading(false);
      return;
    }
    try {
      const result = canManageAll
        ? await getAdminNotifications({ page, pageSize })
        : await getMyNotifications({ page, pageSize });
      setNotifications(result.items);
      setTotalCount(result.totalCount);
      setTotalPages(Math.max(result.totalPages, 1));
      setError("");
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, [canAccessOperations, canManageAll, page]);

  useEffect(() => {
    void Promise.resolve().then(loadNotifications);
  }, [loadNotifications]);

  useRealtimeEvents("NotificationReceived", () => {
    setLoading(true);
    void loadNotifications();
  });
  useRealtimeEvents("NotificationsChanged", () => {
    setLoading(true);
    void loadNotifications();
  });

  function openCreate() {
    if (!canManageAll) return;
    setEditing(null);
    setForm(emptyForm);
    setError("");
    setModalOpen(true);
  }

  function openEdit(notification: Notification) {
    setEditing(notification);
    setForm({
      userId: notification.userId ?? "",
      title: notification.title,
      content: notification.content,
      type: notification.type,
      isRead: notification.isRead
    });
    setError("");
    setModalOpen(true);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManageAll) return;
    setSaving(true);
    setError("");
    const request: CreateNotificationRequest = {
      userId: form.userId.trim(),
      title: form.title.trim(),
      content: form.content.trim(),
      type: form.type.trim()
    };
    try {
      if (editing) {
        const updateRequest: UpdateNotificationRequest = { ...request, isRead: form.isRead };
        await updateAdminNotification(editing.id, updateRequest);
      }
      else await createAdminNotification(request);
      setModalOpen(false);
      await loadNotifications();
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  async function removeNotification(notification: Notification) {
    if (!canManageAll) return;
    if (!window.confirm(`Xóa thông báo “${notification.title}”?`)) return;
    setBusyId(notification.id);
    setError("");
    try {
      await deleteAdminNotification(notification.id);
      if (notifications.length === 1 && page > 1) {
        setLoading(true);
        setPage((current) => current - 1);
      }
      else {
        setLoading(true);
        await loadNotifications();
      }
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    } finally {
      setBusyId(null);
    }
  }

  async function openNotification(notification: Notification) {
    if (!canAccessOperations) return;
    if (busyId) return;
    setBusyId(notification.id);
    setError("");
    try {
      if (!notification.isRead) {
        await markNotificationRead(notification.id);
      }
      const actionUrl = getSafeNotificationActionUrl(notification.actionUrl, "admin");
      if (actionUrl) router.push(actionUrl);
      else await loadNotifications();
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    } finally {
      setBusyId(null);
    }
  }

  if (permissionLoading) {
    return <p className="py-12 text-center text-sm text-[#66736a]">Đang kiểm tra quyền truy cập...</p>;
  }
  if (permissionError) {
    return <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{permissionError}</p>;
  }
  if (!canAccessOperations) {
    return <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">Bạn không có quyền xem thông báo vận hành.</p>;
  }

  return (
    <>
      <PageHeader
        eyebrow="HỆ THỐNG　›　THÔNG BÁO"
        title={canManageAll ? "Quản lý thông báo" : "Thông báo vận hành"}
        description={canManageAll
          ? "Thông báo đơn hàng và tồn kho được hệ thống tự tạo. Tạo thủ công cho các trường hợp đặc biệt cần gửi riêng đến khách hàng."
          : "Xem cảnh báo được gửi cho tài khoản của bạn và mở trang xử lý phù hợp."}
        action={canManageAll ? (
          <button type="button" onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-[#006948] px-4 py-2 text-xs font-bold text-white">
            <Plus className="h-4 w-4" /> Tạo thông báo
          </button>
        ) : undefined}
      />
      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-xs text-red-700">{error}</p>}

      <div className="rounded-xl border border-[#dfe8dd] bg-white p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#006948]" />
            <h2 className="font-bold">Danh sách thông báo</h2>
          </div>
          <span className="text-xs text-[#66736a]">{totalCount} thông báo · trang {page}/{totalPages}</span>
        </div>
        <DataTable headers={canManageAll
          ? ["Nội dung", "Người nhận", "Loại", "Trạng thái", "Ngày tạo", "Thao tác"]
          : ["Nội dung", "Loại", "Trạng thái", "Ngày tạo", "Thao tác"]}>
          {loading ? (
            <tr><td className="px-3 py-8 text-center text-[#66736a]" colSpan={canManageAll ? 6 : 5}>Đang tải thông báo...</td></tr>
          ) : notifications.length === 0 ? (
            <tr><td className="px-3 py-8 text-center text-[#66736a]" colSpan={canManageAll ? 6 : 5}>Chưa có thông báo.</td></tr>
          ) : notifications.map((notification) => (
            <tr key={notification.id} className="align-top hover:bg-[#f8fbf7]">
              <td className="max-w-sm px-3 py-3">
                <b>{notification.title}</b>
                <p className="mt-1 whitespace-pre-wrap text-[#66736a]">{notification.content}</p>
              </td>
              {canManageAll && (
                <td className="px-3 py-3 font-mono text-[10px]">{notification.userId || "Tất cả người dùng"}</td>
              )}
              <td className="px-3 py-3">{notification.type || "—"}</td>
              <td className="px-3 py-3">
                <StatusBadge tone={notification.isRead ? "gray" : "blue"}>{notification.isRead ? "Đã đọc" : "Chưa đọc"}</StatusBadge>
              </td>
              <td className="whitespace-nowrap px-3 py-3">{new Date(notification.createdAt).toLocaleString("vi-VN")}</td>
              <td className="whitespace-nowrap px-3 py-3">
                {canManageAll ? (
                  <>
                    <IconButton label={`Sửa ${notification.title}`} onClick={() => openEdit(notification)}><Edit className="h-4 w-4" /></IconButton>
                    <span className="ml-2 inline-block">
                      <IconButton
                        label={`Xóa ${notification.title}`}
                        tone="danger"
                        onClick={() => void removeNotification(notification)}
                      ><Trash2 className="h-4 w-4" /></IconButton>
                    </span>
                  </>
                ) : (
                  <button
                    type="button"
                    aria-label={notification.actionUrl ? `Mở xử lý: ${notification.title}` : `Đánh dấu đã đọc: ${notification.title}`}
                    onClick={() => void openNotification(notification)}
                    disabled={busyId === notification.id || (!notification.actionUrl && notification.isRead)}
                    className="rounded-lg border border-[#dfe8dd] px-2.5 py-1.5 text-xs text-[#006948] disabled:opacity-40"
                  >
                    {notification.actionUrl ? <ExternalLink className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
                  </button>
                )}
                {busyId === notification.id && <span className="sr-only">Đang xử lý thông báo...</span>}
              </td>
            </tr>
          ))}
        </DataTable>
        {totalPages > 1 && (
          <div className="mt-4 flex items-center justify-between border-t border-[#e1e9df] pt-4 text-xs text-[#66736a]">
            <button type="button" disabled={page <= 1 || loading} onClick={() => { setLoading(true); setPage((current) => current - 1); }} className="rounded-lg border px-3 py-2 disabled:opacity-40">Trang trước</button>
            <span>Trang {page} / {totalPages}</span>
            <button type="button" disabled={page >= totalPages || loading} onClick={() => { setLoading(true); setPage((current) => current + 1); }} className="rounded-lg border px-3 py-2 disabled:opacity-40">Trang sau</button>
          </div>
        )}
      </div>

      {canManageAll && modalOpen && (
        <AdminModal
          title={editing ? "Chỉnh sửa thông báo" : "Tạo thông báo"}
          description="Nhập mã tài khoản người nhận thông báo."
          onClose={() => setModalOpen(false)}
        >
          <form className="space-y-4" onSubmit={submit}>
            <label className="block text-xs font-semibold text-[#536156]">
              Mã người dùng nhận
              <input required pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}" title="Nhập mã GUID hợp lệ." value={form.userId} onChange={(event) => setForm((current) => ({ ...current, userId: event.target.value }))} className={inputClassName} />
            </label>
            <label className="block text-xs font-semibold text-[#536156]">
              Tiêu đề
              <input required maxLength={200} value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} className={inputClassName} />
            </label>
            <label className="block text-xs font-semibold text-[#536156]">
              Nội dung
              <textarea required maxLength={10000} rows={5} value={form.content} onChange={(event) => setForm((current) => ({ ...current, content: event.target.value }))} className={inputClassName} />
            </label>
            <label className="block text-xs font-semibold text-[#536156]">
              Loại thông báo
              <input required maxLength={50} value={form.type} onChange={(event) => setForm((current) => ({ ...current, type: event.target.value }))} className={inputClassName} />
            </label>
            {editing && (
              <label className="flex items-center gap-2 text-xs font-semibold text-[#536156]">
                <input type="checkbox" checked={form.isRead} onChange={(event) => setForm((current) => ({ ...current, isRead: event.target.checked }))} />
                Đã đọc
              </label>
            )}
            {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
            <div className="flex justify-end gap-2 border-t border-[#e7eee4] pt-4">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border px-4 py-2 text-xs">Hủy</button>
              <button type="submit" disabled={saving} className="rounded-lg bg-[#006948] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{saving ? "Đang lưu..." : "Lưu thông báo"}</button>
            </div>
          </form>
        </AdminModal>
      )}
    </>
  );
}
