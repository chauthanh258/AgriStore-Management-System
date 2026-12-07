"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { getApiErrorMessage } from "../../../../../lib/axios/errors";
import { formatCurrency } from "../../../../../lib/formatters";
import { useAuth } from "../../../../../providers/auth-provider";
import { getAccountOrderDetails } from "../../../../../services/orders/order.service";
import type { CustomerOrderDetailResponse } from "../../../../../types/api";

const orderStatusLabels: Record<string, string> = {
  Pending: "Chờ xác nhận",
  Confirmed: "Đã xác nhận",
  Processing: "Đang xử lý",
  Shipping: "Đang vận chuyển",
  Shipped: "Đang vận chuyển",
  Delivered: "Đã giao",
  Completed: "Hoàn thành",
  Cancelled: "Đã hủy"
};

const deliveryStatusLabels: Record<string, string> = {
  Preparing: "Đang chuẩn bị",
  Shipped: "Đang giao",
  Delivered: "Đã giao",
  Failed: "Giao hàng chưa thành công"
};

const paymentStatusLabels: Record<string, string> = {
  Pending: "Chờ thanh toán khi nhận hàng",
  Paid: "Đã thanh toán",
  Failed: "Thanh toán thất bại",
  Refunded: "Đã hoàn tiền"
};

const orderProgressSteps = [
  { key: "Pending", label: "Chờ xác nhận" },
  { key: "Confirmed", label: "Đã xác nhận" },
  { key: "Processing", label: "Đang xử lý" },
  { key: "Shipping", label: "Đang vận chuyển" },
  { key: "Delivered", label: "Đã giao" },
  { key: "Completed", label: "Hoàn thành" },
] as const;

function getProgressIndex(status: string): number {
  // Mapping Shipping và Shipped về cùng bước
  const normalized = status === "Shipped" ? "Shipping" : status;
  const index = orderProgressSteps.findIndex((s) => s.key === normalized);
  return index >= 0 ? index : -1;
}

