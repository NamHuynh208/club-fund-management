export const vnd = (n: number) => (n ?? 0).toLocaleString("en-US") + " VND";
export const vndShort = (n: number) => {
  if (Math.abs(n) >= 1_000_000_000) return (n / 1_000_000_000).toLocaleString("en-US", { maximumFractionDigits: 1 }) + "B";
  if (Math.abs(n) >= 1_000_000) return (n / 1_000_000).toLocaleString("en-US", { maximumFractionDigits: 1 }) + "M";
  if (Math.abs(n) >= 1_000) return Math.round(n / 1_000) + "k";
  return String(n ?? 0);
};
// Club time is Vietnam time (UTC+7) for every viewer, whatever the browser's zone.
const TZ = { timeZone: "Asia/Ho_Chi_Minh" } as const;
export const dt = (s: string) => new Date(s).toLocaleString("en-GB", TZ);
export const day = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-GB", TZ) : "");
export const month = (s: string) => {
  const [y, m] = s.split("-");
  return `${Number(m)}/${y.slice(2)}`;
};
/** Today's date (YYYY-MM-DD) in club time, for <input type="date"> defaults. */
export const today = () => new Intl.DateTimeFormat("en-CA", TZ).format(new Date());
/** Past its due date (YYYY-MM-DD) in club time. */
export const overdue = (due: string | null) => !!due && due.slice(0, 10) < today();
/** "1 item", "2 items". */
export const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
