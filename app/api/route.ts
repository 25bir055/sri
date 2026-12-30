import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createHmac, timingSafeEqual } from "node:crypto";
import { url } from "../db";
import { sendAdminOrderNotification } from "../email";
import {
  brandedEmailHtml,
  queueAndSendEmail,
  queueAndSendWhatsApp,
  recordInAppNotification,
} from "../lib/notifications";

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

async function notifyPaidOrder(
  db: SupabaseClient,
  orderId: string,
  customerEmail?: string,
) {
  const { data: order } = await db
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .maybeSingle();
  if (!order) return;

  const addr = order.address || {};
  const amount = Number(order.total || 0).toLocaleString("en-IN");
  const modeLabel = order.payment === "cod" ? "COD" : "Paid Online";

  await recordInAppNotification(db, {
    audience: "admin",
    eventType: "new_paid_order",
    title: `NEW ${order.payment === "cod" ? "COD" : "PAID"} ORDER RECEIVED`,
    body: `Order #${order.id.slice(0, 8)} · ${addr.name || "Customer"} · ₹${amount} (${modeLabel}) · ${addr.city || ""}`,
    orderId: order.id,
    link: "/admin",
    dedupeKey: `admin-order:${order.id}:${order.payment}`,
  });

  await db
    .from("order_status_history")
    .insert({
      order_id: order.id,
      status: order.status || "confirmed",
      note: order.payment === "cod" ? "COD order confirmed" : "Payment verified & captured",
    })
    .then(() => undefined, () => undefined);

  await sendAdminOrderNotification(db, order.id, customerEmail);

  const custEmail = customerEmail || addr.email;
  if (custEmail) {
    const siteUrl = env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
    await queueAndSendEmail(db, {
      recipient: custEmail,
      eventType: "order_confirmed",
      orderId: order.id,
      subject: `Order Confirmed #${order.id.slice(0, 8)} — Sri Shivani Silks`,
      idempotencyKey: `cust-confirm-email:${order.id}`,
      html: brandedEmailHtml({
        title: "Order Confirmed",
        subtitle: "THANK YOU FOR YOUR ORDER",
        greeting: `Hello ${addr.name || "Valued Customer"},`,
        bodyHtml: `<p>Your order <strong>#${order.id.slice(0, 8)}</strong> has been confirmed (${modeLabel}).</p>
          <p><strong>Total Amount:</strong> ₹${amount}</p>
          <p>We will notify you with your tracking details as soon as your silk parcel is packed and dispatched.</p>`,
        ctaText: "Track Your Order",
        ctaUrl: siteUrl,
      }),
    });
  }

  if (addr.phone) {
    await queueAndSendWhatsApp(db, {
      recipient: addr.phone,
      eventType: "order_confirmed",
      orderId: order.id,
      templateName: "order_confirmed",
      params: [addr.name || "Customer", order.id.slice(0, 8), `₹${amount}`],
      idempotencyKey: `cust-confirm-wa:${order.id}`,
    });
  }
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
      const eventId =
        req.headers.get("x-razorpay-event-id") ||
        createHmac("sha256", "event").update(raw).digest("hex");

      const { data: existingEvent } = await db
        .from("payment_events")
        .select("id")
        .eq("id", eventId)
        .maybeSingle();

      if (existingEvent) {
        return json({ ok: true, duplicate: true });
      }

      if (event === "payment.captured") {
        check(p.currency === "INR" && p.status === "captured");
        await rpc("capture", { g: p.order_id, p: p.id, amount: p.amount });
        const { data: ord } = await db
          .from("orders")
          .select("id,owner")
          .eq("gateway", p.order_id)
          .maybeSingle();
        if (ord) {
          await db
            .from("orders")
            .update({ payment_method: p.method || "online" })
            .eq("id", ord.id)
            .then(() => undefined, () => undefined);
          await notifyPaidOrder(db, ord.id, p.email);
        }
      }
      if (event === "payment.failed") {
        if (p?.order_id) {
          await db
            .from("orders")
            .update({
              payment: "failed",
              failure_reason: String(p.error_description || p.error_reason || "Payment failed").slice(0, 200),
            })
            .eq("gateway", p.order_id)
            .eq("payment", "pending")
            .then(() => undefined, () => undefined);
        }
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
        id: eventId,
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
    if (!user) throw Error();
    const u = user.id;

    // Customer profile sync on login/register (does not require email_confirmed_at)
    if (b.action === "sync_profile") {
      await db
        .from("profiles")
        .upsert(
          {
            id: u,
            email: user.email || "",
            email_verified: Boolean(user.email_confirmed_at),
            last_login_at: new Date().toISOString(),
          },
          { onConflict: "id" },
        )
        .then(() => undefined, () => undefined);
      return json({ ok: true });
    }

    if (!user.email_confirmed_at) throw Error();

    if (["packing", "ready_to_ship", "ship", "cancel", "refund"].includes(b.action)) {
      check(
        (await db.from("user_roles").select("id").eq("id", u).in("role", ["admin", "super_admin", "store_admin"]).single()).data,
      );
      if (b.action === "packing" || b.action === "ready_to_ship") {
        const expectedPrev = b.action === "packing" ? "confirmed" : "packing";
        const { data } = await db
          .from("orders")
          .update({ status: b.action })
          .eq("id", r)
          .eq("status", expectedPrev)
          .select()
          .single();
        check(data);
        await db
          .from("order_status_history")
          .insert({
            order_id: r,
            status: b.action,
            note: b.action === "packing" ? "Packing started" : "Marked ready to ship",
            actor_id: u,
          })
          .then(() => undefined, () => undefined);
      }
      if (b.action === "cancel") {
        await rpc("cancel_order", { r });
        check(
          (await db.from("orders").select("status").eq("id", r).single()).data
            ?.status === "cancelled",
        );
        await db
          .from("order_status_history")
          .insert({ order_id: r, status: "cancelled", note: "Cancelled by admin", actor_id: u })
          .then(() => undefined, () => undefined);
      }
      if (b.action === "ship") {
        check(["shipped", "delivered"].includes(b.status));
        const allowedFrom =
          b.status === "shipped"
            ? ["confirmed", "packing", "ready_to_ship"]
            : ["shipped", "out_for_delivery"];
        check(
          (
            await db
              .from("orders")
              .update({
                status: b.status,
                tracking: String(b.tracking || "").slice(0, 150),
              })
              .eq("id", r)
              .in("status", allowedFrom)
              .select()
              .single()
          ).data,
        );
        await db
          .from("order_status_history")
          .insert({
            order_id: r,
            status: b.status,
            note: b.tracking ? `Tracking: ${String(b.tracking).slice(0, 150)}` : "",
            actor_id: u,
          })
          .then(() => undefined, () => undefined);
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
      await db
        .from("orders")
        .update({ payment_method: actual.method || "online" })
        .eq("id", o.id)
        .then(() => undefined, () => undefined);
      await notifyPaidOrder(db, o.id, user.email);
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

    // Only notify immediately for confirmed COD orders; online orders notify after payment capture
    if (o.payment === "cod") {
      await notifyPaidOrder(db, r, user.email);
    }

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
