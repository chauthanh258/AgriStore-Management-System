"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useCallback, useRef } from "react";
import type { FormEvent } from "react";
import { CheckoutProgress } from "./checkout-progress";
import { addressRegions } from "../../../data/address-regions";
import { getApiErrorMessage } from "../../../lib/axios/errors";
import { fallbackImage, formatCurrency } from "../../../lib/formatters";
import { useAuth } from "../../../providers/auth-provider";
import { useCart } from "../../../providers/cart-provider";
import { useToast } from "../../../providers/toast-provider";
import {
  createAccountAddress,
  getAccountAddresses,
  setAccountDefaultAddress,
  updateAccountAddress
} from "../../../services/customers/customer.service";
import { productRepository } from "../../../services/products/product.repository";
import { orderRepository } from "../../../services/orders/order.repository";
import { getShippingMethods } from "../../../services/shipping-methods/shipping-method.service";
import type {
  Address,
  AddressRequest,
  CheckoutQuoteResponse,
  CreateOnlineOrderRequest,
  Product
} from "../../../types/api";
import type { ShippingMethod } from "../../../types/shipping-method";

const emptyAddress: AddressRequest = {
  receiverName: "",
  phone: "",
  province: "",
  district: "",
  ward: "",
  detailAddress: "",
  isDefault: false
};

const inputClassName =
  "mt-1 w-full rounded-xl border border-[var(--line)] bg-white px-3.5 py-3 text-sm text-[var(--ink)] outline-none transition focus:border-[var(--green)] focus:ring-2 focus:ring-[var(--mint)]";

// GPS coordinate type
interface GPSCoordinates {
  latitude: number;
  longitude: number;
}

// Reverse geocode result type
interface ReverseGeocodeResult {
  province: string;
  district: string;
  ward: string;
  detailAddress: string;
}

