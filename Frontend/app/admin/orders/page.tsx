"use client";

import axios from "axios";
import { useEffect, useMemo, useState } from "react";
import {
  AdminModal,
  DataTable,
  IconButton,
  PageHeader,
  StatusBadge
} from "../../../components/admin/admin-ui";
import { statusTone } from "../../../components/admin/resource-page";
import { customers, orders } from "../../../data/admin-mock";
import { getApiErrorMessage } from "../../../lib/axios/errors";
import { formatCurrency } from "../../../lib/formatters";
import {
  createDelivery,
  getDelivery,
  updateDeliveryStatus,
  type Delivery
} from "../../../services/deliveries/delivery.service";
import {
  createPayment,
  getPayment,
  updatePaymentStatus,
  type Payment
} from "../../../services/payments/payment.service";
import {
  getAdminOrder,
  getAdminOrders,
  updateOrderStatus
} from "../../../services/orders/admin-order.service";
import type { Order } from "../../../types/api";
import { Eye } from "lucide-react";
import { useAuth } from "../../../providers/auth-provider";

const useMock = process.env.NEXT_PUBLIC_USE_MOCK_API !== "false";
const orderStatuses = ["Pending", "Confirmed", "Processing", "Shipping", "Completed", "Cancelled"];
const orderChannels = [
  { value: "All", label: "Tất cả đơn" },
  { value: "Online", label: "Đơn online" },
  { value: "POS", label: "Đơn POS" }
] as const;
const orderStatusLabels: Record<string, string> = {
  Pending: "Chờ xác nhận",
  Confirmed: "Đã xác nhận",
  Processing: "Đang xử lý",
  Shipping: "Đang giao hàng",
  Completed: "Hoàn thành",
  Cancelled: "Đã hủy"
};
const orderStatusActions: Record<string, Array<{ status: string; label: string }>> = {
  Pending: [
    { status: "Confirmed", label: "Xác nhận đơn" },
    { status: "Cancelled", label: "Hủy đơn" }
  ],
  Confirmed: [{ status: "Cancelled", label: "Hủy đơn" }]
};

function isNotFound(error: unknown) {
  return axios.isAxiosError(error) && error.response?.status === 404;
}

