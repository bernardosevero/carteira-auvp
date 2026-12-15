// pt-BR display formatting shared by the screens.

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
/** Fund shares cost around R$ 1, so their price needs more than cents. */
const cota = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 6,
});

export function formatBRL(value: number | null | undefined): string {
  return value === null || value === undefined ? "—" : brl.format(value);
}

/** 1.003609054 → "R$ 1,003609". */
export function formatCota(value: number): string {
  return cota.format(value);
}

/** 0.3 → "30%"; fractions are 0–1. */
export function formatPct(fraction: number | null | undefined, maxDecimals = 1): string {
  if (fraction === null || fraction === undefined) return "—";
  return `${(fraction * 100).toLocaleString("pt-BR", { maximumFractionDigits: maxDecimals })}%`;
}

/** Deviation in percentage points with sign: 0.021 → "+2,1 pp". */
export function formatPp(fraction: number, maxDecimals = 1): string {
  const pp = Math.round(fraction * 100 * 10 ** maxDecimals) / 10 ** maxDecimals;
  const sign = pp > 0 ? "+" : pp < 0 ? "−" : "";
  return `${sign}${Math.abs(pp).toLocaleString("pt-BR", { maximumFractionDigits: maxDecimals })} pp`;
}

/** Quantity without trailing separators: 26 → "26", 0.0827 → "0,0827". */
export function formatQuantity(value: number, maxDecimals = 8): string {
  return value.toLocaleString("pt-BR", { maximumFractionDigits: maxDecimals });
}

export function formatDateTime(date: Date | null | undefined): string {
  if (!date) return "—";
  return date.toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  });
}

/**
 * Parses a user-typed number the pt-BR way: comma = decimal, dot = thousands
 * ("1.234,5", "1.000"). Without a comma, a lone dot is a decimal point ("13.41").
 */
export function parseDecimal(input: string): number {
  const text = input.trim();
  if (text === "") return Number.NaN;
  if (text.includes(",")) return Number(text.replace(/\./g, "").replace(",", "."));
  if (/^-?\d{1,3}(\.\d{3})+$/.test(text)) return Number(text.replace(/\./g, ""));
  return Number(text);
}

/** ISO date ("2027-03-02") → "02/03/2027", without going through a time zone. */
export function formatDate(isoDate: string | null | undefined): string {
  if (!isoDate) return "—";
  const [y, m, d] = isoDate.split("-");
  return `${d}/${m}/${y}`;
}

/** Indexer + annual rate of a bond: "Prefixado 12,5% a.a.", "IPCA+ 6,25%", "95% do CDI". */
export function formatIndexerRate(
  indexer: "pre" | "ipca" | "cdi" | "selic",
  rate: number | null,
): string {
  const pct = rate === null ? null : formatPct(rate, 2);
  switch (indexer) {
    case "pre":
      return pct ? `Prefixado ${pct} a.a.` : "Prefixado";
    case "ipca":
      return pct ? `IPCA+ ${pct}` : "IPCA+";
    case "cdi":
      return pct ? `${pct} do CDI` : "CDI";
    case "selic":
      return rate ? `Selic + ${pct}` : "Selic";
  }
}