// GPS tracking hook
function useGPSTracking() {
  const [isTracking, setIsTracking] = useState(false);
  const [gpsError, setGpsError] = useState("");
  const watchIdRef = useRef<number | null>(null);

  const startTracking = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsError("Trình duyệt không hỗ trợ định vị GPS.");
      return;
    }

    setIsTracking(true);
    setGpsError("");

    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const coords: GPSCoordinates = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude
        };
        reverseGeocode(coords);
      },
      (error) => {
        setIsTracking(false);
        switch (error.code) {
          case error.PERMISSION_DENIED:
            setGpsError("Bạn đã từ chối quyền truy cập vị trí. Vui lòng cho phép trong cài đặt trình duyệt.");
            break;
          case error.POSITION_UNAVAILABLE:
            setGpsError("Không thể xác định vị trí. Vui lòng thử lại.");
            break;
          case error.TIMEOUT:
            setGpsError("Yêu cầu vị trí hết thời gian. Vui lòng thử lại.");
            break;
          default:
            setGpsError("Đã xảy ra lỗi khi lấy vị trí GPS.");
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0
      }
    );
  }, []);

  const stopTracking = useCallback(() => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setIsTracking(false);
  }, []);

  const reverseGeocode = async (coords: GPSCoordinates) => {
    try {
      // Use OpenStreetMap Nominatim API for reverse geocoding (free, no API key required)
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${coords.latitude}&lon=${coords.longitude}&addressdetails=1&accept-language=vi`,
        {
          headers: {
            'User-Agent': 'AgriStore/1.0'
          }
        }
      );

      if (!response.ok) throw new Error('Reverse geocoding failed');

      const data = await response.json();
      const address = data.address;

      // Map Vietnamese administrative divisions
      const province = address.city || address.state || address.province || address.region || "";
      const district = address.district || address.county || address.suburb || "";
      const ward = address.neighbourhood || address.suburb || address.village || address.hamlet || address.quarter || "";
      const road = address.road || "";
      const houseNumber = address.house_number || "";
      const detailAddress = [houseNumber, road].filter(Boolean).join(" ");

      return {
        province: province.replace(/^(Tỉnh|Thành phố)\s+/i, ""),
        district: district.replace(/^(Quận|Huyện|Thành phố|Thị xã)\s+/i, ""),
        ward: ward.replace(/^(Phường|Xã|Thị trấn)\s+/i, ""),
        detailAddress
      } as ReverseGeocodeResult;
    } catch (error) {
      console.error("Reverse geocoding error:", error);
      return null;
    }
  };

  useEffect(() => {
    return () => {
      stopTracking();
    };
  }, [stopTracking]);

  return { isTracking, gpsError, startTracking, stopTracking, reverseGeocode };
}

async function getCheckoutRequestId(
  userId: string,
  request: Omit<CreateOnlineOrderRequest, "checkoutRequestId">
) {
  const storageKey = `agristore_checkout_request:${userId}`;
  const fingerprintSource = JSON.stringify({
    userId,
    shippingAddressId: request.shippingAddressId,
    shippingMethodId: request.shippingMethodId,
    warehouseId: request.warehouseId ?? null,
    note: request.note ?? null,
    couponCode: request.couponCode?.trim().toUpperCase() ?? null,
    paymentMethod: request.paymentMethod,
    items: [...request.items]
      .sort((left, right) =>
        left.productId.localeCompare(right.productId) ||
        left.quantity - right.quantity
      )
      .map(({ productId, quantity }) => ({ productId, quantity }))
  });
  const fingerprintBytes = await window.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(fingerprintSource)
  );
  const fingerprint = [...new Uint8Array(fingerprintBytes)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

  const storedValue = window.sessionStorage.getItem(storageKey);
  let existingValue: unknown = null;
  if (storedValue) {
    try {
      existingValue = JSON.parse(storedValue);
    } catch {
      existingValue = null;
    }
  }
  if (
    existingValue !== null &&
    typeof existingValue === "object" &&
    !Array.isArray(existingValue) &&
    "checkoutRequestId" in existingValue &&
    "fingerprint" in existingValue &&
    typeof existingValue.checkoutRequestId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      existingValue.checkoutRequestId
    ) &&
    existingValue.fingerprint === fingerprint
  ) {
    return { checkoutRequestId: existingValue.checkoutRequestId, storageKey };
  }

  const checkoutRequestId = window.crypto.randomUUID();
  window.sessionStorage.setItem(
    storageKey,
    JSON.stringify({ checkoutRequestId, fingerprint })
  );
  return { checkoutRequestId, storageKey };
}

export function CheckoutSections() {
  const { session, loading: authLoading } = useAuth();
  const { cart, clear } = useCart();
  const showToast = useToast();
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [productsError, setProductsError] = useState(false);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [shippingMethods, setShippingMethods] = useState<ShippingMethod[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [selectedShippingMethodId, setSelectedShippingMethodId] = useState("");
  const [addressForm, setAddressForm] = useState<AddressRequest>(emptyAddress);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [loadingData, setLoadingData] = useState(true);
  const [savingAddress, setSavingAddress] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [appliedCouponCode, setAppliedCouponCode] = useState("");
  const [autoApplyBest, setAutoApplyBest] = useState(true);
  const [showCouponModal, setShowCouponModal] = useState(false);
  const [quoteState, setQuoteState] = useState<{
    key: string;
    quote: CheckoutQuoteResponse | null;
    loading: boolean;
    error: string;
  }>({ key: "", quote: null, loading: false, error: "" });
  const [quoteVersion, setQuoteVersion] = useState(0);
  const [orderNote, setOrderNote] = useState("");

  useEffect(() => {
    if (!session?.userId) return;

    let active = true;
    const productIds = Object.keys(cart);
    const timer = window.setTimeout(() => {
      setLoadingData(true);
      setError("");
      void Promise.allSettled([
        Promise.allSettled(productIds.map((id) => productRepository.getProductById(id))),
        getAccountAddresses(),
        getShippingMethods({ isActive: true })
      ]).then(([productResult, addressResult, shippingResult]) => {
        if (!active) return;

        if (productResult.status === "fulfilled") {
          const itemResults = productResult.value;
          setProducts(
            itemResults.flatMap((result) =>
              result.status === "fulfilled" ? [result.value] : []
            )
          );
          setProductsError(itemResults.some((result) => result.status === "rejected"));
        } else {
          setProductsError(true);
        }

        if (addressResult.status === "fulfilled") {
          setAddresses(addressResult.value);
          setSelectedAddressId((current) =>
            addressResult.value.some((address) => address.id === current)
              ? current
              : addressResult.value.find((address) => address.isDefault)?.id ??
                addressResult.value[0]?.id ??
                ""
          );
          setShowAddressForm(addressResult.value.length === 0);
        } else {
          setError(getApiErrorMessage(addressResult.reason));
        }

        if (shippingResult.status === "fulfilled") {
          setShippingMethods(shippingResult.value.items);
          setSelectedShippingMethodId((current) =>
            shippingResult.value.items.some((method) => method.id === current)
              ? current
              : shippingResult.value.items[0]?.id ?? ""
          );
        } else {
          setError(getApiErrorMessage(shippingResult.reason));
        }

        setLoadingData(false);
      });
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [authLoading, cart, session?.userId]);

  const entries = useMemo(
    () =>
      products
        .map((product) => ({
          product,
          quantity: cart[product.id] ?? 0
        }))
        .filter((entry) => entry.quantity > 0),
    [cart, products]
  );
  const subtotal = entries.reduce(
    (total, entry) => total + entry.product.sellingPrice * entry.quantity,
    0
  );
  const selectedShippingMethod = shippingMethods.find(
    (method) => method.id === selectedShippingMethodId
  );
  const estimatedShippingFee = selectedShippingMethod?.fee ?? 0;
  const canRequestQuote =
    !!session?.userId &&
    !loadingData &&
    !productsError &&
    entries.length > 0 &&
    !!selectedAddressId &&
    !!selectedShippingMethodId;
  const quoteKey = JSON.stringify({
    userId: session?.userId,
    items: entries.map(({ product, quantity }) => [product.id, quantity]),
    addressId: selectedAddressId,
    shippingMethodId: selectedShippingMethodId,
    couponCode: appliedCouponCode,
    autoApplyBest,
    version: quoteVersion
  });
  const currentQuoteState = quoteState.key === quoteKey ? quoteState : null;
  const quote = currentQuoteState?.quote ?? null;
  const quoteLoading =
    canRequestQuote && (!currentQuoteState || currentQuoteState.loading);
  const quoteError = currentQuoteState?.error ?? "";
  const shippingFee = quote?.shippingFee ?? estimatedShippingFee;
  const discountAmount = quote?.discountAmount ?? 0;
  const total = quote?.totalAmount ?? subtotal + shippingFee - discountAmount;

  useEffect(() => {
    if (!canRequestQuote) return;

    let active = true;
    const timer = window.setTimeout(() => {
      void orderRepository.getCheckoutQuote({
          shippingAddressId: selectedAddressId,
          shippingMethodId: selectedShippingMethodId,
          couponCode: appliedCouponCode || null,
          autoApplyBest,
          items: entries.map(({ product, quantity }) => ({
            productId: product.id,
            quantity
          }))
        }, estimatedShippingFee)
        .then((result) => {
          if (active) {
            setQuoteState({ key: quoteKey, quote: result, loading: false, error: "" });
          }
        })
        .catch((cause: unknown) => {
          if (active) {
            setQuoteState({
              key: quoteKey,
              quote: null,
              loading: false,
              error: getApiErrorMessage(cause)
            });
          }
        });
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    appliedCouponCode,
    autoApplyBest,
    canRequestQuote,
    estimatedShippingFee,
    entries,
    quoteKey,
    quoteVersion,
    selectedAddressId,
    selectedShippingMethodId,
    session?.userId
  ]);

  function updateAddressField(field: keyof AddressRequest, value: string | boolean) {
    setAddressForm((current) => ({
      ...current,
      [field]: value,
      ...(field === "province" ? { district: "" } : {})
    }));
  }

  function startCreateAddress() {
    setEditingAddressId(null);
    setAddressForm(emptyAddress);
    setFormError("");
    setShowAddressForm(true);
  }

  function startEditAddress(address: Address) {
    setEditingAddressId(address.id);
    setAddressForm({
      receiverName: address.receiverName,
      phone: address.phone,
      province: address.province,
      district: address.district,
      ward: address.ward,
      detailAddress: address.detailAddress,
      isDefault: address.isDefault
    });
    setFormError("");
    setShowAddressForm(true);
  }

  function validateAddress(): string {
    if (!addressForm.receiverName.trim() || addressForm.receiverName.trim().length > 200) {
      return "Tên người nhận không được trống và tối đa 200 ký tự.";
    }
    if (!/^0\d{9,10}$/.test(addressForm.phone.replace(/\s/g, ""))) {
      return "Số điện thoại phải gồm 10 hoặc 11 chữ số và bắt đầu bằng 0.";
    }
    // if (!addressRegions[addressForm.province]) return "Vui lòng chọn tỉnh / thành phố.";
    // if (!addressRegions[addressForm.province].includes(addressForm.district)) {
    //   return "Vui lòng chọn quận / huyện hợp lệ.";
    // }
    // if (!addressForm.ward.trim() || !addressForm.detailAddress.trim()) {
    //   return "Vui lòng nhập phường / xã và địa chỉ chi tiết.";
    // }
    return "";
  }

  async function submitAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session?.userId) return;
    const validationError = validateAddress();
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setSavingAddress(true);
    setError("");
    setFormError("");
    try {
      const saved = editingAddressId
        ? await updateAccountAddress(editingAddressId, addressForm)
        : await createAccountAddress(addressForm);
      if (editingAddressId && addressForm.isDefault) {
        await setAccountDefaultAddress(saved.id);
      }
      setAddresses((current) => {
        const next = editingAddressId
          ? current.map((address) => address.id === saved.id ? saved : address)
          : [...current, saved];
        return addressForm.isDefault
          ? next.map((address) => ({ ...address, isDefault: address.id === saved.id }))
          : next;
      });
      setSelectedAddressId(saved.id);
      setAddressForm(emptyAddress);
      setEditingAddressId(null);
      setShowAddressForm(false);
      showToast(editingAddressId ? "Đã cập nhật địa chỉ nhận hàng." : "Đã thêm địa chỉ nhận hàng.", "success");
    } catch (cause) {
      const message = getApiErrorMessage(cause);
      setError(message);
      showToast(message, "error");
    } finally {
      setSavingAddress(false);
    }
  }

  async function makeDefaultAddress(addressId: string) {
    setError("");
    try {
      await setAccountDefaultAddress(addressId);
      setAddresses((current) =>
        current.map((address) => ({ ...address, isDefault: address.id === addressId }))
      );
      setSelectedAddressId(addressId);
      showToast("Đã cập nhật địa chỉ nhận hàng mặc định.", "success");
    } catch (cause) {
      const message = getApiErrorMessage(cause);
      setError(message);
      showToast(message, "error");
    }
  }

  function applyCoupon() {
    setAutoApplyBest(false);
    setAppliedCouponCode(couponCode.trim());
    setQuoteVersion((value) => value + 1);
  }

  function removeCoupon() {
    setCouponCode("");
    setAppliedCouponCode("");
    setAutoApplyBest(false);
    setQuoteVersion((value) => value + 1);
  }

  function selectCoupon(code: string) {
    setCouponCode(code);
    setAppliedCouponCode(code);
    setAutoApplyBest(false);
    setShowCouponModal(false);
    setQuoteVersion((value) => value + 1);
  }

  function applyBestCoupon() {
    setCouponCode("");
    setAppliedCouponCode("");
    setAutoApplyBest(true);
    setShowCouponModal(false);
    setQuoteVersion((value) => value + 1);
  }

  async function submitOrder() {
    if (
      !session?.userId ||
      !selectedAddressId ||
      !selectedShippingMethodId ||
      !entries.length ||
      !quote ||
      quoteLoading ||
      productsError
    ) {
      return;
    }

    setLoading(true);
    setError("");
    try {
      const request: Omit<CreateOnlineOrderRequest, "checkoutRequestId"> = {
        shippingAddressId: selectedAddressId,
        shippingMethodId: selectedShippingMethodId,
        warehouseId: null,
        note: orderNote.trim() || undefined,
        couponCode: appliedCouponCode || null,
        paymentMethod: "CashOnDelivery",
        items: entries.map(({ product, quantity }) => ({
          productId: product.id,
          quantity
        }))
      };
      const { checkoutRequestId, storageKey } = await getCheckoutRequestId(
        session.userId,
        request
      );
      const order = await orderRepository.createOnlineOrder({
        ...request,
        checkoutRequestId
      });
      window.sessionStorage.removeItem(storageKey);
      clear();
      showToast("Đặt hàng thành công. Bạn sẽ thanh toán khi nhận hàng.", "success");
      router.push(
        `/dat-hang/thanh-cong?orderId=${encodeURIComponent(order.id)}&code=${encodeURIComponent(order.code)}&mock=${orderRepository.isMockMode ? "1" : "0"}`
      );
    } catch (cause) {
      const message = getApiErrorMessage(cause);
      setError(message);
      showToast(message, "error");
    } finally {
      setLoading(false);
    }
  }

  if (!authLoading && !session) {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-16 sm:px-6">
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-8 text-center shadow-sm">
          <h1 className="text-2xl font-bold text-[var(--deep)]">Đăng nhập để thanh toán</h1>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Đăng nhập để chọn địa chỉ giao hàng và đặt đơn bằng tài khoản của bạn.
          </p>
          <Link
            href="/dang-nhap"
            className="mt-5 inline-flex rounded-xl bg-[var(--green)] px-5 py-3 text-sm font-bold text-white"
          >
            Đăng nhập
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:py-10">
      <nav aria-label="Điều hướng" className="mb-5 text-xs text-[var(--muted)]">
        <Link href="/" className="hover:text-[var(--green)]">Trang chủ</Link>
        <span className="mx-2">/</span>
        <Link href="/gio-hang" className="hover:text-[var(--green)]">Giỏ hàng</Link>
        <span className="mx-2">/</span>
        <span className="font-semibold text-[var(--green)]">Thanh toán</span>
      </nav>

      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--green)]">
          Hoàn tất đơn hàng
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-[var(--deep)] sm:text-4xl">
          Giao hàng & thanh toán
        </h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Chọn nơi nhận hàng, xem lại chi phí được máy chủ xác nhận và đặt đơn.
        </p>
      </div>

      <CheckoutProgress currentStep={2} />

      {!entries.length && !loadingData ? (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-8 text-center shadow-sm">
          <h2 className="text-lg font-bold text-[var(--deep)]">Giỏ hàng đang trống</h2>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Thêm sản phẩm vào giỏ hàng trước khi thanh toán.
          </p>
          <Link
            href="/gio-hang"
            className="mt-5 inline-flex rounded-xl bg-[var(--green)] px-5 py-3 text-sm font-bold text-white"
          >
            Quay lại giỏ hàng
          </Link>
        </div>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(320px,.85fr)]">
          <section className="space-y-4">
            <section className="rounded-2xl border border-[var(--line)] bg-[var(--card)] shadow-sm">
              <header className="flex items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-4 sm:px-6">
                <div className="flex items-center gap-3">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--green)] text-sm font-bold text-white">1</span>
                  <div>
                    <h2 className="font-bold text-[var(--ink)]">Địa chỉ nhận hàng</h2>
                    <p className="mt-0.5 text-xs text-[var(--muted)]">Chọn địa chỉ bạn muốn nhận đơn.</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="text-xs font-bold text-[var(--green)] hover:underline"
                  onClick={() => showAddressForm ? setShowAddressForm(false) : startCreateAddress()}
                >
                  {showAddressForm ? "Đóng" : "+ Thêm địa chỉ"}
                </button>
              </header>

              <div className="p-5 sm:p-6">
                {loadingData ? (
                  <p role="status" className="rounded-xl bg-[#f3f8f0] p-4 text-sm text-[var(--muted)]">
                    Đang tải địa chỉ và phương thức giao hàng...
                  </p>
                ) : addresses.length ? (
                  <div className="space-y-3">
                    {addresses.map((address) => (
                      <article
                        key={address.id}
                        className={`rounded-xl border p-4 transition ${
                          selectedAddressId === address.id
                            ? "border-[var(--green)] bg-[#f2f8ef] ring-1 ring-[var(--green)]"
                            : "border-[var(--line)] hover:border-[#a9c5ad]"
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="radio"
                            name="shippingAddress"
                            aria-label={`Chọn địa chỉ của ${address.receiverName}`}
                            checked={selectedAddressId === address.id}
                            onChange={() => setSelectedAddressId(address.id)}
                            className="mt-1 accent-[var(--green)]"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-bold text-[var(--ink)]">{address.receiverName}</h3>
                              <span className="text-xs text-[var(--muted)]">{address.phone}</span>
                              {address.isDefault && (
                                <span className="rounded-full bg-[var(--mint)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--deep)]">
                                  Mặc định
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-sm leading-5 text-[var(--muted)]">
                              {address.detailAddress}, {address.ward}, {address.district}, {address.province}
                            </p>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-2 text-[11px]">
                            <button
                              type="button"
                              className="font-semibold text-[var(--green)] hover:underline"
                              onClick={() => startEditAddress(address)}
                            >
                              Chỉnh sửa
                            </button>
                            {!address.isDefault && (
                              <button
                                type="button"
                                className="text-[var(--muted)] hover:text-[var(--green)]"
                                onClick={() => void makeDefaultAddress(address.id)}
                              >
                                Đặt mặc định
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                    Bạn chưa có địa chỉ giao hàng. Vui lòng thêm địa chỉ bên dưới.
                  </p>
                )}

                {showAddressForm && (
                  <AddressModal
                    addressForm={addressForm}
                    editingAddressId={editingAddressId}
                    savingAddress={savingAddress}
                    formError={formError}
                    onUpdateField={updateAddressField}
                    onSubmit={submitAddress}
                    onCancel={() => {
                      setShowAddressForm(false);
                      setEditingAddressId(null);
                      setAddressForm(emptyAddress);
                      setFormError("");
                    }}
                  />
                )}
              </div>
            </section>

            <section className="rounded-2xl border border-[var(--line)] bg-[var(--card)] shadow-sm">
              <header className="flex items-center gap-3 border-b border-[var(--line)] px-5 py-4 sm:px-6">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--green)] text-sm font-bold text-white">2</span>
                <div>
                  <h2 className="font-bold text-[var(--ink)]">Phương thức giao hàng</h2>
                  <p className="mt-0.5 text-xs text-[var(--muted)]">Chọn phương thức phù hợp với bạn.</p>
                </div>
              </header>
              <div className="space-y-3 p-5 sm:p-6">
                {loadingData ? (
                  <p role="status" className="text-sm text-[var(--muted)]">Đang tải phương thức giao hàng...</p>
                ) : shippingMethods.length ? (
                  shippingMethods.map((method) => (
                    <label
                      key={method.id}
                      className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${
                        selectedShippingMethodId === method.id
                          ? "border-[var(--green)] bg-[#f2f8ef] ring-1 ring-[var(--green)]"
                          : "border-[var(--line)] hover:border-[#a9c5ad]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="shippingMethod"
                        value={method.id}
                        checked={selectedShippingMethodId === method.id}
                        onChange={() => setSelectedShippingMethodId(method.id)}
                        className="mt-1 accent-[var(--green)]"
                      />
                      <span className="min-w-0 flex-1">
                        <b className="text-sm text-[var(--ink)]">{method.name}</b>
                        <small className="mt-1 block text-xs leading-5 text-[var(--muted)]">
                          {method.description || `Dự kiến giao trong ${method.estimatedDays} ngày`}
                        </small>
                      </span>
                      <b className="shrink-0 text-sm text-[var(--green)]">
                        {formatCurrency(method.fee)}
                      </b>
                    </label>
                  ))
                ) : (
                  <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
                    Hiện chưa có phương thức giao hàng khả dụng.
                  </p>
                )}
              </div>
            </section>

            <section className="rounded-2xl border border-[var(--line)] bg-[var(--card)] shadow-sm">
              <header className="flex items-center gap-3 border-b border-[var(--line)] px-5 py-4 sm:px-6">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--green)] text-sm font-bold text-white">3</span>
                <div>
                  <h2 className="font-bold text-[var(--ink)]">Phương thức thanh toán</h2>
                  <p className="mt-0.5 text-xs text-[var(--muted)]">Thanh toán khi nhận hàng.</p>
                </div>
              </header>
              <label className="m-5 flex cursor-default items-start gap-3 rounded-xl border border-[var(--green)] bg-[#f2f8ef] p-4 sm:m-6">
                <input
                  type="radio"
                  name="payment"
                  checked
                  readOnly
                  aria-label="Thanh toán khi nhận hàng"
                  className="mt-1 accent-[var(--green)]"
                />
                <span>
                  <b className="text-sm text-[var(--ink)]">Thanh toán khi nhận hàng (COD)</b>
                  <small className="mt-1 block text-xs leading-5 text-[var(--muted)]">
                    Bạn thanh toán trực tiếp cho nhân viên giao hàng khi nhận đủ sản phẩm.
                  </small>
                </span>
              </label>
            </section>
          </section>

          <aside className="h-fit rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 shadow-sm lg:sticky lg:top-6 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[var(--ink)]">Đơn hàng của bạn</h2>
              <span className="rounded-full bg-[var(--mint)] px-2.5 py-1 text-[10px] font-bold text-[var(--deep)]">
                {entries.reduce((sum, entry) => sum + entry.quantity, 0)} sản phẩm
              </span>
            </div>

            {productsError && (
              <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-xs text-red-700">
                Không tải đủ sản phẩm trong giỏ. Hãy quay lại giỏ hàng và thử tải lại.
              </p>
            )}

            <div className="mt-4 max-h-64 space-y-3 overflow-y-auto pr-1">
              {entries.map(({ product, quantity }) => (
                <div className="flex items-center gap-3" key={product.id}>
                  <div
                    role="img"
                    aria-label={product.name}
                    className="h-12 w-12 shrink-0 rounded-lg border border-[var(--line)] bg-cover bg-center"
                    style={{
                      backgroundImage: `url("${product.mainImageUrl || fallbackImage}")`
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-xs font-semibold text-[var(--ink)]">{product.name}</p>
                    <p className="mt-1 text-[11px] text-[var(--muted)]">Số lượng: {quantity}</p>
                  </div>
                  <b className="shrink-0 text-xs text-[var(--ink)]">
                    {formatCurrency(product.sellingPrice * quantity)}
                  </b>
                </div>
              ))}
            </div>

            <div className="mt-5 rounded-xl border border-[var(--line)] bg-[#fafcf9] p-3.5">
              <button
                type="button"
                onClick={() => setShowCouponModal(true)}
                disabled={quoteLoading || !selectedAddressId || !selectedShippingMethodId}
                className="flex w-full items-center justify-between rounded-lg border border-[var(--green)] bg-white px-3 py-3 text-left disabled:cursor-not-allowed disabled:opacity-45"
              >
                <span>
                  <b className="block text-xs text-[var(--green)]">Mã giảm giá</b>
                  <small className="mt-1 block text-[11px] text-[var(--muted)]">
                    {quote?.couponCode
                      ? `${autoApplyBest ? "Tự động áp dụng " : "Đã áp dụng "}mã ${quote.couponCode}`
                      : "Xem mã phù hợp với đơn hàng"}
                  </small>
                </span>
                <span className="text-lg text-[var(--green)]">›</span>
              </button>
              <div className="mt-2 flex gap-2">
                <input
                  value={couponCode}
                  onChange={(event) => setCouponCode(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      applyCoupon();
                    }
                  }}
                  maxLength={50}
                  aria-label="Nhập mã giảm giá thủ công"
                  placeholder="Nhập mã giảm giá"
                  className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-white px-3 py-2.5 text-xs outline-none focus:border-[var(--green)]"
                />
                <button
                  type="button"
                  disabled={quoteLoading || !couponCode.trim() || !selectedAddressId || !selectedShippingMethodId}
                  onClick={applyCoupon}
                  className="rounded-lg border border-[var(--green)] px-3 py-2 text-xs font-bold text-[var(--green)] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Áp dụng
                </button>
              </div>
              {quote?.couponCode && (
                <button
                  type="button"
                  onClick={removeCoupon}
                  className="mt-2 text-xs text-red-600 hover:underline"
                >
                  Gỡ mã
                </button>
              )}
              {quoteLoading && (
                <p role="status" className="mt-2 text-[11px] text-[var(--muted)]">
                  Đang xác nhận giá và ưu đãi...
                </p>
              )}
              {quoteError && (
                <p role="alert" className="mt-2 text-xs text-red-700">{quoteError}</p>
              )}
            </div>

            <div className="my-5 space-y-3 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-[var(--muted)]">Tạm tính</span>
                <b>{formatCurrency(quote?.subTotal ?? subtotal)}</b>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[var(--muted)]">Giảm giá</span>
                <b className={discountAmount > 0 ? "text-[var(--green)]" : ""}>
                  {discountAmount > 0 ? `−${formatCurrency(discountAmount)}` : formatCurrency(0)}
                </b>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[var(--muted)]">Phí giao hàng</span>
                <b>{formatCurrency(shippingFee)}</b>
              </div>
            </div>

            <div className="border-t border-dashed border-[var(--line)] pt-4">
              <div className="flex items-end justify-between gap-3">
                <span className="font-bold text-[var(--ink)]">Tổng thanh toán</span>
                <b className="text-2xl font-bold text-[var(--green)]">
                  {formatCurrency(total)}
                </b>
              </div>
              {!quote && !quoteError && !loadingData && (
                <p className="mt-2 text-[11px] text-[var(--muted)]">
                  Tổng tiền sẽ được xác nhận từ máy chủ trước khi đặt hàng.
                </p>
              )}
            </div>

            {error && (
              <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-xs text-red-700">
                {error}
              </p>
            )}
            {loadingData && (
              <p role="status" className="mt-4 text-xs text-[var(--muted)]">
                Đang tải thông tin thanh toán...
              </p>
            )}
            <label className="mt-5 block text-xs font-semibold text-[var(--ink)]">
              Ghi chú giao hàng <span className="font-normal text-[var(--muted)]">(không bắt buộc)</span>
              <textarea
                value={orderNote}
                onChange={(event) => setOrderNote(event.target.value)}
                maxLength={1000}
                rows={3}
                className="mt-2 w-full resize-y rounded-xl border border-[var(--line)] bg-white p-3 text-sm font-normal outline-none focus:border-[var(--green)]"
                placeholder="Ví dụ: gọi trước khi giao..."
              />
            </label>
            <button
              type="button"
              disabled={
                loading ||
                loadingData ||
                quoteLoading ||
                !quote ||
                !entries.length ||
                productsError ||
                !selectedAddressId ||
                !selectedShippingMethodId
              }
              onClick={() => void submitOrder()}
              className="mt-4 w-full rounded-xl bg-[var(--green)] px-4 py-3.5 text-sm font-bold text-white transition hover:bg-[var(--deep)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {loading ? "Đang tạo đơn..." : "Đặt hàng · Thanh toán khi nhận"}
            </button>
            <p className="mt-3 text-center text-[11px] leading-5 text-[var(--muted)]">
              Bằng cách đặt hàng, bạn xác nhận thông tin giao nhận và tổng tiền hiển thị.
            </p>
          </aside>
        </div>
      )}
      {showCouponModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="coupon-modal-title"
          className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowCouponModal(false);
          }}
        >
          <div className="max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="coupon-modal-title" className="text-lg font-bold text-[var(--ink)]">
                  Chọn mã giảm giá
                </h2>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  Mã phù hợp được máy chủ xác nhận theo giỏ hàng hiện tại.
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setShowCouponModal(false)}
                className="rounded-lg px-2 py-1 text-xl text-[var(--muted)]"
              >
                ×
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {quote?.availableCoupons.length ? (
                quote.availableCoupons.map((coupon) => (
                  <button
                    type="button"
                    key={coupon.code}
                    onClick={() => selectCoupon(coupon.code)}
                    className="w-full rounded-xl border border-[var(--line)] p-4 text-left hover:border-[var(--green)]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span>
                        <b className="text-sm text-[var(--ink)]">{coupon.code}</b>
                        {coupon.description && (
                          <small className="mt-1 block text-xs text-[var(--muted)]">
                            {coupon.description}
                          </small>
                        )}
                      </span>
                      <b className="shrink-0 text-sm text-[var(--green)]">
                        −{formatCurrency(coupon.discountAmount)}
                      </b>
                    </div>
                    <small className="mt-2 block text-[11px] text-[var(--muted)]">
                      {coupon.discountType === "Percent"
                        ? `Giảm ${coupon.discountValue}%`
                        : `Giảm ${formatCurrency(coupon.discountValue)}`}
                      {coupon.maxDiscount
                        ? ` · Tối đa ${formatCurrency(coupon.maxDiscount)}`
                        : ""}
                      {coupon.minOrderAmount
                        ? ` · Đơn tối thiểu ${formatCurrency(coupon.minOrderAmount)}`
                        : ""}
                    </small>
                  </button>
                ))
              ) : (
                <p className="rounded-xl bg-[#f5f7f4] p-4 text-center text-xs text-[var(--muted)]">
                  Hiện chưa có mã phù hợp với đơn hàng.
                </p>
              )}
            </div>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={applyBestCoupon}
                disabled={!quote?.availableCoupons.length}
                className="flex-1 rounded-lg bg-[var(--green)] px-3 py-2.5 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-45"
              >
                Dùng mã tốt nhất
              </button>
              <button
                type="button"
                onClick={removeCoupon}
                className="rounded-lg border border-red-200 px-3 py-2.5 text-xs font-bold text-red-600"
              >
                Không dùng mã
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

