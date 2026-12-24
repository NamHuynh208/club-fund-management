// Dữ liệu mẫu và bản JS của các luật trong backend/apps/api cho trang /demo. Đổi luật ở backend thì đổi cả ở đây.
type Member = { id: number; full_name: string; email: string; role: "member" | "treasurer"; is_active: boolean; transfer_code: string };
type Period = { id: number; name: string; amount: number; due_date: string };
type Invoice = { id: number; member_id: number; period_id: number; amount: number; status: "pending" | "paid" | "cancelled"; paid_at: string | null };
type Tx = { id: number; amount: number; content: string; occurred_at: string; source: string; status: keyof typeof TX_STATUS; member_id: number | null; invoice_id: number | null; note: string };
type Expense = { id: number; amount: number; reason: string; spent_at: string };
type Outflow = { id: number; amount: number; content: string; counterparty: string; occurred_at: string; note: string };
type Log = { id: number; action: string; detail: string; user: string; created_at: string };
export type State = {
  next: number; members: Member[]; periods: Period[]; invoices: Invoice[]; txs: Tx[]; expenses: Expense[]; outflows: Outflow[]; audit: Log[];
  reminded: Record<string, number>; synced: boolean;
};
type Call = { state: State; params: string[]; query: URLSearchParams; body: Record<string, unknown> };
type Handler = (call: Call) => unknown;

declare const Demo: { fail(status: number, message: string): never };

export const MEMBER = 1;
export const TREASURER = 2;
const OPENING_BALANCE = 1_200_000;
const TX_STATUS = { matched: "Đã khớp", review: "Cần xem", unmatched: "Chưa khớp", ignored: "Bỏ qua" };
const INVOICE_STATUS = { pending: "Chưa đóng", paid: "Đã đóng", cancelled: "Đã hủy" };
const NO_EXACT_INVOICE = "Không có hóa đơn đúng số tiền (thiếu / thừa / đã đóng rồi)";

const DAY = 86_400_000;
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const ago = (days: number) => new Date(Date.now() - days * DAY);
const sum = (list: { amount: number }[]) => list.reduce((s, x) => s + x.amount, 0);
const newest = <T extends { occurred_at: string }>(list: T[]) => [...list].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d").replace(/Đ/g, "D").toUpperCase();
const byId = <T extends { id: number }>(list: T[], id: unknown): T => list.find((x) => x.id === Number(id)) ?? Demo.fail(404, "Not Found");

function log(s: State, action: string, detail: string, user = byId(s.members, TREASURER).full_name, at = new Date()) {
  s.audit.push({ id: s.next++, action, detail, user, created_at: at.toISOString() });
}

