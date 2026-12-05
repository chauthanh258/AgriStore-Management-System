"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Eye } from "lucide-react";
import { AdminModal, DataTable, IconButton, PageHeader } from "../../../components/admin/admin-ui";
import { getApiErrorMessage } from "../../../lib/axios/errors";
import { getAuditLogs } from "../../../services/audit-logs/audit-log.service";
import type { AuditLog, AuditLogQuery } from "../../../types/audit-logs";

interface AuditLogFilters {
  userId: string;
  action: string;
  tableName: string;
  recordId: string;
  fromDate: string;
  toDate: string;
  pageSize: number;
}

const initialFilters: AuditLogFilters = {
  userId: "",
  action: "",
  tableName: "",
  recordId: "",
  fromDate: "",
  toDate: "",
  pageSize: 20
};
const inputClassName = "mt-1 w-full rounded-lg border border-[#dfe8dd] bg-white px-3 py-2.5 text-sm font-normal";

const tableLabels: Record<string, string> = {
  Categories: "Danh mục",
  Customers: "Khách hàng",
  Deliveries: "Giao hàng",
  Inventories: "Tồn kho",
  Notifications: "Thông báo",
  Orders: "Đơn hàng",
  Products: "Sản phẩm",
  ProductReviews: "Đánh giá",
  PurchaseOrders: "Đơn nhập hàng",
  ShippingMethods: "Phương thức vận chuyển",
  StockTransactions: "Giao dịch kho",
  Suppliers: "Nhà cung cấp",
  Users: "Tài khoản",
  Warehouses: "Kho"
};
const fieldLabels: Record<string, string> = {
  CategoryId: "Danh mục",
  Code: "Mã",
  Content: "Nội dung",
  CostPrice: "Giá nhập",
  CreatedAt: "Ngày tạo",
  Description: "Mô tả",
  EstimatedDays: "Số ngày giao dự kiến",
  Fee: "Phí vận chuyển",
  FullName: "Họ tên",
  IsActive: "Đang hoạt động",
  IsApproved: "Đã duyệt",
  IsFeatured: "Sản phẩm nổi bật",
  IsRead: "Đã đọc",
  MinStockAlert: "Ngưỡng cảnh báo tồn kho",
  Name: "Tên",
  OrderId: "Đơn hàng",
  PhoneNumber: "Số điện thoại",
  Quantity: "Số lượng",
  RecordId: "Mã bản ghi",
  ReservedQuantity: "Số lượng đã giữ",
  SellingPrice: "Giá bán",
  ShortDescription: "Mô tả ngắn",
  Status: "Trạng thái",
  Title: "Tiêu đề",
  Type: "Loại",
  UnitId: "Đơn vị",
  UpdatedAt: "Ngày cập nhật",
  UserId: "Người dùng",
  WarehouseId: "Kho"
};

function isGuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function parseSnapshot(value: string | null): Record<string, unknown> {
  if (!value) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return { Detail: parsed };
  } catch {
    return { Detail: value };
  }
}

function displayField(field: string) {
  return fieldLabels[field] ?? field.replace(/([a-z])([A-Z])/g, "$1 $2");
}

function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Có" : "Không";
  if (typeof value === "number") return value.toLocaleString("vi-VN");
  if (typeof value === "string") {
    if (/^\d{4}-\d{2}-\d{2}T/.test(value)) {
      const date = new Date(value);
      if (!Number.isNaN(date.getTime())) return date.toLocaleString("vi-VN");
    }
    return value;
  }
  if (Array.isArray(value)) return value.map(displayValue).join(", ");
  if (typeof value === "object") {
    return Object.entries(value)
      .map(([field, item]) => `${displayField(field)}: ${displayValue(item)}`)
      .join(" · ");
  }
  return String(value);
}

function activityLabel(log: AuditLog) {
  const oldSnapshot = parseSnapshot(log.oldValue);
  const newSnapshot = parseSnapshot(log.newValue);
  if (log.tableName === "ProductReviews" && log.action === "Update" && "IsApproved" in newSnapshot) {
    if (newSnapshot.IsApproved === true && oldSnapshot.IsApproved !== true) return "Duyệt đánh giá";
    if (newSnapshot.IsApproved !== true && oldSnapshot.IsApproved === true) return "Gỡ duyệt đánh giá";
  }

  const actionLabels: Record<string, string> = {
    Create: "Thêm",
    Delete: "Xóa",
    Update: "Cập nhật"
  };
  const action = actionLabels[log.action] ?? log.action;
  const entity = tableLabels[log.tableName] ?? log.tableName;
  return `${action} ${entity.toLocaleLowerCase("vi-VN")}`;
}

