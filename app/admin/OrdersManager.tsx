"use client";

import { useMemo, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Package,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Truck,
  X,
} from "lucide-react";
import { api } from "../actions";
import { money } from "../data";
import { client } from "../db";

const COURIERS = [
  "Own Delivery Staff",
  "India Post",
  "DTDC",
  "Blue Dart",
  "Delhivery",
  "Professional Couriers",
  "ST Courier",
  "Local Delivery",
  "Other",
];

const TIMELINE_STAGES = [
  { key: "confirmed", label: "Payment Confirmed" },
  { key: "packing", label: "Packing" },
  { key: "ready_to_ship", label: "Ready to Ship" },
  { key: "shipped", label: "Shipped" },
  { key: "out_for_delivery", label: "Out for Delivery" },
  { key: "delivered", label: "Delivered" },
];

function statusBadge(status: string) {
  const map: Record<string, string> = {
    pending: "bg-amber-100 text-amber-800",
    confirmed: "bg-blue-100 text-blue-800",
    processing: "bg-sky-100 text-sky-800",
    packing: "bg-indigo-100 text-indigo-800",
    ready_to_ship: "bg-cyan-100 text-cyan-800",
    shipped: "bg-purple-100 text-purple-800",
    out_for_delivery: "bg-violet-100 text-violet-800",
    delivered: "bg-emerald-100 text-emerald-800",
    cancellation_requested: "bg-orange-100 text-orange-800",
    cancelled: "bg-red-100 text-red-800",
  };
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${map[status] || "bg-stone-100 text-stone-700"}`}
    >
      {status.replaceAll("_", " ")}
    </span>
  );
}

export default function OrdersManager({
  orders,
  shipments,
  cancellations = [],
  staff,
  initialFilter = "all",
  onRefresh,
  notify,
}: {
  orders: any[];
  shipments: any[];
  cancellations?: any[];
  staff: { id: string; role: string; email: string }[];
  initialFilter?: string;
  onRefresh: () => void;
  notify: (kind: "success" | "error" | "info", text: string) => void;
}) {
  const [filter, setFilter] = useState(initialFilter);
  const [search, setSearch] = useState("");
  const [detailOrder, setDetailOrder] = useState<any | null>(null);
  const [shipModalOrder, setShipModalOrder] = useState<any | null>(null);

  // Shipment form state
  const [courier, setCourier] = useState("Own Delivery Staff");
  const [customCourier, setCustomCourier] = useState("");
  const [trackingNo, setTrackingNo] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  const [weight, setWeight] = useState("650 g");
  const [pkgCount, setPkgCount] = useState(1);
  const [shipDate, setShipDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [estDate, setEstDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 4);
    return d.toISOString().slice(0, 10);
  });
  const [staffId, setStaffId] = useState("");
  const [instructions, setInstructions] = useState("");
  const [busy, setBusy] = useState(false);
  const [qrResult, setQrResult] = useState<{
    qrDataUrl: string;
    verifyUrl: string;
    shipment: any;
  } | null>(null);

  const shipmentByOrder = useMemo(() => {
    const m = new Map<string, any>();
    for (const s of shipments) {
      if (s.status !== "cancelled" && !m.has(s.order_id)) m.set(s.order_id, s);
    }
    return m;
  }, [shipments]);

  const cancellationByOrder = useMemo(() => {
    const m = new Map<string, any>();
    for (const c of cancellations) m.set(c.order_id, c);
    return m;
  }, [cancellations]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (filter === "confirmed_all") {
        if (!["paid", "cod"].includes(o.payment) || o.status === "cancelled") return false;
      } else if (filter === "new_paid") {
        if (o.payment !== "paid" || o.status !== "confirmed") return false;
      } else if (filter === "cancellations") {
        if (o.status !== "cancellation_requested" && !cancellationByOrder.has(o.id)) return false;
      } else if (filter === "pending_payment") {
        if (!["pending", "failed"].includes(o.payment)) return false;
      } else if (filter !== "all" && o.status !== filter) {
        return false;
      }
      if (!q) return true;
      return (
        String(o.id).toLowerCase().includes(q) ||
        String(o.tracking || "").toLowerCase().includes(q) ||
        String(o.address?.name || "").toLowerCase().includes(q) ||
        String(o.address?.phone || "").toLowerCase().includes(q)
      );
    });
  }, [orders, filter, search, cancellationByOrder]);

  async function triggerAction(orderId: string, action: string, extra: object = {}) {
    setBusy(true);
    try {
      await api(action, { id: orderId, ...extra });
      notify("success", `Order updated (${action.replaceAll("_", " ")})`);
      onRefresh();
      if (detailOrder?.id === orderId) {
        setDetailOrder((prev: any) =>
          prev ? { ...prev, status: action === "cancel" ? "cancelled" : action } : null,
        );
      }
    } catch {
      notify("error", "Unable to update order.");
    } finally {
      setBusy(false);
    }
  }

  async function submitShipment(e: React.FormEvent) {
    e.preventDefault();
    if (!shipModalOrder || !client) return;
    setBusy(true);
    try {
      const token = (await client.auth.getSession()).data.session?.access_token;
      const finalCourier = courier === "Other" ? customCourier.trim() || "Other" : courier;
      const mode =
        finalCourier === "Own Delivery Staff" || finalCourier === "Local Delivery"
          ? "own_staff"
          : "external_courier";

      const res = await fetch("/api/admin/shipments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({
          order_id: shipModalOrder.id,
          courier: finalCourier,
          mode,
          tracking_number: trackingNo.trim(),
          tracking_url: trackingUrl.trim(),
          package_weight: weight.trim(),
          package_count: pkgCount,
          shipping_date: shipDate,
          estimated_delivery: estDate,
          delivery_staff_id: staffId || null,
          instructions: instructions.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to create shipment");
      setQrResult({
        qrDataUrl: json.qrDataUrl,
        verifyUrl: json.verifyUrl,
        shipment: json.shipment,
      });
      notify("success", "Shipment created, QR generated, and customer notified!");
      onRefresh();
    } catch (err: any) {
      notify("error", err?.message || "Unable to create shipment");
    } finally {
      setBusy(false);
    }
  }

  async function regenerateQr(shipmentId: string) {
    if (!client) return;
    setBusy(true);
    try {
      const token = (await client.auth.getSession()).data.session?.access_token;
      const res = await fetch("/api/admin/shipments", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({ action: "regenerate_qr", shipment_id: shipmentId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed");
      setQrResult({ qrDataUrl: json.qrDataUrl, verifyUrl: json.verifyUrl, shipment: { id: shipmentId } });
      notify("success", "New QR code generated; previous QR code revoked.");
    } catch (err: any) {
      notify("error", err?.message || "QR regeneration failed");
    } finally {
      setBusy(false);
    }
  }

  if (detailOrder) {
    const ship = shipmentByOrder.get(detailOrder.id);
    const stageIdx = TIMELINE_STAGES.findIndex((s) => s.key === detailOrder.status);
    const addr = detailOrder.address || {};
    const isVerifiedPaid = ["paid", "cod"].includes(detailOrder.payment);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setDetailOrder(null)}
            className="outline inline-flex items-center gap-1.5 text-xs"
          >
            <ArrowLeft size={14} /> Back to Orders
          </button>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="outline inline-flex items-center gap-1.5 text-xs"
            >
              <Printer size={14} /> Print Invoice / Label
            </button>
          </div>
        </div>

        {/* Visual Timeline */}
        <div className="rounded-xl border border-[#eadfd6] bg-white p-5 shadow-xs">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#800020]">
                Order #{detailOrder.id.slice(0, 8)}
              </h2>
              <p className="text-xs text-[#766967]">
                {new Date(detailOrder.created_at).toLocaleString("en-IN")} · Payment:{" "}
                <strong className="uppercase">{detailOrder.payment}</strong>
              </p>
            </div>
            {statusBadge(detailOrder.status)}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
            {TIMELINE_STAGES.map((st, idx) => {
              const done = stageIdx >= idx && detailOrder.status !== "cancelled";
              const current = stageIdx === idx && detailOrder.status !== "cancelled";
              return (
                <div
                  key={st.key}
                  className={`rounded-lg border p-2.5 text-center text-xs ${
                    current
                      ? "border-[#800020] bg-[#fff8e7] font-semibold text-[#800020]"
                      : done
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-[#eadfd6] bg-white text-[#766967]"
                  }`}
                >
                  <CheckCircle2
                    size={16}
                    className={`mx-auto mb-1 ${done ? "text-emerald-600" : "text-stone-300"}`}
                  />
                  {st.label}
                </div>
              );
            })}
          </div>

          {/* Workflow Action Buttons */}
          <div className="mt-5 flex flex-wrap gap-2 border-t border-[#eadfd6] pt-4">
            {detailOrder.status === "cancellation_requested" && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (confirm("Approve cancellation? This will cancel the order, restore stock, and initiate refund if paid online.")) {
                      triggerAction(detailOrder.id, "approve_cancellation");
                    }
                  }}
                  className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Approve Cancellation
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    const note = prompt("Reason for rejecting cancellation:", "Order is already being prepared");
                    if (note !== null) triggerAction(detailOrder.id, "reject_cancellation", { note });
                  }}
                  className="rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800"
                >
                  Reject Cancellation
                </button>
              </>
            )}
            {isVerifiedPaid && detailOrder.status === "pending" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => triggerAction(detailOrder.id, "confirm_order")}
                className="solid text-xs"
              >
                Confirm Order
              </button>
            )}
            {isVerifiedPaid && detailOrder.status === "confirmed" && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => triggerAction(detailOrder.id, "processing")}
                  className="outline text-xs"
                >
                  Mark as Processing
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => triggerAction(detailOrder.id, "packing")}
                  className="solid text-xs"
                >
                  Start Packing
                </button>
              </>
            )}
            {isVerifiedPaid && detailOrder.status === "processing" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => triggerAction(detailOrder.id, "packing")}
                className="solid text-xs"
              >
                Start Packing
              </button>
            )}
            {isVerifiedPaid && detailOrder.status === "packing" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => triggerAction(detailOrder.id, "ready_to_ship")}
                className="solid text-xs"
              >
                Mark as Packed
              </button>
            )}
            {isVerifiedPaid &&
              ["confirmed", "packing", "ready_to_ship"].includes(detailOrder.status) &&
              !ship && (
                <button
                  type="button"
                  onClick={() => setShipModalOrder(detailOrder)}
                  className="solid inline-flex items-center gap-1.5 text-xs"
                >
                  <Truck size={14} /> Create Shipment &amp; QR
                </button>
              )}
            {ship && (
              <button
                type="button"
                onClick={() => regenerateQr(ship.id)}
                className="outline inline-flex items-center gap-1.5 text-xs"
              >
                <RefreshCw size={14} /> Regenerate Delivery QR
              </button>
            )}
            {["pending", "confirmed", "packing", "ready_to_ship"].includes(detailOrder.status) && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (confirm("Cancel this order and restore inventory?")) {
                    triggerAction(detailOrder.id, "cancel");
                  }
                }}
                className="outline text-xs text-red-700"
              >
                Cancel Order
              </button>
            )}
            {detailOrder.payment === "paid" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (confirm("Initiate full Razorpay refund for this order?")) {
                    triggerAction(detailOrder.id, "refund");
                  }
                }}
                className="outline text-xs"
              >
                Initiate Refund
              </button>
            )}
          </div>
        </div>

        {/* Customer + Items */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-[#eadfd6] bg-white p-5 shadow-xs space-y-2 text-sm">
            <h3 className="font-serif text-base font-semibold text-[#650f21]">
              Delivery Details
            </h3>
            <p className="font-semibold">{addr.name || "Customer"}</p>
            <p className="text-xs text-[#421521]">Phone: {addr.phone || "—"}</p>
            <p className="text-xs text-[#421521]">
              {[addr.street, addr.city, addr.state, addr.pin].filter(Boolean).join(", ")}
            </p>
            {ship && (
              <div className="mt-3 rounded-lg bg-[#fffaf2] p-3 text-xs space-y-1">
                <p>
                  <strong>Shipment Ref:</strong> {ship.shipment_ref}
                </p>
                <p>
                  <strong>Courier:</strong> {ship.courier} ({ship.tracking_number})
                </p>
                <p>
                  <strong>Verification:</strong> {ship.verification_method?.replaceAll("_", " ")}
                </p>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#eadfd6] bg-white p-5 shadow-xs space-y-3 text-sm">
            <h3 className="font-serif text-base font-semibold text-[#650f21]">
              Order Summary
            </h3>
            <div className="divide-y divide-[#eadfd6]">
              {(detailOrder.order_items || []).map((item: any) => (
                <div key={item.sku} className="flex justify-between py-2 text-xs">
                  <span>
                    {item.name} ({item.sku}) × {item.qty}
                  </span>
                  <strong>{money((item.price || 0) * (item.qty || 1))}</strong>
                </div>
              ))}
            </div>
            <div className="border-t border-[#eadfd6] pt-2 text-xs space-y-1 text-right">
              <p>Shipping: {money(detailOrder.shipping || 0)}</p>
              <p>Discount: −{money(detailOrder.discount || 0)}</p>
              <p className="text-base font-semibold text-[#800020]">
                Total Paid: {money(detailOrder.total || 0)}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { key: "all", label: "All" },
            { key: "new_paid", label: "New Paid" },
            { key: "cancellations", label: "Cancellation Requests" },
            { key: "packing", label: "Packing" },
            { key: "ready_to_ship", label: "Ready to Ship" },
            { key: "shipped", label: "Shipped" },
            { key: "out_for_delivery", label: "Out for Delivery" },
            { key: "delivered", label: "Delivered" },
            { key: "cancelled", label: "Cancelled" },
            { key: "pending_payment", label: "Unpaid / Failed" },
          ].map((t) => (
            <button
              type="button"
              key={t.key}
              onClick={() => setFilter(t.key)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                filter === t.key
                  ? "bg-[#800020] text-white"
                  : "border border-[#eadfd6] bg-white text-[#421521]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[220px]">
          <Search
            size={14}
            className="absolute top-1/2 left-3 -translate-y-1/2 text-[#766967]"
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order ID, name, phone…"
            className="w-full pl-8 text-xs"
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#eadfd6] bg-white shadow-xs">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#eadfd6] bg-[#fffaf2] text-[#766967]">
            <tr>
              <th className="p-3">Order</th>
              <th className="p-3">Customer</th>
              <th className="p-3">Items</th>
              <th className="p-3">Total</th>
              <th className="p-3">Payment</th>
              <th className="p-3">Status</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eadfd6]">
            {filtered.map((o) => {
              const isPaid = ["paid", "cod"].includes(o.payment);
              return (
                <tr key={o.id} className="hover:bg-[#fffaf2]/60">
                  <td className="p-3 font-mono">
                    <p className="font-semibold text-[#800020]">#{o.id.slice(0, 8)}</p>
                    <p className="text-[11px] text-[#766967]">
                      {new Date(o.created_at).toLocaleDateString("en-IN")}
                    </p>
                  </td>
                  <td className="p-3">
                    <p className="font-medium">{o.address?.name || "Customer"}</p>
                    <p className="text-[11px] text-[#766967]">
                      {o.address?.city} · {o.address?.phone}
                    </p>
                  </td>
                  <td className="p-3">{o.order_items?.length || 0} item(s)</td>
                  <td className="p-3 font-semibold">{money(o.total || 0)}</td>
                  <td className="p-3 uppercase">{o.payment}</td>
                  <td className="p-3">{statusBadge(o.status)}</td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDetailOrder(o)}
                        className="outline px-2.5 py-1 text-[11px]"
                      >
                        View
                      </button>
                      {o.status === "cancellation_requested" && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              if (confirm("Approve cancellation & restore stock?"))
                                triggerAction(o.id, "approve_cancellation");
                            }}
                            className="rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-medium text-white"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const note = prompt("Rejection reason:", "Order already in progress");
                              if (note !== null) triggerAction(o.id, "reject_cancellation", { note });
                            }}
                            className="rounded border border-red-300 bg-red-50 px-2 py-1 text-[11px] text-red-800"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {isPaid && o.status === "confirmed" && (
                        <button
                          type="button"
                          onClick={() => triggerAction(o.id, "packing")}
                          className="solid px-2.5 py-1 text-[11px]"
                        >
                          <Package size={12} className="mr-1 inline" />
                          Pack
                        </button>
                      )}
                      {isPaid && ["packing", "ready_to_ship"].includes(o.status) && (
                        <button
                          type="button"
                          onClick={() => setShipModalOrder(o)}
                          className="solid px-2.5 py-1 text-[11px]"
                        >
                          <Truck size={12} className="mr-1 inline" />
                          Ship
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="p-8 text-center text-[#766967]">
                  No orders in this queue.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Create Shipment & QR Modal */}
      {shipModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-serif text-lg font-semibold text-[#800020]">
                Create Shipment (#{shipModalOrder.id.slice(0, 8)})
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShipModalOrder(null);
                  setQrResult(null);
                }}
              >
                <X size={18} />
              </button>
            </div>

            {qrResult ? (
              <div className="space-y-4 text-center">
                <p className="text-sm font-medium text-emerald-800">
                  Shipment dispatched &amp; secure QR code ready!
                </p>
                <img
                  src={qrResult.qrDataUrl}
                  alt="Delivery QR Code"
                  className="mx-auto h-52 w-52 rounded-lg border border-[#eadfd6]"
                />
                <p className="text-xs text-[#766967]">
                  Customer received their private 6-digit delivery OTP separately. Never print the OTP on the shipping label.
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <a
                    href={qrResult.qrDataUrl}
                    download={`qr-${shipModalOrder.id.slice(0, 8)}.png`}
                    className="solid inline-flex items-center gap-1.5 text-xs"
                  >
                    <Download size={14} /> Download QR PNG
                  </a>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="outline inline-flex items-center gap-1.5 text-xs"
                  >
                    <Printer size={14} /> Print Label
                  </button>
                </div>
              </div>
            ) : (
              <form className="space-y-3 text-xs" onSubmit={submitShipment}>
                <label className="block font-medium">
                  Courier Partner
                  <select
                    className="mt-1 w-full"
                    value={courier}
                    onChange={(e) => setCourier(e.target.value)}
                  >
                    {COURIERS.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>

                {courier === "Other" && (
                  <input
                    required
                    value={customCourier}
                    onChange={(e) => setCustomCourier(e.target.value)}
                    placeholder="Enter courier name"
                    className="w-full"
                  />
                )}

                {(courier === "Own Delivery Staff" || courier === "Local Delivery") && (
                  <label className="block font-medium">
                    Assign Delivery Staff
                    <select
                      className="mt-1 w-full"
                      value={staffId}
                      onChange={(e) => setStaffId(e.target.value)}
                    >
                      <option value="">Any authorized delivery staff</option>
                      {staff.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.email} ({s.role})
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <label className="block font-medium">
                    Tracking / AWB Number
                    <input
                      value={trackingNo}
                      onChange={(e) => setTrackingNo(e.target.value)}
                      placeholder="Auto if blank"
                      className="mt-1 w-full"
                    />
                  </label>
                  <label className="block font-medium">
                    Package Weight
                    <input
                      value={weight}
                      onChange={(e) => setWeight(e.target.value)}
                      className="mt-1 w-full"
                    />
                  </label>
                  <label className="block font-medium">
                    Shipping Date
                    <input
                      type="date"
                      value={shipDate}
                      onChange={(e) => setShipDate(e.target.value)}
                      className="mt-1 w-full"
                    />
                  </label>
                  <label className="block font-medium">
                    Estimated Delivery
                    <input
                      type="date"
                      value={estDate}
                      onChange={(e) => setEstDate(e.target.value)}
                      className="mt-1 w-full"
                    />
                  </label>
                  <label className="block font-medium">
                    Packages
                    <input
                      type="number"
                      min={1}
                      value={pkgCount}
                      onChange={(e) => setPkgCount(Math.max(1, Number(e.target.value)))}
                      className="mt-1 w-full"
                    />
                  </label>
                  <label className="block font-medium">
                    Tracking URL (Optional)
                    <input
                      value={trackingUrl}
                      onChange={(e) => setTrackingUrl(e.target.value)}
                      placeholder="https://..."
                      className="mt-1 w-full"
                    />
                  </label>
                </div>

                <label className="block font-medium">
                  Delivery Instructions
                  <textarea
                    rows={2}
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    className="mt-1 w-full"
                  />
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="solid flex w-full items-center justify-center gap-2 py-2.5 text-xs font-semibold"
                >
                  <QrCode size={15} />
                  {busy ? "Dispatching…" : "Mark as Shipped & Generate QR"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
