"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CheckoutProgress } from "../../../components/(user)/checkout/checkout-progress";
import { CartItem } from "../../../components/(user)/cart/cart-item";
import { CartSummary } from "../../../components/(user)/cart/cart-summary";
import { formatCurrency } from "../../../lib/formatters";
import { useCart } from "../../../providers/cart-provider";
import { productRepository } from "../../../services/products/product.repository";
import type { Product } from "../../../types/api";

export default function CartPage() {
  const { cart, update, remove } = useCart();
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productsError, setProductsError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const productIds = Object.keys(cart);
    let active = true;
    const timer = window.setTimeout(() => {
      if (!productIds.length) {
        setProducts([]);
        setProductsError(false);
        setLoadingProducts(false);
        return;
      }

      setLoadingProducts(true);
      setProductsError(false);
      void Promise.allSettled(
        productIds.map((id) => productRepository.getProductById(id))
      ).then((results) => {
        if (!active) return;
        setProducts(
          results.flatMap((result) =>
            result.status === "fulfilled" ? [result.value] : []
          )
        );
        setProductsError(results.some((result) => result.status === "rejected"));
        setLoadingProducts(false);
      });
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [cart, reloadKey]);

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
  const itemCount = Object.values(cart).reduce(
    (total, quantity) => total + quantity,
    0
  );

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:py-10">
      <nav aria-label="Điều hướng" className="mb-5 text-xs text-[var(--muted)]">
        <Link href="/" className="hover:text-[var(--green)]">Trang chủ</Link>
        <span className="mx-2">/</span>
        <span className="font-semibold text-[var(--green)]">Giỏ hàng</span>
      </nav>

      <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--green)]">
            Mua sắm nông sản
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[var(--deep)] sm:text-4xl">
            Giỏ hàng
          </h1>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Kiểm tra sản phẩm và số lượng trước khi đặt hàng.
          </p>
        </div>
        <span className="rounded-full bg-[var(--mint)] px-3 py-1.5 text-xs font-bold text-[var(--deep)]">
          {itemCount} sản phẩm
        </span>
      </div>

      <CheckoutProgress currentStep={1} />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(300px,.8fr)]">
        <section className="overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--card)] shadow-sm">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-4 sm:px-6">
            <div>
              <h2 className="font-extrabold text-[var(--ink)]">Sản phẩm trong giỏ</h2>
              <p className="mt-1 text-xs text-[var(--muted)]">
                Giá được xác nhận lại ở bước thanh toán.
              </p>
            </div>
            <span className="rounded-lg bg-[#f3f7f1] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[var(--green)]">
              {entries.length} mặt hàng
            </span>
          </div>

          <div className="px-4 sm:px-6">
            {loadingProducts ? (
              <div role="status" className="py-16 text-center text-sm text-[var(--muted)]">
                Đang tải sản phẩm trong giỏ hàng...
              </div>
            ) : entries.length ? (
              <>
                {productsError && (
                  <div
                    role="alert"
                    className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
                  >
                    Một số sản phẩm không tải được. Hãy thử tải lại trước khi thanh toán.
                    <button
                      type="button"
                      onClick={() => setReloadKey((value) => value + 1)}
                      className="ml-2 font-bold underline"
                    >
                      Tải lại
                    </button>
                  </div>
                )}
                {entries.map(({ product, quantity }) => (
                  <CartItem
                    key={product.id}
                    product={product}
                    quantity={quantity}
                    onUpdate={(next) => update(product.id, next)}
                    onRemove={() => remove(product.id)}
                  />
                ))}
              </>
            ) : productsError ? (
              <div className="py-16 text-center">
                <p role="alert" className="text-sm text-red-700">
                  Không thể tải sản phẩm trong giỏ hàng.
                </p>
                <button
                  type="button"
                  onClick={() => setReloadKey((value) => value + 1)}
                  className="mt-3 text-sm font-bold text-[var(--green)] underline"
                >
                  Thử tải lại
                </button>
              </div>
            ) : (
              <div className="py-16 text-center">
                <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[#f1f8ee] text-2xl text-[var(--green)]">
                  ◇
                </div>
                <h2 className="mt-4 font-bold text-[var(--deep)]">Giỏ hàng đang trống</h2>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  Chọn thêm nông sản bạn yêu thích để bắt đầu đặt hàng.
                </p>
                <Link
                  className="mt-5 inline-flex rounded-xl bg-[var(--green)] px-5 py-3 text-sm font-bold text-white hover:bg-[var(--deep)]"
                  href="/san-pham"
                >
                  Khám phá sản phẩm
                </Link>
              </div>
            )}
          </div>

          {entries.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] bg-[#fbfdf9] px-5 py-4 sm:px-6">
              <Link
                href="/san-pham"
                className="text-sm font-semibold text-[var(--green)] hover:underline"
              >
                ← Tiếp tục mua sắm
              </Link>
              <p className="text-xs text-[var(--muted)]">
                Tạm tính: <b className="text-[var(--ink)]">{formatCurrency(subtotal)}</b>
              </p>
            </div>
          )}
        </section>

        <CartSummary
          subtotal={subtotal}
          disabled={!entries.length || loadingProducts || productsError}
          onCheckout={() => router.push("/dat-hang")}
        />
      </div>
    </main>
  );
}