function OrderProgress({ status }: { status: string }) {
  const currentIndex = getProgressIndex(status);
  const isCancelled = status === "Cancelled";

  if (isCancelled) {
    return (
      <section className="rounded-2xl border border-red-200 bg-red-50 p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-600">
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
          <div>
            <p className="font-bold text-red-700">Đơn hàng đã bị hủy</p>
            <p className="mt-0.5 text-sm text-red-600/80">
              Đơn hàng này đã được hủy và không còn theo dõi tiến trình.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 shadow-sm sm:p-6">
      <h2 className="mb-5 font-extrabold text-[var(--ink)]">Tiến trình đơn hàng</h2>

      {/* Desktop */}
      <div className="hidden sm:block">
        <div className="relative flex justify-between">
          {/* Line nền */}
          <div className="absolute left-0 top-5 h-0.5 w-full -translate-y-1/2 bg-[var(--line)]" />
          {/* Line đã hoàn thành */}
          <div
            className="absolute left-0 top-5 h-0.5 -translate-y-1/2 bg-[var(--green)] transition-all duration-500"
            style={{
              width: currentIndex <= 0 ? "0%" : `${(currentIndex / (orderProgressSteps.length - 1)) * 100}%`,
            }}
          />

          {orderProgressSteps.map((step, index) => {
            const isCompleted = index < currentIndex;
            const isCurrent = index === currentIndex;
            const isUpcoming = index > currentIndex;

            return (
              <div key={step.key} className="relative z-10 flex flex-col items-center">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-full border-2 text-sm font-bold transition-all ${
                    isCompleted
                      ? "border-[var(--green)] bg-[var(--green)] text-white"
                      : isCurrent
                        ? "border-[var(--green)] bg-white text-[var(--green)] ring-4 ring-[var(--mint)]"
                        : "border-[var(--line)] bg-white text-[var(--muted)]"
                  }`}
                >
                  {isCompleted ? (
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  ) : (
                    index + 1
                  )}
                </div>
                <p
                  className={`mt-2 max-w-[90px] text-center text-xs font-semibold leading-tight ${
                    isCurrent
                      ? "text-[var(--green)]"
                      : isCompleted
                        ? "text-[var(--ink)]"
                        : "text-[var(--muted)]"
                  }`}
                >
                  {step.label}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mobile - vertical */}
      <div className="space-y-0 sm:hidden">
        {orderProgressSteps.map((step, index) => {
          const isCompleted = index < currentIndex;
          const isCurrent = index === currentIndex;
          const isLast = index === orderProgressSteps.length - 1;

          return (
            <div key={step.key} className="flex gap-3">
              <div className="flex flex-col items-center">
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold ${
                    isCompleted
                      ? "border-[var(--green)] bg-[var(--green)] text-white"
                      : isCurrent
                        ? "border-[var(--green)] bg-white text-[var(--green)] ring-2 ring-[var(--mint)]"
                        : "border-[var(--line)] bg-white text-[var(--muted)]"
                  }`}
                >
                  {isCompleted ? (
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  ) : (
                    index + 1
                  )}
                </div>
                {!isLast && (
                  <div
                    className={`w-0.5 flex-1 ${
                      isCompleted ? "bg-[var(--green)]" : "bg-[var(--line)]"
                    }`}
                  />
                )}
              </div>
              <div className={`pb-6 ${isLast ? "pb-0" : ""}`}>
                <p
                  className={`text-sm font-semibold ${
                    isCurrent
                      ? "text-[var(--green)]"
                      : isCompleted
                        ? "text-[var(--ink)]"
                        : "text-[var(--muted)]"
                  }`}
                >
                  {step.label}
                </p>
                {isCurrent && (
                  <p className="mt-0.5 text-xs text-[var(--muted)]">Đang ở bước này</p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default function AccountOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { session, loading: authLoading } = useAuth();
  const [orderState, setOrderState] = useState<{
    id: string;
    detail: CustomerOrderDetailResponse | null;
    error: string;
  }>({ id: "", detail: null, error: "" });

  useEffect(() => {
    if (authLoading) return;
    if (!session) return;

    let active = true;
    void getAccountOrderDetails(id)
      .then((result) => {
        if (active) setOrderState({ id, detail: result, error: "" });
      })
      .catch((cause: unknown) => {
        if (active) {
          setOrderState({ id, detail: null, error: getApiErrorMessage(cause) });
        }
      });

    return () => {
      active = false;
    };
  }, [authLoading, id, session]);

  const loading = orderState.id !== id;
  const detail = orderState.id === id ? orderState.detail : null;
  const error = orderState.id === id ? orderState.error : "";

  if (authLoading || (session && loading)) {
    return (
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6">
        <p role="status" className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-6 text-sm text-[var(--muted)]">
          Đang tải chi tiết đơn hàng...
        </p>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-16 sm:px-6">
        <section className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-8 text-center">
          <h1 className="text-xl font-extrabold text-[var(--deep)]">Vui lòng đăng nhập</h1>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Đăng nhập để xem thông tin đơn hàng của bạn.
          </p>
          <Link href="/dang-nhap" className="mt-5 inline-flex rounded-xl bg-[var(--green)] px-5 py-3 text-sm font-bold text-white">
            Đăng nhập
          </Link>
        </section>
      </main>
    );
  }

  if (error || !detail) {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        <section className="rounded-2xl border border-red-200 bg-[var(--card)] p-6">
          <h1 className="font-bold text-[var(--deep)]">Không thể tải đơn hàng</h1>
          <p role="alert" className="mt-2 text-sm text-red-700">
            {error || "Không tìm thấy đơn hàng hoặc bạn không có quyền xem đơn này."}
          </p>
          <Link href="/tai-khoan#don-hang" className="mt-4 inline-block text-sm font-bold text-[var(--green)] hover:underline">
            ← Quay lại danh sách đơn hàng
          </Link>
        </section>
      </main>
    );
  }

  const { order, shippingAddress, shippingMethodName, payment, delivery } = detail;
  const statusLabel = orderStatusLabels[order.status] ?? order.status;

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:py-10">
      <nav aria-label="Điều hướng" className="mb-5 text-xs text-[var(--muted)]">
        <Link href="/" className="hover:text-[var(--green)]">Trang chủ</Link>
        <span className="mx-2">/</span>
        <Link href="/tai-khoan#don-hang" className="hover:text-[var(--green)]">Đơn hàng của tôi</Link>
        <span className="mx-2">/</span>
        <span className="font-semibold text-[var(--green)]">{order.code}</span>
      </nav>

      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--green)]">
            Chi tiết đơn hàng
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[var(--deep)]">
            Đơn {order.code}
          </h1>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Đặt lúc {new Date(order.orderDate).toLocaleString("vi-VN")}
          </p>
        </div>
        <span className="rounded-full bg-[var(--mint)] px-3 py-1.5 text-xs font-bold text-[var(--deep)]">
          {statusLabel}
        </span>
      </header>

      <div className="mb-6">
        <OrderProgress status={order.status} />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(310px,.8fr)]">
        <div className="space-y-5">
          <section className="overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--card)] shadow-sm">
            <header className="border-b border-[var(--line)] px-5 py-4 sm:px-6">
              <h2 className="font-extrabold text-[var(--ink)]">Sản phẩm</h2>
            </header>
            <div className="divide-y divide-[var(--line)] px-5 sm:px-6">
              {order.details.map((item) => (
                <article key={item.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
                  <div className="min-w-0 flex-1">
                    <h3 className="font-bold text-[var(--ink)]">{item.productName}</h3>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      Mã {item.productCode} · {formatCurrency(item.unitPrice)} × {item.quantity}
                    </p>
                    {item.discount > 0 && (
                      <p className="mt-1 text-xs text-[var(--green)]">
                        Giảm trên sản phẩm: −{formatCurrency(item.discount)}
                      </p>
                    )}
                  </div>
                  <b className="shrink-0 text-sm text-[var(--ink)]">
                    {formatCurrency(item.totalPrice)}
                  </b>
                </article>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 shadow-sm sm:p-6">
            <h2 className="font-extrabold text-[var(--ink)]">Giao hàng</h2>
            {shippingAddress ? (
              <div className="mt-4 rounded-xl bg-[#f7faf5] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <b className="text-sm text-[var(--ink)]">{shippingAddress.receiverName}</b>
                  <span className="text-xs text-[var(--muted)]">{shippingAddress.phone}</span>
                </div>
                <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
                  {shippingAddress.detailAddress}, {shippingAddress.ward}, {shippingAddress.district}, {shippingAddress.province}
                </p>
                {shippingMethodName && (
                  <p className="mt-2 text-xs font-semibold text-[var(--green)]">
                    Phương thức: {shippingMethodName}
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-3 text-sm text-[var(--muted)]">
                Đơn hàng cũ chưa lưu ảnh chụp địa chỉ giao hàng.
              </p>
            )}

            {delivery ? (
              <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[var(--line)] p-3">
                  <dt className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">Trạng thái giao</dt>
                  <dd className="mt-1 text-sm font-semibold text-[var(--ink)]">
                    {deliveryStatusLabels[delivery.status] ?? delivery.status}
                  </dd>
                </div>
                <div className="rounded-xl border border-[var(--line)] p-3">
                  <dt className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">Mã vận đơn</dt>
                  <dd className="mt-1 text-sm font-semibold text-[var(--ink)]">{delivery.trackingCode || "Chưa cập nhật"}</dd>
                </div>
                {delivery.shipperName && (
                  <div className="rounded-xl border border-[var(--line)] p-3">
                    <dt className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">Đơn vị giao hàng</dt>
                    <dd className="mt-1 text-sm font-semibold text-[var(--ink)]">{delivery.shipperName}</dd>
                  </div>
                )}
                {delivery.shipperPhone && (
                  <div className="rounded-xl border border-[var(--line)] p-3">
                    <dt className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">Điện thoại giao hàng</dt>
                    <dd className="mt-1 text-sm font-semibold text-[var(--ink)]">{delivery.shipperPhone}</dd>
                  </div>
                )}
              </dl>
            ) : (
              <p className="mt-4 rounded-xl border border-dashed border-[var(--line)] p-4 text-xs leading-5 text-[var(--muted)]">
                Thông tin vận đơn sẽ hiển thị tại đây sau khi cửa hàng bàn giao đơn cho đơn vị giao hàng.
              </p>
            )}
          </section>
        </div>

        <aside className="h-fit rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 shadow-sm lg:sticky lg:top-6 sm:p-6">
          <h2 className="text-lg font-extrabold text-[var(--ink)]">Thanh toán</h2>
          <dl className="mt-5 space-y-3 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--muted)]">Tạm tính</dt>
              <dd className="font-semibold">{formatCurrency(order.subTotal)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--muted)]">Giảm giá</dt>
              <dd className="font-semibold text-[var(--green)]">
                {order.discountAmount > 0 ? `−${formatCurrency(order.discountAmount)}` : formatCurrency(0)}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--muted)]">Phí giao hàng</dt>
              <dd className="font-semibold">{formatCurrency(order.shippingFee)}</dd>
            </div>
            {order.couponId && (
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--muted)]">Voucher</dt>
                <dd className="font-semibold text-[var(--green)]">Đã áp dụng</dd>
              </div>
            )}
          </dl>
          <div className="my-5 border-t border-dashed border-[var(--line)]" />
          <div className="flex items-end justify-between gap-3">
            <span className="font-bold text-[var(--ink)]">Tổng cộng</span>
            <b className="text-2xl font-extrabold text-[var(--green)]">{formatCurrency(order.totalAmount)}</b>
          </div>
          <div className="mt-5 rounded-xl bg-[#f7faf5] p-4">
            <p className="text-xs text-[var(--muted)]">Phương thức thanh toán</p>
            <p className="mt-1 text-sm font-bold text-[var(--ink)]">
              {payment?.paymentMethod === "CashOnDelivery" ? "Thanh toán khi nhận hàng (COD)" : payment?.paymentMethod ?? "Chưa có thông tin"}
            </p>
            {payment && (
              <p className="mt-1 text-xs text-[var(--muted)]">
                {paymentStatusLabels[payment.status] ?? payment.status}
              </p>
            )}
          </div>
          {order.note && (
            <div className="mt-4">
              <p className="text-xs font-bold text-[var(--ink)]">Ghi chú</p>
              <p className="mt-1 text-sm leading-5 text-[var(--muted)]">{order.note}</p>
            </div>
          )}
          <Link
            href="/tai-khoan#don-hang"
            className="mt-5 inline-flex w-full justify-center rounded-xl border border-[var(--line)] px-4 py-3 text-sm font-bold text-[var(--green)] transition hover:bg-[#f4f8f2]"
          >
            ← Danh sách đơn hàng
          </Link>
        </aside>
      </div>
    </main>
  );
}
