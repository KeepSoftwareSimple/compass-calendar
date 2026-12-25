/**
 * Monthly cost of taking paid sessions on each tool, for the fee calculator
 * on /for/consultants. Rates come from each company's own pages, checked
 * December 25, 2026 (sources are listed on the page). Keep them in sync.
 */
const STRIPE_PERCENT = 0.029;
const STRIPE_FIXED = 0.3;

export const CONSULTANT_FEE_TOOLS = [
  "compass",
  "topmate",
  "tidycal",
  "calendly",
] as const;
export type ConsultantFeeTool = (typeof CONSULTANT_FEE_TOOLS)[number];

/** Estimated host cost in a month: plan and merchant-borne fees only. */
export function monthlyFees(
  tool: ConsultantFeeTool,
  price: number,
  sessions: number,
  compassMonthly: number,
): number {
  const p = Math.max(0, price) || 0;
  const n = Math.max(0, Math.floor(sessions)) || 0;
  const volume = p * n;
  const stripe =
    p === 0 || n === 0 ? 0 : volume * STRIPE_PERCENT + n * STRIPE_FIXED;
  switch (tool) {
    case "compass":
      return compassMonthly + stripe;
    // 10% commission on your own link plus at least a 3% payment charge
    // outside India. Topmate's gateway replaces Stripe's fee.
    case "topmate":
      return volume * 0.13;
    // TidyCal Free adds its 1% platform fee to the guest's total. Estimate
    // Stripe processing on the full charge; the platform fee is not a host
    // expense.
    case "tidycal":
      return stripe + volume * 0.01 * STRIPE_PERCENT;
    // Payments need Standard: $12 a seat a month, billed monthly.
    case "calendly":
      return 12 + stripe;
  }
}

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

function showFees(calc: HTMLFormElement) {
  const field = (name: string) =>
    Number(
      calc.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.value,
    );
  const price = field("price");
  const sessions = field("sessions");
  const compassMonthly = Number(calc.dataset.compassMonthly);
  for (const tool of CONSULTANT_FEE_TOOLS) {
    const fees = monthlyFees(tool, price, sessions, compassMonthly);
    for (const cell of calc.querySelectorAll(`[data-fee="${tool}"]`)) {
      cell.textContent = money.format(fees);
    }
    for (const cell of calc.querySelectorAll(`[data-fee-year="${tool}"]`)) {
      cell.textContent = money.format(fees * 12);
    }
  }
}

/** Recalculate the fee table on /for/consultants as the visitor types. */
export function wireFeeCalculator(root: ParentNode = document) {
  const calc = root.querySelector<HTMLFormElement>("form[data-fee-calc]");
  if (!calc) return;
  calc.addEventListener("input", () => showFees(calc));
  calc.addEventListener("submit", (event) => event.preventDefault());
  showFees(calc);
}
