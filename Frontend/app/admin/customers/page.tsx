"use client";

import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { AdminModal, IconButton, StatusBadge } from "../../../components/admin/admin-ui";
import { ResourcePage } from "../../../components/admin/resource-page";
import { customers as mockCustomers } from "../../../data/admin-mock";
import { formatCurrency } from "../../../lib/formatters";
import {
  adjustLoyaltyPoints,
  createAddress,
  createCustomer,
  deleteAddress,
  deleteCustomer,
  getCustomerById,
  getCustomers,
  getLoyaltyPointHistory,
  setDefaultAddress,
  updateAddress,
  updateCustomer
} from "../../../services/customers/customer.service";
import { getAdminOrders } from "../../../services/orders/admin-order.service";
import type { Address, AddressRequest, Customer, LoyaltyPointTransaction, Order, PaginatedResponse } from "../../../types/api";

const useMock = process.env.NEXT_PUBLIC_USE_MOCK_API !== "false";
const pageSize = 10;

type CustomerForm = {
  fullName: string;
  phone: string;
  email: string;
  gender: string;
  dateOfBirth: string;
  notes: string;
  segment: string;
};
type AddressForm = AddressRequest;

const emptyForm: CustomerForm = {
  fullName: "",
  phone: "",
  email: "",
  gender: "",
  dateOfBirth: "",
  notes: "",
  segment: ""
};
const emptyAddressForm: AddressForm = {
  receiverName: "",
  phone: "",
  province: "",
  district: "",
  ward: "",
  detailAddress: "",
  isDefault: false
};

const mockList: PaginatedResponse<Customer> = {
  items: mockCustomers.map((customer) => ({
    id: customer.id,
    fullName: customer.fullName,
    phone: customer.phone,
    email: customer.email,
    gender: null,
    dateOfBirth: null,
    loyaltyPoints: customer.loyaltyPoints,
    notes: null,
    segment: null,
    addresses: []
  })),
  page: 1,
  pageSize,
  totalCount: mockCustomers.length,
  totalPages: 1
};

function toForm(customer: Customer): CustomerForm {
  return {
    fullName: customer.fullName,
    phone: customer.phone,
    email: customer.email ?? "",
    gender: customer.gender ?? "",
    dateOfBirth: customer.dateOfBirth?.slice(0, 10) ?? "",
    notes: customer.notes ?? "",
    segment: customer.segment ?? ""
  };
}

