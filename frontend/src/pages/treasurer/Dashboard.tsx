import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { Card, CardHeader, Empty, Spinner, StatCard } from "../../components/ui";
import { month, vnd, vndShort } from "../../lib/format";

/** The fund tracks money collected only; expenses are not part of it. */
type Overview = {
  collected: number;
  review_count: number;
  unpaid_count: number;
  member_count: number;
  monthly: { month: string; collected: number }[];
};

/** Collected per month: one flat bar each, with the amount under it. */
function MonthlyChart({ data }: { data: Overview["monthly"] }) {
  const max = Math.max(1, ...data.map((d) => d.collected));
  return (
    <div className="flex items-end justify-between gap-2 px-5 pb-5 pt-6 sm:gap-4">
      {data.map((d) => (
        <div key={d.month} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
          <div className="flex h-36 w-full items-end justify-center">
            <div
              className="w-full max-w-10 rounded-t-md bg-[var(--brand-600)]"
              style={{ height: `${Math.max(2, (d.collected / max) * 100)}%` }}
              title={`${month(d.month)}: ${vnd(d.collected)}`}
            />
          </div>
          <span className="num text-xs font-semibold text-[var(--text)]">{vndShort(d.collected)}</span>
          <span className="text-[11px] text-[var(--muted)]">{month(d.month)}</span>
        </div>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const { data, isLoading } = useQuery<Overview>({
    queryKey: ["overview"],
    queryFn: () => api("/treasurer/overview"),
  });

  if (isLoading) return <Spinner />;
  if (!data) return <Empty>Couldn't load the data.</Empty>;

  const thisMonth = data.monthly[data.monthly.length - 1]?.collected ?? 0;
  const attention = data.review_count + data.unpaid_count;

  return (
    <div>
      <h1 className="mb-5 text-2xl font-bold tracking-tight">Dashboard</h1>

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Total collected" value={vnd(data.collected)} hint="All periods" tone="ok" />
        <StatCard label="Collected this month" value={vnd(thisMonth)} />
        <StatCard
          label="Needs attention"
          value={attention}
          hint={`${data.review_count} pending transactions · ${data.unpaid_count} unpaid invoices`}
          tone={data.review_count > 0 ? "warn" : "default"}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[3fr_2fr]">
        <Card>
          <CardHeader title="Collected by month" sub="Last 6 months" />
          <MonthlyChart data={data.monthly} />
        </Card>

        <Card>
          <CardHeader title="To do" />
          <div className="divide-y divide-[var(--border)]">
            <Link to="/thu-quy/giao-dich" className="flex items-center justify-between px-5 py-3.5 no-underline hover:bg-[var(--brand-50)]">
              <span className="text-sm font-medium">Pending transactions</span>
              <span className={`num rounded-md border px-2 py-0.5 text-sm font-bold ${data.review_count > 0 ? "border-[var(--warn-fg)] bg-[var(--warn-bg)] text-[var(--warn-fg)]" : "border-[var(--border)] text-[var(--muted)]"}`}>
                {data.review_count}
              </span>
            </Link>
            <Link to="/thu-quy/ky" className="flex items-center justify-between px-5 py-3.5 no-underline hover:bg-[var(--brand-50)]">
              <span className="text-sm font-medium">Unpaid invoices</span>
              <span className="num text-sm font-bold">{data.unpaid_count}</span>
            </Link>
            <Link to="/thu-quy/thanh-vien" className="flex items-center justify-between px-5 py-3.5 no-underline hover:bg-[var(--brand-50)]">
              <span className="text-sm font-medium">Active members</span>
              <span className="num text-sm font-bold">{data.member_count}</span>
            </Link>
            <Link to="/thu-quy/ky" className="block px-5 py-3.5 text-sm font-semibold text-[var(--brand-800)] no-underline hover:bg-[var(--brand-50)]">
              + New collection period
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
