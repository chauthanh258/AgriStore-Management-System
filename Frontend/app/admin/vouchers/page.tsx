"use client";

import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { AdminModal, IconButton, StatusBadge } from "../../../components/admin/admin-ui";
import { ResourcePage } from "../../../components/admin/resource-page";
import { vouchers as mockVouchers } from "../../../data/admin-mock";
import { formatCurrency } from "../../../lib/formatters";
import { useToast } from "../../../providers/toast-provider";
import { createCoupon, deleteCoupon, getCoupons, updateCoupon } from "../../../services/coupons/coupon.service";
import type { Coupon, CouponRequest, PaginatedResponse } from "../../../types/api";

const useMock = process.env.NEXT_PUBLIC_USE_MOCK_API !== "false";
const pageSize = 10;
const statusOptions = [
  { value: "Active", label: "Đang hoạt động" },
  { value: "Scheduled", label: "Sắp diễn ra" },
  { value: "Expired", label: "Đã hết hạn" },
  { value: "Exhausted", label: "Hết lượt" },
  { value: "Inactive", label: "Đã tắt" }
];

type CouponForm = {
  code: string;
  description: string;
  discountType: "Percent" | "Fixed";
  discountValue: string;
  minOrderAmount: string;
  maxDiscount: string;
  startDate: string;
  endDate: string;
  usageLimit: string;
  isActive: boolean;
};

const now = new Date();
const defaultStart = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const defaultEndDate = new Date(now.getFullYear(), now.getMonth() + 1, now.getDate(), 23, 59);
const defaultEnd = new Date(defaultEndDate.getTime() - defaultEndDate.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const emptyForm: CouponForm = {
  code: "",
  description: "",
  discountType: "Percent",
  discountValue: "",
  minOrderAmount: "",
  maxDiscount: "",
  startDate: defaultStart,
  endDate: defaultEnd,
  usageLimit: "",
  isActive: true
};

const mockList: PaginatedResponse<Coupon> = {
  items: mockVouchers.map((voucher) => ({
    id: voucher.id,
    code: voucher.code,
    description: voucher.name,
    discountType: voucher.discountType === "Percent" ? "Percent" : "Fixed",
    discountValue: voucher.discountValue,
    minOrderAmount: voucher.minOrderValue,
    maxDiscount: null,
    startDate: `${voucher.startsAt}T00:00:00Z`,
    endDate: `${voucher.endsAt}T23:59:59Z`,
    usageLimit: voucher.usageLimit,
    usedCount: voucher.usageCount,
    isActive: true,
    status: voucher.status === "Scheduled" ? "Scheduled" : "Active"
  })),
  page: 1,
  pageSize,
  totalCount: mockVouchers.length,
  totalPages: 1
};

function localDateTime(value: string) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function formatVndInput(value: string | number) {
  const digits = String(value).replace(/\D/g, "");
  return digits ? new Intl.NumberFormat("vi-VN").format(Number(digits)) : "";
}

function formatVndAmount(value: number) {
  const wholeVnd = value > 0 ? Math.max(1, Math.round(value)) : 0;
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 }).format(wholeVnd);
}

function parseVndInput(value: string) {
  const digits = value.replace(/\D/g, "");
  return digits ? Number(digits) : null;
}

function toForm(coupon: Coupon): CouponForm {
  return {
    code: coupon.code,
    description: coupon.description ?? "",
    discountType: coupon.discountType,
    discountValue: String(coupon.discountValue),
    minOrderAmount: coupon.minOrderAmount === null ? "" : String(coupon.minOrderAmount),
    maxDiscount: coupon.maxDiscount === null ? "" : formatVndAmount(coupon.maxDiscount),
    startDate: localDateTime(coupon.startDate),
    endDate: localDateTime(coupon.endDate),
    usageLimit: coupon.usageLimit === null ? "" : String(coupon.usageLimit),
    isActive: coupon.isActive
  };
}