export default function CustomersPage() {
  const [customersPage, setCustomersPage] = useState<PaginatedResponse<Customer> | null>(
    useMock ? mockList : null
  );
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(!useMock);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [form, setForm] = useState<CustomerForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [detail, setDetail] = useState<Customer | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderCount, setOrderCount] = useState<number | null>(null);
  const [detailError, setDetailError] = useState("");
  const [ordersError, setOrdersError] = useState("");
  const [pointHistory, setPointHistory] = useState<LoyaltyPointTransaction[]>([]);
  const [pointHistoryError, setPointHistoryError] = useState("");
  const [pointFormOpen, setPointFormOpen] = useState(false);
  const [pointForm, setPointForm] = useState({ changePoints: "", reason: "" });
  const [pointSaving, setPointSaving] = useState(false);
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<Address | null>(null);
  const [addressForm, setAddressForm] = useState<AddressForm>(emptyAddressForm);
  const [addressError, setAddressError] = useState("");
  const [addressSaving, setAddressSaving] = useState(false);

  useEffect(() => {
    if (useMock) return;
    let active = true;
    const timer = window.setTimeout(() => {
      getCustomers({ page, pageSize, search: search.trim() || undefined })
        .then((result) => {
          if (!active) return;
          if (page > result.totalPages) {
            setPage(result.totalPages);
            return;
          }
          setCustomersPage(result);
        })
        .catch((loadError: unknown) => {
          if (active) {
            setCustomersPage(null);
            setError(loadError instanceof Error ? loadError.message : "Không thể tải khách hàng.");
          }
        })
        .finally(() => active && setLoading(false));
    }, search ? 250 : 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [page, refreshKey, search]);

  const customerById = useMemo(
    () => new Map((customersPage?.items ?? []).map((customer) => [customer.id, customer])),
    [customersPage]
  );

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setFormError("");
    setFormModalOpen(true);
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

  async function openDetails(customerId: string) {
    const selected = customerById.get(customerId);
    if (!selected) return;
    setDetail(selected);
    setOrders([]);
    setOrderCount(null);
    setDetailError("");
    setOrdersError("");
    setPointHistory([]);
    setPointHistoryError("");
    setPointFormOpen(false);
    if (useMock) return;

    try {
      setDetail(await getCustomerById(customerId));
    } catch (loadError) {
      const message = loadError instanceof Error ? loadError.message : "Không thể tải hồ sơ khách hàng.";
      setDetailError(message);
      return;
    }

    try {
      const history = await getLoyaltyPointHistory(customerId, 1, 10);
      setPointHistory(history.items);
    } catch (loadError) {
      setPointHistoryError(loadError instanceof Error ? loadError.message : "Không thể tải sổ điểm.");
    }

    try {
      const result = await getAdminOrders({ customerId, page: 1, pageSize: 5 });
      setOrders(result.items);
      setOrderCount(result.totalCount);
    } catch (loadError) {
      setOrdersError(loadError instanceof Error ? loadError.message : "Không thể tải lịch sử đơn hàng.");
    }
  }

  async function saveCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFormError("");
    const request = {
      fullName: form.fullName.trim(),
      phone: form.phone.trim(),
      email: form.email.trim() || null,
      gender: form.gender || null,
      dateOfBirth: form.dateOfBirth || null,
      notes: form.notes.trim() || null,
      segment: form.segment.trim() || null
    };

    try {
      if (editing) await updateCustomer(editing.id, request);
      else await createCustomer(request);
      setEditing(null);
      setFormModalOpen(false);
      setLoading(true);
      setRefreshKey((current) => current + 1);
    } catch (saveError) {
      setFormError(saveError instanceof Error ? saveError.message : "Không thể lưu khách hàng.");
    } finally {
      setSaving(false);
    }
  }

  async function savePointAdjustment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail) return;
    const changePoints = Number(pointForm.changePoints);
    if (!Number.isInteger(changePoints) || changePoints === 0) {
      setPointHistoryError("Nhập số điểm nguyên khác 0.");
      return;
    }

    setPointSaving(true);
    setPointHistoryError("");
    try {
      const adjustment = await adjustLoyaltyPoints(detail.id, {
        changePoints,
        reason: pointForm.reason.trim()
      });
      setDetail((current) => current
        ? { ...current, loyaltyPoints: adjustment.balanceAfter }
        : current);
      setPointHistory((current) => [adjustment, ...current].slice(0, 10));
      setPointForm({ changePoints: "", reason: "" });
      setPointFormOpen(false);
      setRefreshKey((current) => current + 1);
    } catch (saveError) {
      setPointHistoryError(saveError instanceof Error ? saveError.message : "Không thể điều chỉnh điểm.");
    } finally {
      setPointSaving(false);
    }
  }

  async function removeCustomer(customer: Customer) {
    if (!window.confirm(`Xóa khách hàng ${customer.fullName}? Khách hàng có đơn hoặc lịch sử điểm không thể xóa.`)) return;
    setError("");
    setLoading(true);
    try {
      await deleteCustomer(customer.id);
      setRefreshKey((current) => current + 1);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Không thể xóa khách hàng.");
      setLoading(false);
    }
  }

  function openAddressForm(address?: Address) {
    setEditingAddress(address ?? null);
    setAddressError("");
    setAddressForm(address
      ? {
          receiverName: address.receiverName,
          phone: address.phone,
          province: address.province,
          district: address.district,
          ward: address.ward,
          detailAddress: address.detailAddress,
          isDefault: address.isDefault
        }
      : { ...emptyAddressForm, receiverName: detail?.fullName ?? "", phone: detail?.phone ?? "" });
    setAddressModalOpen(true);
  }

  async function saveAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail) return;
    setAddressSaving(true);
    setAddressError("");
    try {
      if (editingAddress) {
        await updateAddress(detail.id, editingAddress.id, addressForm);
      } else {
        await createAddress(detail.id, addressForm);
      }
      setDetail(await getCustomerById(detail.id));
      setAddressModalOpen(false);
    } catch (saveError) {
      setAddressError(saveError instanceof Error ? saveError.message : "Không thể lưu địa chỉ.");
    } finally {
      setAddressSaving(false);
    }
  }

  async function chooseDefaultAddress(address: Address) {
    if (!detail) return;
    try {
      await setDefaultAddress(detail.id, address.id);
      setDetail(await getCustomerById(detail.id));
    } catch (updateError) {
      setAddressError(updateError instanceof Error ? updateError.message : "Không thể cập nhật địa chỉ mặc định.");
    }
  }

  async function removeAddress(address: Address) {
    if (!detail || !window.confirm(`Xóa địa chỉ của ${address.receiverName}?`)) return;
    try {
      await deleteAddress(detail.id, address.id);
      setDetail(await getCustomerById(detail.id));
    } catch (deleteError) {
      setAddressError(deleteError instanceof Error ? deleteError.message : "Không thể xóa địa chỉ.");
    }
  }

  const currentPage = customersPage?.page ?? page;
  const totalPages = customersPage?.totalPages ?? 1;
  const rows = (customersPage?.items ?? []).map((customer) => ({
    id: customer.id,
    search: `${customer.fullName} ${customer.phone} ${customer.email ?? ""} ${customer.segment ?? ""}`
  }));

  return (
    <>
      {useMock && (
        <div className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-xs text-amber-800">
          Đang xem dữ liệu minh họa. Bật NEXT_PUBLIC_USE_MOCK_API=false để quản lý khách hàng trên API.
        </div>
      )}
      {error && <div role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-xs text-red-700">{error}</div>}
      <ResourcePage
        eyebrow="KHÁCH HÀNG & MARKETING　›　QUẢN TRỊ KHÁCH HÀNG"
        title="Quản trị khách hàng"
        description="Hồ sơ, điểm tích lũy, địa chỉ và lịch sử đơn hàng lấy từ dữ liệu hệ thống."
        action={
          <button
            type="button"
            disabled={useMock}
            onClick={openCreate}
            className="rounded-lg bg-[#006948] px-4 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            + Thêm khách hàng
          </button>
        }
        headers={["Khách hàng", "Phân khúc", "Điểm AgriClub", "Địa chỉ", "Thao tác"]}
        rows={rows}
        columns={[
          (row) => {
            const customer = customerById.get(row.id);
            return customer ? (
              <button type="button" className="text-left" onClick={() => void openDetails(customer.id)}>
                <b className="text-[#006948]">{customer.fullName}</b>
                <small className="block text-[10px] text-[#66736a]">{customer.phone} · {customer.email || "Chưa có email"}</small>
              </button>
            ) : null;
          },
          (row) => customerById.get(row.id)?.segment || "Chưa gán",
          (row) => customerById.get(row.id)?.loyaltyPoints.toLocaleString("vi-VN") ?? "—",
          (row) => customerById.get(row.id)?.addresses.length ?? 0,
          (row) => {
            const customer = customerById.get(row.id);
            return customer ? (
              <div className="flex gap-2">
                <IconButton label="Xem hồ sơ khách hàng" onClick={() => void openDetails(customer.id)}>Chi tiết</IconButton>
                <IconButton
                  label="Sửa khách hàng"
                  disabled={useMock}
                  onClick={() => {
                    setEditing(customer);
                    setForm(toForm(customer));
                    setFormError("");
                    setFormModalOpen(true);
                  }}
                  >
                  Sửa
                </IconButton>
                <IconButton label="Xóa khách hàng" tone="danger" disabled={useMock} onClick={() => void removeCustomer(customer)}>Xóa</IconButton>
              </div>
            ) : null;
          }
        ]}
        emptyMessage={error ? "Không thể tải dữ liệu khách hàng." : "Không tìm thấy khách hàng."}
        loading={loading}
        searchPlaceholder="Tìm tên, số điện thoại hoặc email..."
        search={!useMock ? { value: search, onChange: changeSearch } : undefined}
        resultCount={customersPage?.totalCount}
        pagination={{
          page: currentPage,
          totalPages,
          onPageChange: changePage
        }}
      />
      {detail && (
        <AdminModal
          title={detail.fullName}
          description="Hồ sơ và hoạt động của khách hàng"
          onClose={() => setDetail(null)}
        >
          {detailError && <p role="alert" className="mb-3 text-xs text-red-700">{detailError}</p>}
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <p><b>Số điện thoại:</b> {detail.phone}</p>
            <p><b>Email:</b> {detail.email || "Chưa cập nhật"}</p>
            <p><b>Điểm AgriClub:</b> {detail.loyaltyPoints.toLocaleString("vi-VN")}</p>
            <p><b>Phân khúc:</b> {detail.segment || "Chưa gán"}</p>
            <p><b>Ngày sinh:</b> {detail.dateOfBirth?.slice(0, 10) || "Chưa cập nhật"}</p>
            <p className="sm:col-span-2"><b>Ghi chú:</b> {detail.notes || "Không có"}</p>
          </div>
          <section className="mt-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="font-semibold">Sổ điểm</h3>
              <button
                type="button"
                disabled={useMock}
                onClick={() => setPointFormOpen((open) => !open)}
                className="rounded border px-3 py-1 text-xs disabled:opacity-50"
              >
                {pointFormOpen ? "Đóng" : "Điều chỉnh điểm"}
              </button>
            </div>
            {pointFormOpen && (
              <form onSubmit={(event) => void savePointAdjustment(event)} className="mb-3 grid gap-2 rounded-lg border p-3 text-xs sm:grid-cols-[1fr_2fr_auto]">
                <label>Số điểm (+/-)
                  <input required type="number" step={1} min={-detail.loyaltyPoints} value={pointForm.changePoints} onChange={(event) => setPointForm((current) => ({ ...current, changePoints: event.target.value }))} className="mt-1 w-full rounded border p-2" />
                </label>
                <label>Lý do bắt buộc
                  <input required minLength={3} maxLength={500} value={pointForm.reason} onChange={(event) => setPointForm((current) => ({ ...current, reason: event.target.value }))} className="mt-1 w-full rounded border p-2" />
                </label>
                <button type="submit" disabled={pointSaving} className="self-end rounded bg-[#006948] px-3 py-2 font-semibold text-white disabled:opacity-50">{pointSaving ? "Đang lưu..." : "Lưu"}</button>
              </form>
            )}
            {pointHistoryError && <p role="alert" className="mb-2 text-xs text-red-700">{pointHistoryError}</p>}
            {pointHistory.length ? (
              <ul className="space-y-2 text-xs">
                {pointHistory.map((item) => (
                  <li key={item.id} className="flex flex-wrap justify-between gap-2 rounded-lg border p-3">
                    <span>{item.reason}</span>
                    <span className="font-semibold">{item.changePoints > 0 ? "+" : ""}{item.changePoints} · Còn {item.balanceAfter}</span>
                  </li>
                ))}
              </ul>
            ) : !pointHistoryError ? <p className="text-xs text-[#66736a]">Chưa có lịch sử điều chỉnh điểm.</p> : null}
          </section>
          <section className="mt-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="font-semibold">Sổ địa chỉ</h3>
              <button type="button" disabled={useMock} onClick={() => openAddressForm()} className="rounded border px-3 py-1 text-xs disabled:opacity-50">+ Thêm địa chỉ</button>
            </div>
            {detail.addresses.length ? (
              <ul className="space-y-2 text-xs">
                {detail.addresses.map((address) => (
                  <li key={address.id} className="rounded-lg border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                      <b>{address.receiverName}</b>
                      {address.isDefault && <StatusBadge>Mặc định</StatusBadge>}
                      </div>
                      <div className="flex gap-2">
                        {!address.isDefault && <IconButton label="Đặt làm địa chỉ mặc định" disabled={useMock} onClick={() => void chooseDefaultAddress(address)}>Mặc định</IconButton>}
                        <IconButton label="Sửa địa chỉ" disabled={useMock} onClick={() => openAddressForm(address)}>Sửa</IconButton>
                        <IconButton label="Xóa địa chỉ" tone="danger" disabled={useMock} onClick={() => void removeAddress(address)}>Xóa</IconButton>
                      </div>
                    </div>
                    <p className="mt-1 text-[#66736a]">{address.phone} · {address.detailAddress}, {address.ward}, {address.district}, {address.province}</p>
                  </li>
                ))}
              </ul>
            ) : <p className="text-xs text-[#66736a]">Chưa có địa chỉ.</p>}
          </section>
          {addressError && <p role="alert" className="mt-3 text-xs text-red-700">{addressError}</p>}
          <section className="mt-5">
            <h3 className="mb-2 font-semibold">Đơn hàng gần đây</h3>
            {ordersError ? (
              <p role="alert" className="text-xs text-amber-700">{ordersError}</p>
            ) : orders.length ? (
              <>
                <div className="space-y-2 text-xs">
                  {orders.map((order) => (
                    <div key={order.id} className="flex justify-between gap-4 rounded-lg border p-3">
                      <span>{order.code} · {order.status}</span>
                      <b>{formatCurrency(order.totalAmount)}</b>
                    </div>
                  ))}
                </div>
                {orderCount !== null && orderCount > orders.length && (
                  <p className="mt-2 text-[10px] text-[#66736a]">Đang hiển thị {orders.length} trên {orderCount} đơn.</p>
                )}
              </>
            ) : <p className="text-xs text-[#66736a]">{orderCount === 0 ? "Khách hàng chưa có đơn hàng." : "Đang tải hoặc chưa có lịch sử đơn hàng."}</p>}
          </section>
          <p className="mt-4 text-[10px] text-[#66736a]">Phân khúc được gán thủ công. Mỗi thay đổi điểm cần có lý do và được lưu vào sổ điểm.</p>
        </AdminModal>
      )}
      {!useMock && detail && addressModalOpen && (
        <AdminModal
          title={editingAddress ? "Cập nhật địa chỉ" : "Thêm địa chỉ"}
          onClose={() => { setAddressModalOpen(false); setAddressError(""); }}
          footer={
            <>
              <button type="button" className="rounded-lg border px-4 py-2 text-xs" onClick={() => setAddressModalOpen(false)}>Hủy</button>
              <button form="customer-address-form" type="submit" disabled={addressSaving} className="rounded-lg bg-[#006948] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{addressSaving ? "Đang lưu..." : "Lưu địa chỉ"}</button>
            </>
          }
        >
          <form id="customer-address-form" onSubmit={(event) => void saveAddress(event)} className="grid gap-3 text-xs sm:grid-cols-2">
            <label>Người nhận<input required maxLength={200} value={addressForm.receiverName} onChange={(event) => setAddressForm((current) => ({ ...current, receiverName: event.target.value }))} className="mt-1 w-full rounded-lg border p-3" /></label>
            <label>Số điện thoại<input required pattern="0[0-9]{9,10}" value={addressForm.phone} onChange={(event) => setAddressForm((current) => ({ ...current, phone: event.target.value }))} className="mt-1 w-full rounded-lg border p-3" /></label>
            <label>Tỉnh / thành<input required maxLength={100} value={addressForm.province} onChange={(event) => setAddressForm((current) => ({ ...current, province: event.target.value }))} className="mt-1 w-full rounded-lg border p-3" /></label>
            <label>Quận / huyện<input required maxLength={100} value={addressForm.district} onChange={(event) => setAddressForm((current) => ({ ...current, district: event.target.value }))} className="mt-1 w-full rounded-lg border p-3" /></label>
            <label>Phường / xã<input required maxLength={100} value={addressForm.ward} onChange={(event) => setAddressForm((current) => ({ ...current, ward: event.target.value }))} className="mt-1 w-full rounded-lg border p-3" /></label>
            {!editingAddress && <label className="flex items-center gap-2 self-end rounded-lg border p-3"><input type="checkbox" checked={addressForm.isDefault} onChange={(event) => setAddressForm((current) => ({ ...current, isDefault: event.target.checked }))} />Đặt làm mặc định</label>}
            <label className="sm:col-span-2">Địa chỉ chi tiết<textarea required minLength={3} maxLength={500} value={addressForm.detailAddress} onChange={(event) => setAddressForm((current) => ({ ...current, detailAddress: event.target.value }))} className="mt-1 w-full rounded-lg border p-3" rows={2} /></label>
            {addressError && <p role="alert" className="text-red-700 sm:col-span-2">{addressError}</p>}
          </form>
        </AdminModal>
      )}
      {!useMock && formModalOpen && (
        <AdminModal
          title={editing ? "Cập nhật khách hàng" : "Thêm khách hàng"}
          description="Số điện thoại phải là duy nhất trong hệ thống."
          onClose={() => {
            setFormModalOpen(false);
            setEditing(null);
            setForm(emptyForm);
            setFormError("");
          }}
          footer={
            <>
              <button type="button" className="rounded-lg border px-4 py-2 text-xs" onClick={() => { setFormModalOpen(false); setEditing(null); setForm(emptyForm); setFormError(""); }}>Hủy</button>
              <button form="customer-form" type="submit" disabled={saving} className="rounded-lg bg-[#006948] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
                {saving ? "Đang lưu..." : "Lưu khách hàng"}
              </button>
            </>
          }
        >
          <form id="customer-form" onSubmit={(event) => void saveCustomer(event)} className="grid gap-3 text-xs sm:grid-cols-2">
            <label className="sm:col-span-2">Họ và tên
              <input required maxLength={200} value={form.fullName} onChange={(event) => setForm((current) => ({ ...current, fullName: event.target.value }))} className="mt-1 w-full rounded-lg border p-3" />
            </label>
            <label>Số điện thoại
              <input required pattern="0[0-9]{9,10}" title="Nhập số điện thoại gồm 10 hoặc 11 chữ số, bắt đầu bằng 0." value={form.phone} onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))} className="mt-1 w-full rounded-lg border p-3" />
            </label>
            <label>Email
              <input type="email" maxLength={256} value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} className="mt-1 w-full rounded-lg border p-3" />
            </label>
            <label>Giới tính
              <select value={form.gender} onChange={(event) => setForm((current) => ({ ...current, gender: event.target.value }))} className="mt-1 w-full rounded-lg border p-3">
                <option value="">Chưa cập nhật</option><option value="Female">Nữ</option><option value="Male">Nam</option><option value="Other">Khác</option>
              </select>
            </label>
            <label>Ngày sinh
              <input type="date" value={form.dateOfBirth} onChange={(event) => setForm((current) => ({ ...current, dateOfBirth: event.target.value }))} className="mt-1 w-full rounded-lg border p-3" />
            </label>
            <label className="sm:col-span-2">Phân khúc thủ công
              <input maxLength={100} placeholder="Ví dụ: VIP, Khách sỉ" value={form.segment} onChange={(event) => setForm((current) => ({ ...current, segment: event.target.value }))} className="mt-1 w-full rounded-lg border p-3" />
            </label>
            <label className="sm:col-span-2">Ghi chú
              <textarea maxLength={1000} value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} className="mt-1 w-full rounded-lg border p-3" rows={3} />
            </label>
            {formError && <p role="alert" className="sm:col-span-2 text-red-700">{formError}</p>}
          </form>
        </AdminModal>
      )}
    </>
  );
}
