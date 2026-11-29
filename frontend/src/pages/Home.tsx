import { useQuery } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { api } from "../lib/api";
import Layout from "../components/Layout";
import CopyButton from "../components/CopyButton";
import { Badge, Card, CardHeader, Empty, InvoiceStatusBadge, StatCard } from "../components/ui";
import { count, day, dt, overdue, vnd } from "../lib/format";

type Invoice = {
  id: number;
  period: string;
  amount: number;
  due_date: string;
  status: string;
  paid_at: string | null;
  qr_payload: string | null;
};

type Me = { id: number; full_name: string; email: string; role: string; transfer_code: string };

export default function Home() {
  const { data: me } = useQuery<Me>({ queryKey: ["me"], queryFn: () => api("/me") });
  const { data } = useQuery<{ invoices: Invoice[]; bank: { account_no: string; account_name: string } }>({
    queryKey: ["my-invoices"],
    queryFn: () => api("/me/invoices"),
  });
  if (!me || !data) return null;

  const pending = data.invoices.filter((i) => i.status === "pending");
  const paid = data.invoices.filter((i) => i.status === "paid");
  const paidTotal = paid.reduce((s, i) => s + i.amount, 0);
  const owedTotal = pending.reduce((s, i) => s + i.amount, 0);

  return (
    <Layout wide>
      <div className="mb-6">
        <p className="label-caps">Member Page</p>
        <h1 className="text-2xl font-bold tracking-tight">Hello, {me.full_name}</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Your transfer code: <code className="bg-[var(--brand-50)] px-1.5 py-0.5 font-bold text-[var(--brand-800)]">{me.transfer_code}</code>
        </p>
      </div>

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <StatCard label="Due now" value={vnd(owedTotal)} hint={`${pending.length} unpaid`} tone={pending.length ? "warn" : "ok"} />
        <StatCard label="Paid in total" value={vnd(paidTotal)} hint={`${paid.length} recorded`} tone="ok" />
        <StatCard label="Receiving account" value={data.bank.account_no} hint={data.bank.account_name} />
      </div>

      <section className="mb-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">Dues to pay</h2>
          {pending.length > 0 && <span className="label-caps">{count(pending.length, "item")}</span>}
        </div>

        {pending.length === 0 ? (
          <Empty>
            🎉 You have nothing to pay. Thank you for supporting the club fund!
          </Empty>
        ) : (
          <div className="space-y-4">
            {pending.map((inv) => (
              <Card key={inv.id}>
                <CardHeader
                  title={inv.period}
                  sub={
                    <>
                      Due <b>{day(inv.due_date)}</b> · <span className="num font-bold text-[var(--brand-800)]">{vnd(inv.amount)}</span>
                    </>
                  }
                  right={<span className="flex gap-1.5">{overdue(inv.due_date) && <Badge tone="bad">Overdue</Badge>}<InvoiceStatusBadge status={inv.status} /></span>}
                />
                <div className="grid gap-5 p-5 md:grid-cols-[auto_1fr]">
                  {inv.qr_payload && (
                    <div className="mx-auto rounded-lg border border-[var(--border)] bg-white p-3">
                      <QRCodeSVG value={inv.qr_payload} size={190} marginSize={0} />
                      <p className="mt-2 text-center text-[11px] text-[var(--muted)]">
                        Open your banking app → scan the QR
                      </p>
                    </div>
                  )}
                  <div>
                    <p className="text-sm text-[var(--muted)]">
                      Transfer with exactly these details so the payment is recorded automatically:
                    </p>
                    <dl className="mt-3 divide-y divide-[var(--border)] border border-[var(--border)] bg-[var(--brand-50)]">
                      {[
                        ["Account holder", data.bank.account_name],
                        ["Account number", data.bank.account_no],
                        ["Amount", vnd(inv.amount)],
                        ["Transfer note", me.transfer_code],
                      ].map(([k, v]) => (
                        <div key={k} className="flex items-center justify-between gap-3 px-3 py-2">
                          <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">{k}</dt>
                          <dd className="mono num flex items-center gap-2 text-right font-bold">{v}</dd>
                        </div>
                      ))}
                    </dl>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <CopyButton
                        text={me.transfer_code}
                        label="Copy note"
                      />
                      <CopyButton
                        text={`${data.bank.account_no} - ${data.bank.account_name} - ${vnd(inv.amount)} - ${me.transfer_code}`}
                        label="Copy all"
                      />
                    </div>
                    <p className="mt-3 text-xs text-[var(--muted)]">
                      Keep the amount and note unchanged so the payment is matched automatically. Paying in full and on time saves the treasurer a lot of work.
                    </p>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">Payment history</h2>
          {paid.length > 0 && <span className="label-caps">Total {vnd(paidTotal)}</span>}
        </div>
        {paid.length === 0 ? (
          <Empty>No payments recorded yet.</Empty>
        ) : (
          <Card>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Period</th>
                  <th className="text-right">Amount</th>
                  <th className="text-right">Recorded at</th>
                </tr>
              </thead>
              <tbody>
                {paid.map((i) => (
                  <tr key={i.id}>
                    <td className="font-medium">{i.period}</td>
                    <td className="num text-right font-bold">{vnd(i.amount)}</td>
                    <td className="num text-right text-[var(--muted)]">{dt(i.paid_at!)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </section>
    </Layout>
  );
}
