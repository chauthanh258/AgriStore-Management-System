"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useToast } from "./toast-provider";
import type { Product } from "../types/api";

type Cart = Record<string, number>;
type CartContextValue = {
  cart: Cart;
  count: number;
  add: (product: Product, quantity?: number) => void;
  update: (productId: string, quantity: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);
const storageKey = "agristore_cart";

function readCart(): Cart {
  if (typeof window === "undefined") return {};
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(storageKey) ?? "{}");
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) return {};

    return Object.fromEntries(
      Object.entries(stored).filter(
        ([productId, quantity]) =>
          productId.trim().length > 0 &&
          typeof quantity === "number" &&
          Number.isFinite(quantity) &&
          quantity > 0
      )
    );
  } catch {
    return {};
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const showToast = useToast();
  const [cart, setCart] = useState<Cart>({});

  useEffect(() => {
    const timer = window.setTimeout(() => setCart(readCart()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  const updateState = (next: Cart) => {
    setCart(next);
    window.localStorage.setItem(storageKey, JSON.stringify(next));
  };
  const value = useMemo<CartContextValue>(() => ({
    cart,
    count: Object.values(cart).reduce((total, quantity) => total + quantity, 0),
    add: (product, quantity = 1) => {
      updateState({ ...cart, [product.id]: (cart[product.id] ?? 0) + quantity });
      showToast(`Đã thêm ${product.name} vào giỏ hàng.`, "success");
    },
    update: (productId, quantity) => {
      const nextQuantity = Math.max(1, quantity);
      if (cart[productId] !== nextQuantity) {
        updateState({ ...cart, [productId]: nextQuantity });
        showToast("Đã cập nhật số lượng sản phẩm.", "info");
      }
    },
    remove: (productId) => {
      const next = { ...cart };
      delete next[productId];
      updateState(next);
      showToast("Đã xóa sản phẩm khỏi giỏ hàng.", "info");
    },
    clear: () => updateState({}),
  }), [cart, showToast]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const value = useContext(CartContext);
  if (!value) throw new Error("useCart must be used inside CartProvider");
  return value;
}
