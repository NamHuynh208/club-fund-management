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
        title="Thành viên"
        sub="Danh sách lấy từ Portal CLB (nhiệm kỳ hiện tại). Vai trò thủ quỹ cấp trong Portal bằng quyền fund:manage."
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Button onClick={() => sync.mutate()} disabled={sync.isPending}>
          {sync.isPending ? "Đang đồng bộ…" : "Đồng bộ thành viên từ Portal"}
        </Button>
        {sync.data && (
          <span className="text-sm text-[var(--muted)]">
            Thêm {sync.data.created}, cập nhật {sync.data.updated} / {sync.data.total} người.
          </span>
        )}
      </div>

      <ErrorText>{update.error?.message || sync.error?.message}</ErrorText>

      <div className="mb-4">
        <Input
          placeholder="Tìm theo tên hoặc email…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="max-w-md"
        />
      </div>

      {isLoading ? (
        <Spinner />
      ) : members.length === 0 ? (
        <Empty>Không có thành viên nào khớp tìm kiếm.</Empty>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Thành viên</th>
                  <th>Mã chuyển khoản</th>
                  <th className="text-right">Đã đóng</th>
                  <th className="text-center">Chưa đóng</th>
                  <th>Vai trò</th>
                  <th className="text-right">Trạng thái</th>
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
                      {m.role === "treasurer" ? <Badge tone="ok">Thủ quỹ</Badge> : "Thành viên"}
                    </td>
                    <td className="text-right">
                      <button
                        className="text-sm underline"
                        disabled={update.isPending}
                        onClick={() => update.mutate({ id: m.id, is_active: !m.is_active })}
                      >
                        {m.is_active ? "Đang hoạt động — khóa" : "Đã khóa — mở lại"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-[var(--border)] px-5 py-2.5 text-xs text-[var(--muted)]">
            Khóa = người đó vẫn đăng nhập Portal nhưng không vào được Quỹ, và không nằm trong "tất cả thành viên" khi tạo kỳ thu mới.
          </p>
        </Card>
      )}
    </div>
  );
}
