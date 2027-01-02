"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, CreditCard, RefreshCw, ShieldCheck, ShoppingBag } from "lucide-react";
import { client } from "./db";
import { money } from "./data";
import { api } from "./actions";

export type CheckoutLine = {
  sku: string;
  size: string;
  price: number;
  qty: number;
  p: { name: string; images: string[] };
};

export type OrderSuccessInfo = {
  orderId: string;
  paymentId: string;
  paymentStatus: string;
  amount: number;
  date: string;
  estimatedDelivery: string;
  address: Record<string, string>;
  lines: CheckoutLine[];
};

export async function resume(
  order: any,
  done: (verifyRes?: any) => void,
  note: (msg: string) => void,
) {
  const dialog = document.querySelector(
    "dialog[open]",
  ) as HTMLDialogElement | null;
  const restore = () => {
    if (dialog?.isConnected && !dialog.open) dialog.showModal();
  };
  try {
    if (!order.gateway?.startsWith("order_")) throw Error("Invalid gateway order");
    if (!(window as any).Razorpay)
      await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
      });
    const modal = new (window as any).Razorpay({
      key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
      order_id: order.gateway,
      amount: order.total * 100,
      currency: "INR",
      name: "Sri Shivani Silks",
      description: `Order #${String(order.id).slice(0, 8)}`,
      prefill: {
        name: order.address?.name || "",
        email: order.address?.email || "",
        contact: order.address?.phone ? `+91${order.address.phone}` : "",
      },
      handler: async (result: object) => {
        try {
          const verified = await api("verify", { ...result, id: order.id });
          sessionStorage.removeItem(
            "order:" + (await client!.auth.getSession()).data.session?.user.id,
          );
          restore();
          done(verified);
        } catch {
          restore();
          note("Confirmation pending. Check order history in My Orders before retrying.");
        }
      },
      modal: {
        ondismiss: () => {
          restore();
          note("Payment popup closed. Your order is saved as Payment Pending — you can retry anytime.");
        },
      },
    });
    modal.on("payment.failed", async (resp: any) => {
      const reason = resp?.error?.description || "Payment failed";
      await api("payment_failed", { id: order.id, reason }).catch(() => undefined);
      restore();
      note(`Payment failed: ${reason}. You can retry payment below or from My Orders.`);
    });
    dialog?.close();
    modal.open();
  } catch {
    restore();
    note("Unable to open Razorpay payment gateway. Check your configuration or retry from My Orders.");
  }
}

