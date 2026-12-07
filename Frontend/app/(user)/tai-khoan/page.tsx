"use client";

import { isAxiosError } from "axios";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  createAccountAddress,
  deleteAccountAddress,
  getAccountAddresses,
  getAccountProfile,
  setAccountDefaultAddress,
  updateAccountAddress,
  updateAccountProfile
} from "../../../services/customers/customer.service";
import { getAccountOrders } from "../../../services/orders/order.service";
import { useAuth } from "../../../providers/auth-provider";
import { useRealtimeEvents } from "../../../providers/realtime-provider";
import { formatCurrency } from "../../../lib/formatters";
import type {
  AccountOrderListResponse,
  Address,
  AddressRequest,
  Customer,
  ProblemDetails,
  UpdateAccountProfileRequest
} from "../../../types/api";

type AccountSection = "profile" | "addresses" | "orders";

interface ProfileForm {
  fullName: string;
  phone: string;
  gender: string;
  dateOfBirth: string;
  notes: string;
}

interface AddressForm {
  receiverName: string;
  phone: string;
  province: string;
  district: string;
  ward: string;
  detailAddress: string;
  isDefault: boolean;
}

const emptyAddressForm: AddressForm = {
  receiverName: "",
  phone: "",
  province: "",
  district: "",
  ward: "",
  detailAddress: "",
  isDefault: false
};

const inputClassName =
  "mt-1 block w-full rounded-lg border border-[var(--line)] bg-white p-3 text-sm font-normal outline-[var(--green)]";

const navigationItems: Array<{ id: AccountSection; label: string; icon: string; hash: string }> = [
  { id: "profile", label: "Thông tin cá nhân", icon: "♙", hash: "thong-tin" },
  { id: "addresses", label: "Sổ địa chỉ", icon: "⌖", hash: "so-dia-chi" },
  { id: "orders", label: "Đơn hàng của tôi", icon: "▣", hash: "don-hang" }
];

const orderStatusFilters = [
  { value: "", label: "Tất cả" },
  { value: "Pending", label: "Chờ xác nhận" },
  { value: "Confirmed", label: "Đã xác nhận" },
  { value: "Processing", label: "Đang xử lý" },
  { value: "Shipping", label: "Đang giao" },
  { value: "Completed", label: "Hoàn thành" },
  { value: "Cancelled", label: "Đã hủy" }
];

function messageFromError(error: unknown) {
  if (isAxiosError<ProblemDetails>(error)) {
    return error.response?.data?.detail ??
      error.response?.data?.title ??
      error.message ??
      "Đã xảy ra lỗi khi kết nối máy chủ.";
  }
  return error instanceof Error ? error.message : "Đã xảy ra lỗi không xác định.";
}

function profileToForm(profile: Customer): ProfileForm {
  return {
    fullName: profile.fullName,
    phone: profile.phone,
    gender: profile.gender ?? "",
    dateOfBirth: profile.dateOfBirth?.slice(0, 10) ?? "",
    notes: profile.notes ?? ""
  };
}

function addressToForm(address: Address): AddressForm {
  return {
    receiverName: address.receiverName,
    phone: address.phone,
    province: address.province,
    district: address.district,
    ward: address.ward,
    detailAddress: address.detailAddress,
    isDefault: address.isDefault
  };
}

function sectionFromHash(hash: string): AccountSection | null {
  if (hash === "#don-hang") return "orders";
  if (hash === "#so-dia-chi") return "addresses";
  if (hash === "#thong-tin") return "profile";
  return null;
}

function orderStatusLabel(status: string) {
  const labels: Record<string, string> = {
    Pending: "Chờ xác nhận",
    Confirmed: "Đã xác nhận",
    Processing: "Đang xử lý",
    Shipping: "Đang vận chuyển",
    Shipped: "Đang vận chuyển",
    Delivered: "Đã giao",
    Completed: "Hoàn thành",
    Cancelled: "Đã hủy"
  };
  return labels[status] ?? status;
}

function orderStatusClass(status: string) {
  if (["Completed", "Delivered"].includes(status)) {
    return "bg-emerald-100 text-emerald-800";
  }
  if (status === "Cancelled") {
    return "bg-red-100 text-red-700";
  }
  if (["Shipping", "Shipped"].includes(status)) {
    return "bg-blue-100 text-blue-800";
  }
  return "bg-amber-100 text-amber-800";
}

