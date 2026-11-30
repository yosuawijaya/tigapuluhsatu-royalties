const IDR_FORMATTER = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 0,
});

const NUMBER_FORMATTER = new Intl.NumberFormat("id-ID");

const PERIOD_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const DATE_SHORT_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const CURRENCY_FORMATTERS = new Map<string, Intl.NumberFormat>();

export function formatIDR(amount: number | null | undefined): string {
  const num = Number.isFinite(Number(amount)) ? Math.round(Number(amount)) : 0;
  const formatted = IDR_FORMATTER.format(Math.abs(num));
  return num < 0 ? `-Rp${formatted}` : `Rp${formatted}`;
}

export function formatNumber(value: number | null | undefined): string {
  const num = Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0;
  return NUMBER_FORMATTER.format(num);
}

export function formatCurrency(
  amount: number | null | undefined,
  currency: string = "IDR"
): string {
  const code = (currency || "IDR").toUpperCase();
  if (code === "IDR") {
    return formatIDR(amount);
  }
  const num = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  try {
    let fmt = CURRENCY_FORMATTERS.get(code);
    if (!fmt) {
      fmt = new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: code,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      CURRENCY_FORMATTERS.set(code, fmt);
    }
    return fmt.format(num);
  } catch {
    return `${code} ${num.toFixed(2)}`;
  }
}

export function formatPercent(value: number | null | undefined): string {
  const num = Number.isFinite(Number(value)) ? Number(value) : 0;
  return `${Number.isInteger(num) ? num : num.toFixed(1)}%`;
}

export function formatPeriodLabel(period: string): string {
  if (!/^\d{4}-\d{2}$/.test(period)) return period;
  const [year, month] = period.split("-").map(Number);
  return PERIOD_FORMATTER.format(new Date(Date.UTC(year, month - 1, 1)));
}

export function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return DATE_SHORT_FORMATTER.format(d);
}
