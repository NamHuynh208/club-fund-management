// Trang /demo: chạy đúng mã nguồn ở src/ trên dữ liệu mẫu, không gọi máy chủ. Đổi vai bằng thanh trên cùng.
import "./demo-kit.js";
import "../src/index.css";
import "./demo.css";
import club from "../public/clubconfig.json";
import { MEMBER, TREASURER, routes, seed, type State } from "./data";

declare const Demo: { state: State; start(options: Record<string, unknown>): void };

// Giữ vai theo từng tab. Lấy trước Demo.start vì sau đó sessionStorage bị thay bằng bản tạm trong bộ nhớ.
const tab = (() => { try { return window.sessionStorage; } catch { return null; } })();
const setRole = (id: number) => { try { tab?.setItem("demo:quy:role", String(id)); } catch { /* chỉ mất vai khi tải lại trang */ } };
if (location.pathname.startsWith("/demo/thu-quy")) setRole(TREASURER);
const role = Number(tab?.getItem("demo:quy:role")) === TREASURER ? TREASURER : MEMBER;

Demo.start({
  name: "quy", seed, routes: routes(() => role, club), where: "bottom-right",
  source: "https://github.com/NamHuynh208/club-fund-management",
  note: "Không có email hay tiền thật nào được gửi đi.",
  errorBody: (e: { body: { error: string } }) => ({ detail: e.body.error }),
});

// Nút Xuất CSV là một liên kết thẳng tới API nên kit không chặn được: tự tải tệp từ câu trả lời mẫu.
document.addEventListener("click", async (event) => {
  const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="/api/"]');
  if (!link) return;
  event.preventDefault();
  const res = await fetch(link.href);
  const file = document.createElement("a");
  file.href = URL.createObjectURL(await res.blob());
  file.download = /filename="(.+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "quy.csv";
  file.click();
  setTimeout(() => URL.revokeObjectURL(file.href), 10_000);
}, true);

const atGate = /^\/demo\/login\/?$/.test(location.pathname);

function roleButton(id: number, label: string, home: string) {
  const current = id === role && !atGate;
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.setAttribute("aria-pressed", String(current));
  button.style.cssText = `padding:4px 12px;border:1px solid var(--brand-900);cursor:pointer;font-weight:600;background:${current ? "var(--brand-900)" : "#fff"};color:${current ? "#fff" : "var(--brand-900)"}`;
  button.onclick = () => {
    if (!Demo.state.members.find((m) => m.id === id)?.is_active) return alert("Thủ quỹ đã khóa tài khoản này. Vào vai thủ quỹ để mở lại ở trang Thành viên.");
    setRole(id);
    location.assign(home);
  };
  return button;
}

const bar = document.createElement("div");
bar.setAttribute("role", "group");
bar.setAttribute("aria-label", "Chọn vai để xem bản demo");
bar.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;padding:8px 12px;font-size:13px;background:var(--brand-100);color:var(--brand-900);border-bottom:1px solid var(--border)";
bar.append("Bản demo, xem với vai:", roleButton(MEMBER, "Thành viên", "/demo/"), roleButton(TREASURER, "Thủ quỹ", "/demo/thu-quy"));
document.body.prepend(bar);

if (atGate) {
  // Thay cho cổng đăng nhập của Portal CLB, vốn nằm ngoài app này
  document.title = club.name;
  const text = document.createElement("p");
  text.style.cssText = "max-width:34rem;margin:15vh auto 0;padding:0 16px;text-align:center";
  text.textContent = "Bạn đã đăng xuất. Ở app thật, bước này chuyển sang trang đăng nhập Portal của CLB. Trong bản demo, chọn một vai ở trên để vào lại.";
  document.getElementById("root")!.append(text);
} else {
  void import("../src/main");
}
