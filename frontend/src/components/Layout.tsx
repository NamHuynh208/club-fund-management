import type { ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, Navigate } from "react-router-dom";
import { api, goToPortal } from "../lib/api";
import { getConfig } from "../lib/config";
import { Spinner } from "./ui";

/** Khung trang cho thành viên: thanh tiêu đề giống website/Portal + nội dung căn giữa. */
export default function Layout({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const qc = useQueryClient();
  const { data: me } = useQuery({
    queryKey: ["me"],
    queryFn: () => api<{ full_name: string; role: string }>("/me"),
    retry: false,
  });

  async function logout() {
    qc.clear();
    await goToPortal("logout");
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 bg-[#E1EEFF] shadow-lg">
        <div className={`mx-auto flex h-14 items-center justify-between gap-4 px-4 ${wide ? "max-w-6xl" : "max-w-3xl"}`}>
          <Link to="/" className="flex items-center gap-3 no-underline transition-opacity hover:opacity-90">
            <img src="/logo-blue.png" alt="USCC" className="h-9 w-auto" />
            <span className="hidden border-l border-blue-300 pl-3 text-base font-bold text-blue-950 sm:inline">
              {getConfig().name}
            </span>
          </Link>
          {me && (
            <div className="flex items-center gap-3 text-sm">
              <span className="hidden font-medium text-blue-950 sm:inline">{me.full_name}</span>
              <button
                onClick={() => goToPortal("home")}
                className="rounded-full border border-blue-300 bg-white px-4 py-1.5 text-sm font-bold text-blue-800 transition-colors hover:bg-blue-50"
              >
                ← Back to Portal
              </button>
              <button
                onClick={logout}
                className="rounded-full bg-blue-700 px-4 py-1.5 text-sm font-bold text-white transition-colors hover:bg-blue-800"
              >
                Sign out
              </button>
            </div>
          )}
        </div>
      </header>
      <main className={`mx-auto w-full flex-1 px-4 py-6 ${wide ? "max-w-6xl" : "max-w-3xl"}`}>{children}</main>
      <footer className="border-t border-[var(--border)] py-3 text-center text-xs text-[var(--muted)]">
        {getConfig().name} · Transparent fund management
      </footer>
    </div>
  );
}

/** Bọc trang cần đăng nhập: chưa có /me thì hiện đang tải hoặc chuyển về login. */
export function Guard({ children, treasurer = false }: { children: ReactNode; treasurer?: boolean }) {
  const { data: me, error, isLoading } = useQuery({
    queryKey: ["me"],
    queryFn: () => api<{ role: string }>("/me"),
    retry: false,
  });
  if (isLoading) return <Spinner />;
  if (error || !me) return <Navigate to="/login" replace />;
  if (treasurer && me.role !== "treasurer")
    return (
      <Layout>
        <div className="rounded-lg border border-[var(--border)] bg-white p-8 shadow-sm text-center">
          <p className="font-semibold">You don't have access to this page.</p>
          <p className="mt-1 text-sm text-[var(--muted)]">Only the treasurer can open this area.</p>
        </div>
      </Layout>
    );
  return <>{children}</>;
}
