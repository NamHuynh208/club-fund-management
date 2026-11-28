import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { Button, Card, CardHeader, Empty, ErrorText, Field, Input, PageHeader, Spinner, StatCard } from "../../components/ui";
import { vnd } from "../../lib/format";

type Expense = { id: number; amount: number; reason: string; spent_at: string };
type Summary = { collected: number; spent: number; balance: number };

export default function Expenses() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery<{ items: Expense[]; summary: Summary }>({
    queryKey: ["expenses"],
    queryFn: () => api("/treasurer/expenses"),
  });

  const empty = { amount: "", reason: "", spent_at: new Date().toISOString().slice(0, 10) };
  const [form, setForm] = useState(empty);
  const [confirmId, setConfirmId] = useState<number | null>(null);

  const create = useMutation({
    mutationFn: () =>
      api("/treasurer/expenses", {
        method: "POST",
        body: JSON.stringify({
          amount: Number(form.amount),
          reason: form.reason,
          spent_at: form.spent_at,
        }),
      }),
    onSuccess: () => {
      setForm({ ...empty });
      qc.invalidateQueries({ queryKey: ["expenses"] });
      qc.invalidateQueries({ queryKey: ["overview"] });
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => api(`/treasurer/expenses/${id}/delete`, { method: "POST" }),
    onSuccess: () => {
      setConfirmId(null);
      qc.invalidateQueries({ queryKey: ["expenses"] });
      qc.invalidateQueries({ queryKey: ["overview"] });
    },
  });

  const summary = data?.summary;

  return (
    <div>
      <PageHeader title="Expenses" sub="Record money spent from the fund so the balance stays accurate." />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <StatCard label="Collected" value={vnd(summary?.collected ?? 0)} tone="ok" />
        <StatCard label="Spent" value={vnd(summary?.spent ?? 0)} tone="warn" />
        <StatCard label="Remaining" value={vnd(summary?.balance ?? 0)} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[2fr_3fr]">
        <Card>
          <CardHeader title="Record expense" />
          <form
            className="space-y-4 px-5 py-5"
            onSubmit={(e) => {
              e.preventDefault();
              create.mutate();
            }}
          >
            <Field label="Amount (VND)">
              <Input
                required
                type="number"
                min={1000}
                step={1000}
                placeholder="150000"
                className="num"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
              />
            </Field>
            <Field label="Reason">
              <Input
                required
                maxLength={255}
                placeholder="e.g. chess sets and clocks for the tournament"
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
              />
            </Field>
            <Field label="Date">
              <Input
                required
                type="date"
                value={form.spent_at}
                onChange={(e) => setForm({ ...form, spent_at: e.target.value })}
              />
            </Field>
            <ErrorText>{create.error?.message}</ErrorText>
            <Button type="submit" disabled={create.isPending} className="w-full">
              {create.isPending ? "Saving…" : "Record expense"}
            </Button>
          </form>
        </Card>

        <div>
          {isLoading ? (
            <Spinner />
          ) : !data || data.items.length === 0 ? (
            <Empty>No expenses recorded yet.</Empty>
          ) : (
            <Card>
              <div className="overflow-x-auto">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Reason</th>
                      <th className="text-right">Amount</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((e) => (
                      <tr key={e.id}>
                        <td className="num whitespace-nowrap">{new Date(e.spent_at).toLocaleDateString("en-GB")}</td>
                        <td>{e.reason}</td>
                        <td className="num text-right font-bold">{vnd(e.amount)}</td>
                        <td className="text-right">
                          {confirmId === e.id ? (
                            <span className="inline-flex gap-2 text-sm">
                              <button
                                className="font-bold text-[var(--bad-fg)] underline"
                                disabled={remove.isPending}
                                onClick={() => remove.mutate(e.id)}
                              >
                                Delete
                              </button>
                              <button className="underline" onClick={() => setConfirmId(null)}>
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button className="text-sm text-[var(--bad-fg)] underline" onClick={() => setConfirmId(e.id)}>
                              Delete
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="border-t border-[var(--border)] px-5 py-2.5 text-xs text-[var(--muted)]">
                {data.items.length} expenses · {vnd(summary?.spent ?? 0)}
              </p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
