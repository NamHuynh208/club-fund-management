import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import CopyButton from "../../components/CopyButton";
import { Badge, Button, Card, Empty, ErrorText, Input, PageHeader, Spinner } from "../../components/ui";
import { vnd } from "../../lib/format";

type Member = {
  id: number;
  full_name: string;
  email: string;
  role: string;
  is_active: boolean;
  transfer_code: string;
  paid_total: number;
  unpaid_count: number;
};

export default function Members() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const { data, isLoading } = useQuery<{ members: Member[] }>({
    queryKey: ["members"],
    queryFn: () => api("/treasurer/members"),
  });

  const update = useMutation({
    mutationFn: ({ id, ...body }: { id: number; is_active: boolean }) =>
      api(`/treasurer/members/${id}/update`, { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["members"] });
      qc.invalidateQueries({ queryKey: ["overview"] });
    },
  });

  const sync = useMutation({
    mutationFn: () => api<{ created: number; updated: number; total: number }>("/treasurer/members/sync", { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["members"] }),
  });

  const members = (data?.members ?? []).filter(
    (m) =>
      !q.trim() ||
      m.full_name.toLowerCase().includes(q.toLowerCase()) ||
      m.email.toLowerCase().includes(q.toLowerCase())
  );

  return (
    <div>
      <PageHeader
        title="Members"
        sub="Synced from the club Portal (current term). The treasurer role is granted in the Portal with the fund:manage permission."
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Button onClick={() => sync.mutate()} disabled={sync.isPending}>
          {sync.isPending ? "Syncing…" : "Sync members from Portal"}
        </Button>
        {sync.data && (
          <span className="text-sm text-[var(--muted)]">
            Added {sync.data.created}, updated {sync.data.updated} of {sync.data.total}.
          </span>
        )}
      </div>

      <ErrorText>{update.error?.message || sync.error?.message}</ErrorText>

      <div className="mb-4">
        <Input
          placeholder="Search by name or email…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="max-w-md"
        />
      </div>

      {isLoading ? (
        <Spinner />
      ) : members.length === 0 ? (
        <Empty>No members match the search.</Empty>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Transfer code</th>
                  <th className="text-right">Paid</th>
                  <th className="text-center">Unpaid</th>
                  <th>Role</th>
                  <th className="text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.id} className={m.is_active ? "" : "opacity-55"}>
                    <td>
                      <span className="font-medium">{m.full_name}</span>
                      <span className="block text-xs text-[var(--muted)]">{m.email}</span>
                    </td>
                    <td>
                      <span className="inline-flex items-center gap-2">
                        <code className="bg-[var(--brand-50)] px-1.5 py-0.5 font-bold text-[var(--brand-800)]">
                          {m.transfer_code}
                        </code>
                        <CopyButton text={m.transfer_code} label="Copy" />
                      </span>
                    </td>
                    <td className="num text-right font-semibold">{vnd(m.paid_total)}</td>
                    <td className="num text-center">
                      {m.unpaid_count > 0 ? (
                        <Badge tone="warn">{m.unpaid_count}</Badge>
                      ) : (
                        <span className="text-[var(--muted)]">0</span>
                      )}
                    </td>
                    <td>
                      {m.role === "treasurer" ? <Badge tone="ok">Treasurer</Badge> : "Member"}
                      {!m.is_active && <> <Badge tone="bad">Locked</Badge></>}
                    </td>
                    <td className="text-right">
                      <button
                        className="text-sm border border-[var(--border)] px-2 py-1 font-semibold text-[var(--brand-800)] hover:bg-[var(--brand-50)] disabled:opacity-50"
                        disabled={update.isPending}
                        onClick={() => update.mutate({ id: m.id, is_active: !m.is_active })}
                      >
                        {m.is_active ? "Lock" : "Unlock"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-[var(--border)] px-5 py-2.5 text-xs text-[var(--muted)]">
            Locked = they can still sign in to the Portal but not to the Fund, and are left out of "all members" when a new period is created.
          </p>
        </Card>
      )}
    </div>
  );
}
