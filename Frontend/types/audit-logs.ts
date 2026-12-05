import type { PaginatedResponse } from "./api";

export interface AuditLog {
  id: string;
  userId: string | null;
  userName: string | null;
  action: string;
  tableName: string;
  recordId: string | null;
  oldValue: string | null;
  newValue: string | null;
  ipAddress?: string | null;
  createdAt: string;
}

export interface AuditLogQuery {
  page?: number;
  pageSize?: number;
  userId?: string;
  action?: string;
  tableName?: string;
  recordId?: string;
  fromDate?: string;
  toDate?: string;
}

export type AuditLogListResponse = PaginatedResponse<AuditLog>;
