import { formatCurrency } from "../../../lib/formatters";

export function CartSummary({
  subtotal,
  disabled,
  onCheckout
}: {
  subtotal: number;
  disabled: boolean;
  onCheckout: () => void;
}) {
  return (
    <aside className="h-fit rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 shadow-sm lg:sticky lg:top-6 sm:p-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-extrabold text-[var(--ink)]">Tóm tắt đơn hàng</h2>
        <span className="rounded-full bg-[var(--mint)] px-2.5 py-1 text-[10px] font-bold text-[var(--deep)]">
          {subtotal > 0 ? "ĐANG TẠM TÍNH" : "GIỎ TRỐNG"}
        </span>
      </div>
      <div className="mt-6 space-y-4 text-sm">
        <div className="flex justify-between gap-4">
          <span className="text-[var(--muted)]">Tạm tính</span>
          <b>{formatCurrency(subtotal)}</b>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-[var(--muted)]">Phí giao hàng</span>
          <span className="text-right text-xs text-[var(--muted)]">
            Tính ở bước thanh toán
          </span>
        </div>
      </div>
      <div className="my-5 border-t border-dashed border-[var(--line)]" />
      <div className="flex items-end justify-between gap-3">
        <span className="font-bold text-[var(--ink)]">Tạm tính</span>
        <b className="text-2xl font-extrabold tracking-tight text-[var(--green)]">
          {formatCurrency(subtotal)}
        </b>
      </div>
      <p className="mt-3 text-xs leading-5 text-[var(--muted)]">
        Phí giao hàng và mã giảm giá sẽ được xác nhận ở bước thanh toán.
      </p>
      <button
        type="button"
        disabled={disabled}
        onClick={onCheckout}
        className="mt-5 w-full rounded-xl bg-[var(--green)] px-4 py-3.5 text-sm font-extrabold text-white transition hover:bg-[var(--deep)] disabled:cursor-not-allowed disabled:opacity-45"
      >
        Tiến hành thanh toán <span aria-hidden="true">→</span>
      </button>
      <p className="mt-3 text-center text-[11px] text-[var(--muted)]">
        Chưa bị tính phí cho đến khi bạn xác nhận đặt hàng
      </p>
    </aside>
  );
}
