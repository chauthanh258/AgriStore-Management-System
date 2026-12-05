"use client";

import { useAuth } from "../../providers/auth-provider";
import { NotificationBell } from "../notifications/notification-bell";

export function AdminNotificationLink() {
  const { hasRole } = useAuth();

  if (!hasRole("Admin") && !hasRole("Manager") && !hasRole("Staff")) return null;

  return (
    <NotificationBell
      audience="admin"
      href="/admin/notifications"
      buttonClassName="relative rounded-lg bg-[#f1f5ee] p-2 text-[#006948]"
    />
  );
}