export function seed(): State {
  const names = [
    "Nguyễn Minh An", "Trần Thu Hà", "Lê Quốc Bảo", "Phạm Khánh Chi", "Hoàng Tiến Dũng", "Vũ Ngọc Diệp", "Đặng Gia Huy", "Bùi Lan Hương",
    "Đỗ Đăng Khoa", "Hồ Mỹ Linh", "Ngô Nhật Nam", "Dương Bảo Ngọc", "Lý Hoàng Phúc", "Phan Thảo Quyên", "Võ Thành Tâm", "Trịnh Hải Yến",
  ];
  const s: State = {
    next: 1000, periods: [], invoices: [], txs: [], expenses: [], outflows: [], audit: [], reminded: {}, synced: false,
    members: names.map((full_name, i) => ({
      id: i + 1, full_name, email: `${plain(full_name).toLowerCase().split(" ").reverse().slice(0, 2).join(".")}@example.com`,
      role: i + 1 === TREASURER ? "treasurer" : "member", is_active: i !== 15, transfer_code: `QUYDE${String(i + 1).padStart(4, "0")}`,
    })),
  };
  const now = new Date();
  /** Ngày trong tháng cách đây `back` tháng. */
  const at = (back: number, date: number, hour = 9) => new Date(now.getFullYear(), now.getMonth() - back, date, hour, (date * 7) % 60);

  function period(name: string, amount: number, due: Date, created: Date, members: number[], paidAt: (id: number, i: number) => Date | null) {
    const p = { id: s.periods.length + 1, name, amount, due_date: ymd(due) };
    s.periods.push(p);
    log(s, "period.create", `period=${p.id} members=${members.length === 15 ? "all" : members.length}`, undefined, created);
    members.forEach((member_id, i) => {
      const when = paidAt(member_id, i);
      const inv: Invoice = { id: s.next++, member_id, period_id: p.id, amount, status: when ? "paid" : "pending", paid_at: when && when.toISOString() };
      s.invoices.push(inv);
      if (!when) return;
      const m = byId(s.members, member_id);
      const cash = i % 7 === 5;
      const tx: Tx = {
        id: s.next++, amount, content: cash ? "Tiền mặt" : `${m.transfer_code} ${plain(m.full_name)} CHUYEN TIEN`, occurred_at: when.toISOString(),
        source: cash ? "Thủ công / tiền mặt" : "Pay2S", status: "matched", member_id, invoice_id: inv.id, note: cash ? "Tiền mặt" : "",
      };
      s.txs.push(tx);
      log(s, "invoice.paid", `invoice=${inv.id} tx=${tx.id} amount=${amount}`, cash ? undefined : "(hệ thống)", when);
    });
  }

  const all = s.members.filter((m) => m.is_active).map((m) => m.id);
  for (let back = 5; back >= 1; back--) {
    // Tháng trước còn 2 người quá hạn
    period(`Quỹ tháng ${at(back, 1).getMonth() + 1}`, 50_000, at(back, 25), at(back, 1, 8), all,
      (id, i) => (back === 1 && (id === 7 || id === 11) ? null : at(back, 3 + ((i * 5 + back) % 20), 8 + (i % 12))));
  }
  period("Áo đấu giải giao hữu", 180_000, ago(12), ago(33), [1, 2, 3, 4, 6, 7, 9, 12, 14],
    (id, i) => ([1, 7, 12].includes(id) ? null : ago(30 - i * 2)));
  period(`Quỹ tháng ${now.getMonth() + 1}`, 50_000, ago(-6), ago(8), all, (_, i) => ([1, 2, 4, 6, 8, 11, 13].includes(i) ? ago(6.5 - i * 0.45) : null));
  period("Lệ phí giải nội bộ", 30_000, ago(-20), ago(2), [1, 2, 3, 5, 8, 9, 10, 13, 15], (_, i) => ([1, 4].includes(i) ? ago(1.4 - i * 0.2) : null));

  const cancelled = s.invoices.find((i) => i.period_id === 6 && i.member_id === 12)!;
  cancelled.status = "cancelled";
  log(s, "invoice.cancel", `invoice=${cancelled.id}`, undefined, ago(11));
  log(s, "period.remind", "period=5 sent=2/2", undefined, ago(4));

  const open = (amount: number, content: string, days: number, status: Tx["status"], member_id: number | null, note: string, source = "Pay2S") =>
    s.txs.push({ id: s.next++, amount, content, occurred_at: ago(days).toISOString(), source, status, member_id, invoice_id: null, note });
  open(50_000, "PHAM KHANH CHI NOP QUY THANG", 0.2, "unmatched", null, "Không thấy mã chuyển khoản");
  open(40_000, "QUYDE0007 DANG GIA HUY CK QUY", 0.8, "review", 7, NO_EXACT_INVOICE);
  open(200_000, "QUYDE0001 TIEN AO DAU", 1.6, "review", 1, NO_EXACT_INVOICE);
  open(50_000, "QUYDE00A1 NGO NHAT NAM", 3.1, "review", null, "Mã không khớp thành viên nào", "Email biến động");
  open(10_000, "CHUYEN THU KIEM TRA TAI KHOAN", 41, "ignored", null, "Không thấy mã chuyển khoản", "Sao kê");
  log(s, "tx.ignore", `tx=${s.next - 1}`, undefined, ago(40));

  const expenses: [Date, number, string][] = [
    [at(5, 9), 420_000, "Mua 3 bộ cờ gỗ cho buổi sinh hoạt"], [at(5, 21), 150_000, "In thẻ thành viên"],
    [at(4, 6), 560_000, "Đồng hồ cờ điện tử (2 cái)"], [at(3, 12), 180_000, "Nước uống buổi giao lưu"],
    [at(3, 24), 350_000, "Giải thưởng giải cờ chớp"], [at(2, 11), 240_000, "Bảng treo hướng dẫn khai cuộc"],
    [at(1, 8), 260_000, "Thuê phòng tập một buổi"], [ago(9), 1_150_000, "Đặt cọc áo đấu giải giao hữu"], [ago(3), 95_000, "Văn phòng phẩm, in biên bản ván đấu"],
  ];
  for (const [when, amount, reason] of expenses) {
    s.expenses.push({ id: s.next++, amount, reason, spent_at: ymd(when) });
    log(s, "expense.create", `expense=${s.next - 1} amount=${amount}`, undefined, when);
  }
  const outflows: [Date, number, string, string, string][] = [
    [at(4, 6, 15), 560_000, "THANH TOAN DON HANG DEMO01", "CUA HANG CO MAU", "Mua đồng hồ cờ"], [at(3, 24, 17), 350_000, "RUT TIEN MAT GIAI THUONG", "", "Giải thưởng cờ chớp"],
    [at(1, 8, 10), 260_000, "THUE PHONG TAP", "", "Thuê phòng một buổi"], [ago(9), 1_150_000, "DAT COC AO DAU DEMO02", "XUONG MAY MAU", ""], [ago(3), 95_000, "MUA VAN PHONG PHAM", "", ""],
  ];
  for (const [when, amount, content, counterparty, note] of outflows)
    s.outflows.push({ id: s.next++, amount, content, counterparty, occurred_at: when.toISOString(), note });
  return s;
}

