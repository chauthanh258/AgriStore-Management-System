"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, Check, X } from "lucide-react";
import { getApiErrorMessage } from "../../lib/axios/errors";
import {
  getMyNotifications,
  markNotificationRead
} from "../../services/notifications/notification.service";
import { useRealtimeEvents } from "../../providers/realtime-provider";
import type { Notification } from "../../types/notifications";

interface NotificationBellProps {
  audience: "user" | "admin";
  href: string;
  buttonClassName: string;
}

const previewSize = 5;

export function getSafeNotificationActionUrl(
  actionUrl: string | null | undefined,
  audience: "user" | "admin"
) {
  if (!actionUrl || !actionUrl.startsWith("/") || actionUrl.startsWith("//")) return null;
  try {
    const url = new URL(actionUrl, "https://agristore.invalid");
    const isAllowedPath = audience === "admin"
      ? url.pathname.startsWith("/admin/")
      : url.pathname === "/tai-khoan" || url.pathname.startsWith("/tai-khoan/");
    return url.origin === "https://agristore.invalid" && isAllowedPath
      ? `${url.pathname}${url.search}${url.hash}`
      : null;
  } catch {
    return null;
  }
}

export function NotificationBell({
  audience,
  href,
  buttonClassName
}: NotificationBellProps) {
  const router = useRouter();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [hasNotifications, setHasNotifications] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = `notification-preview-${audience}`;

  const loadNotifications = useCallback(async (isActive: () => boolean = () => true) => {
    setLoading(true);
    try {
      const [recent, unread] = await Promise.all([
        getMyNotifications({ page: 1, pageSize: previewSize }),
        getMyNotifications({ page: 1, pageSize: 1, isRead: false })
      ]);
      if (!isActive()) return;
      setNotifications(recent.items);
      setUnreadCount(unread.totalCount);
      setError("");
    } catch (cause) {
      if (isActive()) setError(getApiErrorMessage(cause));
    } finally {
      if (isActive()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => loadNotifications(() => active));
    return () => {
      active = false;
    };
  }, [loadNotifications]);

  useRealtimeEvents("NotificationReceived", () => {
    void loadNotifications();
  });
  useRealtimeEvents("NotificationsChanged", () => {
    void loadNotifications();
    setHasNotifications(true);
  });

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  async function markRead(notification: Notification) {
    if (busyId) return;
    setBusyId(notification.id);
    setError("");
    try {
      if (!notification.isRead) {
        await markNotificationRead(notification.id);
        await loadNotifications();
      }
      setOpen(false);
      const actionUrl = getSafeNotificationActionUrl(
        notification.actionUrl,
        audience
      );
      if (actionUrl) router.push(actionUrl);
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Thông báo${unreadCount ? `, ${unreadCount} chưa đọc` : ""}`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          setOpen((current) => !current);
          if (!open) void loadNotifications();
          setHasNotifications(false);
        }}
        className={buttonClassName}
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full h-3 w-3 flex items-center justify-center text-xs z-10">
            {/* {unreadCount > 99 ? "99+" : unreadCount} */}
          </span>
        )}
        {unreadCount > 0 && hasNotifications && (
          <div className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full h-3 w-3 animate-ping z-9"></div>
        )}
      </button>

      {open && (
        <section
          id={panelId}
          role="dialog"
          aria-label="Thông báo mới nhất"
          className="absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-[#dfe8dd] bg-white shadow-xl"
        >
          <header className="flex items-center justify-between border-b border-[#e7eee4] px-4 py-3">
            <div>
              <h2 className="text-sm font-bold text-[#1f3328]">Thông báo</h2>
              <p className="mt-0.5 text-[11px] text-[#66736a]">
                {unreadCount} thông báo chưa đọc
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Đóng danh sách thông báo"
              className="rounded-md p-1.5 text-[#66736a] hover:bg-[#f1f5ee]"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          {error && (
            <p role="alert" className="mx-3 mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </p>
          )}

          {loading ? (
            <p className="px-4 py-8 text-center text-xs text-[#66736a]">Đang tải thông báo...</p>
          ) : notifications.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-[#66736a]">Chưa có thông báo nào.</p>
          ) : (
            <ul className="max-h-96 divide-y divide-[#edf1ea] overflow-y-auto">
              {notifications.map((notification) => (
                <li key={notification.id}>
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => void markRead(notification)}
                    aria-label={`${notification.actionUrl ? "Mở" : "Đọc"} thông báo: ${notification.title}`}
                    className={`flex w-full gap-3 px-4 py-3 text-left transition-colors ${
                      notification.isRead
                        ? "bg-white"
                        : "bg-[#f5faf3] hover:bg-[#edf6e9]"
                    } disabled:opacity-90`}
                  >
                    <span className="mt-1 shrink-0">
                      {notification.isRead ? (
                        <Check className="h-3.5 w-3.5 text-[#9aad9e]" />
                      ) : (
                        <span className="block h-2 w-2 rounded-full bg-[#00845d]" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold text-[#1f3328]">
                        {notification.title}
                      </span>
                      <span className="mt-1 line-clamp-2 block text-[11px] leading-4 text-[#66736a]">
                        {notification.content}
                      </span>
                      <time
                        className="mt-1.5 block text-[10px] text-[#7b887e]"
                        dateTime={notification.createdAt}
                      >
                        {new Date(notification.createdAt).toLocaleString("vi-VN")}
                      </time>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <footer className="border-t border-[#e7eee4] p-3">
            <Link
              href={href}
              onClick={() => setOpen(false)}
              className="block rounded-lg bg-[#006948] px-3 py-2.5 text-center text-xs font-bold text-white hover:bg-[#00563d]"
            >
              Xem tất cả thông báo
            </Link>
          </footer>
        </section>
      )}
    </div>
  );
}
