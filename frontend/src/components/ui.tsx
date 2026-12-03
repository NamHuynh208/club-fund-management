import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

/* ============================================================
   Bộ component cơ bản: cùng phong cách với Portal (bo góc, tông navy).
   ============================================================ */

type Variant = "primary" | "outline" | "danger" | "ghost" | "dark";

export function Button({
  variant = "primary",
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const base =
    // Same shape as the Portal's buttons: h-9, rounded-md, medium weight, a soft focus ring.
    "inline-flex h-9 items-center justify-center gap-2 rounded-md border px-4 text-sm font-medium whitespace-nowrap transition-colors select-none outline-none focus-visible:ring-[3px] focus-visible:ring-[var(--brand-600)]/40 disabled:opacity-50 disabled:cursor-not-allowed";
  const styles: Record<Variant, string> = {
    primary: "bg-[var(--brand-700)] border-[var(--brand-700)] text-white hover:bg-[var(--brand-800)] hover:border-[var(--brand-800)]",
    outline: "bg-white border-[var(--brand-700)] text-[var(--brand-800)] hover:bg-[var(--brand-50)]",
    danger: "bg-white border-[#b33636] text-[#8c1d1d] hover:bg-[var(--bad-bg)]",
    ghost: "bg-transparent border-transparent text-[var(--brand-800)] hover:bg-[var(--brand-50)]",
    dark: "bg-[var(--brand-900)] border-[var(--brand-900)] text-white hover:bg-black",
  };
  return (
    <button className={`${base} ${styles[variant]} ${className}`} {...rest}>
      {children}
    </button>
  );
}

export function Card({ className = "", children }: { className?: string; children: ReactNode }) {
  return <div className={`rounded-xl bg-white border border-[var(--border)] shadow-sm ${className}`}>{children}</div>;
}

export function CardHeader({ title, sub, right }: { title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-5 py-4">
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        {sub && <p className="mt-0.5 text-sm text-[var(--muted)]">{sub}</p>}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "default" | "ok" | "warn" | "bad";
}) {
  // The tone colours the value (a warning reads as a warning), never a stripe down the card.
  const tones = {
    default: "text-[var(--text)]",
    ok: "text-[var(--brand-700)]",
    warn: "text-[var(--warn-fg)]",
    bad: "text-[var(--bad-fg)]",
  } as const;
  return (
    <div className="rounded-xl border border-[var(--border)] bg-white px-5 py-4 shadow-sm">
      <div className="text-sm font-medium text-[var(--muted)]">{label}</div>
      <div className={`num mt-1 text-2xl font-semibold tracking-tight ${tones[tone]}`}>{value}</div>
      {hint && <div className="mt-1 text-xs text-[var(--muted)]">{hint}</div>}
    </div>
  );
}

type BadgeTone = "ok" | "warn" | "bad" | "mute" | "brand";
export function Badge({ tone = "mute", children }: { tone?: BadgeTone; children: ReactNode }) {
  const tones: Record<BadgeTone, string> = {
    ok: "bg-[var(--ok-bg)] text-[var(--ok-fg)]",
    warn: "bg-[var(--warn-bg)] text-[var(--warn-fg)]",
    bad: "bg-[var(--bad-bg)] text-[var(--bad-fg)]",
    mute: "bg-[var(--mute-bg)] text-[var(--mute-fg)]",
    brand: "bg-[var(--brand-100)] text-[var(--brand-900)]",
  };
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${tones[tone]}`}>
      {children}
    </span>
  );
}

export const InvoiceStatusBadge = ({ status }: { status: string }) =>
  status === "paid" ? <Badge tone="ok">Paid</Badge>
  : status === "pending" ? <Badge tone="warn">Unpaid</Badge>
  : <Badge tone="mute">Cancelled</Badge>;

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-[var(--text)]">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-[var(--muted)]">{hint}</span>}
    </label>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} />;
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-[var(--border)] bg-white px-6 py-10 text-center text-sm text-[var(--muted)]">
      {children}
    </div>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p className="rounded-md border border-[#f3c4c4] bg-[var(--bad-bg)] px-3 py-2 text-sm text-[var(--bad-fg)]" role="alert">
      {children}
    </p>
  );
}

export function Spinner({ text = "Loading…" }: { text?: string }) {
  return (
    <div className="flex items-center gap-3 px-4 py-10 justify-center text-sm text-[var(--muted)]">
      <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--brand-700)] border-t-transparent" />
      {text}
    </div>
  );
}

export function PageHeader({
  title,
  sub,
  actions,
}: {
  title: string;
  sub?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {sub && <p className="mt-1 text-sm text-[var(--muted)]">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