export default function OrdersPage() {
  const { session } = useAuth();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [apiOrders, setApiOrders] = useState<Order[]>([]);
  const [mockOrders, setMockOrders] = useState(orders);
  const [deepLinkOrder, setDeepLinkOrder] = useState<Order | null>(null);
  const [search, setSearch] = useState("");
  const [channelFilter, setChannelFilter] = useState<(typeof orderChannels)[number]["value"]>("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [error, setError] = useState("");
  const [detailError, setDetailError] = useState("");
  const [loading, setLoading] = useState(!useMock);
  const [saving, setSaving] = useState(false);
  const [paymentLoading, setPaymentLoading] = useState(!useMock);
  const [paymentLoadError, setPaymentLoadError] = useState(false);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [mockPayments, setMockPayments] = useState<Record<string, Payment>>({});
  const [deliveryLoading, setDeliveryLoading] = useState(!useMock);
  const [deliveryLoadError, setDeliveryLoadError] = useState(false);
  const [delivery, setDelivery] = useState<Delivery | null>(null);
  const [detailPanel, setDetailPanel] = useState<"payment" | "delivery">("payment");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [trackingCode, setTrackingCode] = useState("");
  const [shipperName, setShipperName] = useState("");
  const [shipperPhone, setShipperPhone] = useState("");

  useEffect(() => {
    if (useMock) return;
    getAdminOrders({
      page: 1,
      pageSize: 100,
      warehouseId: session?.warehouseId ?? undefined
    })
      .then((result) => setApiOrders(result.items))
      .catch((loadError: unknown) =>
        setError(loadError instanceof Error ? loadError.message : "Không thể tải đơn hàng.")
      )
      .finally(() => setLoading(false));
  }, [session?.warehouseId]);

  useEffect(() => {
    if (useMock) return;
    const orderId = new URLSearchParams(window.location.search).get("orderId");
    if (!orderId) return;

    let active = true;
    getAdminOrder(orderId)
      .then((order) => {
        if (!active) return;
        setDeepLinkOrder(order);
        setSelectedId(order.id);
      })
      .catch((loadError: unknown) =>
        active && setError(loadError instanceof Error ? loadError.message : "Không thể tải đơn hàng được yêu cầu.")
      );
    return () => {
      active = false;
    };
  }, []);

  const currentOrders = useMock ? mockOrders : apiOrders;
  const selectedOrder = currentOrders.find((order) => order.id === selectedId) ??
    (deepLinkOrder?.id === selectedId ? deepLinkOrder : undefined);
  const isOnlineOrder = Boolean(selectedOrder?.shippingAddressId && selectedOrder.shippingMethodId);
  const selectedPaymentMethod = isOnlineOrder
    ? ["BankTransfer", "CashOnDelivery"].includes(paymentMethod) ? paymentMethod : "BankTransfer"
    : ["Cash", "BankTransfer"].includes(paymentMethod) ? paymentMethod : "Cash";
  const filteredOrders = useMemo(
    () =>
      currentOrders.filter((order) => {
        const customerName = customers.find((customer) => customer.id === order.customerId)?.fullName ?? "";
        const searchText = `${order.code} ${order.status} ${customerName} ${order.details.map((item) => item.productName).join(" ")}`.toLowerCase();
        const isOnline = Boolean(order.shippingAddressId && order.shippingMethodId);
        return (
          (channelFilter === "All" || (channelFilter === "Online" ? isOnline : !isOnline)) &&
          (statusFilter === "All" || order.status === statusFilter) &&
          searchText.includes(search.trim().toLowerCase())
        );
      }),
    [channelFilter, currentOrders, search, statusFilter]
  );

  useEffect(() => {
    if (!selectedOrder || useMock) return;

    let active = true;
    getPayment(selectedOrder.id)
      .then((currentPayment) => {
        if (active) setPayment(currentPayment);
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        if (isNotFound(loadError)) {
          setPayment(null);
          return;
        }
        setPaymentLoadError(true);
        setDetailError(loadError instanceof Error ? loadError.message : "Không thể tải thông tin thanh toán.");
      })
      .finally(() => {
        if (active) setPaymentLoading(false);
      });
    getDelivery(selectedOrder.id)
      .then((currentDelivery) => {
        if (active) setDelivery(currentDelivery);
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        if (isNotFound(loadError)) {
          setDelivery(null);
          return;
        }
        setDeliveryLoadError(true);
        setDetailError(loadError instanceof Error ? loadError.message : "Không thể tải thông tin giao hàng.");
      })
      .finally(() => {
        if (active) setDeliveryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedOrder]);

  function openOrder(orderId: string) {
    setDeepLinkOrder(null);
    setPayment(useMock ? mockPayments[orderId] ?? null : null);
    setDelivery(null);
    setDetailError("");
    setDetailPanel("payment");
    setTrackingCode("");
    setShipperName("");
    setShipperPhone("");
    setPaymentLoading(!useMock);
    setPaymentLoadError(false);
    setDeliveryLoading(!useMock);
    setDeliveryLoadError(false);
    setSelectedId(orderId);
  }

  function updateCurrentPayment(updatedPayment: Payment) {
    setPayment(updatedPayment);
    if (useMock) {
      setMockPayments((current) => ({ ...current, [updatedPayment.orderId]: updatedPayment }));
    }
  }

  function replaceOrder(updatedOrder: Order) {
    if (useMock) {
      setMockOrders((current) =>
        current.map((order) => order.id === updatedOrder.id ? updatedOrder : order)
      );
      return;
    }

    setPaymentLoading(true);
    setPaymentLoadError(false);
    setDeliveryLoading(true);
    setDeliveryLoadError(false);
    setApiOrders((current) =>
      current.map((order) => order.id === updatedOrder.id ? updatedOrder : order)
    );
    setDeepLinkOrder((current) =>
      current?.id === updatedOrder.id ? updatedOrder : current
    );
  }

  async function changeOrderStatus(status: string) {
    if (!selectedOrder) return;
    setSaving(true);
    setDetailError("");
    try {
      const updatedOrder = useMock
        ? { ...selectedOrder, status }
        : await updateOrderStatus(selectedOrder.id, { status });
      replaceOrder(updatedOrder);
      if (status === "Cancelled" && payment?.status === "Pending") {
        updateCurrentPayment({ ...payment, status: "Failed" });
      }
    } catch (saveError: unknown) {
      setDetailError(saveError instanceof Error ? saveError.message : "Không thể cập nhật trạng thái đơn hàng.");
    } finally {
      setSaving(false);
    }
  }

  async function savePayment() {
    if (!selectedOrder || ["Cancelled", "Completed"].includes(selectedOrder.status)) return;
    setSaving(true);
    setDetailError("");
    try {
      const result = useMock
        ? {
            id: `payment-${Date.now()}`,
            orderId: selectedOrder.id,
            paymentMethod: selectedPaymentMethod,
            amount: selectedOrder.totalAmount,
            status: selectedPaymentMethod === "Cash" ? "Paid" : "Pending",
            transactionCode: null,
            paidAt: selectedPaymentMethod === "Cash" ? new Date().toISOString() : null,
            notes: useMock ? "Giao dịch mô phỏng" : null
          }
        : await createPayment(selectedOrder.id, { paymentMethod: selectedPaymentMethod });
      updateCurrentPayment(result);
    } catch (saveError: unknown) {
      setDetailError(saveError instanceof Error ? saveError.message : "Không thể tạo thanh toán.");
    } finally {
      setSaving(false);
    }
  }

  async function changePaymentStatus(status: string) {
    if (!selectedOrder || !payment || ["Cancelled", "Completed"].includes(selectedOrder.status)) return;
    setSaving(true);
    setDetailError("");
    try {
      const result = useMock
        ? { ...payment, status }
        : await updatePaymentStatus(selectedOrder.id, { status });
      updateCurrentPayment(result);
    } catch (saveError: unknown) {
      setDetailError(getApiErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  function confirmRefund() {
    if (!selectedOrder || !payment || payment.status !== "Paid" ||
        !["Pending", "Confirmed"].includes(selectedOrder.status)) return;
    if (!window.confirm(
      `Xác nhận đã hoàn đủ ${formatCurrency(payment.amount)} cho khách hàng của đơn ${selectedOrder.code}?\n\nHệ thống chỉ ghi nhận trạng thái, không tự chuyển tiền.`
    )) return;
    void changePaymentStatus("Refunded");
  }

  async function saveDelivery() {
    if (!selectedOrder || !isOnlineOrder || selectedOrder.status !== "Confirmed") return;
    setSaving(true);
    setDetailError("");
    try {
      const result = useMock
        ? {
            id: `delivery-${Date.now()}`,
            orderId: selectedOrder.id,
            trackingCode: trackingCode || null,
            shipperName: shipperName || null,
            shipperPhone: shipperPhone || null,
            status: "Preparing"
          }
        : await createDelivery(selectedOrder.id, {
            trackingCode,
            shipperName,
            shipperPhone
          });
      setDelivery(result);
    } catch (saveError: unknown) {
      setDetailError(saveError instanceof Error ? saveError.message : "Không thể tạo vận đơn.");
    } finally {
      setSaving(false);
    }
  }

  async function changeDeliveryStatus(status: string) {
    if (!selectedOrder || !delivery) return;
    setSaving(true);
    setDetailError("");
    try {
      const result = useMock
        ? { ...delivery, status }
        : await updateDeliveryStatus(selectedOrder.id, status);
      setDelivery(result);
      const orderStatus = status === "Shipped"
        ? "Shipping"
        : status === "Delivered"
          ? "Completed"
          : selectedOrder.status;
      replaceOrder({ ...selectedOrder, status: orderStatus });
      if (useMock && status === "Delivered" && payment?.paymentMethod === "CashOnDelivery" && payment.status === "Pending") {
        updateCurrentPayment({ ...payment, status: "Paid", paidAt: new Date().toISOString() });
      }
    } catch (saveError: unknown) {
      setDetailError(saveError instanceof Error ? saveError.message : "Không thể cập nhật giao hàng.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="BÁN HÀNG › OMNICHANNEL"
        title="Quản lý đơn hàng"
        description="Tra cứu đơn bán, lọc trạng thái và xử lý thanh toán, giao hàng."
      />
      {error && <div role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-xs text-red-700">{error}</div>}
      <section className="mb-4 rounded-xl border border-[#dfe8dd] bg-white p-3">
        <div role="tablist" aria-label="Loại đơn hàng" className="mb-3 flex gap-2 border-b border-[#dfe8dd]">
          {orderChannels.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={channelFilter === value}
              onClick={() => setChannelFilter(value)}
              className={`px-4 py-3 text-xs font-bold ${channelFilter === value ? "border-b-2 border-[#006948] text-[#006948]" : "text-[#66736a]"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
        <input
          aria-label="Tìm đơn hàng"
          className="min-w-[220px] flex-1 rounded-lg border border-[#dfe8dd] px-3 py-2 text-xs"
          placeholder="Tìm mã đơn, khách hàng, sản phẩm..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <select
          aria-label="Lọc trạng thái đơn hàng"
          className="rounded-lg border border-[#dfe8dd] px-3 py-2 text-xs"
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
        >
          <option value="All">Tất cả trạng thái</option>
          {orderStatuses.map((status) => <option key={status} value={status}>{orderStatusLabels[status]}</option>)}
        </select>
        </div>
      </section>
      <section className="rounded-xl border border-[#dfe8dd] bg-white p-4">
        <div className="mb-3 flex justify-between text-xs text-[#66736a]">
          <span>Đơn hàng <b className="text-[#006948]">{filteredOrders.length}</b></span>
          <span>{useMock ? "Dữ liệu mô phỏng" : loading ? "Đang tải..." : "Dữ liệu hệ thống"}</span>
        </div>
        {loading ? (
          <p className="py-8 text-center text-xs text-[#66736a]">Đang tải danh sách đơn hàng...</p>
        ) : filteredOrders.length === 0 ? (
          <p className="py-8 text-center text-xs text-[#66736a]">Không tìm thấy đơn hàng phù hợp.</p>
        ) : (
          <DataTable headers={["Mã đơn / ngày", "Loại giao dịch", "Khách hàng", "Sản phẩm", "Tổng tiền", "Trạng thái", "Hành động"]}>
            {filteredOrders.map((order) => {
              const customer = customers.find((item) => item.id === order.customerId);
              const isOnline = Boolean(order.shippingAddressId && order.shippingMethodId);
              return (
                <tr className="hover:bg-[#f8fbf7]" key={order.id}>
                  <td className="px-3 py-3">
                    <button className="font-bold text-[#006948] hover:underline" onClick={() => openOrder(order.id)}>{order.code}</button>
                    <small className="mt-1 block text-[10px] text-[#66736a]">{new Date(order.orderDate).toLocaleDateString("vi-VN")}</small>
                  </td>
                  <td className="px-3 py-3">{isOnline ? "Online" : "POS"}</td>
                  <td className="px-3 py-3">{customer?.fullName ?? (order.customerId ? "Khách hàng" : "Khách vãng lai")}</td>
                  <td className="px-3 py-3">{order.details[0]?.productName ?? "—"}{order.details.length > 1 ? ` + ${order.details.length - 1} sản phẩm` : ""}</td>
                  <td className="px-3 py-3 font-semibold">{formatCurrency(order.totalAmount)}</td>
                  <td className="px-3 py-3"><StatusBadge tone={statusTone(order.status)}>{orderStatusLabels[order.status] ?? order.status}</StatusBadge></td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <IconButton label={`Xem đơn ${order.code}`} onClick={() => openOrder(order.id)}><Eye className="h-4 w-4" /></IconButton>
                    </div>
                  </td>
                </tr>
              );
            })}
          </DataTable>
        )}
      </section>

      {selectedOrder && (
        <AdminModal
          title={`Đơn hàng ${selectedOrder.code}`}
          description="Chi tiết đơn, trạng thái thanh toán và thông tin vận đơn."
          onClose={() => { if (!saving) setSelectedId(null); }}
          footer={<button disabled={saving} className="rounded-lg bg-[#006948] px-4 py-2 text-xs font-bold text-white disabled:opacity-50" onClick={() => setSelectedId(null)}>Đóng</button>}
        >
          <div className="space-y-3 text-xs">
            {detailError && <div role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-red-700">{detailError}</div>}
            <section className="space-y-2 rounded-lg border border-[#e7eee4] p-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold">Trạng thái đơn</h3>
                <StatusBadge tone={statusTone(selectedOrder.status)}>{orderStatusLabels[selectedOrder.status] ?? selectedOrder.status}</StatusBadge>
              </div>
              {orderStatusActions[selectedOrder.status]?.length ? (
                <div className="flex flex-wrap gap-2">
                  {orderStatusActions[selectedOrder.status].map(({ status, label }) => {
                    const cannotCancelPaidOrder = status === "Cancelled" && payment?.status === "Paid";
                    const cannotVerifyPayment = status === "Cancelled" && (paymentLoading || paymentLoadError);
                    return (
                      <button
                        key={status}
                        disabled={saving || cannotCancelPaidOrder || cannotVerifyPayment}
                        onClick={() => changeOrderStatus(status)}
                        className={`rounded-lg px-3 py-2 font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${
                          status === "Cancelled"
                            ? "border border-red-200 text-red-700"
                            : "bg-[#006948] text-white"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              ) : null}
              {payment?.status === "Paid" && orderStatusActions[selectedOrder.status]?.some(({ status }) => status === "Cancelled") && (
                <p className="text-amber-700">Cần hoàn tiền thủ công và ghi nhận trong mục Thanh toán trước khi hủy đơn.</p>
              )}
              {paymentLoadError && orderStatusActions[selectedOrder.status]?.some(({ status }) => status === "Cancelled") && (
                <p className="text-amber-700">Không thể kiểm tra thanh toán nên tạm khóa thao tác hủy đơn.</p>
              )}
            </section>
            {selectedOrder.details.map((detail) => (
              <div className="flex justify-between rounded-lg bg-[#f2f7ef] p-3" key={detail.productId}>
                <span>{detail.productName}<small className="block text-[#66736a]">{detail.quantity} × {formatCurrency(detail.unitPrice)}</small></span>
                <b>{formatCurrency(detail.totalPrice)}</b>
              </div>
            ))}
            <div className="flex justify-between border-t pt-3 text-base"><b>Tổng cộng</b><b className="text-[#006948]">{formatCurrency(selectedOrder.totalAmount)}</b></div>

            <div aria-label="Thông tin đơn hàng" className="grid grid-cols-2 gap-2 border-b pt-2">
              <button
                type="button"
                aria-pressed={detailPanel === "payment"}
                onClick={() => setDetailPanel("payment")}
                className={`rounded-lg px-3 py-2 text-center font-semibold focus:outline-none focus:ring-2 focus:ring-[#9bd2b9] ${detailPanel === "payment" ? "bg-[#006948] text-white" : "bg-[#eff7ed] text-[#006948]"}`}
              >
                Thanh toán
              </button>
              <button
                type="button"
                aria-pressed={detailPanel === "delivery"}
                onClick={() => setDetailPanel("delivery")}
                className={`rounded-lg px-3 py-2 text-center font-semibold focus:outline-none focus:ring-2 focus:ring-[#9bd2b9] ${detailPanel === "delivery" ? "bg-[#006948] text-white" : "bg-[#eff7ed] text-[#006948]"}`}
              >
                Giao hàng
              </button>
            </div>

            {detailPanel === "payment" ? (
            <section id="payment-panel" className="space-y-3 rounded-lg border border-[#e7eee4] p-3">
              <div className="flex items-center justify-between"><h3 className="font-bold">Thanh toán</h3>{payment && <StatusBadge tone={statusTone(payment.status)}>{payment.status === "Refunded" ? "Đã hoàn tiền" : payment.status}</StatusBadge>}</div>
              {paymentLoading ? (
                <p className="text-[#66736a]">Đang tải thông tin thanh toán...</p>
              ) : paymentLoadError ? (
                <p className="text-amber-700">Không thể kiểm tra thanh toán; hãy đóng và mở lại đơn hàng để thử lại.</p>
              ) : payment ? (
                <>
                  <p>{payment.paymentMethod} · {formatCurrency(payment.amount)}</p>
                  {payment.status === "Paid" && ["Pending", "Confirmed"].includes(selectedOrder.status) && (
                    <div className="space-y-2">
                      <p className="text-amber-700">Chỉ ghi nhận sau khi đã hoàn đủ tiền cho khách. Hệ thống không tự chuyển tiền.</p>
                      <button type="button" disabled={saving} onClick={confirmRefund} className="rounded-lg border border-amber-300 px-3 py-2 font-semibold text-amber-800 disabled:opacity-50">Ghi nhận đã hoàn tiền</button>
                    </div>
                  )}
                  {payment.status === "Pending" && !["Cancelled", "Completed"].includes(selectedOrder.status) && payment.paymentMethod !== "CashOnDelivery" && (
                    <button disabled={saving} onClick={() => changePaymentStatus("Paid")} className="rounded-lg bg-[#006948] px-3 py-2 font-semibold text-white disabled:opacity-50">Xác nhận đã thanh toán</button>
                  )}
                  {payment.status === "Pending" && !["Cancelled", "Completed"].includes(selectedOrder.status) && payment.paymentMethod === "CashOnDelivery" && (
                    <p className="text-[#66736a]">COD sẽ được xác nhận thanh toán sau khi giao hàng thành công.</p>
                  )}
                  {payment.status === "Failed" && !["Cancelled", "Completed"].includes(selectedOrder.status) && (
                    <button disabled={saving} onClick={() => changePaymentStatus("Pending")} className="rounded-lg border px-3 py-2 font-semibold disabled:opacity-50">Thử thanh toán lại</button>
                  )}
                </>
              ) : (
                ["Cancelled", "Completed"].includes(selectedOrder.status) ? (
                  <p className="text-[#66736a]">Không thể tạo thanh toán cho đơn đã hủy hoặc hoàn tất.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <select aria-label="Phương thức thanh toán" className="min-w-40 rounded-lg border p-2" value={selectedPaymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>
                      {!isOnlineOrder && <option value="Cash">Tiền mặt</option>}
                      <option value="BankTransfer">Chuyển khoản</option>
                      {isOnlineOrder && <option value="CashOnDelivery">Thanh toán khi nhận hàng</option>}
                    </select>
                    <button disabled={saving} onClick={savePayment} className="rounded-lg bg-[#006948] px-3 py-2 font-semibold text-white disabled:opacity-50">Tạo thanh toán</button>
                  </div>
                )
              )}
              <div className="border-t pt-3">
                <h3 className="font-bold">Ghi chú</h3>
                <p className="text-sm text-[#66736a]">{selectedOrder.note || "Không có ghi chú."}</p>
              </div>
            </section>
            ) : (
            <section id="delivery-panel" className="space-y-3 rounded-lg border border-[#e7eee4] p-3">
              <div className="flex items-center justify-between"><h3 className="font-bold">Giao hàng</h3>{delivery && <StatusBadge tone={statusTone(delivery.status)}>{delivery.status}</StatusBadge>}</div>
              {deliveryLoading ? (
                <p className="text-[#66736a]">Đang tải thông tin giao hàng...</p>
              ) : deliveryLoadError ? (
                <p className="text-amber-700">Không thể kiểm tra vận đơn; hãy đóng và mở lại đơn hàng để thử lại.</p>
              ) : delivery ? (
                <>
                  <p>Mã vận đơn: {delivery.trackingCode || "Chưa có"} · Shipper: {delivery.shipperName || "Chưa phân công"}{delivery.shipperPhone ? ` · ${delivery.shipperPhone}` : ""}</p>
                  {delivery.status === "Preparing" && <button disabled={saving} onClick={() => changeDeliveryStatus("Shipped")} className="rounded-lg bg-[#006948] px-3 py-2 font-semibold text-white disabled:opacity-50">Bắt đầu giao</button>}
                  {delivery.status === "Shipped" && (
                    <div className="flex gap-2">
                      <button disabled={saving} onClick={() => changeDeliveryStatus("Delivered")} className="rounded-lg bg-[#006948] px-3 py-2 font-semibold text-white disabled:opacity-50">Đã giao</button>
                      <button disabled={saving} onClick={() => changeDeliveryStatus("Failed")} className="rounded-lg border border-red-200 px-3 py-2 font-semibold text-red-700 disabled:opacity-50">Giao thất bại</button>
                    </div>
                  )}
                  {delivery.status === "Failed" && <button disabled={saving} onClick={() => changeDeliveryStatus("Shipped")} className="rounded-lg border px-3 py-2 font-semibold disabled:opacity-50">Giao lại</button>}
                </>
              ) : !isOnlineOrder ? (
                <p className="text-[#66736a]">Đơn POS không có thông tin giao hàng để tạo vận đơn.</p>
              ) : selectedOrder.status !== "Confirmed" ? (
                <p className="text-amber-700">Chỉ tạo vận đơn khi đơn hàng đã được xác nhận.</p>
              ) : (
                <>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <input aria-label="Mã vận đơn" className="rounded-lg border p-2" placeholder="Mã vận đơn" value={trackingCode} onChange={(event) => setTrackingCode(event.target.value)} />
                    <input aria-label="Tên shipper" className="rounded-lg border p-2" placeholder="Tên shipper" value={shipperName} onChange={(event) => setShipperName(event.target.value)} />
                    <input aria-label="SĐT shipper" className="rounded-lg border p-2" placeholder="SĐT shipper" value={shipperPhone} onChange={(event) => setShipperPhone(event.target.value)} />
                  </div>
                  <button disabled={saving} onClick={saveDelivery} className="rounded-lg bg-[#006948] px-3 py-2 font-semibold text-white disabled:opacity-50">Tạo vận đơn</button>
                </>
              )}
            </section>
            )}
          </div>
        </AdminModal>
      )}
    </>
  );
}