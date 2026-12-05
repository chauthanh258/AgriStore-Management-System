"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, Trash2 } from "lucide-react";
import { getSafeNotificationActionUrl } from "../../../components/notifications/notification-bell";
import { getApiErrorMessage } from "../../../lib/axios/errors";
import { useRealtimeEvents } from "../../../providers/realtime-provider";
import {
  deleteMyNotification,
  getMyNotifications,
  markAllNotificationsRead,
  markNotificationRead
} from "../../../services/notifications/notification.service";
import type { Notification } from "../../../types/notifications";

const pageSize = 10;

export default function MyNotificationsPage() {
  const router = useRouter();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState("");
  const [error, setError] = useState("");

  const loadNotifications = useCallback(async () => {
    try {
      const result = await getMyNotifications({ page, pageSize });
      setNotifications(result.items);
      setTotalCount(result.totalCount);
      setTotalPages(Math.max(result.totalPages, 1));
      setError("");
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, [page]);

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

  async function openNotification(notification: Notification) {
    setBusyAction(notification.id);
    setError("");
    try {
      if (!notification.isRead) {
        await markNotificationRead(notification.id);
        setNotifications((current) => current.map((item) =>
          item.id === notification.id ? { ...item, isRead: true } : item
        ));
      }
      const actionUrl = getSafeNotificationActionUrl(notification.actionUrl, "user");
      if (actionUrl) router.push(actionUrl);
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    } finally {
      setBusyAction("");
    }
  }

  async function markAllRead() {
    setBusyAction("all");
    setError("");
    try {
      await markAllNotificationsRead();
      setNotifications((current) => current.map((item) => ({ ...item, isRead: true })));
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    } finally {
      setBusyAction("");
    }
  }

  async function removeNotification(notification: Notification) {
    if (!window.confirm(`Xóa thông báo “${notification.title}”?`)) return;
    setBusyAction(notification.id);
    setError("");
    try {
      await deleteMyNotification(notification.id);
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
      setBusyAction("");
    }
  }

  const unreadCount = notifications.filter((notification) => !notification.isRead).length;

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold tracking-widest text-[#006948]">TÀI KHOẢN　›　THÔNG BÁO</p>
          <h1 className="mt-1 text-2xl font-bold text-[#1f3328]">Thông báo của tôi</h1>
          <p className="mt-1 text-sm text-[#66736a]">Cập nhật mới nhất về đơn hàng và tài khoản của bạn.</p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            disabled={busyAction === "all"}
            onClick={() => void markAllRead()}
            className="inline-flex items-center gap-2 rounded-lg border border-[#dfe8dd] bg-white px-4 py-2.5 text-sm font-semibold text-[#006948] disabled:opacity-50"
          >
            <CheckCheck className="h-4 w-4" />
            {busyAction === "all" ? "Đang cập nhật..." : "Đánh dấu tất cả đã đọc"}
          </button>
        )}
      </header>

      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <section className="overflow-hidden rounded-2xl border border-[#dfe8dd] bg-white">
        <div className="flex items-center justify-between border-b border-[#e7eee4] px-5 py-4">
          <div className="flex items-center gap-2 font-bold text-[#1f3328]">
            <Bell className="h-4 w-4 text-[#006948]" />
            Danh sách thông báo
          </div>
          <span className="text-xs text-[#66736a]">{totalCount} thông báo · {unreadCount} chưa đọc trên trang</span>
        </div>
        {loading ? (
          <p className="py-12 text-center text-sm text-[#66736a]">Đang tải thông báo...</p>
        ) : notifications.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <Bell className="mx-auto h-8 w-8 text-[#9aad9e]" />
            <p className="mt-3 font-semibold text-[#33443a]">Bạn chưa có thông báo nào</p>
            <p className="mt-1 text-sm text-[#66736a]">Thông báo mới sẽ xuất hiện tại đây.</p>
          </div>
        ) : (
          <ul className="divide-y divide-[#e7eee4]">
            {notifications.map((notification) => {
              const actionUrl = getSafeNotificationActionUrl(notification.actionUrl, "user");
              return (
                <li key={notification.id} className={`flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between ${notification.isRead ? "bg-white" : "bg-[#f5faf3]"}`}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {!notification.isRead && <span className="h-2 w-2 rounded-full bg-[#00845d]" aria-label="Chưa đọc" />}
                    <h2 className={`text-sm ${notification.isRead ? "font-semibold text-[#33443a]" : "font-bold text-[#1f3328]"}`}>{notification.title}</h2>
                    {notification.type && <span className="rounded-full bg-[#eaf3e8] px-2 py-0.5 text-[10px] text-[#536156]">{notification.type}</span>}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#536156]">{notification.content}</p>
                  <time className="mt-2 block text-xs text-[#7b887e]" dateTime={notification.createdAt}>
                    {new Date(notification.createdAt).toLocaleString("vi-VN")}
                  </time>
                </div>
                <div className="flex shrink-0 gap-2">
                  {(actionUrl || !notification.isRead) && (
                    <button
                      type="button"
                      disabled={busyAction === notification.id}
                      onClick={() => void openNotification(notification)}
                      className="rounded-lg border border-[#dfe8dd] px-3 py-2 text-xs font-semibold text-[#006948] disabled:opacity-50"
                    >
                      {actionUrl ? "Xem chi tiết" : "Đánh dấu đã đọc"}
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={`Xóa thông báo ${notification.title}`}
                    title="Xóa thông báo"
                    disabled={busyAction === notification.id}
                    onClick={() => void removeNotification(notification)}
                    className="rounded-lg border border-red-100 p-2 text-red-600 hover:bg-red-50 disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                </li>
              );
            })}
          </ul>
        )}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-[#e7eee4] px-5 py-4 text-sm text-[#66736a]">
            <button type="button" disabled={page <= 1 || loading} onClick={() => { setLoading(true); setPage((current) => current - 1); }} className="rounded-lg border border-[#dfe8dd] px-3 py-2 disabled:opacity-40">Trang trước</button>
            <span>Trang {page} / {totalPages}</span>
            <button type="button" disabled={page >= totalPages || loading} onClick={() => { setLoading(true); setPage((current) => current + 1); }} className="rounded-lg border border-[#dfe8dd] px-3 py-2 disabled:opacity-40">Trang sau</button>
          </div>
        )}
      </section>
    </main>
  );
}
