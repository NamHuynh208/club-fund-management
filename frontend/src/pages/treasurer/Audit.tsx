import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { Badge, Card, Empty, PageHeader, Spinner } from "../../components/ui";
import { dt } from "../../lib/format";

type Entry = { id: number; action: string; detail: string; user: string; created_at: string };

const ACTION_LABEL: Record<string, string> = {
  "period.create": "Create period",
  "period.update": "Edit period",
  "period.delete": "Delete period",
  "period.remind": "Send reminders",
  "invoice.paid": "Record payment",
  "invoice.cancel": "Cancel invoice",
  "expense.create": "Record expense",
  "expense.delete": "Delete expense",
  "member.approve": "Approve member",
  "member.reject": "Reject application",
  "member.update": "Edit member",
  "tx.ignore": "Ignore transaction",
  "statement.import": "Import statement",
  "outflow.note": "Note on outgoing transfer",
};

const ACTION_TONE: Record<string, "ok" | "warn" | "bad" | "mute" | "brand"> = {
  "period.create": "ok",
  "period.delete": "bad",
  "expense.delete": "bad",
  "member.reject": "bad",
  "invoice.paid": "ok",
  "member.approve": "ok",
  "period.remind": "brand",
};

export default function Audit() {
  const { data, isLoading } = useQuery<{ items: Entry[] }>({
    queryKey: ["audit"],
    queryFn: () => api("/treasurer/audit"),
  });

  return (
    <div>
      <PageHeader
        title="Activity Log"
        sub="Every change to the fund is recorded for lookup and transparency."
      />
      {isLoading ? (
        <Spinner />
      ) : !data || data.items.length === 0 ? (
        <Empty>No actions recorded yet.</Empty>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>By</th>
                  <th>Action</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((a) => (
                  <tr key={a.id}>
                    <td className="num whitespace-nowrap text-sm">{dt(a.created_at)}</td>
                    <td className="whitespace-nowrap text-sm font-medium">{a.user}</td>
                    <td>
                      <Badge tone={ACTION_TONE[a.action] ?? "mute"}>
                        {ACTION_LABEL[a.action] ?? a.action}
                      </Badge>
                    </td>
                    <td className="mono max-w-96 truncate text-xs text-[var(--muted)]" title={a.detail}>
                      {a.detail}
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
