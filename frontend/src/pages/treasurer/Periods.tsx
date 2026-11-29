import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import MemberPicker from "../../components/MemberPicker";

type Member = { id: number; full_name: string; email: string; is_active?: boolean };
import { Badge, Button, Card, CardHeader, Empty, ErrorText, Field, Input, PageHeader, Spinner } from "../../components/ui";
import { day, overdue, today, vnd } from "../../lib/format";

type Period = { id: number; name: string; amount: number; due_date: string; total: number; paid: number };

export default function Periods() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery<{ periods: Period[] }>({
    queryKey: ["periods"],
    queryFn: () => api("/treasurer/periods"),
  });
  const { data: mem } = useQuery<{ members: Member[] }>({
    queryKey: ["members"],
    queryFn: () => api("/treasurer/members"),
  });

  const periods = data?.periods ?? [];
  const members = (mem?.members ?? []).filter((m) => m.is_active !== false);

  const empty = { name: "", amount: "", due_date: "" };
  const [form, setForm] = useState(empty);
  const [mode, setMode] = useState<"all" | "some">("all");
  const [selected, setSelected] = useState<number[]>([]);
  const [err, setErr] = useState("");

  const create = useMutation({
    mutationFn: () =>
      api("/treasurer/periods", {
        method: "POST",
        body: JSON.stringify({
          name: form.name,
          amount: Number(form.amount),
          due_date: form.due_date,
          member_ids: mode === "all" ? null : selected,
        }),
      }),
    onSuccess: () => {
      setForm(empty);
      setMode("all");
      setSelected([]);
      qc.invalidateQueries({ queryKey: ["periods"] });
      qc.invalidateQueries({ queryKey: ["overview"] });
    },
  });

  return (
    <div>
      <PageHeader title="Periods" sub="Create collection periods and track their progress." />

      <div className="grid gap-4 lg:grid-cols-[2fr_3fr]">
        <Card>
          <CardHeader title="New period" sub="An invoice is created for each selected member." />
          <form
            className="space-y-4 px-5 py-5"
            onSubmit={(e) => {
              e.preventDefault();
              setErr("");
              if (mode === "some" && selected.length === 0) {
                setErr("Select at least one member");
                return;
              }
              create.mutate();
            }}
          >
            <Field label="Period name">
              <Input
                required
                placeholder="e.g. November dues"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <Field label="Amount per person (VND)">
              <Input
                required
                type="number"
                min={1000}
                step={1000}
                placeholder="50000"
                className="num"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
              />
            </Field>
            <Field label="Due date">
              <Input
                required
                type="date"
                min={today()}
                value={form.due_date}
                onChange={(e) => setForm({ ...form, due_date: e.target.value })}
              />
            </Field>

            <fieldset className="border border-[var(--border)] px-3 pb-3 pt-4">
              <legend className="label-caps px-1">Applies to</legend>
              <label className="flex cursor-pointer items-center gap-2 py-1 text-sm">
                <input
                  type="radio"
                  name="memberMode"
                  checked={mode === "all"}
                  onChange={() => setMode("all")}
                  className="w-auto"
                />
                All active members ({members.length})
              </label>
              <label className="flex cursor-pointer items-center gap-2 py-1 text-sm">
                <input
                  type="radio"
                  name="memberMode"
                  checked={mode === "some"}
                  onChange={() => setMode("some")}
                  className="w-auto"
                />
                Choose members
              </label>
              {mode === "some" && (
                <div className="pt-3">
                  <MemberPicker members={members} value={selected} onChange={setSelected} />
                </div>
              )}
            </fieldset>

            <ErrorText>{err || create.error?.message}</ErrorText>
            <Button type="submit" disabled={create.isPending} className="w-full">
              {create.isPending ? "Creating…" : `Create period${mode === "all" ? "" : ` for ${selected.length}`}`}
            </Button>
          </form>
        </Card>

        <div>
          {isLoading ? (
            <Spinner />
          ) : periods.length === 0 ? (
            <Empty>No periods yet. Create the first one with the form on the left.</Empty>
          ) : (
            <Card>
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Period</th>
                    <th>Due</th>
                    <th className="text-right">Per person</th>
                    <th className="text-center">Paid</th>
                    <th className="text-right">Progress</th>
                  </tr>
                </thead>
                <tbody>
                  {periods.map((p) => {
                    const pct = p.total ? Math.round((p.paid / p.total) * 100) : 0;
                    return (
                      <tr key={p.id}>
                        <td>
                          <Link to={`/thu-quy/ky/${p.id}`} className="font-semibold">
                            {p.name}
                          </Link>
                        </td>
                        <td className="num whitespace-nowrap">
                          {day(p.due_date)}
                          {overdue(p.due_date) && p.paid < p.total && <> <Badge tone="bad">Overdue</Badge></>}
                        </td>
                        <td className="num text-right">{vnd(p.amount)}</td>
                        <td className="num text-center">
                          {p.paid}/{p.total}
                        </td>
                        <td className="w-32">
                          <div className="flex items-center gap-2">
                            <div className="h-2 flex-1 border border-[var(--border)] bg-[var(--mute-bg)]">
                              <div className="h-full bg-[var(--brand-700)]" style={{ width: `${pct}%` }} />
                            </div>
                            <span className="num w-9 text-right text-xs font-bold">{pct}%</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