function toRequest(form: CouponForm): CouponRequest {
  return {
    code: form.code.trim(),
    description: form.description.trim() || null,
    discountType: form.discountType,
    discountValue: Number(form.discountValue),
    minOrderAmount: form.minOrderAmount ? Number(form.minOrderAmount) : null,
    maxDiscount: parseVndInput(form.maxDiscount),
    startDate: new Date(form.startDate).toISOString(),
    endDate: new Date(form.endDate).toISOString(),
    usageLimit: form.usageLimit ? Number(form.usageLimit) : null,
    isActive: form.isActive
  };
}

export default function VouchersPage() {
  const showToast = useToast();
  const [couponPage, setCouponPage] = useState<PaginatedResponse<Coupon> | null>(useMock ? mockList : null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(!useMock);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Coupon | null>(null);
  const [form, setForm] = useState<CouponForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (useMock) return;
    let active = true;
    const timer = window.setTimeout(() => {
      getCoupons({
        page,
        pageSize,
        search: search.trim() || undefined,
        status: status || undefined
      })
        .then((result) => {
          if (!active) return;
          if (result.totalPages > 0 && page > result.totalPages) {
            setPage(result.totalPages);
          } else {
            setCouponPage(result);
          }
        })
        .catch((loadError: unknown) => {
          if (active) {
            setCouponPage(null);
            setError(loadError instanceof Error ? loadError.message : "Không thể tải voucher.");
          }
        })
        .finally(() => active && setLoading(false));
    }, search ? 250 : 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [page, refreshKey, search, status]);

  const couponById = useMemo(
    () => new Map((couponPage?.items ?? []).map((coupon) => [coupon.id, coupon])),
    [couponPage]
  );
  const rows = (couponPage?.items ?? []).map((coupon) => ({
    id: coupon.id,
    search: `${coupon.code} ${coupon.description ?? ""}`,
    status: coupon.status
  }));

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setFormError("");
    setModalOpen(true);
  }

  function changePage(nextPage: number) {
    setLoading(true);
    setError("");
    setPage(nextPage);
  }

  function changeSearch(value: string) {
    setLoading(true);
    setError("");
    setSearch(value);
    setPage(1);
  }

  function changeStatus(value: string) {
    setLoading(true);
    setError("");
    setStatus(value);
    setPage(1);
  }

  async function saveCoupon(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFormError("");
    try {
      const request = toRequest(form);
      if (editing) await updateCoupon(editing.id, request);
      else await createCoupon(request);
      showToast(editing ? "Đã cập nhật voucher." : "Đã tạo voucher.", "success");
      setModalOpen(false);
      setEditing(null);
      setLoading(true);
      setRefreshKey((current) => current + 1);
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : "Không thể lưu voucher.";
      setFormError(message);
      showToast(message, "error");
    } finally {
      setSaving(false);
    }
  }

  async function removeCoupon(coupon: Coupon) {
    if (!window.confirm(`Xóa voucher ${coupon.code}? Voucher đã áp dụng cho đơn hàng sẽ không thể xóa.`)) return;
    setError("");
    setLoading(true);
    try {
      await deleteCoupon(coupon.id);
      showToast(`Đã xóa voucher ${coupon.code}.`, "success");
      setRefreshKey((current) => current + 1);
    } catch (deleteError) {
      const message = deleteError instanceof Error ? deleteError.message : "Không thể xóa voucher.";
      setError(message);
      showToast(message, "error");
      setLoading(false);
    }
  }

  function updateForm<K extends keyof CouponForm>(key: K, value: CouponForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  return (
    <>
      {useMock && (
        <div className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-xs text-amber-800">
          Đang xem dữ liệu minh họa. Bật NEXT_PUBLIC_USE_MOCK_API=false để quản lý voucher trên API.
        </div>
      )}
      {error && <div role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-xs text-red-700">{error}</div>}
      <ResourcePage
        eyebrow="KHUYẾN MÃI & MARKETING　›　VOUCHER"
        title="Quản lý voucher"
        description="Tạo, cập nhật, lọc và vô hiệu hóa mã giảm giá; lượt dùng được đồng bộ với đơn hàng."
        action={
          <button type="button" disabled={useMock} onClick={openCreate} className="rounded-lg bg-[#006948] px-4 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">
            + Tạo voucher
          </button>
        }
        headers={["Mã & chương trình", "Mức giảm", "Điều kiện", "Lượt dùng", "Trạng thái", "Thao tác"]}
        rows={rows}
        columns={[
          (row) => {
            const coupon = couponById.get(row.id);
            return coupon ? <span><b className="text-[#006948]">{coupon.code}</b><small className="block text-[10px] text-[#66736a]">{coupon.description || "Không có mô tả"}</small></span> : null;
          },
          (row) => {
            const coupon = couponById.get(row.id);
            return coupon?.discountType === "Percent"
              ? `Giảm ${coupon.discountValue}%${coupon.maxDiscount ? ` (tối đa ${formatCurrency(coupon.maxDiscount)})` : ""}`
              : formatCurrency(coupon?.discountValue ?? 0);
          },
          (row) => {
            const coupon = couponById.get(row.id);
            return `Đơn từ ${formatCurrency(coupon?.minOrderAmount ?? 0)}`;
          },
          (row) => {
            const coupon = couponById.get(row.id);
            return `${coupon?.usedCount ?? 0} / ${coupon?.usageLimit ?? "∞"}`;
          },
          (row) => {
            const coupon = couponById.get(row.id);
            const option = statusOptions.find((item) => item.value === coupon?.status);
            return <StatusBadge tone={coupon?.status === "Active" ? "green" : coupon?.status === "Inactive" || coupon?.status === "Expired" ? "red" : "amber"}>{option?.label ?? coupon?.status}</StatusBadge>;
          },
          (row) => {
            const coupon = couponById.get(row.id);
            return coupon ? (
              <div className="flex gap-2">
                <IconButton label="Sửa voucher" disabled={useMock} onClick={() => { setEditing(coupon); setForm(toForm(coupon)); setFormError(""); setModalOpen(true); }}>Sửa</IconButton>
                <IconButton label="Xóa voucher" tone="danger" disabled={useMock} onClick={() => void removeCoupon(coupon)}>Xóa</IconButton>
              </div>
            ) : null;
          }
        ]}
        loading={loading}
        emptyMessage={error ? "Không thể tải danh sách voucher." : "Không có voucher phù hợp."}
        searchPlaceholder="Tìm mã hoặc tên chương trình..."
        search={!useMock ? { value: search, onChange: changeSearch } : undefined}
        status={!useMock ? { value: status, onChange: changeStatus } : undefined}
        statusOptions={!useMock ? statusOptions : undefined}
        resultCount={couponPage?.totalCount}
        pagination={{
          page: couponPage?.page ?? page,
          totalPages: couponPage?.totalPages ?? 1,
          onPageChange: changePage
        }}
      />
      {!useMock && modalOpen && (
        <AdminModal
          title={editing ? "Cập nhật voucher" : "Tạo voucher"}
          description="Hỗ trợ giảm theo phần trăm hoặc số tiền cố định; coupon vận chuyển chưa được hỗ trợ."
          onClose={() => { setModalOpen(false); setEditing(null); setFormError(""); }}
          footer={
            <>
              <button type="button" className="rounded-lg border px-4 py-2 text-xs" onClick={() => { setModalOpen(false); setEditing(null); setFormError(""); }}>Hủy</button>
              <button form="coupon-form" type="submit" disabled={saving} className="rounded-lg bg-[#006948] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{saving ? "Đang lưu..." : "Lưu voucher"}</button>
            </>
          }
        >
          <form id="coupon-form" onSubmit={(event) => void saveCoupon(event)} className="grid gap-3 text-xs sm:grid-cols-2">
            <label>Mã voucher
              <input required maxLength={50} value={form.code} onChange={(event) => updateForm("code", event.target.value.toUpperCase())} className="mt-1 w-full rounded-lg border p-3" />
            </label>
            <label>Tên / mô tả chương trình
              <input maxLength={500} value={form.description} onChange={(event) => updateForm("description", event.target.value)} className="mt-1 w-full rounded-lg border p-3" />
            </label>
            <label>Loại giảm giá
              <select value={form.discountType} onChange={(event) => updateForm("discountType", event.target.value as CouponForm["discountType"])} className="mt-1 w-full rounded-lg border p-3">
                <option value="Percent">Phần trăm</option><option value="Fixed">Số tiền cố định</option>
              </select>
            </label>
            <label>{form.discountType === "Percent" ? "Mức giảm (%)" : "Số tiền giảm (đ)"}
              <input required type="number" min="0.01" max={form.discountType === "Percent" ? 100 : undefined} step="0.01" value={form.discountValue} onChange={(event) => updateForm("discountValue", event.target.value)} className="mt-1 w-full rounded-lg border p-3" />
            </label>
            <label>Đơn tối thiểu (đ)
              <input type="number" min="0" step="1000" value={form.minOrderAmount} onChange={(event) => updateForm("minOrderAmount", event.target.value)} className="mt-1 w-full rounded-lg border p-3" />
            </label>
            <label>Giảm tối đa (đ)
              <input type="text" inputMode="numeric" placeholder="Ví dụ: 100.000" value={form.maxDiscount} onChange={(event) => updateForm("maxDiscount", formatVndInput(event.target.value))} className="mt-1 w-full rounded-lg border p-3" />
            </label>
            <label>Bắt đầu
              <input required type="datetime-local" value={form.startDate} onChange={(event) => updateForm("startDate", event.target.value)} className="mt-1 w-full rounded-lg border p-3" />
            </label>
            <label>Kết thúc
              <input required type="datetime-local" min={form.startDate} value={form.endDate} onChange={(event) => updateForm("endDate", event.target.value)} className="mt-1 w-full rounded-lg border p-3" />
            </label>
            <label>Giới hạn lượt dùng
              <input type="number" min={editing?.usedCount ? Math.max(1, editing.usedCount) : 1} step="1" value={form.usageLimit} onChange={(event) => updateForm("usageLimit", event.target.value)} className="mt-1 w-full rounded-lg border p-3" placeholder="Để trống nếu không giới hạn" />
            </label>
            <label className="flex items-center gap-2 self-end rounded-lg border p-3">
              <input type="checkbox" checked={form.isActive} onChange={(event) => updateForm("isActive", event.target.checked)} />
              Kích hoạt voucher
            </label>
            <p className="rounded-lg bg-[#f2f7ef] p-3 sm:col-span-2">Mỗi đơn chỉ áp dụng một mã giảm giá. Hủy đơn sẽ hoàn lại lượt dùng theo xử lý hiện có.</p>
            <div className="rounded-xl border border-dashed border-[#9db6a4] bg-[#f8fbf7] p-4 sm:col-span-2">
              <small className="font-bold uppercase tracking-wider text-[#66736a]">Xem trước voucher</small>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                <div><b className="text-lg text-[#006948]">{form.code || "MÃ VOUCHER"}</b><p className="text-[#66736a]">{form.description || "Tên chương trình khuyến mãi"}</p></div>
                <StatusBadge tone={form.isActive ? "green" : "gray"}>{form.isActive ? "Đang bật" : "Đang tắt"}</StatusBadge>
              </div>
              <p className="mt-2 text-[#66736a]">
                {form.discountType === "Percent" ? `Giảm ${form.discountValue || "0"}%` : `Giảm ${formatCurrency(Number(form.discountValue) || 0)}`}
                {form.minOrderAmount && ` · Đơn từ ${formatCurrency(Number(form.minOrderAmount))}`}
                {form.maxDiscount && ` · Tối đa ${formatCurrency(parseVndInput(form.maxDiscount) ?? 0)}`}
              </p>
            </div>
            {formError && <p role="alert" className="text-red-700 sm:col-span-2">{formError}</p>}
          </form>
        </AdminModal>
      )}
    </>
  );
}
