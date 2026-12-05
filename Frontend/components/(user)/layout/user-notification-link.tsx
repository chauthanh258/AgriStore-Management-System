"use client";

import { useAuth } from "../../../providers/auth-provider";
import { NotificationBell } from "../../notifications/notification-bell";

export function UserNotificationLink() {
  const { session } = useAuth();

  if (!session?.userId) return null;

  return (
    <NotificationBell
      audience="user"
      href="/thong-bao"
      buttonClassName="relative rounded-lg bg-[#f0f5ec] px-3 py-2 text-xs text-[#1f3328]"
    />
  );
}