const summary = (s: State) => {
  const collected = sum(s.invoices.filter((i) => i.status === "paid")), spent = sum(s.expenses);
  return { collected, spent, balance: OPENING_BALANCE + collected - spent };
};
const openTxs = (s: State) => newest(s.txs.filter((t) => t.status === "review" || t.status === "unmatched"));
const pending = (s: State) => s.invoices.filter((i) => i.status === "pending");
const nameOf = (s: State, id: number | null) => s.members.find((m) => m.id === id)?.full_name ?? null;
const invoicesOf = (s: State, period: Period) => s.invoices.filter((i) => i.period_id === period.id);
const pendingInvoice = (s: State, id: unknown) => {
  const inv = byId(s.invoices, id);
  return inv.status === "pending" ? inv : Demo.fail(404, "Not Found");
};

function monthly(s: State) {
  const now = new Date();
  return [5, 4, 3, 2, 1, 0].map((back) => {
    const month = ymd(new Date(now.getFullYear(), now.getMonth() - back, 1)).slice(0, 7);
    return {
      month, collected: sum(s.invoices.filter((i) => i.status === "paid" && ymd(new Date(i.paid_at!)).startsWith(month))),
      spent: sum(s.expenses.filter((e) => e.spent_at.startsWith(month))),
    };
  });
}

function markPaid(s: State, inv: Invoice, tx: Tx, note: string) {
  Object.assign(inv, { status: "paid", paid_at: tx.occurred_at });
  Object.assign(tx, { invoice_id: inv.id, member_id: inv.member_id, status: "matched", note: note || tx.note });
  log(s, "invoice.paid", `invoice=${inv.id} tx=${tx.id} amount=${tx.amount}`);
}

function periodInput(b: Call["body"]) {
  const name = String(b.name ?? "").trim(), amount = Number(b.amount), due_date = String(b.due_date ?? "");
  if (!name || name.length > 120) Demo.fail(400, "Tên kỳ cần từ 1 đến 120 ký tự.");
  if (!Number.isInteger(amount) || amount <= 0) Demo.fail(400, "Số tiền phải lớn hơn 0");
  if (!/^\d{4}-\d\d-\d\d$/.test(due_date)) Demo.fail(400, "Hạn đóng không hợp lệ");
  return { name, amount, due_date };
}

