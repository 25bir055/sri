"use client";

import Link from "next/link";
import { use, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { client } from "../../../db";

const FAIL_REASONS = [
  "Customer unavailable",
  "Customer not responding",
  "Incorrect address",
  "Customer refused delivery",
  "OTP unavailable",
  "OTP verification failed",
  "Damaged parcel",
  "Other reason",
];

export default function VerifyDeliveryPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [shipment, setShipment] = useState<any>(null);
  const [loadError, setLoadError] = useState("");

  const [digits, setDigits] = useState(["", "", "", "", "", ""]);
  const inputsRef = useRef<(HTMLInputElement | null)[]>([]);

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [errMsg, setErrMsg] = useState("");
  const [successInfo, setSuccessInfo] = useState<{
    order_id: string;
    delivered_at: string;
  } | null>(null);

  const [showFail, setShowFail] = useState(false);
  const [failReason, setFailReason] = useState(FAIL_REASONS[0]);
  const [failNotes, setFailNotes] = useState("");

  useEffect(() => {
    async function load() {
      if (!client) {
        setLoadError("Supabase not configured.");
        setLoading(false);
        return;
      }
      const { data } = await client.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) {
        router.replace(`/delivery/login?next=/delivery/verify/${token}`);
        return;
      }
      try {
        const res = await fetch(
          `/api/delivery/verify?token=${encodeURIComponent(token)}`,
          { headers: { Authorization: "Bearer " + accessToken } },
        );
        const json = await res.json();
        if (res.status === 401) {
          router.replace(`/delivery/login?next=/delivery/verify/${token}`);
          return;
        }
        if (!res.ok) throw new Error(json.error || "Invalid QR code");
        setShipment(json.shipment);
      } catch (e: any) {
        setLoadError(e?.message || "Unable to load shipment");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [token, router]);

  function handleDigitChange(idx: number, val: string) {
    const clean = val.replace(/\D/g, "").slice(-1);
    const next = [...digits];
    next[idx] = clean;
    setDigits(next);
    if (clean && idx < 5) {
      inputsRef.current[idx + 1]?.focus();
    }
  }

  function handleKeyDown(idx: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !digits[idx] && idx > 0) {
      inputsRef.current[idx - 1]?.focus();
    }
  }

  async function submitOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!client) return;
    const otp = digits.join("");
    if (!/^\d{6}$/.test(otp)) {
      setErrMsg("Please enter all 6 digits of the customer's OTP.");
      return;
    }
    setBusy(true);
    setErrMsg("");
    setMsg("");
    try {
      const accessToken = (await client.auth.getSession()).data.session?.access_token;
      const res = await fetch("/api/delivery/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + accessToken,
        },
        body: JSON.stringify({ action: "verify_otp", token, otp }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Incorrect verification code.");
      setSuccessInfo({ order_id: json.order_id, delivered_at: json.delivered_at });
    } catch (e: any) {
      setErrMsg(e?.message || "Incorrect verification code.");
    } finally {
      setBusy(false);
    }
  }

  async function resendOtp() {
    if (!client) return;
    setBusy(true);
    setErrMsg("");
    setMsg("");
    try {
      const accessToken = (await client.auth.getSession()).data.session?.access_token;
      const res = await fetch("/api/delivery/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + accessToken,
        },
        body: JSON.stringify({ action: "resend_otp", token }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to resend OTP");
      setMsg(json.message || "Fresh OTP sent to customer.");
    } catch (e: any) {
      setErrMsg(e?.message || "Unable to resend OTP");
    } finally {
      setBusy(false);
    }
  }

  async function recordFailure() {
    if (!client) return;
    setBusy(true);
    setErrMsg("");
    try {
      const accessToken = (await client.auth.getSession()).data.session?.access_token;
      const res = await fetch("/api/delivery/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + accessToken,
        },
        body: JSON.stringify({
          action: "fail",
          token,
          reason: failReason,
          notes: failNotes,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to record attempt");
      setMsg("Delivery attempt recorded and admin notified.");
      setShowFail(false);
    } catch (e: any) {
      setErrMsg(e?.message || "Unable to record attempt");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-md p-6">
        <div className="h-64 animate-pulse rounded-2xl border border-[#eadfd6] bg-white" />
      </main>
    );
  }

  if (loadError) {
    return (
      <main className="mx-auto max-w-md p-6">
        <div className="space-y-4 rounded-2xl border border-red-200 bg-white p-6 text-center">
          <XCircle size={36} className="mx-auto text-red-600" />
          <h1 className="font-serif text-xl font-semibold text-[#800020]">
            Verification Unavailable
          </h1>
          <p className="text-sm text-[#766967]">{loadError}</p>
          <Link href="/delivery/dashboard" className="solid inline-block text-xs">
            Back to Dashboard
          </Link>
        </div>
      </main>
    );
  }

  if (successInfo) {
    return (
      <main className="mx-auto max-w-md p-6">
        <div className="space-y-4 rounded-2xl border border-emerald-200 bg-white p-6 text-center shadow-sm">
          <CheckCircle2 size={44} className="mx-auto text-emerald-600" />
          <h1 className="font-serif text-2xl font-semibold text-emerald-800">
            DELIVERY SUCCESSFUL
          </h1>
          <p className="text-sm text-[#421521]">
            Order ID: <strong className="font-mono">{successInfo.order_id.slice(0, 8)}</strong>
          </p>
          <p className="text-xs text-[#766967]">
            Delivered At: {new Date(successInfo.delivered_at).toLocaleString("en-IN")}
          </p>
          <p className="text-xs text-[#766967]">
            Thank you for completing the delivery.
          </p>
          <Link href="/delivery/dashboard" className="solid inline-block text-xs">
            Return to Delivery Dashboard
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen max-w-md bg-[#fffdfa] px-4 py-6">
      <div className="mb-4 flex items-center justify-between">
        <Link
          href="/delivery/dashboard"
          className="outline inline-flex items-center gap-1.5 text-xs"
        >
          <ArrowLeft size={14} /> Dashboard
        </Link>
        <span className="text-xs font-semibold text-[#800020]">
          {shipment.shipment_ref}
        </span>
      </div>

      <div className="space-y-5 rounded-2xl border border-[#eadfd6] bg-white p-5 shadow-xs">
        <div className="border-b border-[#eadfd6] pb-3">
          <p className="text-xs uppercase tracking-wider text-[#766967]">
            Order #{shipment.order_id.slice(0, 8)}
          </p>
          <h1 className="font-serif text-xl font-semibold text-[#800020]">
            {shipment.customer_name}
          </h1>
          <p className="mt-1 text-xs text-[#421521]">{shipment.address}</p>
          <p className="mt-1 text-xs text-[#766967]">
            Contact: {shipment.masked_phone} · Status:{" "}
            <strong className="capitalize">{shipment.status.replaceAll("_", " ")}</strong>
          </p>
        </div>

        <form className="space-y-4" onSubmit={submitOtp}>
          <p className="text-center text-xs font-medium text-[#421521]">
            Enter the 6-digit verification code from the customer
          </p>

          <div className="flex justify-center gap-2">
            {digits.map((d, i) => (
              <input
                key={i}
                ref={(el) => {
                  inputsRef.current[i] = el;
                }}
                type="tel"
                inputMode="numeric"
                maxLength={1}
                value={d}
                onChange={(e) => handleDigitChange(i, e.target.value)}
                onKeyDown={(e) => handleKeyDown(i, e)}
                className="h-12 w-11 rounded-lg border-2 border-[#d3bca7] text-center font-mono text-xl font-bold text-[#800020] focus:border-[#800020]"
              />
            ))}
          </div>

          {errMsg && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-center text-xs text-red-700">
              {errMsg}
            </p>
          )}
          {msg && (
            <p className="rounded-lg bg-emerald-50 px-3 py-2 text-center text-xs text-emerald-800">
              {msg}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="solid flex w-full items-center justify-center gap-2 py-3 text-sm font-semibold"
          >
            <ShieldCheck size={17} />
            {busy ? "Verifying…" : "Verify Delivery"}
          </button>
        </form>

        <div className="flex flex-wrap justify-between gap-2 border-t border-[#eadfd6] pt-4 text-xs">
          <button
            type="button"
            disabled={busy}
            onClick={resendOtp}
            className="outline inline-flex items-center gap-1"
          >
            <RefreshCw size={13} /> Request OTP Resend
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setShowFail(!showFail)}
            className="inline-flex items-center gap-1 rounded border border-red-200 px-3 py-1.5 text-red-700"
          >
            <AlertTriangle size={13} /> Delivery Failed
          </button>
        </div>

        {showFail && (
          <div className="space-y-3 rounded-xl border border-red-200 bg-red-50/50 p-4 text-xs">
            <label className="block font-medium text-[#421521]">
              Failure Reason
              <select
                className="mt-1 w-full bg-white"
                value={failReason}
                onChange={(e) => setFailReason(e.target.value)}
              >
                {FAIL_REASONS.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
            <textarea
              rows={2}
              value={failNotes}
              onChange={(e) => setFailNotes(e.target.value)}
              placeholder="Optional delivery notes…"
              className="w-full bg-white"
            />
            <button
              type="button"
              disabled={busy}
              onClick={recordFailure}
              className="w-full rounded-lg bg-red-700 py-2 font-semibold text-white"
            >
              Record Failed Attempt
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
