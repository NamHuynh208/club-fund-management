export const vnd = (n: number) => (n ?? 0).toLocaleString("en-US") + " VND";
export const vndShort = (n: number) => {
  if (Math.abs(n) >= 1_000_000_000) return (n / 1_000_000_000).toLocaleString("en-US", { maximumFractionDigits: 1 }) + "B";
  if (Math.abs(n) >= 1_000_000) return (n / 1_000_000).toLocaleString("en-US", { maximumFractionDigits: 1 }) + "M";
  if (Math.abs(n) >= 1_000) return Math.round(n / 1_000) + "k";
  return String(n ?? 0);
};
export const dt = (s: string) => new Date(s).toLocaleString("en-GB");
export const day = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-GB") : "");
export const month = (s: string) => {
  const [y, m] = s.split("-");
  return `${Number(m)}/${y.slice(2)}`;
};
