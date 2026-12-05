import apiClient from "../../lib/axios/client";
import type {
  AdminNotificationQuery,
  CreateNotificationRequest,
  Notification,
  NotificationListResponse,
  NotificationQuery,
  UpdateNotificationRequest
} from "../../types/notifications";

export async function getMyNotifications(params: NotificationQuery = {}) {
  const response = await apiClient.get<NotificationListResponse>("/api/notifications", { params });
  return response.data;
}

export async function markNotificationRead(id: string) {
  await apiClient.patch(`/api/notifications/${encodeURIComponent(id)}/read`, { isRead: true });
}

export async function markAllNotificationsRead() {
  await apiClient.patch("/api/notifications/read-all");
}

export async function deleteMyNotification(id: string) {
  await apiClient.delete(`/api/notifications/${encodeURIComponent(id)}`);
}

export async function getAdminNotifications(params: AdminNotificationQuery = {}) {
  const response = await apiClient.get<NotificationListResponse>("/api/notifications/admin", { params });
  return response.data;
}

export async function createAdminNotification(request: CreateNotificationRequest) {
  const response = await apiClient.post<Notification>("/api/notifications/admin", request);
  return response.data;
}

export async function updateAdminNotification(id: string, request: UpdateNotificationRequest) {
  const response = await apiClient.put<Notification>(
    `/api/notifications/admin/${encodeURIComponent(id)}`,
    request
  );
  return response.data;
}

export async function deleteAdminNotification(id: string) {
  await apiClient.delete(`/api/notifications/admin/${encodeURIComponent(id)}`);
}
