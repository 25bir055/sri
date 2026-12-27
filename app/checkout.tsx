"use client";
import { useEffect, useState } from "react";
import { client } from "./db";
import { money } from "./data";
import { api } from "./actions";
export async function resume(
  order: any,
  done: () => void,
  note: (msg: string) => void,
) {
  const dialog = document.querySelector(
    "dialog[open]",
  ) as HTMLDialogElement | null;
  const restore = () => {
    if (dialog?.isConnected && !dialog.open) dialog.showModal();
  };
  try {
    if (!order.gateway?.startsWith("order_")) throw Error();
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
      handler: async (result: object) => {
        try {
          await api("verify", { ...result, id: order.id });
          sessionStorage.removeItem(
            "order:" + (await client!.auth.getSession()).data.session?.user.id,
          );
          restore();
          done();
        } catch {
          restore();
          note("Confirmation pending. Check order history before retrying.");
        }
      },
      modal: {
        ondismiss: () => {
          restore();
          note("Checkout closed. Resume from your account.");
        },
      },
    });
    modal.on("payment.failed", () =>
      note("Payment failed. Check your account before retrying."),
    );
    dialog?.close();
    modal.open();
  } catch {
    restore();
    note("Unable to open payment. Check order history or contact the store.");
  }
}
export default function Checkout({
  uid,
  items,
  cod,
  done,
}: {
  uid: string;
  items: Record<string, number>;
  cod: boolean;
  done: () => void;
}) {
  const [saved, load] = useState<any[]>([]),
    [address, edit] = useState<Record<string, string>>({}),
    [quote, set] = useState<any>(),
    [msg, note] = useState(""),
    [busy, wait] = useState(false),
    [placed, lock] = useState(false);
  useEffect(() => {
    client!
      .from("addresses")
      .select("*")
      .eq("owner", uid)
      .then(({ data }) => load(data || []));
  }, [uid]);
  return (
    <form
      className="stack"
      onChange={() => set(null)}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || placed) return;
        const a = new FormData(e.currentTarget);
        const body = {
          address,
          items,
          cash: a.has("cash"),
          code: String(a.get("code")).trim().toUpperCase(),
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
          lock(true);
          if (a.has("save"))
            await client!
              .from("addresses")
              .insert({ owner: uid, data: address });
          if (order.gateway) await resume(order, done, note);
          else {
            sessionStorage.removeItem(key);
            done();
          }
        } catch {
          note(
            "Check stock, coupon, delivery details and payment configuration. Check your account before retrying.",
          );
        } finally {
          wait(false);
        }
      }}
    >
      {saved.map((a) => (
        <button
          type="button"
          key={a.id}
          onClick={() => {
            edit(a.data);
            set(null);
          }}
        >
          Use {a.data.street}
        </button>
      ))}
      {["name", "phone", "street", "city", "state", "pin"].map((k) => (
        <input
          key={k}
          required
          placeholder={k}
          pattern={
            k === "pin"
              ? "[1-9][0-9]{5}"
              : k === "phone"
                ? "[6-9][0-9]{9}"
                : undefined
          }
          value={address[k] || ""}
          onChange={(e) => edit({ ...address, [k]: e.target.value })}
        />
      ))}
      <label>
        <input type="checkbox" name="save" /> Save address
      </label>
      <input name="code" placeholder="Coupon code" />
      <p>Razorpay · UPI / Card</p>
      {cod && (
        <label>
          <input name="cash" type="checkbox" /> Pay cash on delivery instead
        </label>
      )}
      {quote && (
        <p>
          Shipping {money(quote.shipping)} · Discount {money(quote.discount)} ·
          Total {money(quote.total)}
        </p>
      )}
      <button className="solid" disabled={busy || placed}>
        {placed ? "Order created" : quote ? "Place order" : "Review total"}
      </button>
      {msg}
    </form>
  );
}
