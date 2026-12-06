"use client";

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { DataTable, PageHeader, StatusBadge } from "./admin-ui";
import { ChevronLeft, ChevronRight } from "lucide-react";

type Row = { id: string; search?: string; status?: string };
export function ResourcePage({
  eyebrow,
  title,
  description,
  action,
  headers,
  rows,
  columns,
  searchPlaceholder = "Tìm kiếm nhanh...",
  emptyMessage = "Không có dữ liệu phù hợp.",
  loading = false,
  pagination,
  search,
  status,
  statusOptions,
  resultCount
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
  headers: string[];
  rows: Row[];
  columns: Array<(row: Row) => ReactNode>;
  searchPlaceholder?: string;
  emptyMessage?: string;
  loading?: boolean;
  pagination?: {
    page: number;
    totalPages: number;
    onPageChange: (page: number) => void;
  };
  search?: {
    value: string;
    onChange: (value: string) => void;
  };
  status?: {
    value: string;
    onChange: (value: string) => void;
  };
  statusOptions?: Array<{ value: string; label: string }>;
  resultCount?: number;
}) {
  const [localQuery, setLocalQuery] = useState("");
  const [page, setPage] = useState(1);
  const [localStatusFilter, setLocalStatusFilter] = useState("");
  const query = search?.value ?? localQuery;
  const statusFilter = status?.value ?? localStatusFilter;
  const statuses = useMemo(
    () => statusOptions ?? Array.from(
      new Set(rows.map((row) => row.status).filter((value): value is string => Boolean(value))),
      (value) => ({ value, label: value })
    ),
    [rows, statusOptions]
  );
  const filtered = useMemo(() => rows.filter((row) => {
    const matchesQuery = !search && query
      ? (row.search ?? "").toLowerCase().includes(query.toLowerCase())
      : true;
    const matchesStatus = status ? true : !statusFilter || row.status === statusFilter;
    return matchesQuery && matchesStatus;
  }), [query, rows, search, status, statusFilter]);
  const localTotalPages = Math.max(1, Math.ceil(filtered.length / 10));
  const currentPage = pagination?.page ?? Math.min(page, localTotalPages);
  const totalPages = pagination?.totalPages ?? localTotalPages;
  const visibleRows = pagination
    ? filtered
    : filtered.slice((currentPage - 1) * 10, currentPage * 10);

  function changePage(nextPage: number) {
    if (pagination) pagination.onPageChange(nextPage);
    else setPage(nextPage);
  }

  function changeSearch(value: string) {
    if (search) search.onChange(value);
    else setLocalQuery(value);
    setPage(1);
    if (pagination && pagination.page !== 1) pagination.onPageChange(1);
  }

  return (
    <>
      <PageHeader
        eyebrow={eyebrow}
        title={title}
        description={description}
        action={action}
      />
      <div className="mb-4 flex flex-wrap gap-2 rounded-xl border border-[#dfe8dd] bg-white p-3">
        <input
          className="min-w-[220px] flex-1 rounded-lg border border-[#dfe8dd] px-3 py-2 text-xs"
          placeholder={searchPlaceholder}
          value={query}
          onChange={(event) => changeSearch(event.target.value)}
        />
        {statuses.length > 0 && (
          <select
            aria-label="Lọc theo trạng thái"
            className="rounded-lg border border-[#dfe8dd] px-3 py-2 text-xs"
            value={statusFilter}
            onChange={(event) => {
              if (status) status.onChange(event.target.value);
              else setLocalStatusFilter(event.target.value);
              setPage(1);
              if (pagination && pagination.page !== 1) pagination.onPageChange(1);
            }}
          >
            <option value="">Tất cả trạng thái</option>
            {statuses.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        )}
      </div>
      <div className="rounded-xl border border-[#dfe8dd] bg-white p-4">
        <div className="mb-3 flex justify-between text-xs text-[#66736a]">
          <span>
            Danh sách <b className="text-[#006948]">{resultCount ?? filtered.length}</b>
          </span>
        </div>
        <DataTable headers={headers}>
          {loading ? (
            <tr><td className="px-3 py-8 text-center text-[#66736a]" colSpan={headers.length}>Đang tải dữ liệu...</td></tr>
          ) : visibleRows.length === 0 ? (
            <tr><td className="px-3 py-8 text-center text-[#66736a]" colSpan={headers.length}>{emptyMessage}</td></tr>
          ) : visibleRows.map((row) => (
            <tr className="hover:bg-[#f8fbf7]" key={row.id}>
              {columns.map((column, index) => (
                <td className="px-3 py-3" key={`${row.id}-${index}`}>
                  {column(row)}
                </td>
              ))}
            </tr>
          ))}
        </DataTable>
        <div className="mt-4 flex justify-end gap-2 text-xs">
          <button
            type="button"
            disabled={currentPage <= 1 || loading}
            className="rounded border px-3 py-1 flex items-center"
            onClick={() => changePage(Math.max(1, currentPage - 1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="rounded bg-[#006948] px-3 py-1 text-white">
            {currentPage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={currentPage >= totalPages || loading}
            className="rounded border px-3 py-1 flex items-center"
            onClick={() => changePage(Math.min(totalPages, currentPage + 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </>
  );
}
export function statusTone(
  status?: string
): "green" | "amber" | "red" | "blue" | "gray" {
  if (!status) return "gray";
  if (["Completed", "Active", "Paid", "Received"].includes(status))
    return "green";
  if (["Pending", "Processing", "QualityCheck", "Scheduled"].includes(status))
    return "amber";
  if (["Cancelled", "Expired", "Failed"].includes(status)) return "red";
  if (["Shipping", "Draft"].includes(status)) return "blue";
  return "gray";
}
export { StatusBadge };
