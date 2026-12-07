import type { Product } from "../../../types/api";
import { fallbackImage, formatCurrency } from "../../../lib/formatters";

export function CartItem({
  product,
  quantity,
  onUpdate,
  onRemove
}: {
  product: Product;
  quantity: number;
  onUpdate: (quantity: number) => void;
  onRemove: () => void;
}) {
  return (
    <article className="grid grid-cols-[64px_minmax(0,1fr)] items-center gap-3 border-t border-[var(--line)] py-4 sm:grid-cols-[72px_minmax(0,1fr)_auto] md:grid-cols-[80px_minmax(0,1fr)_90px_112px_100px_28px] md:gap-4">
      <div
        role="img"
        aria-label={product.name}
        className="h-16 rounded-lg border border-[var(--line)] bg-cover bg-center sm:h-[72px] md:h-20"
        style={{
          backgroundImage: `url("${product.mainImageUrl || fallbackImage}")`
        }}
      />
      <div className="min-w-0">
        <h3 className="line-clamp-2 text-sm font-bold text-[var(--ink)]">{product.name}</h3>
        <small className="mt-1 block text-xs text-[var(--muted)]">
          Đơn vị: {product.unitName}
        </small>
        <div className="mt-3 flex items-center gap-3 md:hidden">
          <div className="inline-flex items-center rounded-lg border border-[var(--line)]">
            <button
              type="button"
              aria-label={`Giảm số lượng ${product.name}`}
              disabled={quantity <= 1}
              onClick={() => onUpdate(quantity - 1)}
              className="px-2.5 py-1.5 text-[var(--muted)] disabled:opacity-40"
            >
              −
            </button>
            <span className="min-w-8 text-center text-xs font-bold">{quantity}</span>
            <button
              type="button"
              aria-label={`Tăng số lượng ${product.name}`}
              onClick={() => onUpdate(quantity + 1)}
              className="px-2.5 py-1.5 text-[var(--green)]"
            >
              +
            </button>
          </div>
          <button
            type="button"
            onClick={onRemove}
            className="text-xs font-semibold text-red-600 hover:underline"
          >
            Xóa
          </button>
        </div>
      </div>
      <b className="hidden text-sm md:block">
        {formatCurrency(product.sellingPrice)}
      </b>
      <div className="hidden items-center rounded-lg border border-[var(--line)] md:flex">
        <button
          type="button"
          aria-label={`Giảm số lượng ${product.name}`}
          disabled={quantity <= 1}
          className="px-2 py-1 text-[var(--muted)] disabled:opacity-40"
          onClick={() => onUpdate(quantity - 1)}
        >
          −
        </button>
        <span className="min-w-8 text-center text-sm font-bold">{quantity}</span>
        <button
          type="button"
          aria-label={`Tăng số lượng ${product.name}`}
          className="px-2 py-1 text-[var(--green)]"
          onClick={() => onUpdate(quantity + 1)}
        >
          +
        </button>
      </div>
      <b className="justify-self-end text-sm font-extrabold text-[var(--green)] sm:col-start-3 md:col-auto">
        {formatCurrency(product.sellingPrice * quantity)}
      </b>
      <button
        type="button"
        aria-label={`Xóa ${product.name} khỏi giỏ`}
        onClick={onRemove}
        className="hidden text-lg text-[var(--muted)] transition hover:text-red-600 md:block"
      >
        ×
      </button>
    </article>
  );
}
