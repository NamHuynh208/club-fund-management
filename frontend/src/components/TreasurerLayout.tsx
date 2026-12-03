import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation } from "react-router-dom";
import { api, goToPortal } from "../lib/api";
import { Spinner } from "./ui";

type NavItem = { to: string; label: string; end?: boolean; badgeKey?: "review" };

const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: "Overview",
    items: [{ to: "/thu-quy", label: "Dashboard", end: true }],
  },
  {
    section: "Collections",
    items: [
      { to: "/thu-quy/ky", label: "Periods" },
      { to: "/thu-quy/giao-dich", label: "Pending Transactions", badgeKey: "review" },
      { to: "/thu-quy/lich-su", label: "Transaction History" },
    ],
  },
  {
    section: "Fund & Members",
    items: [
      { to: "/thu-quy/chi-tieu", label: "Expenses" },
      { to: "/thu-quy/chuyen-di", label: "Outgoing Transfers" },
      { to: "/thu-quy/thanh-vien", label: "Members" },
    ],
  },
  {
    section: "System",
    items: [{ to: "/thu-quy/nhat-ky", label: "Activity Log" }],
  },
];

/** Inside the Portal (its "Fund" pages frame this app) the Portal's sidebar replaces ours. */
const EMBEDDED = typeof window !== "undefined" && window.self !== window.top;
if (EMBEDDED) document.documentElement.setAttribute("data-embedded", "");

/** Khung khu thủ quỹ: sidebar xanh đậm + vùng nội dung. Tự chặn người không phải thủ quỹ. */
export default function TreasurerLayout() {
  const qc = useQueryClient();
  const location = useLocation();
  useEffect(() => {
    // Tell the Portal which page is open so its address bar and sidebar follow. A path is not sensitive.
    if (EMBEDDED) window.parent.postMessage({ type: "uscc-fund:navigate", path: location.pathname + location.search }, "*");
  }, [location.pathname, location.search]);
  useEffect(() => {
    if (!EMBEDDED) return;
    // The Portal sizes the frame to the page, so only the Portal scrolls (no scrollbar inside a scrollbar).
    const report = () => window.parent.postMessage({ type: "uscc-fund:height", height: document.body.offsetHeight }, "*");
    const observer = new ResizeObserver(report);
    observer.observe(document.body);
    report();
    return () => observer.disconnect();
  }, []);
  const { data: me, isLoading, error } = useQuery({
    queryKey: ["me"],
    queryFn: () => api<{ full_name: string; role: string }>("/me"),
    retry: false,
  });
  const { data: ov } = useQuery({
    queryKey: ["overview"],
    queryFn: () => api<{ review_count: number }>("/treasurer/overview"),
    refetchInterval: 60_000,
    retry: false,
  });

  if (isLoading) return <Spinner />;
  if (error || !me) return <Navigate to="/login" replace />;
  if (me.role !== "treasurer")
    return (
      <div className="grid min-h-screen place-items-center p-6">
        <div className="max-w-md rounded-lg border border-[var(--border)] bg-white p-8 shadow-sm text-center">
          <p className="font-semibold">You don't have access to the treasurer area.</p>
          <Link to="/" className="mt-3 inline-block text-sm">← Back to my page</Link>
        </div>
      </div>
    );

  async function logout() {
    qc.clear();
    await goToPortal("logout");
  }

  const badges: Record<string, number> = {
    review: ov?.review_count ?? 0,
  };

  if (EMBEDDED) {
    // The Portal shows one "Fund" item; these tabs move between the treasurer pages.
    return (
      <div className="w-full px-1 pb-8 pt-1">
        {/* The Portal's own tab style (Email campaigns): a white pill bar, the open page filled in blue. */}
        <nav aria-label="Treasurer pages" className="inline-flex max-w-full gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
          {NAV.flatMap((g) => g.items).map((it) => (
            <NavLink
              key={it.to}
              to={it.to}
              end={it.end}
              className={({ isActive }) =>
                "whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold no-underline transition-colors " +
                (isActive ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900")
              }
            >
              {it.label}
              {it.badgeKey && badges[it.badgeKey] > 0 ? ` (${badges[it.badgeKey]})` : ""}
            </NavLink>
          ))}
        </nav>
        <main className="pt-6">
          <Outlet />
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen">
      {/* Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-blue-100 bg-white shadow-xl md:flex">
        <Link to="/" className="flex h-16 items-center gap-3 border-b border-blue-100 px-4 no-underline">
          <img src="/logo-blue.png" alt="USCC" className="h-8 w-auto" />
          <span className="text-sm font-bold leading-tight text-blue-950">
            Club Fund
            <span className="block text-xs font-medium text-gray-500">Treasurer</span>
          </span>
        </Link>

        <nav className="flex-1 overflow-y-auto py-3">
          {NAV.map((group) => (
            <div key={group.section} className="mb-3">
              <div className="px-4 pb-1 pt-2 text-xs font-semibold uppercase tracking-wider text-gray-500">
                {group.section}
              </div>
              {group.items.map((it) => (
                <NavLink
                  key={it.to}
                  to={it.to}
                  end={it.end}
                  className={({ isActive }) =>
                    "mx-2 flex items-center justify-between gap-2 rounded-md px-3 py-2 text-sm no-underline " +
                    (isActive
                      ? "bg-gradient-to-r from-blue-600 to-blue-700 font-semibold text-white shadow-md"
                      : "text-gray-700 hover:bg-blue-50")
                  }
                >
                  <span>{it.label}</span>
                  {it.badgeKey && badges[it.badgeKey] > 0 && (
                    <span className="min-w-5 rounded-full bg-[var(--brand-200)] px-1.5 text-center text-[11px] font-bold text-[var(--brand-900)]">
                      {badges[it.badgeKey]}
                    </span>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="border-t border-blue-100 px-4 py-3 text-xs text-gray-500">
          <div className="truncate text-sm font-medium text-gray-700">{me.full_name}</div>
          <div className="mt-2 flex gap-2">
            <Link to="/" className="rounded-full border border-blue-200 px-3 py-1 font-semibold text-blue-800 no-underline hover:bg-blue-50">
              My Page
            </Link>
            <button onClick={logout} className="rounded-full px-3 py-1 font-semibold text-red-600 hover:bg-red-50">
              Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* Nội dung */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Nav di động */}
        <div className="sticky top-0 z-10 bg-[#E1EEFF] px-3 py-2 shadow-lg md:hidden">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-bold text-blue-950">
              <img src="/logo-blue.png" alt="USCC" className="h-7 w-auto" /> Treasurer
            </span>
            <button onClick={logout} className="rounded-full bg-blue-700 px-3 py-1 text-xs font-bold text-white">
              Sign out
            </button>
          </div>
          <nav className="mt-2 flex gap-1 overflow-x-auto pb-1">
            {NAV.flatMap((g) => g.items).map((it) => (
              <NavLink
                key={it.to}
                to={it.to}
                end={it.end}
                className={({ isActive }) =>
                  "whitespace-nowrap rounded-md border px-2.5 py-1 text-xs no-underline " +
                  (isActive
                    ? "border-blue-700 bg-blue-700 font-semibold text-white"
                    : "border-blue-200 bg-white text-blue-900")
                }
              >
                {it.label}
                {it.badgeKey && badges[it.badgeKey] > 0 ? ` (${badges[it.badgeKey]})` : ""}
              </NavLink>
            ))}
          </nav>
        </div>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
