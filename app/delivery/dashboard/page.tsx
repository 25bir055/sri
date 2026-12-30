"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  LogOut,
  Package,
  QrCode,
  RefreshCw,
  Truck,
  XCircle,
} from "lucide-react";
import { client } from "../../db";

type StaffShipment = {
  id: string;
  order_id: string;
  shipment_ref: string;
  courier: string;
  tracking_number: string;
  status: string;
  verification_method: string;
  estimated_delivery: string | null;
  delivered_at: string | null;
  customer_name: string;
  city: string;
  masked_phone: string;
};

export default function DeliveryDashboard() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [shipments, setShipments] = useState<StaffShipment[]>([]);

  async function load() {
    if (!client) {
      setErr("Supabase not configured.");
      setLoading(false);
      return;
    }
    const { data } = await client.auth.getSession();
    const token = data.session?.access_token;
    if (!token) {
      router.replace("/delivery/login?next=/delivery/dashboard");
      return;
    }
    setLoading(true);
    setErr("");
    try {
      const res = await fetch("/api/delivery/verify", {
        headers: { Authorization: "Bearer " + token },
      });
      const json = await res.json();
      if (res.status === 401) {
        router.replace("/delivery/login?next=/delivery/dashboard");
        return;
      }
      if (!res.ok) throw new Error(json.error || "Access denied");
      setShipments(json.shipments || []);
    } catch (e: any) {
      setErr(e?.message || "Unable to load assigned deliveries");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pending = shipments.filter((s) => ["ready_to_ship", "shipped"].includes(s.status));
  const out = shipments.filter((s) => s.status === "out_for_delivery");
  const delivered = shipments.filter((s) => s.status === "delivered");
  const failed = shipments.filter((s) => s.status === "failed");

  return (
    <main className="mx-auto min-h-screen max-w-2xl bg-[#fffdfa] px-4 py-6">
      <header className="mb-6 flex items-center justify-between border-b border-[#eadfd6] pb-4">
        <div>
          <h1 className="font-serif text-xl font-semibold text-[#800020]">
            Delivery Dashboard
          </h1>
          <p className="text-xs text-[#766967]">Sri Shivani Silks · Assigned Shipments</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={load} className="outline p-2" aria-label="Refresh">
            <RefreshCw size={15} />
          </button>
          <button
            type="button"
            onClick={() => client?.auth.signOut().then(() => router.replace("/delivery/login"))}
            className="outline inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
          >
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </header>

      <Link
        href="/delivery/scan"
        className="solid mb-6 flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold shadow-sm"
      >
        <QrCode size={18} /> Scan Parcel QR Code
      </Link>

      {err && (
        <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-800">
          {err}
        </div>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Pending", val: pending.length, icon: Package, cls: "text-blue-700" },
          { label: "Out for Delivery", val: out.length, icon: Truck, cls: "text-purple-700" },
          { label: "Delivered", val: delivered.length, icon: CheckCircle2, cls: "text-emerald-700" },
          { label: "Failed", val: failed.length, icon: XCircle, cls: "text-red-700" },
        ].map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="rounded-xl border border-[#eadfd6] bg-white p-3.5 shadow-xs">
              <div className="flex items-center justify-between text-xs text-[#766967]">
                <span>{c.label}</span>
                <Icon size={15} className={c.cls} />
              </div>
              <p className={`mt-1 font-serif text-2xl font-semibold ${c.cls}`}>{c.val}</p>
            </div>
          );
        })}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-24 animate-pulse rounded-xl border border-[#eadfd6] bg-white" />
          ))}
        </div>
      ) : shipments.length === 0 ? (
        <div className="rounded-xl border border-[#eadfd6] bg-white p-8 text-center text-sm text-[#766967]">
          No shipments assigned to your account yet.
        </div>
      ) : (
        <div className="space-y-3">
          {shipments.map((s) => (
            <div
              key={s.id}
              className="rounded-xl border border-[#eadfd6] bg-white p-4 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-[#222]">
                    {s.customer_name} · {s.city || "India"}
                  </p>
                  <p className="font-mono text-xs text-[#766967]">
                    {s.shipment_ref} · Order #{s.order_id.slice(0, 8)}
                  </p>
                  <p className="mt-1 text-xs text-[#421521]">
                    Contact: {s.masked_phone} · Tracking: {s.tracking_number}
                  </p>
                </div>
                <span className="rounded-full bg-[#fff8e7] px-2.5 py-0.5 text-xs font-medium capitalize text-[#800020]">
                  {s.status.replaceAll("_", " ")}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
