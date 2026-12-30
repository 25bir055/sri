"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ShieldCheck, Truck } from "lucide-react";
import { client } from "../../db";

function DeliveryLoginInner() {
  const router = useRouter();
  const params = useSearchParams();
  const nextPath = params.get("next") || "/delivery/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!client) return;
    client.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        router.replace(nextPath);
      }
    });
  }, [router, nextPath]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!client) {
      setErr("Supabase is not configured.");
      return;
    }
    setBusy(true);
    setErr("");
    const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) {
      setErr(error.message);
      return;
    }
    router.replace(nextPath);
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center bg-[#fffdfa] px-5 py-10">
      <div className="space-y-5 rounded-2xl border border-[#eadfd6] bg-white p-6 shadow-sm">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#800020] text-[#fff8e7]">
            <Truck size={22} />
          </div>
          <h1 className="font-serif text-2xl font-semibold text-[#800020]">
            SRI SHIVANI SILKS
          </h1>
          <p className="text-xs tracking-widest text-[#766967]">
            DELIVERY PARTNER PORTAL
          </p>
        </div>

        <form className="space-y-3" onSubmit={onSubmit}>
          <label className="block text-xs font-medium text-[#421521]">
            Staff Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="delivery@srishivanisilks.com"
              className="mt-1 w-full"
            />
          </label>
          <label className="block text-xs font-medium text-[#421521]">
            Password
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="mt-1 w-full"
            />
          </label>
          {err && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
              {err}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="solid flex w-full items-center justify-center gap-2 py-2.5 text-sm font-medium"
          >
            <ShieldCheck size={16} />
            {busy ? "Signing in…" : "Sign In to Delivery Portal"}
          </button>
        </form>
      </div>
    </main>
  );
}

export default function DeliveryLogin() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-sm">Loading…</div>}>
      <DeliveryLoginInner />
    </Suspense>
  );
}
