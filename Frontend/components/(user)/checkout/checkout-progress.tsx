const steps = ["Giỏ hàng", "Giao hàng & thanh toán", "Hoàn tất"];

export function CheckoutProgress({ currentStep }: { currentStep: 1 | 2 | 3 }) {
  return (
    <ol
      aria-label="Tiến trình đặt hàng"
      className="mb-8 grid grid-cols-3 overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--card)]"
    >
      {steps.map((step, index) => {
        const stepNumber = index + 1;
        const isCurrent = stepNumber === currentStep;
        const isComplete = stepNumber < currentStep;
        return (
          <li
            key={step}
            aria-current={isCurrent ? "step" : undefined}
            className={`flex items-center justify-center gap-2 border-r border-[var(--line)] px-2 py-3 text-center text-xs last:border-r-0 sm:py-4 sm:text-sm ${
              isCurrent || isComplete
                ? "font-bold text-[var(--green)]"
                : "text-[var(--muted)]"
            }`}
          >
            <span
              className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[10px] ${
                isCurrent || isComplete
                  ? "bg-[var(--green)] text-white"
                  : "bg-[#f0f3ef] text-[var(--muted)]"
              }`}
            >
              {isComplete ? "✓" : stepNumber}
            </span>
            <span>{step}</span>
          </li>
        );
      })}
    </ol>
  );
}
