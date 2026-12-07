import Link from "next/link";
import { CheckoutProgress } from "../../../../components/(user)/checkout/checkout-progress";
import { Suspense } from "react";

type SuccessPageProps = {
  searchParams: Promise<{
    orderId?: string;
    code?: string;
    mock?: string;
  }>;
};

async function SuccessPageContent({ searchParams }: SuccessPageProps) {
  const { orderId, code, mock } = await searchParams;
  const isMockOrder = mock === "1";

  return (
    <main className="mx-auto min-h-[650px] w-full max-w-3xl flex-1 px-4 sm:px-6">
      {/* <CheckoutProgress currentStep={3} /> */}
      <section className="rounded-3xl border border-[var(--line)] bg-[var(--card)] px-6 py-10 text-center shadow-sm sm:px-12 sm:py-14">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-[var(--mint)] text-3xl font-bold text-[var(--green)]">
          ✓
        </div>
        <span className="mt-5 block text-[10px] font-extrabold tracking-[0.2em] text-[var(--green)]">
          ĐẶT HÀNG THÀNH CÔNG
        </span>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[var(--deep)] sm:text-4xl">
          Cảm ơn bạn đã đặt hàng!
        </h1>
        <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-[var(--muted)]">
          Đơn hàng đã được tiếp nhận. Bạn sẽ thanh toán khi nhận hàng (COD); trạng thái xử lý sẽ được cập nhật trong tài khoản.
        </p>

        {code && (
          <div className="mx-auto mt-7 max-w-md rounded-2xl border border-[var(--line)] bg-[#f7faf5] p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
              Mã đơn hàng
            </p>
            <p className="mt-1 text-xl font-extrabold text-[var(--green)]">{code}</p>
          </div>
        )}

        {isMockOrder && (
          <p className="mx-auto mt-5 max-w-md rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800">
            Đây là đơn minh họa trong chế độ mock; dữ liệu chưa được lưu vào API và không xuất hiện trong lịch sử đơn hàng.
          </p>
        )}

        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          {orderId && !isMockOrder && (
            <Link
              className="inline-flex justify-center rounded-xl bg-[var(--green)] px-5 py-3 text-sm font-bold text-white hover:bg-[var(--deep)]"
              href={`/tai-khoan/don-hang/${encodeURIComponent(orderId)}`}
            >
              Xem chi tiết đơn hàng
            </Link>
          )}
          <Link
            className="inline-flex justify-center rounded-xl border border-[var(--line)] px-5 py-3 text-sm font-bold text-[var(--green)] hover:bg-[#f4f8f2]"
            href="/tai-khoan#don-hang"
          >
            Xem đơn hàng của tôi
          </Link>
        </div>
        <Link className="mt-5 inline-block text-sm font-semibold text-[var(--green)] hover:underline" href="/san-pham">
          Tiếp tục mua sắm →
        </Link>
      </section>
    </main>
  );
}

export default async function SuccessPage({ searchParams }: SuccessPageProps) {
  return (
    <main className="mx-auto max-w-7xl w-full flex-1 px-4 py-10 sm:px-6 sm:py-16">
      <CheckoutProgress currentStep={3} />
      <section className="rounded-3xl px-6 text-center sm:px-12">
        <Suspense fallback={<div className="mx-auto min-h-[650px] w-full max-w-3xl flex-1 px-4 sm:px-6 flex items-center justify-center"><p className="text-[var(--muted)]">Đang tải...</p></div>}>
          <SuccessPageContent searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  );
}