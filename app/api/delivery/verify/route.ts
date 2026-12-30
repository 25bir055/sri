import { createClient } from "@supabase/supabase-js";
import { url } from "../../../db";
import {
  generateDeliveryOtp,
  hashDeliveryToken,
  verifyOtpDigest,
} from "../../../lib/delivery";
import {
  brandedEmailHtml,
  queueAndSendEmail,
  queueAndSendWhatsApp,
  recordInAppNotification,
} from "../../../lib/notifications";

const env = process.env;
const json = Response.json.bind(Response);

async function requireStaff(req: Request) {
  if (!url || !env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("Server misconfigured");
  const db = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  if (!token) throw new Error("Unauthorized");
  const { data: { user }, error } = await db.auth.getUser(token);
  if (error || !user) throw new Error("Unauthorized");
  const { data: role } = await db
    .from("user_roles")
    .select("role")
    .eq("id", user.id)
    .in("role", ["delivery_staff", "admin", "super_admin", "store_admin"])
    .maybeSingle();
  if (!role) throw new Error("Forbidden");
  return { db, user, role: role.role };
}

function maskPhone(phone: string): string {
  const s = String(phone || "");
  if (s.length < 4) return "****";
  return "******" + s.slice(-4);
}

export async function GET(req: Request) {
  try {
    const { db, user, role } = await requireStaff(req);
    const { searchParams } = new URL(req.url);
    const rawToken = searchParams.get("token");

    if (!rawToken) {
      // Return shipments assigned to this delivery staff (or all shipments for admin)
      let q = db
        .from("shipments")
        .select("id, order_id, shipment_ref, courier, tracking_number, status, verification_method, estimated_delivery, delivered_at, created_at, orders(id, total, address)")
        .order("created_at", { ascending: false });
      if (role === "delivery_staff") {
        q = q.eq("delivery_staff_id", user.id);
      }
      const { data: shipments } = await q;
      const safe = (shipments || []).map((s: any) => ({
        id: s.id,
        order_id: s.order_id,
        shipment_ref: s.shipment_ref,
        courier: s.courier,
        tracking_number: s.tracking_number,
        status: s.status,
        verification_method: s.verification_method,
        estimated_delivery: s.estimated_delivery,
        delivered_at: s.delivered_at,
        customer_name: s.orders?.address?.name || "Customer",
        city: s.orders?.address?.city || "",
        masked_phone: maskPhone(s.orders?.address?.phone || ""),
      }));
      return json({ shipments: safe, role });
    }

    const tokenHash = hashDeliveryToken(rawToken);
    const { data: tok } = await db
      .from("delivery_tokens")
      .select("*, shipments(*, orders(id, total, address, status, payment))")
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (!tok || !tok.active || new Date(tok.expires_at).getTime() < Date.now()) {
      return json({ error: "Invalid, expired, or revoked delivery QR code." }, { status: 404 });
    }

    const s = tok.shipments;
    if (!s || s.status === "cancelled") {
      return json({ error: "This shipment has been cancelled." }, { status: 400 });
    }
    if (role === "delivery_staff" && s.delivery_staff_id && s.delivery_staff_id !== user.id) {
      return json({ error: "This shipment is assigned to another delivery partner." }, { status: 403 });
    }

    const addr = s.orders?.address || {};
    return json({
      shipment: {
        id: s.id,
        order_id: s.order_id,
        shipment_ref: s.shipment_ref,
        courier: s.courier,
        tracking_number: s.tracking_number,
        status: s.status,
        verification_method: s.verification_method,
        delivered_at: s.delivered_at,
        customer_name: addr.name || "Customer",
        address: [addr.street, addr.city, addr.state, addr.pin].filter(Boolean).join(", "),
        masked_phone: maskPhone(addr.phone || ""),
      },
    });
  } catch (err: any) {
    const msg = err?.message || "Unauthorized";
    return json({ error: msg }, { status: msg === "Forbidden" ? 403 : 401 });
  }
}

export async function POST(req: Request) {
  try {
    const { db, user, role } = await requireStaff(req);
    const body = await req.json();
    const rawToken = String(body.token || "");
    if (!rawToken) return json({ error: "QR token required" }, { status: 400 });

    const tokenHash = hashDeliveryToken(rawToken);
    const { data: tok } = await db
      .from("delivery_tokens")
      .select("*, shipments(*, orders(*))")
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (!tok || !tok.active || new Date(tok.expires_at).getTime() < Date.now()) {
      return json({ error: "Invalid, expired, or revoked QR code." }, { status: 404 });
    }

    const ship = tok.shipments;
    const order = ship?.orders;
    if (!ship || !order || ship.status === "cancelled") {
      return json({ error: "Shipment unavailable or cancelled." }, { status: 400 });
    }
    if (ship.status === "delivered") {
      return json({ error: "This parcel has already been delivered." }, { status: 409 });
    }
    if (role === "delivery_staff" && ship.delivery_staff_id && ship.delivery_staff_id !== user.id) {
      return json({ error: "Unauthorized for this shipment." }, { status: 403 });
    }

    if (body.action === "resend_otp") {
      const { data: latest } = await db
        .from("delivery_verifications")
        .select("*")
        .eq("shipment_id", ship.id)
        .eq("used", false)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (latest && Date.now() - new Date(latest.last_sent_at).getTime() < 60_000) {
        return json({ error: "Please wait 60 seconds before resending the OTP." }, { status: 429 });
      }

      await db
        .from("delivery_verifications")
        .update({ used: true })
        .eq("shipment_id", ship.id)
        .eq("used", false);

      const { otp, otpHash } = generateDeliveryOtp(ship.id);
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      await db.from("delivery_verifications").insert({
        shipment_id: ship.id,
        otp_hash: otpHash,
        expires_at: expiresAt,
      });

      const addr = order.address || {};
      const { data: prof } = await db.from("profiles").select("email, whatsapp").eq("id", order.owner).maybeSingle();
      const custEmail = prof?.email || addr.email || "";
      const custPhone = prof?.whatsapp || addr.phone || "";

      if (custEmail) {
        await queueAndSendEmail(db, {
          recipient: custEmail,
          eventType: "delivery_otp_resend",
          orderId: order.id,
          subject: `New Delivery Verification Code — Order #${order.id.slice(0, 8)}`,
          idempotencyKey: `otp-resend:${ship.id}:${Date.now()}`,
          redactPayload: true,
          html: brandedEmailHtml({
            title: "Delivery Verification Code",
            subtitle: "PRIVATE DELIVERY CODE",
            greeting: `Hello ${addr.name || "Customer"},`,
            bodyHtml: `<p>Your new delivery verification code is:</p>
              <p style="font-size:28px;font-weight:bold;letter-spacing:6px;color:#800020;text-align:center;margin:16px 0;">${otp}</p>
              <p>Share this code only with the delivery person when your parcel is handed over.</p>`,
          }),
        });
      }
      if (custPhone) {
        await queueAndSendWhatsApp(db, {
          recipient: custPhone,
          eventType: "delivery_otp_resend",
          orderId: order.id,
          templateName: "delivery_verification_code",
          params: [otp],
          idempotencyKey: `otp-wa-resend:${ship.id}:${Date.now()}`,
          redactPayload: true,
        });
      }
      return json({ ok: true, message: "A fresh verification code has been sent to the customer." });
    }

    if (body.action === "fail") {
      const reason = String(body.reason || "Customer unavailable").slice(0, 200);
      await db.from("delivery_attempts").insert({
        shipment_id: ship.id,
        staff_id: user.id,
        status: "failed",
        reason,
        notes: String(body.notes || "").slice(0, 500),
      });
      await db.from("shipments").update({ status: "failed", failure_reason: reason }).eq("id", ship.id);
      await recordInAppNotification(db, {
        audience: "admin",
        eventType: "delivery_failed",
        title: "DELIVERY ATTEMPT FAILED",
        body: `Order #${order.id.slice(0, 8)} (${ship.shipment_ref}) failed: ${reason}`,
        orderId: order.id,
        link: "/admin",
        dedupeKey: `fail:${ship.id}:${Date.now()}`,
      });
      return json({ ok: true });
    }

    if (body.action === "verify_otp") {
      const otp = String(body.otp || "").trim();
      if (!/^\d{6}$/.test(otp)) {
        return json({ error: "Enter a valid 6-digit verification code." }, { status: 400 });
      }
      if (otp === order.id) {
        return json({ error: "Incorrect verification code." }, { status: 400 });
      }

      const { data: ver } = await db
        .from("delivery_verifications")
        .select("*")
        .eq("shipment_id", ship.id)
        .eq("used", false)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!ver || new Date(ver.expires_at).getTime() < Date.now()) {
        return json({ error: "Verification code expired. Request OTP resend." }, { status: 400 });
      }
      if ((ver.attempts || 0) >= (ver.max_attempts || 5)) {
        return json({ error: "Maximum OTP attempts exceeded. Request a new OTP." }, { status: 429 });
      }

      const valid = verifyOtpDigest(ship.id, otp, ver.otp_hash);
      if (!valid) {
        await db
          .from("delivery_verifications")
          .update({ attempts: (ver.attempts || 0) + 1 })
          .eq("id", ver.id);
        await db.from("delivery_attempts").insert({
          shipment_id: ship.id,
          staff_id: user.id,
          status: "otp_failed",
          reason: "Incorrect verification code",
        });
        return json({ error: "Incorrect verification code." }, { status: 400 });
      }

      const nowIso = new Date().toISOString();
      await db
        .from("delivery_verifications")
        .update({ used: true, verified_at: nowIso, verified_by: user.id })
        .eq("id", ver.id);

      await db
        .from("delivery_tokens")
        .update({ active: false, revoked_at: nowIso })
        .eq("shipment_id", ship.id);

      await db
        .from("shipments")
        .update({
          status: "delivered",
          verification_method: "merchant_otp",
          delivered_at: nowIso,
        })
        .eq("id", ship.id);

      await db
        .from("orders")
        .update({ status: "delivered" })
        .eq("id", order.id);

      await db.from("order_status_history").insert({
        order_id: order.id,
        status: "delivered",
        note: "Delivered & OTP verified",
        actor_id: user.id,
      });

      await db.from("delivery_attempts").insert({
        shipment_id: ship.id,
        staff_id: user.id,
        status: "delivered",
        reason: "OTP verified",
      });

      const addr = order.address || {};
      await recordInAppNotification(db, {
        audience: "admin",
        eventType: "delivery_completed",
        title: "DELIVERY COMPLETED",
        body: `Order #${order.id.slice(0, 8)} · ${addr.name || "Customer"} · Delivered (OTP Verified)`,
        orderId: order.id,
        link: "/admin",
        dedupeKey: `delivered:${ship.id}`,
      });

      const { data: prof } = await db.from("profiles").select("email, whatsapp").eq("id", order.owner).maybeSingle();
      const custEmail = prof?.email || addr.email || "";
      const custPhone = prof?.whatsapp || addr.phone || "";

      if (custEmail) {
        await queueAndSendEmail(db, {
          recipient: custEmail,
          eventType: "order_delivered",
          orderId: order.id,
          subject: `Your order #${order.id.slice(0, 8)} has been delivered!`,
          idempotencyKey: `delivered-email:${ship.id}`,
          html: brandedEmailHtml({
            title: "Order Delivered",
            subtitle: "DELIVERED SUCCESSFULLY",
            greeting: `Hello ${addr.name || "Customer"},`,
            bodyHtml: `<p>Your order <strong>#${order.id.slice(0, 8)}</strong> has been delivered successfully.</p>
              <p>Thank you for choosing Sri Shivani Silks. We hope you love your purchase!</p>`,
          }),
        });
      }
      if (custPhone) {
        await queueAndSendWhatsApp(db, {
          recipient: custPhone,
          eventType: "order_delivered",
          orderId: order.id,
          templateName: "order_delivered",
          params: [addr.name || "Customer", order.id.slice(0, 8)],
          idempotencyKey: `delivered-wa:${ship.id}`,
        });
      }

      return json({
        ok: true,
        order_id: order.id,
        delivered_at: nowIso,
      });
    }

    return json({ error: "Unknown action" }, { status: 400 });
  } catch (err: any) {
    const msg = err?.message || "Verification failed";
    return json({ error: msg }, { status: msg === "Forbidden" ? 403 : 401 });
  }
}
