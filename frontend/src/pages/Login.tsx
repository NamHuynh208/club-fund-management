import { useEffect, useState } from "react";
import { goToPortal } from "../lib/api";
import { getConfig } from "../lib/config";
import { ErrorText, Spinner } from "../components/ui";

/** Không còn form riêng: chuyển sang trang đăng nhập Portal CLB, xong Portal đưa về đây. */
export default function Login() {
  const [error, setError] = useState("");
  useEffect(() => {
    goToPortal("login").catch(() => setError("Couldn't open the club Portal sign-in page. Try reloading."));
  }, []);

  return (
    <div className="grid min-h-screen place-items-center bg-[var(--bg)] px-4 py-10 text-center">
      <div>
        <h1 className="text-xl font-bold uppercase tracking-wide">{getConfig().name}</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">Taking you to the club Portal sign-in…</p>
        {error ? <ErrorText>{error}</ErrorText> : <Spinner />}
      </div>
    </div>
  );
}
