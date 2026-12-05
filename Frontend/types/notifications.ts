import type { PaginatedResponse } from "./api";

export interface Notification {
  id: string;
  userId: string;
  title: string;
  content: string;
  type: string;
  isRead: boolean;
  createdAt: string;
  actionUrl: string | null;
}

export interface NotificationQuery {
  page?: number;
  pageSize?: number;
  isRead?: boolean;
  userId?: string;
  type?: string;
}

export type AdminNotificationQuery = NotificationQuery;

export type NotificationListResponse = PaginatedResponse<Notification>;

export interface CreateNotificationRequest {
  userId: string;
  title: string;
  content: string;
  type: string;
}

export interface UpdateNotificationRequest extends CreateNotificationRequest {
  isRead: boolean;
}
