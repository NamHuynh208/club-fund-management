import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { Badge, Card, Empty, Input, PageHeader, Select, Spinner } from "../../components/ui";
import { dt, vnd } from "../../lib/format";

type Item = {
  id: number;
  amount: number;
  content: string;
  occurred_at: string;
  source: string;
  status: string;
  status_display: string;
  member: string | null;
  period: string | null;
  note: string;
};

const STATUS_TONE: Record<string, "ok" | "warn" | "bad" | "mute"> = {
  matched: "ok",
  review: "warn",
  unmatched: "bad",
  ignored: "mute",
};

export default function History() {
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");

  const { data, isLoading } = useQuery<{ items: Item[] }>({
    queryKey: ["tx-history", status, q],
    queryFn: () => {
      const sp = new URLSearchParams();
      if (status) sp.set("status", status);
      if (q.trim()) sp.set("q", q.trim());
      return api(`/treasurer/transactions/history?${sp}`);
    },
  });

  return (
    <div>
      <PageHeader title="Transaction History" sub="All money received by the fund account, including matched and ignored transactions." />

      <div className="mb-4 flex flex-wrap gap-2">
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-auto">
          <option value="">All statuses</option>
          <option value="matched">Matched</option>
          <option value="review">Needs review</option>
          <option value="unmatched">Unmatched</option>
          <option value="ignored">Ignored</option>
        </Select>
        <Input
          placeholder="Search by transfer note or member name…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="max-w-md flex-1"
        />
      </div>

      {isLoading ? (
        <Spinner />
      ) : !data || data.items.length === 0 ? (
        <Empty>No transactions match the filter.</Empty>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Time</th>
                  <th className="text-right">Amount</th>
                  <th>Note</th>
                  <th>Member / Period</th>
                  <th>Source</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((t) => (
                  <tr key={t.id}>
                    <td className="num whitespace-nowrap text-sm">{dt(t.occurred_at)}</td>
                    <td className="num whitespace-nowrap text-right font-bold">{vnd(t.amount)}</td>
                    <td className="mono max-w-72 truncate text-sm" title={t.content}>
                      {t.content || "(empty)"}
                      {t.note && <span className="block font-sans text-xs text-[var(--bad-fg)]">{t.note}</span>}
                    </td>
                    <td className="text-sm">
                      {t.member ?? "—"}
                      {t.period && <span className="block text-xs text-[var(--muted)]">{t.period}</span>}
                    </td>
                    <td className="text-xs uppercase tracking-wide text-[var(--muted)]">{t.source}</td>
                    <td>
                      <Badge tone={STATUS_TONE[t.status] ?? "mute"}>{t.status_display}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