function getChanges(log: AuditLog) {
  const oldSnapshot = parseSnapshot(log.oldValue);
  const newSnapshot = parseSnapshot(log.newValue);
  const fields = new Set([...Object.keys(oldSnapshot), ...Object.keys(newSnapshot)]);
  return Array.from(fields, (field) => ({
    field,
    oldValue: oldSnapshot[field],
    newValue: newSnapshot[field]
  }));
}

export default function AuditLogsPage() {
  const [filters, setFilters] = useState<AuditLogFilters>(initialFilters);
  const [appliedFilters, setAppliedFilters] = useState<AuditLogFilters>(initialFilters);
  const [page, setPage] = useState(1);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);

  const loadAuditLogs = useCallback(async (isActive: () => boolean) => {
    const query: AuditLogQuery = {
      page,
      pageSize: appliedFilters.pageSize,
      userId: appliedFilters.userId.trim() || undefined,
      action: appliedFilters.action.trim() || undefined,
      tableName: appliedFilters.tableName.trim() || undefined,
      recordId: appliedFilters.recordId.trim() || undefined,
      fromDate: appliedFilters.fromDate || undefined,
      toDate: appliedFilters.toDate ? `${appliedFilters.toDate}T23:59:59.999` : undefined
    };
    try {
      const result = await getAuditLogs(query);
      if (!isActive()) return;
      setLogs(result.items);
      setTotalCount(result.totalCount);
      setTotalPages(Math.max(result.totalPages, 1));
      setError("");
    } catch (cause) {
      if (isActive()) setError(getApiErrorMessage(cause));
    } finally {
      if (isActive()) setLoading(false);
    }
  }, [appliedFilters, page]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) return loadAuditLogs(() => active);
    });
    return () => {
      active = false;
    };
  }, [loadAuditLogs]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (filters.fromDate && filters.toDate && filters.fromDate > filters.toDate) {
      setError("Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.");
      return;
    }
    if (filters.userId.trim() && !isGuid(filters.userId.trim())) {
      setError("Mã người dùng phải là GUID hợp lệ.");
      return;
    }
    if (filters.recordId.trim() && !isGuid(filters.recordId.trim())) {
      setError("Mã bản ghi phải là GUID hợp lệ.");
      return;
    }
    setError("");
    setLoading(true);
    setPage(1);
    setAppliedFilters({ ...filters });
  }

  function resetFilters() {
    setFilters(initialFilters);
    setAppliedFilters(initialFilters);
    setLoading(true);
    setPage(1);
    setError("");
  }

  return (
    <>
      <PageHeader
        eyebrow="HỆ THỐNG　›　NHẬT KÝ KIỂM TOÁN"
        title="Nhật ký hoạt động"
        description="Tra cứu lịch sử thay đổi trong hệ thống. Nhật ký chỉ đọc và không thể chỉnh sửa hoặc xóa."
      />
      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-xs text-red-700">{error}</p>}

      <section className="mb-4 rounded-xl border border-[#dfe8dd] bg-white p-4">
        <h2 className="mb-4 text-base font-bold">Bộ lọc nhật ký</h2>
        <form onSubmit={applyFilters}>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <label className="text-xs font-semibold text-[#536156]">Mã người dùng
              <input value={filters.userId} onChange={(event) => setFilters((current) => ({ ...current, userId: event.target.value }))} className={inputClassName} />
            </label>
            <label className="text-xs font-semibold text-[#536156]">Thao tác
              <input value={filters.action} onChange={(event) => setFilters((current) => ({ ...current, action: event.target.value }))} className={inputClassName} placeholder="Ví dụ: Create, Update" />
            </label>
            <label className="text-xs font-semibold text-[#536156]">Bảng dữ liệu
              <input value={filters.tableName} onChange={(event) => setFilters((current) => ({ ...current, tableName: event.target.value }))} className={inputClassName} />
            </label>
            <label className="text-xs font-semibold text-[#536156]">Mã bản ghi
              <input value={filters.recordId} onChange={(event) => setFilters((current) => ({ ...current, recordId: event.target.value }))} className={inputClassName} />
            </label>
            <label className="text-xs font-semibold text-[#536156]">Từ ngày
              <input type="date" value={filters.fromDate} onChange={(event) => setFilters((current) => ({ ...current, fromDate: event.target.value }))} className={inputClassName} />
            </label>
            <label className="text-xs font-semibold text-[#536156]">Đến ngày
              <input type="date" value={filters.toDate} onChange={(event) => setFilters((current) => ({ ...current, toDate: event.target.value }))} className={inputClassName} />
            </label>
            <label className="text-xs font-semibold text-[#536156]">Số dòng mỗi trang
              <select value={filters.pageSize} onChange={(event) => setFilters((current) => ({ ...current, pageSize: Number(event.target.value) }))} className={inputClassName}>
                {[10, 20, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}
              </select>
            </label>
          </div>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" onClick={resetFilters} className="rounded-lg border border-[#dfe8dd] px-4 py-2 text-xs">Xóa bộ lọc</button>
            <button type="submit" className="rounded-lg bg-[#006948] px-4 py-2 text-xs font-bold text-white">Lọc nhật ký</button>
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-[#dfe8dd] bg-white p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">Kết quả</h2>
          <span className="text-xs text-[#66736a]">{totalCount} bản ghi · trang {page}/{totalPages}</span>
        </div>
        <DataTable headers={["Người thực hiện", "Hoạt động", "Thời gian", "Chi tiết"]}>
          {loading ? (
            <tr><td className="px-3 py-8 text-center text-[#66736a]" colSpan={4}>Đang tải nhật ký...</td></tr>
          ) : logs.length === 0 ? (
            <tr><td className="px-3 py-8 text-center text-[#66736a]" colSpan={4}>Không tìm thấy nhật ký phù hợp.</td></tr>
          ) : logs.map((log) => (
            <tr key={log.id} className="align-top hover:bg-[#f8fbf7]">
              <td className="px-3 py-3 font-semibold">{log.userName || "Không xác định"}</td>
              <td className="px-3 py-3">
                <b>{activityLabel(log)}</b>
                <small className="mt-1 block text-[10px] text-[#66736a]">
                  {tableLabels[log.tableName] ?? log.tableName}
                  {log.recordId ? ` · ${log.recordId}` : ""}
                </small>
              </td>
              <td className="whitespace-nowrap px-3 py-3">{new Date(log.createdAt).toLocaleString("vi-VN")}</td>
              <td className="px-3 py-3">
                <IconButton label={`Xem chi tiết: ${activityLabel(log)}`} onClick={() => setSelectedLog(log)}>
                  <Eye className="h-4 w-4" />
                </IconButton>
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
      </section>
      {selectedLog && (
        <AdminModal
          title={activityLabel(selectedLog)}
          description={`${selectedLog.userName || "Người dùng không xác định"} · ${new Date(selectedLog.createdAt).toLocaleString("vi-VN")}`}
          onClose={() => setSelectedLog(null)}
        >
          <div className="mb-4 rounded-lg bg-[#f5f8f3] px-4 py-3 text-xs text-[#536156]">
            <b>{tableLabels[selectedLog.tableName] ?? selectedLog.tableName}</b>
            {selectedLog.recordId && <span className="ml-2 break-all">Mã bản ghi: {selectedLog.recordId}</span>}
          </div>
          {getChanges(selectedLog).length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#dfe8dd] px-4 py-8 text-center text-sm text-[#66736a]">
              Không có thông tin thay đổi chi tiết.
            </p>
          ) : (
            <div className="overflow-hidden rounded-lg border border-[#dfe8dd]">
              <div className="grid grid-cols-[minmax(7rem,.7fr)_1fr_1fr] bg-[#f5f8f3] px-3 py-2 text-[11px] font-bold text-[#536156]">
                <span>Trường dữ liệu</span>
                <span>Trước</span>
                <span>Sau</span>
              </div>
              <div className="divide-y divide-[#e7eee4]">
                {getChanges(selectedLog).map(({ field, oldValue, newValue }) => (
                  <div key={field} className="grid grid-cols-[minmax(7rem,.7fr)_1fr_1fr] gap-2 px-3 py-3 text-xs">
                    <b className="text-[#33443a]">{displayField(field)}</b>
                    <span className="break-words text-[#66736a]">{displayValue(oldValue)}</span>
                    <span className="break-words text-[#1f3328]">{displayValue(newValue)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </AdminModal>
      )}
    </>
  );
}