// Address Modal Component
interface AddressModalProps {
  addressForm: AddressRequest;
  editingAddressId: string | null;
  savingAddress: boolean;
  formError: string;
  onUpdateField: (field: keyof AddressRequest, value: string | boolean) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
}

function AddressModal({
  addressForm,
  editingAddressId,
  savingAddress,
  formError,
  onUpdateField,
  onSubmit,
  onCancel
}: AddressModalProps) {
  const { isTracking, gpsError, startTracking, stopTracking, reverseGeocode } = useGPSTracking();
  const [reverseGeocodeResult, setReverseGeocodeResult] = useState<ReverseGeocodeResult | null>(null);
  const [isGeocoding, setIsGeocoding] = useState(false);

  const handleGPSTrack = async () => {
    if (isTracking) {
      stopTracking();
      setReverseGeocodeResult(null);
      return;
    }

    setIsGeocoding(true);
    setReverseGeocodeResult(null);

    // First get current position
    if (!navigator.geolocation) {
      alert("Trình duyệt không hỗ trợ định vị GPS.");
      setIsGeocoding(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const coords = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude
        };

        const result = await reverseGeocode(coords);
        if (result) {
          setReverseGeocodeResult(result);
          // Auto-fill the form
          onUpdateField("province", result.province);
          onUpdateField("district", result.district);
          onUpdateField("ward", result.ward);
          onUpdateField("detailAddress", result.detailAddress);
        }
        setIsGeocoding(false);
      },
      (error) => {
        setIsGeocoding(false);
        switch (error.code) {
          case error.PERMISSION_DENIED:
            alert("Bạn đã từ chối quyền truy cập vị trí. Vui lòng cho phép trong cài đặt trình duyệt.");
            break;
          case error.POSITION_UNAVAILABLE:
            alert("Không thể xác định vị trí. Vui lòng thử lại.");
            break;
          case error.TIMEOUT:
            alert("Yêu cầu vị trí hết thời gian. Vui lòng thử lại.");
            break;
          default:
            alert("Đã xảy ra lỗi khi lấy vị trí GPS.");
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0
      }
    );
  };

  // Apply reverse geocode result when user confirms
  const applyReverseGeocode = () => {
    if (reverseGeocodeResult) {
      onUpdateField("province", reverseGeocodeResult.province);
      onUpdateField("district", reverseGeocodeResult.district);
      onUpdateField("ward", reverseGeocodeResult.ward);
      onUpdateField("detailAddress", reverseGeocodeResult.detailAddress);
      setReverseGeocodeResult(null);
    }
  };

  return (
    <>
      {/* Modal Overlay */}
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
        onClick={onCancel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="address-modal-title"
      >
        {/* Modal Content */}
        <div
          className="w-full max-w-md rounded-2xl bg-white shadow-xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Modal Header */}
          <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
            <h3 id="address-modal-title" className="text-lg font-bold text-[var(--deep)]">
              {editingAddressId ? "Chỉnh sửa địa chỉ" : "Thêm địa chỉ mới"}
            </h3>
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg p-1 text-[var(--muted)] hover:bg-[var(--line)] hover:text-[var(--ink)] transition"
              aria-label="Đóng modal"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Modal Body */}
          <form onSubmit={onSubmit} className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
            {/* GPS Tracking Button */}
            <div className="rounded-xl border border-[var(--line)] bg-[#f7faf5] p-4">
              <button
                type="button"
                onClick={handleGPSTrack}
                disabled={isGeocoding || savingAddress}
                className="w-full flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed
                  {isTracking ? 'bg-[var(--green)] text-white' : 'bg-white text-[var(--ink)] border border-[var(--line)] hover:bg-[#f2f8ef]'}">
                {isGeocoding ? (
                  <>
                    <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Đang xác định vị trí...
                  </>
                ) : isTracking ? (
                  <>
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 12a7.975 7.975 0 01-2.343 6.657z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                    Đang theo dõi vị trí - Nhấn để dừng
                  </>
                ) : (
                  <>
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 12a7.975 7.975 0 01-2.343 6.657z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                    Dùng GPS xác định vị trí hiện tại
                  </>
                )}
              </button>
              {gpsError && (
                <p className="mt-2 text-xs text-red-600 text-center">{gpsError}</p>
              )}
              {reverseGeocodeResult && (
                <div className="mt-3 rounded-lg border border-[var(--green)] bg-[#f2f8ef] p-3">
                  <p className="text-xs font-semibold text-[var(--green)]">Đã tìm thấy vị trí:</p>
                  <p className="mt-1 text-xs text-[var(--ink)]">
                    {reverseGeocodeResult.detailAddress}, {reverseGeocodeResult.ward}, {reverseGeocodeResult.district}, {reverseGeocodeResult.province}
                  </p>
                  <button
                    type="button"
                    onClick={applyReverseGeocode}
                    className="mt-2 w-full rounded-lg bg-[var(--green)] px-3 py-1.5 text-xs font-bold text-white hover:bg-[var(--deep)]"
                  >
                    Áp dụng địa chỉ này
                  </button>
                </div>
              )}
            </div>

            {/* Address Form Fields */}
            <div className="grid gap-3 sm:grid-cols-2">
              {([
                ["receiverName", "Tên người nhận"],
                ["phone", "Số điện thoại"],
                ["ward", "Phường / xã"],
                ["detailAddress", "Địa chỉ chi tiết"]
              ] as const).map(([field, label]) => (
                <label className={field === "detailAddress" ? "sm:col-span-2" : ""} key={field}>
                  <span className="text-xs font-semibold text-[var(--ink)]">{label}</span>
                  <input
                    required
                    value={addressForm[field]}
                    onChange={(event) => onUpdateField(field, event.target.value)}
                    className={inputClassName}
                  />
                </label>
              ))}
              <label>
                <span className="text-xs font-semibold text-[var(--ink)]">Tỉnh / thành phố</span>
                <input
                  required
                  value={addressForm.province}
                  onChange={(event) => onUpdateField("province", event.target.value)}
                  className={inputClassName}
                >
                  {/* <option value="">Chọn tỉnh / thành phố</option>
                  {Object.keys(addressRegions).map((province) => (
                    <option key={province} value={province}>{province}</option>
                  ))} */}
                </input>
              </label>
              <label>
                <span className="text-xs font-semibold text-[var(--ink)]">Quận / huyện</span>
                <input
                  required
                  disabled={!addressForm.province}
                  value={addressForm.district}
                  onChange={(event) => onUpdateField("district", event.target.value)}
                  className={inputClassName}
                >
                  {/* <option value="">Chọn quận / huyện</option>
                  {(addressRegions[addressForm.province] ?? []).map((district) => (
                    <option key={district} value={district}>{district}</option>
                  ))} */}
                </input>
              </label>
            </div>

            {formError && (
              <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">
                {formError}
              </p>
            )}

            <label className="flex items-center gap-2 text-xs text-[var(--ink)]">
              <input
                type="checkbox"
                checked={addressForm.isDefault}
                onChange={(event) => onUpdateField("isDefault", event.target.checked)}
              />
              Đặt làm địa chỉ mặc định
            </label>

            {/* Modal Footer */}
            <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--line)]">
              <button
                type="submit"
                disabled={savingAddress}
                className="flex-1 rounded-xl bg-[var(--green)] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
              >
                {savingAddress ? "Đang lưu..." : editingAddressId ? "Cập nhật địa chỉ" : "Lưu địa chỉ"}
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="flex-1 rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm font-bold text-[var(--muted)] hover:bg-[var(--line)]"
              >
                Hủy
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
