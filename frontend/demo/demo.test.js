// node --test demo/ (chạy sau npm run build: hai kiểm tra cuối đọc dist/)
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { MEMBER, TREASURER, routes, seed } from "./data.ts";

globalThis.Demo = { fail: (status, message) => { throw Object.assign(new Error(message), { status }); } };
const file = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

function client(me, state = seed()) {
  const table = routes(() => me, {});
  return (method, address, body = {}) => {
    const url = new URL(address, "http://demo.test");
    for (const [verb, pattern, run] of table) {
      const match = verb === method && pattern.exec(url.pathname);
      if (match) return run({ state, params: match.slice(1), query: url.searchParams, body });
    }
    assert.fail(`không có route ${method} ${address}`);
  };
}

test("dữ liệu mẫu là bịa và mã QR không phải VietQR", () => {
  assert.ok(seed().members.every((m) => m.email.endsWith("@example.com")));
  const { invoices, bank } = client(MEMBER)("GET", "/api/me/invoices");
  const due = invoices.filter((i) => i.status === "pending");
  assert.ok(due.length > 0 && due.some((i) => new Date(i.due_date) < new Date()));
  for (const i of due) assert.match(i.qr_payload, /KHONG THANH TOAN DUOC/);
  assert.doesNotMatch(JSON.stringify({ due, bank }), /A000000727|QRIBFTTA/);
});

test("vai thành viên không vào được khu thủ quỹ", () => {
  assert.throws(() => client(MEMBER)("GET", "/api/treasurer/overview"), { status: 401 });
});

test("gán giao dịch đóng hóa đơn và làm tăng số dư", () => {
  const call = client(TREASURER);
  const before = call("GET", "/api/treasurer/overview");
  const { transactions, pending_invoices } = call("GET", "/api/treasurer/transactions");
  const short = transactions.find((t) => t.amount === 40_000);
  assert.throws(() => call("POST", `/api/treasurer/transactions/${short.id}/assign`, { invoice_id: pending_invoices.find((i) => i.amount === 50_000).id }), { status: 400 });
  const tx = transactions.find((t) => t.amount === 50_000);
  call("POST", `/api/treasurer/transactions/${tx.id}/assign`, { invoice_id: pending_invoices.find((i) => i.amount === 50_000).id });
  const after = call("GET", "/api/treasurer/overview");
  assert.equal(after.balance, before.balance + 50_000);
  assert.equal(after.review_count, before.review_count - 1);
  assert.equal(after.unpaid_count, before.unpaid_count - 1);
});

test("Caddy phục vụ /demo riêng và chặn mọi kết nối ra ngoài", () => {
  const block = /handle \/demo\/\* \{([\s\S]*?)\n\t\}/.exec(file("../../Caddyfile").replaceAll("\r", ""))[1];
  assert.match(block, /connect-src 'none'/);
  assert.doesNotMatch(block, /reverse_proxy/);
});

test("bundle của trang thật không chứa mã demo", () => {
  const page = file("../dist/index.html");
  assert.doesNotMatch(page, /\/demo\//);
  for (const name of readdirSync(new URL("../dist/assets/", import.meta.url))) assert.doesNotMatch(file(`../dist/assets/${name}`), /QUYDE0|demo-note|\/demo/);
  assert.match(file("../dist/demo/index.html"), /src="\/demo\/assets\//);
});
