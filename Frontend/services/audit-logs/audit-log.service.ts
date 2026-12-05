import apiClient from "../../lib/axios/client";
import type { AuditLogListResponse, AuditLogQuery } from "../../types/audit-logs";

export async function getAuditLogs(params: AuditLogQuery = {}) {
  const response = await apiClient.get<AuditLogListResponse>("/api/audit-logs", { params });
  return response.data;
}
