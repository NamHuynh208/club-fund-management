import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { Button, Card, CardHeader, ErrorText, Field, Input, PageHeader, Spinner } from "../../components/ui";
import { day, dt, vnd } from "../../lib/format";

type Detail = {
  id: number;
  name: string;
  amount: number;
  due_date: string;
  invoices: { id: number; member: string; email: string; status: string; paid_at: string | null }[];
};

const send = (path: string, body?: unknown) =>
  api(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

export default function PeriodDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();

  const { data, isLoading } = useQuery<Detail>({
    queryKey: ["period", id],
    queryFn: () => api(`/treasurer/periods/${id}`),
  });

  const [form, setForm] = useState({ name: "", amount: "", due_date: "" });
  useEffect(() => {
    if (data) setForm({ name: data.name, amount: String(data.amount), due_date: data.due_date });
  }, [data?.id]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["period", id] });
    qc.invalidateQueries({ queryKey: ["periods"] });
    qc.invalidateQueries({ queryKey: ["overview"] });
  };

  const update = useMutation({
    mutationFn: () =>
      send(`/treasurer/periods/${id}/update`, {
        name: form.name,
        amount: Number(form.amount),
        due_date: form.due_date,
      }),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: () => send(`/treasurer/periods/${id}/delete`),
    onSuccess: () => {
      qc.removeQueries({ queryKey: ["period", id] });
      qc.invalidateQueries({ queryKey: ["periods"] });
      qc.invalidateQueries({ queryKey: ["overview"] });
      nav("/thu-quy/ky");
    },
  });
  const cash = useMutation({
    mutationFn: (invoiceId: number) => send(`/treasurer/invoices/${invoiceId}/cash`),
    onSuccess: refresh,
  });
  const cancel = useMutation({
    mutationFn: (invoiceId: number) => send(`/treasurer/invoices/${invoiceId}/cancel`),
    onSuccess: refresh,
  });
  const remind = useMutation({
    mutationFn: () => send(`/treasurer/periods/${id}/remind`),
    onSuccess: refresh,
  });

  if (isLoading) return <Spinner />;
  if (!data) return <p>Period not found.</p>;

  const pending = data.invoices.filter((i) => i.status === "pending");
  const paidCount = data.invoices.length - pending.length;
  const err =
    update.error?.message || remove.error?.message || cash.error?.message || cancel.error?.message || remind.error?.message;
  const csvUrl = `/api/treasurer/periods/${id}/csv`;

  return (
    <div>
      <Link to="/thu-quy/ky" className="text-sm">
        ← Periods
      </Link>
      <PageHeader
        title={data.name}
        sub={
          <>
            Due <b>{day(data.due_date)}</b> · {vnd(data.amount)} / person · Paid{" "}
            <b>
              {paidCount}/{data.invoices.length}
            </b>
          </>
        }
        actions={
          <>
            {pending.length > 0 && (
              <Button variant="outline" disabled={remind.isPending} onClick={() => remind.mutate()}>
                {remind.isPending ? "Sending…" : `Remind ${pending.length} unpaid`}
              </Button>
            )}
            <a href={csvUrl}>
              <Button variant="dark" type="button">
                Export CSV
              </Button>
            </a>
          </>
        }
      />

      <ErrorText>{err}</ErrorText>
      {remind.isSuccess && (
        <p className="mb-4 rounded-md border border-[var(--brand-200)] bg-[var(--brand-50)] px-3 py-2 text-sm" role="status">
          Reminders sent to {remind.data?.sent}/{remind.data?.total} unpaid members.
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[2fr_3fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader title="Edit period" />
            <form
              className="space-y-3 px-5 py-5"
              onSubmit={(e) => {
                e.preventDefault();
                update.mutate();
              }}
            >
              <Field label="Name">
                <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </Field>
              <Field label="Amount per person (VND)">
                <Input
                  required
                  type="number"
                  min={1000}
                  step={1000}
                  className="num"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                />
              </Field>
              <Field label="Due date">
                <Input required type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
              </Field>
              <p className="text-xs text-[var(--muted)]">
                Changing the amount updates <b>unpaid</b> invoices only; paid invoices stay as they are.
              </p>
              <div className="flex items-center gap-3">
                <Button type="submit" disabled={update.isPending}>
                  {update.isPending ? "Saving…" : "Save changes"}
                </Button>
                {update.isSuccess && !update.isPending && <small className="text-[var(--brand-700)]">Saved</small>}
              </div>
            </form>
          </Card>

          <Card>
            <CardHeader title="Delete period" />
            <div className="space-y-3 px-5 py-5">
              {paidCount > 0 ? (
                <p className="text-sm text-[var(--bad-fg)]">
                  {paidCount} members have paid, so this period can't be deleted. Edit it, or cancel the unpaid invoices one by one.
                </p>
              ) : (
                <p className="text-sm text-[var(--muted)]">
                  Deletes the period and all its unpaid invoices. This can't be undone.
                </p>
              )}
              <Button variant="danger" disabled={paidCount > 0 || remove.isPending} onClick={() => remove.mutate()}>
                {remove.isPending ? "Deleting…" : "Delete period"}
              </Button>
            </div>
          </Card>
        </div>

        <Card>
          <table className="tbl">
            <thead>
              <tr>
                <th>Member</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.invoices.map((i) => (
                <tr key={i.id}>
                  <td>
                    <span className="font-medium">{i.member}</span>
                    <span className="block text-xs text-[var(--muted)]">{i.email}</span>
                  </td>
                  <td>
                    {i.status === "paid" ? (
                      <span className="num text-[var(--brand-700)]">
                        Paid {i.paid_at ? dt(i.paid_at) : ""}
                      </span>
                    ) : i.status === "pending" ? (
                      <span className="text-[var(--warn-fg)]">Unpaid</span>
                    ) : (
                      <span className="text-[var(--muted)]">Cancelled</span>
                    )}
                  </td>
                  <td className="space-x-2 whitespace-nowrap text-right text-sm">
                    {i.status === "pending" && (
                      <>
                        <button className="border border-[var(--border)] px-2 py-1 font-semibold text-[var(--brand-800)] hover:bg-[var(--brand-50)] disabled:opacity-50" disabled={cash.isPending} onClick={() => cash.mutate(i.id)}>
                          Received in cash
                        </button>
                        <button className="border border-[var(--border)] px-2 py-1 font-semibold text-[var(--brand-800)] hover:bg-[var(--brand-50)] disabled:opacity-50" disabled={cancel.isPending} onClick={() => cancel.mutate(i.id)}>
                          Cancel invoice
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
}