export default function Checkout({
  uid,
  items,
  lines = [],
  cod,
  done,
  onTrackOrder,
  onContinue,
}: {
  uid: string;
  items: Record<string, number>;
  lines?: CheckoutLine[];
  cod: boolean;
  done: () => Promise<void> | void;
  onTrackOrder?: () => void;
  onContinue?: () => void;
}) {
  const [saved, load] = useState<any[]>([]);
  const [email, setEmail] = useState("");
  const [address, edit] = useState<Record<string, string>>({});
  const [quote, set] = useState<any>();
  const [msg, note] = useState("");
  const [busy, wait] = useState(false);
  const [pendingOrder, setPendingOrder] = useState<any>(null);
  const [successInfo, setSuccessInfo] = useState<OrderSuccessInfo | null>(null);

  useEffect(() => {
    if (!client) return;
    client.auth.getUser().then(({ data }) => {
      if (data.user?.email) {
        setEmail(data.user.email);
        edit((prev) => ({ ...prev, email: prev.email || data.user!.email! }));
      }
    });
    client
      .from("addresses")
      .select("*")
      .eq("owner", uid)
      .then(({ data }) => load(data || []));
  }, [uid]);

  if (successInfo) {
    return (
      <div className="space-y-4 rounded-xl border border-emerald-200 bg-white p-5 text-xs">
        <div className="text-center">
          <CheckCircle2 size={40} className="mx-auto text-emerald-600" />
          <h3 className="mt-2 font-serif text-xl font-semibold text-emerald-800">
            Order Placed Successfully!
          </h3>
          <p className="text-[#766967]">
            Thank you for shopping with Sri Shivani Silks.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-lg bg-[#fffaf2] p-3 border border-[#eadfd6]">
          <div>
            <span className="text-[#766967]">Order ID</span>
            <p className="font-mono font-semibold text-[#800020]">
              #{successInfo.orderId.slice(0, 8)}
            </p>
          </div>
          <div>
            <span className="text-[#766967]">Payment ID</span>
            <p className="font-mono font-semibold">{successInfo.paymentId}</p>
          </div>
          <div>
            <span className="text-[#766967]">Payment Status</span>
            <p className="font-semibold uppercase text-emerald-700">
              {successInfo.paymentStatus}
            </p>
          </div>
          <div>
            <span className="text-[#766967]">Order Amount</span>
            <p className="font-semibold text-[#800020]">
              {money(successInfo.amount)}
            </p>
          </div>
          <div>
            <span className="text-[#766967]">Order Date</span>
            <p>{successInfo.date}</p>
          </div>
          <div>
            <span className="text-[#766967]">Est. Delivery</span>
            <p>{successInfo.estimatedDelivery}</p>
          </div>
        </div>

        <div className="rounded-lg border border-[#eadfd6] p-3">
          <p className="font-semibold text-[#421521]">Delivery Address</p>
          <p className="text-[#766967]">
            {successInfo.address.name} · {successInfo.address.phone}
          </p>
          <p className="text-[#766967]">
            {[
              successInfo.address.street,
              successInfo.address.district,
              successInfo.address.city,
              successInfo.address.state,
              successInfo.address.pin,
            ]
              .filter(Boolean)
              .join(", ")}
          </p>
        </div>

        {successInfo.lines.length > 0 && (
          <div className="divide-y divide-[#eadfd6] rounded-lg border border-[#eadfd6] px-3">
            {successInfo.lines.map((l) => (
              <div key={l.sku} className="flex items-center justify-between py-2">
                <div className="flex items-center gap-2">
                  <img
                    src={l.p.images[0]}
                    alt={l.p.name}
                    className="h-10 w-8 rounded object-cover"
                  />
                  <span>
                    {l.p.name} ({l.size}) × {l.qty}
                  </span>
                </div>
                <strong>{money(l.price * l.qty)}</strong>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-2">
          <button
            type="button"
            onClick={() => (onTrackOrder ? onTrackOrder() : undefined)}
            className="solid flex-1 text-xs"
          >
            Track Order
          </button>
          <button
            type="button"
            onClick={() => (onContinue ? onContinue() : undefined)}
            className="outline flex-1 text-xs"
          >
            Continue Shopping
          </button>
        </div>
      </div>
    );
  }

  const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);

  return (
    <form
      className="stack text-xs"
      onChange={() => {
        set(null);
        setPendingOrder(null);
      }}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;

        if (pendingOrder?.gateway) {
          await resume(
            pendingOrder,
            async (verified) => {
              const est = new Date();
              est.setDate(est.getDate() + 5);
              await done();
              setSuccessInfo({
                orderId: pendingOrder.id,
                paymentId: verified?.payment_id || pendingOrder.gateway,
                paymentStatus: "paid",
                amount: pendingOrder.total,
                date: new Date().toLocaleDateString("en-IN"),
                estimatedDelivery: est.toLocaleDateString("en-IN"),
                address: { ...address, email },
                lines,
              });
            },
            note,
          );
          return;
        }

        const a = new FormData(e.currentTarget);
        const body = {
          address: { ...address, email },
          items,
          cash: a.has("cash"),
          code: String(a.get("code") || "").trim().toUpperCase(),
        };
        const hash = Array.from(
            new Uint8Array(
              await crypto.subtle.digest(
                "SHA-256",
                new TextEncoder().encode(JSON.stringify(body)),
              ),
            ),
          ).join("-"),
          key = "order:" + uid;
        let pending = JSON.parse(sessionStorage.getItem(key) || "null");
        if (!pending || pending.hash !== hash)
          pending = { hash, id: crypto.randomUUID() };
        wait(true);
        note("");
        try {
          if (!quote) {
            set(await api("quote", { ...body, id: crypto.randomUUID() }));
            return;
          }
          sessionStorage.setItem(key, JSON.stringify(pending));
          const order = await api("checkout", {
            ...body,
            expected: quote.total,
            id: pending.id,
          });
          if (a.has("save"))
            await client!
              .from("addresses")
              .insert({ owner: uid, data: { ...address, email } });

          if (order.gateway) {
            const fullOrder = { ...order, address: { ...address, email } };
            setPendingOrder(fullOrder);
            await resume(
              fullOrder,
              async (verified) => {
                const est = new Date();
                est.setDate(est.getDate() + 5);
                await done();
                setSuccessInfo({
                  orderId: order.id,
                  paymentId: verified?.payment_id || order.gateway,
                  paymentStatus: "paid",
                  amount: order.total,
                  date: new Date().toLocaleDateString("en-IN"),
                  estimatedDelivery: est.toLocaleDateString("en-IN"),
                  address: { ...address, email },
                  lines,
                });
              },
              note,
            );
          } else {
            sessionStorage.removeItem(key);
            const est = new Date();
            est.setDate(est.getDate() + 5);
            await done();
            setSuccessInfo({
              orderId: order.id,
              paymentId: "COD",
              paymentStatus: "cod",
              amount: order.total,
              date: new Date().toLocaleDateString("en-IN"),
              estimatedDelivery: est.toLocaleDateString("en-IN"),
              address: { ...address, email },
              lines,
            });
          }
        } catch (err: any) {
          note(
            err?.message ||
              "Check stock, coupon, delivery details and payment configuration. Check your account before retrying.",
          );
        } finally {
          wait(false);
        }
      }}
    >
      {/* Order Items Summary */}
      {lines.length > 0 && (
        <div className="rounded-lg border border-[#eadfd6] bg-[#fffaf2] p-3 space-y-2">
          <p className="flex items-center gap-1.5 font-semibold text-[#800020]">
            <ShoppingBag size={14} /> Order Items ({lines.length})
          </p>
          <div className="divide-y divide-[#eadfd6]">
            {lines.map((l) => (
              <div key={l.sku} className="flex items-center justify-between gap-2 py-1.5">
                <div className="flex items-center gap-2">
                  <img
                    src={l.p.images[0]}
                    alt={l.p.name}
                    className="h-10 w-8 rounded object-cover"
                  />
                  <div>
                    <p className="font-medium text-[#222]">
                      {l.p.name} · {l.size}
                    </p>
                    <p className="font-mono text-[10px] text-[#766967]">
                      SKU: {l.sku} · Qty: {l.qty}
                    </p>
                  </div>
                </div>
                <strong>{money(l.price * l.qty)}</strong>
              </div>
            ))}
          </div>
          <div className="flex justify-between border-t border-[#eadfd6] pt-2 text-[#421521]">
            <span>Items Subtotal</span>
            <strong>{money(subtotal)}</strong>
          </div>
        </div>
      )}

      {saved.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {saved.map((a) => (
            <button
              type="button"
              key={a.id}
              className="outline text-[11px]"
              onClick={() => {
                edit(a.data);
                set(null);
                setPendingOrder(null);
              }}
            >
              Use {a.data.street}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <input
          required
          placeholder="Full Name"
          value={address.name || ""}
          onChange={(e) => edit({ ...address, name: e.target.value })}
        />
        <input
          required
          placeholder="Mobile Number (10 digits)"
          pattern="[6-9][0-9]{9}"
          value={address.phone || ""}
          onChange={(e) => edit({ ...address, phone: e.target.value })}
        />
        <input
          required
          type="email"
          placeholder="Email Address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="sm:col-span-2"
        />
        <input
          required
          placeholder="Delivery Address (House No, Street)"
          value={address.street || ""}
          onChange={(e) => edit({ ...address, street: e.target.value })}
          className="sm:col-span-2"
        />
        <input
          required
          placeholder="City / Town"
          value={address.city || ""}
          onChange={(e) => edit({ ...address, city: e.target.value })}
        />
        <input
          placeholder="District"
          value={address.district || ""}
          onChange={(e) => edit({ ...address, district: e.target.value })}
        />
        <input
          required
          placeholder="State"
          value={address.state || ""}
          onChange={(e) => edit({ ...address, state: e.target.value })}
        />
        <input
          required
          placeholder="Pincode (6 digits)"
          pattern="[1-9][0-9]{5}"
          value={address.pin || ""}
          onChange={(e) => edit({ ...address, pin: e.target.value })}
        />
      </div>

      <label className="inline-flex items-center gap-2">
        <input type="checkbox" name="save" /> Save address for future orders
      </label>

      <input name="code" placeholder="Coupon code (optional)" />

      <div className="rounded-lg border border-[#eadfd6] bg-[#fffaf2] p-3 space-y-1">
        <p className="flex items-center gap-1.5 font-semibold text-[#421521]">
          <ShieldCheck size={14} className="text-[#800020]" />
          Razorpay Secure Payment (UPI, UPI QR, Cards, Net Banking, Wallets)
        </p>
        {cod && (
          <label className="inline-flex items-center gap-2 pt-1">
            <input name="cash" type="checkbox" /> Pay Cash on Delivery instead
          </label>
        )}
      </div>

      {quote && (
        <div className="rounded-lg border border-[#800020]/30 bg-[#fff8e7] p-3 space-y-1">
          <div className="flex justify-between">
            <span>Shipping Charges</span>
            <span>{quote.shipping === 0 ? "FREE" : money(quote.shipping)}</span>
          </div>
          {quote.discount > 0 && (
            <div className="flex justify-between text-emerald-700">
              <span>Coupon Discount</span>
              <span>−{money(quote.discount)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-[#d3bca7] pt-1 text-sm font-bold text-[#800020]">
            <span>Final Payable Amount</span>
            <span>{money(quote.total)}</span>
          </div>
        </div>
      )}

      <button className="solid flex items-center justify-center gap-2 py-2.5 text-sm font-semibold" disabled={busy}>
        {pendingOrder?.gateway ? (
          <>
            <RefreshCw size={15} /> Retry Razorpay Payment
          </>
        ) : quote ? (
          <>
            <CreditCard size={15} /> Proceed to Payment
          </>
        ) : (
          "Review Total & Delivery"
        )}
      </button>

      {msg && (
        <p className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-red-700">
          {msg}
        </p>
      )}
    </form>
  );
}