export default function AccountPage() {
  const { session, loading: authLoading, logout, updateSession } = useAuth();
  const userId = session?.userId;
  const [section, setSection] = useState<AccountSection>("profile");
  const [profile, setProfile] = useState<Customer | null>(null);
  const [profileForm, setProfileForm] = useState<ProfileForm>({
    fullName: "",
    phone: "",
    gender: "",
    dateOfBirth: "",
    notes: ""
  });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileMessage, setProfileMessage] = useState("");
  const [profileReload, setProfileReload] = useState(0);
  const [profileLoadedUserId, setProfileLoadedUserId] = useState<string | null>(null);

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [addressesError, setAddressesError] = useState("");
  const [addressesLoadedUserId, setAddressesLoadedUserId] = useState<string | null>(null);
  const [addressForm, setAddressForm] = useState<AddressForm>(emptyAddressForm);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addressSaving, setAddressSaving] = useState(false);
  const [addressMessage, setAddressMessage] = useState("");

  const [orders, setOrders] = useState<AccountOrderListResponse | null>(null);
  const [ordersError, setOrdersError] = useState("");
  const [ordersLoadedKey, setOrdersLoadedKey] = useState<string | null>(null);
  const [orderPage, setOrderPage] = useState(1);
  const [deepLinkOrderId, setDeepLinkOrderId] = useState<string | null>(null);
  const [orderStatusFilter, setOrderStatusFilter] = useState("");
  const [orderSearchInput, setOrderSearchInput] = useState("");
  const [orderSearch, setOrderSearch] = useState("");

  const [logoutError, setLogoutError] = useState("");
  const profileLoading = Boolean(userId && profileLoadedUserId !== userId);
  const addressesLoading = Boolean(userId && addressesLoadedUserId !== userId);
  const ordersQueryKey = `${userId}:${orderPage}:${deepLinkOrderId ?? ""}:${orderStatusFilter}:${orderSearch}`;
  const ordersLoading = Boolean(userId && ordersLoadedKey !== ordersQueryKey);

  useRealtimeEvents("OrderStatusChanged", (event: { orderId: string; status: string }) => {
    setOrders((current) => current
      ? {
          ...current,
          items: current.items.map((order) => order.id === event.orderId
            ? { ...order, status: event.status }
            : order)
        }
      : current);
  });

  useEffect(() => {
    const syncSection = () => {
      const nextSection = sectionFromHash(window.location.hash);
      if (nextSection) setSection(nextSection);
      const requestedOrderId = new URLSearchParams(window.location.search).get("orderId");
      if (requestedOrderId) {
        setDeepLinkOrderId(requestedOrderId);
        setSection("orders");
      }
    };
    syncSection();
    window.addEventListener("hashchange", syncSection);
    return () => window.removeEventListener("hashchange", syncSection);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const nextSearch = orderSearchInput.trim();
      if (nextSearch !== orderSearch) {
        setOrderSearch(nextSearch);
        setOrderPage(1);
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [orderSearch, orderSearchInput]);

  useEffect(() => {
    if (authLoading || !userId) {
      return;
    }

    let active = true;
    void getAccountProfile()
      .then((result) => {
        if (!active) return;
        setProfile(result);
        setProfileForm(profileToForm(result));
        setProfileError("");
      })
      .catch((error: unknown) => {
        if (active) setProfileError(messageFromError(error));
      })
      .finally(() => {
        if (active) setProfileLoadedUserId(userId);
      });

    void getAccountAddresses()
      .then((result) => {
        if (!active) return;
        setAddresses(result);
        setAddressesError("");
      })
      .catch((error: unknown) => {
        if (active) setAddressesError(messageFromError(error));
      })
      .finally(() => {
        if (active) setAddressesLoadedUserId(userId);
      });

    return () => {
      active = false;
    };
  }, [authLoading, profileReload, userId]);

  useEffect(() => {
    if (authLoading || !userId) {
      return;
    }

    let active = true;
    void getAccountOrders({
      page: deepLinkOrderId ? 1 : orderPage,
      pageSize: 10,
      orderId: deepLinkOrderId ?? undefined,
      search: deepLinkOrderId ? undefined : orderSearch || undefined,
      status: deepLinkOrderId ? undefined : orderStatusFilter || undefined
    })
      .then((result) => {
        if (!active) return;
        setOrders(result);
        setOrdersError("");
      })
      .catch((error: unknown) => {
        if (active) setOrdersError(messageFromError(error));
      })
      .finally(() => {
        if (active) setOrdersLoadedKey(ordersQueryKey);
      });

    return () => {
      active = false;
    };
  }, [
    authLoading,
    deepLinkOrderId,
    orderPage,
    orderSearch,
    orderStatusFilter,
    ordersQueryKey,
    userId
  ]);

  function clearOrderDeepLink() {
    setDeepLinkOrderId(null);
    setOrderPage(1);
    window.history.replaceState(null, "", "/tai-khoan#don-hang");
  }

  function navigateTo(nextSection: AccountSection) {
    const item = navigationItems.find((navigationItem) => navigationItem.id === nextSection);
    if (!item) return;
    setSection(nextSection);
    window.history.replaceState(null, "", `#${item.hash}`);
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileSaving(true);
    setProfileError("");
    setProfileMessage("");
    const request: UpdateAccountProfileRequest = {
      fullName: profileForm.fullName.trim(),
      phone: profileForm.phone.trim(),
      gender: profileForm.gender || null,
      dateOfBirth: profileForm.dateOfBirth || null,
      notes: profileForm.notes.trim() || null
    };

    try {
      const result = await updateAccountProfile(request);
      setProfile(result);
      setProfileForm(profileToForm(result));
      updateSession({ fullName: result.fullName });
      setProfileMessage("Thông tin cá nhân đã được cập nhật.");
    } catch (error) {
      setProfileError(messageFromError(error));
    } finally {
      setProfileSaving(false);
    }
  }

  function beginAddressEdit(address: Address) {
    setEditingAddressId(address.id);
    setAddressForm(addressToForm(address));
    setAddressMessage("");
    setAddressesError("");
  }

  function cancelAddressEdit() {
    setEditingAddressId(null);
    setAddressForm(emptyAddressForm);
    setAddressMessage("");
  }

  async function saveAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAddressSaving(true);
    setAddressesError("");
    setAddressMessage("");
    const request: AddressRequest = {
      ...addressForm,
      receiverName: addressForm.receiverName.trim(),
      phone: addressForm.phone.trim(),
      province: addressForm.province.trim(),
      district: addressForm.district.trim(),
      ward: addressForm.ward.trim(),
      detailAddress: addressForm.detailAddress.trim()
    };

    try {
      if (editingAddressId) {
        await updateAccountAddress(editingAddressId, request);
      } else {
        await createAccountAddress(request);
      }
      setAddresses(await getAccountAddresses());
      setAddressMessage(editingAddressId ? "Địa chỉ đã được cập nhật." : "Đã thêm địa chỉ mới.");
      setEditingAddressId(null);
      setAddressForm(emptyAddressForm);
    } catch (error) {
      setAddressesError(messageFromError(error));
    } finally {
      setAddressSaving(false);
    }
  }

  async function makeDefaultAddress(addressId: string) {
    setAddressesError("");
    setAddressMessage("");
    try {
      await setAccountDefaultAddress(addressId);
      setAddresses(await getAccountAddresses());
    } catch (error) {
      setAddressesError(messageFromError(error));
    }
  }

  async function removeAddress(address: Address) {
    if (!window.confirm(`Xóa địa chỉ của ${address.receiverName}?`)) return;
    setAddressesError("");
    setAddressMessage("");
    try {
      await deleteAccountAddress(address.id);
      setAddresses((current) => current.filter((item) => item.id !== address.id));
      if (editingAddressId === address.id) cancelAddressEdit();
    } catch (error) {
      setAddressesError(messageFromError(error));
    }
  }

  async function handleLogout() {
    setLogoutError("");
    try {
      await logout();
      window.location.replace("/");
    } catch (error) {
      setLogoutError(messageFromError(error));
    }
  }

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
      <p className="mb-5 text-xs text-[var(--muted)]">
        <Link href="/" className="hover:text-[var(--green)]">Trang chủ</Link>
        <span className="mx-2">›</span>
        <b className="text-[var(--deep)]">Tài khoản của tôi</b>
      </p>

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[var(--deep)]">Tài khoản của tôi</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Quản lý thông tin, địa chỉ nhận hàng và lịch sử mua sắm.
        </p>
      </div>

      {authLoading ? (
        <div className="rounded-xl border border-[var(--line)] bg-white p-8 text-sm text-[var(--muted)]">
          Đang kiểm tra phiên đăng nhập...
        </div>
      ) : !session ? (
        <div className="rounded-xl border border-[var(--line)] bg-white p-8 text-center">
          <h2 className="font-bold text-[var(--deep)]">Vui lòng đăng nhập</h2>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Đăng nhập để xem và quản lý thông tin tài khoản của bạn.
          </p>
          <Link
            href="/dang-nhap"
            className="mt-5 inline-flex rounded-lg bg-[var(--green)] px-5 py-3 text-sm font-bold text-white"
          >
            Đăng nhập tài khoản
          </Link>
        </div>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="overflow-hidden rounded-xl border border-[var(--line)] bg-white">
            <div className="border-b border-[var(--line)] p-5">
              <div className="flex items-center gap-3">
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#f8caa4] font-bold text-[#7b3d24]">
                  {session.fullName.split(/\s+/).filter(Boolean).slice(-2).map((part) => part[0]).join("").toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-bold text-[var(--deep)]">{session.fullName}</h2>
                  <p className="truncate text-xs text-[var(--muted)]">{session.email}</p>
                </div>
              </div>
            </div>

            <nav aria-label="Điều hướng tài khoản" className="space-y-1 p-3">
              {navigationItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-current={section === item.id ? "page" : undefined}
                  onClick={() => navigateTo(item.id)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm ${
                    section === item.id
                      ? "bg-[var(--mint)] font-bold text-[var(--deep)]"
                      : "text-[var(--muted)] hover:bg-[#f5f8f3] hover:text-[var(--deep)]"
                  }`}
                >
                  <span aria-hidden="true">{item.icon}</span>
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm text-red-600 hover:bg-red-50"
              >
                <span aria-hidden="true">⇥</span>
                Đăng xuất
              </button>
            </nav>
          </aside>

          <section className="min-w-0 rounded-xl border border-[var(--line)] bg-white p-5 sm:p-7">
            {logoutError && (
              <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                Không thể hoàn tất yêu cầu đăng xuất: {logoutError}
              </p>
            )}

            {section === "profile" && (
              <div>
                <div className="mb-6">
                  <h2 className="text-lg font-bold text-[var(--deep)]">Thông tin cá nhân</h2>
                  <p className="mt-1 text-sm text-[var(--muted)]">
                    Cập nhật thông tin liên hệ và hồ sơ của bạn.
                  </p>
                </div>
                {profileLoading ? (
                  <p className="text-sm text-[var(--muted)]">Đang tải hồ sơ...</p>
                ) : profileError ? (
                  <div role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
                    <p>{profileError}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileError("");
                        setProfileLoadedUserId(null);
                        setProfileReload((value) => value + 1);
                      }}
                      className="mt-3 font-bold underline"
                    >
                      Thử tải lại
                    </button>
                  </div>
                ) : profile ? (
                  <form onSubmit={saveProfile}>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="text-sm font-semibold text-[var(--deep)]">
                        Họ và tên
                        <input
                          required
                          maxLength={200}
                          value={profileForm.fullName}
                          onChange={(event) => setProfileForm({ ...profileForm, fullName: event.target.value })}
                          className={inputClassName}
                        />
                      </label>
                      <label className="text-sm font-semibold text-[var(--deep)]">
                        Số điện thoại
                        <input
                          required
                          type="tel"
                          pattern="0\d{9,10}"
                          maxLength={30}
                          value={profileForm.phone}
                          onChange={(event) => setProfileForm({ ...profileForm, phone: event.target.value })}
                          className={inputClassName}
                        />
                      </label>
                      <label className="text-sm font-semibold text-[var(--deep)]">
                        Email đăng nhập
                        <input
                          type="email"
                          readOnly
                          value={profile.email ?? session.email}
                          className={`${inputClassName} bg-[#f5f7f4] text-[var(--muted)]`}
                        />
                        <small className="mt-1 block font-normal text-[var(--muted)]">
                          Email hiện chưa thể thay đổi tại trang tài khoản.
                        </small>
                      </label>
                      <label className="text-sm font-semibold text-[var(--deep)]">
                        Ngày sinh
                        <input
                          type="date"
                          value={profileForm.dateOfBirth}
                          onChange={(event) => setProfileForm({ ...profileForm, dateOfBirth: event.target.value })}
                          className={inputClassName}
                        />
                      </label>
                      <label className="text-sm font-semibold text-[var(--deep)]">
                        Giới tính
                        <select
                          value={profileForm.gender}
                          onChange={(event) => setProfileForm({ ...profileForm, gender: event.target.value })}
                          className={inputClassName}
                        >
                          <option value="">Chưa cập nhật</option>
                          <option value="Nam">Nam</option>
                          <option value="Nữ">Nữ</option>
                          <option value="Khác">Khác</option>
                        </select>
                      </label>
                    </div>

                    <label className="mt-4 block text-sm font-semibold text-[var(--deep)]">
                      Ghi chú sức khỏe, khẩu vị hoặc dị ứng
                      <textarea
                        maxLength={1000}
                        value={profileForm.notes}
                        onChange={(event) => setProfileForm({ ...profileForm, notes: event.target.value })}
                        className={`${inputClassName} min-h-24`}
                      />
                    </label>

                    {profileError && (
                      <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                        {profileError}
                      </p>
                    )}
                    {profileMessage && (
                      <p role="status" className="mt-4 rounded-lg bg-[#eff7eb] p-3 text-sm text-[var(--green)]">
                        {profileMessage}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={profileSaving}
                      className="mt-5 rounded-lg bg-[var(--green)] px-5 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {profileSaving ? "Đang lưu..." : "Lưu thay đổi"}
                    </button>
                  </form>
                ) : (
                  <p className="rounded-lg bg-[#f5f8f3] p-4 text-sm text-[var(--muted)]">
                    Tài khoản chưa được liên kết với hồ sơ khách hàng. Vui lòng liên hệ cửa hàng để được hỗ trợ.
                  </p>
                )}
              </div>
            )}

            {section === "addresses" && (
              <div>
                <div className="mb-6">
                  <h2 className="text-lg font-bold text-[var(--deep)]">Sổ địa chỉ nhận hàng</h2>
                  <p className="mt-1 text-sm text-[var(--muted)]">
                    Thêm và quản lý địa chỉ giao hàng cho các đơn mua của bạn.
                  </p>
                </div>

                {addressesError && (
                  <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                    {addressesError}
                  </p>
                )}
                {addressMessage && (
                  <p role="status" className="mb-4 rounded-lg bg-[#eff7eb] p-3 text-sm text-[var(--green)]">
                    {addressMessage}
                  </p>
                )}

                {addressesLoading ? (
                  <p className="text-sm text-[var(--muted)]">Đang tải địa chỉ...</p>
                ) : (
                  <>
                    {addresses.length === 0 && !addressesError ? (
                      <p className="mb-5 rounded-lg bg-[#f5f8f3] p-4 text-sm text-[var(--muted)]">
                        Bạn chưa lưu địa chỉ nhận hàng nào.
                      </p>
                    ) : (
                      <div className="mb-6 grid gap-3 md:grid-cols-2">
                        {addresses.map((address) => (
                          <article key={address.id} className="rounded-lg border border-[var(--line)] p-4">
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <h3 className="font-bold text-[var(--deep)]">{address.receiverName}</h3>
                                <p className="mt-1 text-xs text-[var(--muted)]">{address.phone}</p>
                              </div>
                              {address.isDefault && (
                                <span className="shrink-0 rounded-full bg-[var(--mint)] px-2 py-1 text-[10px] font-bold text-[var(--deep)]">
                                  Mặc định
                                </span>
                              )}
                            </div>
                            <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
                              {address.detailAddress}, {address.ward}, {address.district}, {address.province}
                            </p>
                            <div className="mt-4 flex flex-wrap gap-3 text-xs font-semibold text-[var(--green)]">
                              <button type="button" onClick={() => beginAddressEdit(address)}>Chỉnh sửa</button>
                              {!address.isDefault && (
                                <button type="button" onClick={() => void makeDefaultAddress(address.id)}>
                                  Đặt làm mặc định
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void removeAddress(address)}
                                className="text-red-600"
                              >
                                Xóa
                              </button>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}

                    <form onSubmit={saveAddress} className="rounded-lg bg-[#f7f9f5] p-4 sm:p-5">
                      <h3 className="mb-4 font-bold text-[var(--deep)]">
                        {editingAddressId ? "Chỉnh sửa địa chỉ" : "Thêm địa chỉ mới"}
                      </h3>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {([
                          ["receiverName", "Tên người nhận", "text"],
                          ["phone", "Số điện thoại", "tel"],
                          ["province", "Tỉnh / thành phố", "text"],
                          ["district", "Quận / huyện", "text"],
                          ["ward", "Phường / xã", "text"]
                        ] as const).map(([field, label, type]) => (
                          <label key={field} className="text-xs font-semibold text-[var(--deep)]">
                            {label}
                            <input
                              required
                              type={type}
                              maxLength={field === "phone" ? 30 : 200}
                              value={addressForm[field]}
                              onChange={(event) => setAddressForm({ ...addressForm, [field]: event.target.value })}
                              className={inputClassName}
                            />
                          </label>
                        ))}
                        <label className="text-xs font-semibold text-[var(--deep)] sm:col-span-2">
                          Địa chỉ chi tiết
                          <input
                            required
                            maxLength={500}
                            minLength={3}
                            value={addressForm.detailAddress}
                            onChange={(event) => setAddressForm({ ...addressForm, detailAddress: event.target.value })}
                            className={inputClassName}
                          />
                        </label>
                      </div>
                      {!editingAddressId && (
                        <label className="mt-4 flex items-center gap-2 text-xs text-[var(--deep)]">
                          <input
                            type="checkbox"
                            checked={addressForm.isDefault}
                            onChange={(event) => setAddressForm({ ...addressForm, isDefault: event.target.checked })}
                          />
                          Đặt làm địa chỉ mặc định
                        </label>
                      )}
                      <div className="mt-4 flex flex-wrap gap-2">
                        <button
                          type="submit"
                          disabled={addressSaving}
                          className="rounded-lg bg-[var(--green)] px-4 py-2.5 text-xs font-bold text-white disabled:opacity-60"
                        >
                          {addressSaving ? "Đang lưu..." : editingAddressId ? "Lưu địa chỉ" : "Thêm địa chỉ"}
                        </button>
                        {editingAddressId && (
                          <button
                            type="button"
                            onClick={cancelAddressEdit}
                            className="rounded-lg border border-[var(--line)] px-4 py-2.5 text-xs font-bold text-[var(--muted)]"
                          >
                            Hủy
                          </button>
                        )}
                      </div>
                    </form>
                  </>
                )}
              </div>
            )}

            {section === "orders" && (
              <div id="don-hang">
                <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-[var(--deep)]">Lịch sử đơn hàng</h2>
                    <p className="mt-1 text-sm text-[var(--muted)]">
                      Theo dõi trạng thái và xem chi tiết các đơn bạn đã đặt.
                    </p>
                  </div>
                  {deepLinkOrderId && (
                    <button
                      type="button"
                      onClick={clearOrderDeepLink}
                      className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold text-[var(--green)]"
                    >
                      Xem tất cả đơn hàng
                    </button>
                  )}
                </div>
                <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                  <label className="relative">
                    <span className="sr-only">Tìm theo mã đơn hoặc sản phẩm</span>
                    <input
                      type="search"
                      value={orderSearchInput}
                      onChange={(event) => {
                        setOrderSearchInput(event.target.value);
                        setDeepLinkOrderId(null);
                      }}
                      placeholder="Tìm mã đơn hoặc tên sản phẩm..."
                      className="w-full rounded-xl border border-[var(--line)] bg-white px-4 py-3 text-sm outline-none focus:border-[var(--green)]"
                    />
                  </label>
                  <select
                    aria-label="Lọc trạng thái đơn hàng"
                    value={orderStatusFilter}
                    onChange={(event) => {
                      setOrderStatusFilter(event.target.value);
                      setOrderPage(1);
                      setDeepLinkOrderId(null);
                    }}
                    className="rounded-xl border border-[var(--line)] bg-white px-3 py-3 text-sm outline-none focus:border-[var(--green)]"
                  >
                    {orderStatusFilters.map((filter) => (
                      <option key={filter.value || "all"} value={filter.value}>{filter.label}</option>
                    ))}
                  </select>
                </div>
                {ordersError && (
                  <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                    {ordersError}
                  </p>
                )}
                {ordersLoading ? (
                  <p className="text-sm text-[var(--muted)]">Đang tải đơn hàng...</p>
                ) : orders && orders.items.length > 0 ? (
                  <div className="space-y-3">
                    {orders.items.map((order) => (
                      <article key={order.id} className="overflow-hidden rounded-xl border border-[var(--line)] bg-white">
                        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#f7faf5] px-4 py-3 sm:px-5">
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                            <h3 className="font-extrabold text-[var(--deep)]">{order.code}</h3>
                            <p className="text-xs text-[var(--muted)]">
                              {new Date(order.orderDate).toLocaleString("vi-VN")}
                            </p>
                          </div>
                          <span className={`rounded-full px-3 py-1 text-xs font-bold ${orderStatusClass(order.status)}`}>
                            {orderStatusLabel(order.status)}
                          </span>
                        </div>
                        <div className="px-4 sm:px-5">
                          {order.details.length > 0 && (
                            <ul className="space-y-2 py-4 text-xs text-[var(--muted)]">
                              {order.details.slice(0, 3).map((detail) => (
                                <li key={detail.id} className="flex justify-between gap-3">
                                  <span className="min-w-0">
                                    <span className="font-semibold text-[var(--ink)]">{detail.productName}</span>
                                    <span className="ml-1">× {detail.quantity}</span>
                                  </span>
                                  <span className="shrink-0">{formatCurrency(detail.totalPrice)}</span>
                                </li>
                              ))}
                              {order.details.length > 3 && (
                                <li className="text-[11px] text-[var(--muted)]">
                                  Còn {order.details.length - 3} sản phẩm khác
                                </li>
                              )}
                            </ul>
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] py-3">
                            <div>
                              <p className="text-[11px] text-[var(--muted)]">
                                {order.paymentMethod === "CashOnDelivery" ? "Thanh toán khi nhận hàng (COD)" : order.paymentMethod ?? "Chưa có thông tin thanh toán"}
                                {order.paymentStatus && ` · ${order.paymentStatus === "Pending" ? "Chưa thanh toán" : order.paymentStatus === "Paid" ? "Đã thanh toán" : order.paymentStatus}`}
                              </p>
                              <p className="mt-1 text-xs text-[var(--muted)]">Tổng thanh toán</p>
                              <strong className="text-base text-[var(--green)]">{formatCurrency(order.totalAmount)}</strong>
                            </div>
                            <Link
                              href={`/tai-khoan/don-hang/${encodeURIComponent(order.id)}`}
                              className="inline-flex items-center rounded-lg bg-[var(--green)] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[var(--deep)]"
                            >
                              Xem chi tiết <span className="ml-2" aria-hidden="true">→</span>
                            </Link>
                          </div>
                        </div>
                      </article>
                    ))}
                    <div className="flex items-center justify-between pt-2 text-xs text-[var(--muted)]">
                      <span>
                        Trang {orders.page} / {Math.max(orders.totalPages, 1)} · {orders.totalCount} đơn hàng
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={orderPage <= 1}
                          onClick={() => setOrderPage((page) => page - 1)}
                          className="rounded border border-[var(--line)] px-3 py-2 disabled:opacity-40"
                        >
                          Trước
                        </button>
                        <button
                          type="button"
                          disabled={orderPage >= orders.totalPages}
                          onClick={() => setOrderPage((page) => page + 1)}
                          className="rounded border border-[var(--line)] px-3 py-2 disabled:opacity-40"
                        >
                          Tiếp
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="rounded-lg bg-[#f5f8f3] p-4 text-sm text-[var(--muted)]">
                    {orderSearch || orderStatusFilter
                      ? "Không tìm thấy đơn hàng phù hợp với bộ lọc."
                      : "Bạn chưa có đơn hàng nào."}
                  </p>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
