import { createClient } from "@supabase/supabase-js";
import { createHmac, timingSafeEqual } from "node:crypto";
import { url } from "../db";
const env = process.env,
  secret = env.RAZORPAY_KEY_SECRET,
  key = env.RAZORPAY_KEY_ID;
function check(valid: unknown) {
  if (!valid) throw Error();
}
function verify(body: string, sig: string, k?: string) {
  check(k);
  check(
    timingSafeEqual(
      createHmac("sha256", k!).update(body).digest(),
      Buffer.from(sig, "hex"),
    ),
  );
}
async function razor(path: string, data?: object) {
  check(
    secret && key && (key.startsWith("rzp_test_") || env.ALLOW_LIVE === "yes"),
  );
  const res = await fetch("https://api.razorpay.com/v1/" + path, {
    headers: {
      Authorization:
        "Basic " + Buffer.from(key + ":" + secret).toString("base64"),
      "Content-Type": "application/json",
    },
    method: data ? "POST" : "GET",
    body: JSON.stringify(data),
  });
  check(res.ok);
  return res.json();
}
const json = Response.json.bind(Response);
export async function POST(req: Request) {
  try {
    const db = createClient(url!, env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const rpc = async (name: string, args: Record<string, unknown>) => {
      const { data, error } = await db.rpc(name, args);
      check(!error);
      return data;
    };
    const raw = await req.text();
    check(raw.length < 16000);
    const signature = req.headers.get("x-razorpay-signature");
    if (signature) {
      verify(raw, signature, env.RAZORPAY_WEBHOOK_SECRET);
      const { event, payload } = JSON.parse(raw),
        p = payload.payment?.entity;
      if (event === "payment.captured") {
        check(p.currency === "INR" && p.status === "captured");
        await rpc("capture", { g: p.order_id, p: p.id, amount: p.amount });
      }
      if (event === "refund.processed") {
        const f = payload.refund.entity;
        const { data: pay } = await db
          .from("payments")
          .select("*")
          .eq("reference", f.payment_id)
          .single();
        check(pay);
        const { data } = await db
          .from("orders")
          .update({ payment: "refunded" })
          .eq("id", pay.order_id)
          .eq("total", f.amount / 100)
          .select()
          .single();
        check(data);
        await rpc("cancel_order", { r: pay.order_id });
      }
      await db.from("payment_events").upsert({
        id:
          req.headers.get("x-razorpay-event-id") ||
          createHmac("sha256", "event").update(raw).digest("hex"),
        kind: event,
      });
      return json({ ok: true });
    }
    const b = JSON.parse(raw),
      r = b.id;
    const ip =
      req.headers.get("x-vercel-forwarded-for") ||
      req.headers.get("x-real-ip") ||
      "local";
    check(
      await rpc("throttle", { k: ip + ":" + Math.floor(Date.now() / 60000) }),
    );
    if (b.action === "subscribe") {
      check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email) && b.email.length < 255);
      check(
        !(
          await db
            .from("newsletter_subscribers")
            .upsert({ email: b.email.toLowerCase() })
        ).error,
      );
      return json({ ok: true });
    }
    const {
      data: { user },
    } = await db.auth.getUser(req.headers.get("authorization")?.slice(7) || "");
    if (!user?.email_confirmed_at) throw Error();
    const u = user.id;
    if (["ship", "cancel", "refund"].includes(b.action)) {
      check(
        (await db.from("user_roles").select("id").eq("id", u).single()).data,
      );
      if (b.action === "cancel") {
        await rpc("cancel_order", { r });
        check(
          (await db.from("orders").select("status").eq("id", r).single()).data
            ?.status === "cancelled",
        );
      }
      if (b.action === "ship") {
        check(["shipped", "delivered"].includes(b.status));
        check(
          (
            await db
              .from("orders")
              .update({
                status: b.status,
                tracking: String(b.tracking).slice(0, 150),
              })
              .eq("id", r)
              .eq("status", b.status === "shipped" ? "confirmed" : "shipped")
              .select()
              .single()
          ).data,
        );
      }
      if (b.action === "refund") {
        const { data } = await db
          .from("orders")
          .update({ payment: "refunding" })
          .eq("id", r)
          .eq("payment", "paid")
          .select()
          .single();
        check(data);
        const { data: pay } = await db
          .from("payments")
          .select("*")
          .eq("order_id", r)
          .single();
        const f = await razor("payments/" + pay.reference + "/refund", {
          amount: data.total * 100,
        });
        check(
          !(
            await db.from("payments").update({ refund: f.id }).eq("order_id", r)
          ).error,
        );
      }
      return json({ ok: true });
    }
    if (b.action === "verify") {
      const { data: o } = await db
        .from("orders")
        .select("*")
        .eq("id", r)
        .eq("owner", u)
        .single();
      const p = b.razorpay_payment_id;
      verify(o.gateway + "|" + p, b.razorpay_signature, secret);
      const actual = await razor("payments/" + p);
      check(
        actual.order_id === o.gateway &&
          actual.currency === "INR" &&
          actual.status === "captured",
      );
      await rpc("capture", { g: o.gateway, p, amount: actual.amount });
      return json({ ok: true });
    }
    check(["quote", "checkout"].includes(b.action));
    const a = b.address,
      quote = b.action === "quote";
    check(
      typeof b.cash === "boolean" &&
        (quote || Number.isSafeInteger(b.expected)) &&
        b.items &&
        Object.keys(b.items).length &&
        [a.name, a.street, a.city, a.state].every(
          (x) =>
            typeof x === "string" && x.trim().length >= 2 && x.length < 250,
        ) &&
        /^[6-9]\d{9}$/.test(a.phone),
    );
    if (!quote && !b.cash)
      check(
        key &&
          secret &&
          env.RAZORPAY_WEBHOOK_SECRET &&
          key === env.NEXT_PUBLIC_RAZORPAY_KEY_ID &&
          (key.startsWith("rzp_test_") || env.ALLOW_LIVE === "yes"),
      );
    const response = await rpc("reserve", {
      u,
      r,
      a,
      items: b.items,
      c: b.code || "",
      cash: b.cash,
      expected: quote ? null : b.expected,
      quote,
    });
    const o = Array.isArray(response) ? response[0] : response;
    const totals = {
      total: o.total,
      discount: o.discount,
      shipping: o.shipping,
    };
    if (quote) return json(totals);
    check(o.status !== "cancelled");
    if (["paid", "cod"].includes(o.payment)) return json({ ...totals, id: r });
    check(o.payment === "pending");
    let gateway = o.gateway;
    if (!gateway) {
      const lock = await db
        .from("orders")
        .update({ gateway: "creating-" + r })
        .eq("id", r)
        .is("gateway", null)
        .select()
        .single();
      check(lock.data);
      const order = await razor("orders", {
        amount: o.total * 100,
        currency: "INR",
        receipt: r,
      });
      gateway = order.id;
      check(
        (
          await db
            .from("orders")
            .update({ gateway })
            .eq("id", r)
            .eq("status", "pending")
            .select()
            .single()
        ).data,
      );
    }
    check(gateway.startsWith("order_"));
    return json({ ...totals, gateway, id: r });
  } catch {
    return json(
      {
        error:
          "Request unsuccessful. Check your details, stock and payment status.",
      },
      { status: 400 },
    );
  }
}