function csv(s: State, p: Period) {
  const cell = (v: string | number) => (/[",\r\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const time = (iso: string) => { const d = new Date(iso); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const rows = invoicesOf(s, p).map((i) => ({ ...i, m: byId(s.members, i.member_id) })).sort((a, b) => a.m.full_name.localeCompare(b.m.full_name, "vi"))
    .map((i) => [i.m.full_name, i.m.email, i.amount, INVOICE_STATUS[i.status], i.paid_at ? time(i.paid_at) : ""]);
  const text = [["Họ tên", "Email", "Số tiền", "Trạng thái", "Thời điểm đóng"], ...rows].map((r) => r.map(cell).join(",") + "\r\n").join("");
  return new Response("\ufeff" + text, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="quy-${p.id}.csv"` } });
}

/** `me` trả id của người đang xem: trang demo cho đổi giữa thành viên và thủ quỹ. */
export function routes(me: () => number, club: unknown): [string, RegExp, Handler][] {
  const user = (s: State) => {
    const u = byId(s.members, me());
    return u.is_active ? u : Demo.fail(401, "Unauthorized");
  };
  // Như backend: chỉ thủ quỹ gọi được /treasurer/*
  const treasurer = (path: string, method: string, run: Handler): [string, RegExp, Handler] => [method, new RegExp(`^/api/treasurer/${path}$`), (c) => {
    if (user(c.state).role !== "treasurer") Demo.fail(401, "Unauthorized");
    return run(c);
  }];
  const read = (path: string, run: Handler) => treasurer(path, "GET", run);
  const write = (path: string, run: Handler) => treasurer(path, "POST", run);

  return [
    ["GET", /^\/clubconfig\.json$/, () => club],
    ["GET", /^\/api\/csrf$/, () => ({ csrfToken: "demo" })],
    ["GET", /^\/api\/auth\/config$/, () => ({ login_url: "/demo/login", logout_url: "/demo/login" })],
    ["GET", /^\/api\/me$/, ({ state }) => user(state)],
    ["GET", /^\/api\/me\/invoices$/, ({ state: s }) => {
      const u = user(s);
      return {
        invoices: s.invoices.filter((i) => i.member_id === u.id && i.status !== "cancelled").map((i) => {
          const p = byId(s.periods, i.period_id);
          return {
            id: i.id, period: p.name, amount: i.amount, due_date: p.due_date, status: i.status, paid_at: i.paid_at,
            // Cố ý không phải mã VietQR: app ngân hàng không nhận, nên không ai chuyển nhầm tiền được.
            qr_payload: i.status === "pending" ? `BAN DEMO QUY CLB - MA QR MAU, KHONG THANH TOAN DUOC - ${u.transfer_code} - ${i.amount}` : null,
          };
        }),
        bank: { account_no: "DEMO000000", account_name: "QUY CLB (TAI KHOAN MAU)" },
      };
    }],

    read("overview", ({ state: s }) => ({
      ...summary(s), review_count: openTxs(s).length, unpaid_count: pending(s).length,
      member_count: s.members.filter((m) => m.is_active && m.role === "member").length, monthly: monthly(s),
    })),
    read("members", ({ state: s }) => ({
      members: [...s.members].sort((a, b) => Number(b.is_active) - Number(a.is_active) || a.full_name.localeCompare(b.full_name, "vi")).map((m) => {
        const mine = s.invoices.filter((i) => i.member_id === m.id);
        return { ...m, paid_total: sum(mine.filter((i) => i.status === "paid")), unpaid_count: mine.filter((i) => i.status === "pending").length };
      }),
    })),
    write("members/sync", ({ state: s }) => {
      const created = s.synced ? 0 : 1;
      if (created) s.members.push({ id: s.next++, full_name: "Cao Minh Triết", email: "triet.minh@example.com", role: "member", is_active: true, transfer_code: "QUYDE0017" });
      s.synced = true;
      log(s, "member.sync", `created=${created} updated=0`);
      return { created, updated: 0, total: s.members.length };
    }),
    write("members/(\\d+)/update", ({ state: s, params: [id], body }) => {
      const m = byId(s.members, id);
      if (m.id === me()) Demo.fail(400, "Không thể sửa tài khoản của chính bạn.");
      m.is_active = body.is_active === true;
      log(s, "member.update", `user=${m.id} active=${m.is_active ? "True" : "False"}`);
      return { ok: true };
    }),

    read("periods", ({ state: s }) => ({
      periods: [...s.periods].sort((a, b) => b.due_date.localeCompare(a.due_date)).map((p) => {
        const list = invoicesOf(s, p);
        return { ...p, total: list.length, paid: list.filter((i) => i.status === "paid").length };
      }),
      summary: summary(s),
    })),
    write("periods", ({ state: s, body }) => {
      const input = periodInput(body), ids = body.member_ids as number[] | null;
      if (ids && !ids.length) Demo.fail(400, "Chưa chọn thành viên nào");
      const chosen = s.members.filter((m) => m.is_active && (!ids || ids.includes(m.id)));
      if (ids && chosen.length !== new Set(ids).size) Demo.fail(400, "Có thành viên không hợp lệ");
      const id = s.next++;
      s.periods.push({ id, ...input });
      for (const m of chosen) s.invoices.push({ id: s.next++, member_id: m.id, period_id: id, amount: input.amount, status: "pending", paid_at: null });
      log(s, "period.create", `period=${id} members=${ids ? ids.length : "all"}`);
      return { id };
    }),
    read("periods/(\\d+)", ({ state: s, params: [id] }) => {
      const p = byId(s.periods, id);
      return {
        ...p, invoices: invoicesOf(s, p).map((i) => ({ id: i.id, member: nameOf(s, i.member_id)!, email: byId(s.members, i.member_id).email, status: i.status, paid_at: i.paid_at }))
          .sort((a, b) => b.status.localeCompare(a.status) || a.member.localeCompare(b.member, "vi")),
      };
    }),
    read("periods/(\\d+)/csv", ({ state: s, params: [id] }) => csv(s, byId(s.periods, id))),
    write("periods/(\\d+)/update", ({ state: s, params: [id], body }) => {
      const p = byId(s.periods, id), input = periodInput(body), old = p.amount;
      const changed = input.amount === old ? [] : invoicesOf(s, p).filter((i) => i.status === "pending");
      for (const i of changed) i.amount = input.amount;
      Object.assign(p, input);
      log(s, "period.update", `period=${p.id} amount=${old}->${p.amount} invoices=${changed.length}`);
      return { ok: true, updated_invoices: changed.length };
    }),
    write("periods/(\\d+)/delete", ({ state: s, params: [id] }) => {
      const p = byId(s.periods, id);
      if (invoicesOf(s, p).some((i) => i.status === "paid"))
        Demo.fail(400, "Kỳ này đã có người đóng nên không xóa được. Hãy sửa kỳ thu hoặc hủy từng hóa đơn chưa đóng.");
      s.invoices = s.invoices.filter((i) => i.period_id !== p.id);
      s.periods = s.periods.filter((x) => x !== p);
      log(s, "period.delete", `period=${p.id} ${p.name}`);
      return { ok: true };
    }),
    write("periods/(\\d+)/remind", ({ state: s, params: [id] }) => {
      const p = byId(s.periods, id), total = invoicesOf(s, p).filter((i) => i.status === "pending").length;
      if (Date.now() - (s.reminded[p.id] ?? 0) < 600_000) Demo.fail(429, "Vừa gửi nhắc cho kỳ này, hãy thử lại sau ít phút.");
      s.reminded[p.id] = Date.now();
      log(s, "period.remind", `period=${p.id} sent=${total}/${total}`);
      return { sent: total, total };
    }),

    write("invoices/(\\d+)/cash", ({ state: s, params: [id] }) => {
      const inv = pendingInvoice(s, id);
      const tx: Tx = { id: s.next++, amount: inv.amount, content: "Tiền mặt", occurred_at: new Date().toISOString(), source: "Thủ công / tiền mặt", status: "unmatched", member_id: null, invoice_id: null, note: "" };
      s.txs.push(tx);
      markPaid(s, inv, tx, "Tiền mặt");
      return { ok: true };
    }),
    write("invoices/(\\d+)/cancel", ({ state: s, params: [id] }) => {
      pendingInvoice(s, id).status = "cancelled";
      log(s, "invoice.cancel", `invoice=${id}`);
      return { ok: true };
    }),

    read("transactions", ({ state: s }) => ({
      transactions: openTxs(s).map((t) => ({ ...t, member: nameOf(s, t.member_id) })),
      pending_invoices: pending(s).map((i) => ({ id: i.id, member_id: i.member_id, member: nameOf(s, i.member_id)!, period: byId(s.periods, i.period_id).name, amount: i.amount }))
        .sort((a, b) => a.member.localeCompare(b.member, "vi")),
    })),
    write("transactions/(\\d+)/(assign|ignore)", ({ state: s, params: [id, what], body }) => {
      const tx = openTxs(s).find((t) => t.id === Number(id)) ?? Demo.fail(404, "Not Found");
      if (what === "ignore") {
        tx.status = "ignored";
        log(s, "tx.ignore", `tx=${tx.id}`);
        return { ok: true };
      }
      const inv = pendingInvoice(s, body.invoice_id);
      if (tx.amount < inv.amount) Demo.fail(400, "Giao dịch ít hơn số tiền hóa đơn, hãy xử lý thiếu tiền trước.");
      markPaid(s, inv, tx, tx.amount > inv.amount ? "Thừa tiền, cần hoàn/ghi nhận" : "");
      return { ok: true };
    }),
    read("transactions/history", ({ state: s, query }) => {
      const status = query.get("status"), q = (query.get("q") ?? "").trim().toLowerCase();
      return {
        items: newest(s.txs).map((t) => {
          const inv = s.invoices.find((i) => i.id === t.invoice_id);
          return { ...t, status_display: TX_STATUS[t.status], member: nameOf(s, t.member_id), period: inv ? byId(s.periods, inv.period_id).name : null };
        }).filter((t) => (!status || t.status === status) && (!q || t.content.toLowerCase().includes(q) || t.member?.toLowerCase().includes(q))).slice(0, 200),
      };
    }),

    read("expenses", ({ state: s }) => ({ items: [...s.expenses].sort((a, b) => b.spent_at.localeCompare(a.spent_at)), summary: summary(s) })),
    write("expenses", ({ state: s, body }) => {
      const amount = Number(body.amount), reason = String(body.reason ?? ""), spent_at = String(body.spent_at ?? "");
      if (!Number.isInteger(amount) || amount <= 0) Demo.fail(400, "Số tiền phải lớn hơn 0");
      const id = s.next++;
      s.expenses.push({ id, amount, reason, spent_at });
      log(s, "expense.create", `expense=${id} amount=${amount}`);
      return { id };
    }),
    write("expenses/(\\d+)/delete", ({ state: s, params: [id] }) => {
      const e = byId(s.expenses, id);
      s.expenses = s.expenses.filter((x) => x !== e);
      log(s, "expense.delete", `${e.id} amount=${e.amount}`);
      return { ok: true };
    }),
    read("outflows", ({ state: s }) => ({ total: sum(s.outflows), items: newest(s.outflows) })),
    write("outflows/(\\d+)/note", ({ state: s, params: [id], body }) => {
      byId(s.outflows, id).note = String(body.note ?? "").trim().slice(0, 500);
      log(s, "outflow.note", `outflow=${id}`);
      return { ok: true };
    }),
    read("audit", ({ state: s }) => ({ items: [...s.audit].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 200) })),
  ];
}
