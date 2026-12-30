import { createClient } from "@supabase/supabase-js";
import QRCode from "qrcode";
import { url } from "../../../db";
import { generateDeliveryOtp, generateOpaqueToken } from "../../../lib/delivery";
import {
  brandedEmailHtml,
  queueAndSendEmail,
  queueAndSendWhatsApp,
  recordInAppNotification,
} from "../../../lib/notifications";

const env = process.env;
const json = Response.json.bind(Response);

async function requireAdmin(req: Request) {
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
    .in("role", ["admin", "super_admin", "store_admin"])
    .maybeSingle();
  if (!role) throw new Error("Forbidden");
  return { db, user };
}

export async function GET(req: Request) {
  try {
    const { db } = await requireAdmin(req);
    const [{ data: shipments }, { data: staffRoles }, { data: authList }, { data: attempts }] =
      await Promise.all([
        db.from("shipments").select("*, orders(id, total, status, payment, address)").order("created_at", { ascending: false }),
        db.from("user_roles").select("id, role"),
        db.auth.admin.listUsers({ page: 1, perPage: 100 }),
        db.from("delivery_attempts").select("*").order("created_at", { ascending: false }).limit(50),
      ]);

    const userMap = new Map((authList?.users || []).map((u) => [u.id, u.email || u.id]));
    const staff = (staffRoles || []).map((r: any) => ({
      id: r.id,
      role: r.role,
      email: userMap.get(r.id) || r.id,
    }));

    return json({ shipments: shipments || [], staff, attempts: attempts || [] });
  } catch (err: any) {
    const msg = err?.message || "Unauthorized";
    return json({ error: msg }, { status: msg === "Forbidden" ? 403 : 401 });
  }
}

export async function POST(req: Request) {
  try {
    const { db, user } = await requireAdmin(req);
    const body = await req.json();
    const orderId = String(body.order_id || "");
    if (!orderId) return json({ error: "Order ID required" }, { status: 400 });

    const { data: order, error: ordErr } = await db
      .from("orders")
      .select("*")
      .eq("id", orderId)
      .single();
    if (ordErr || !order) return json({ error: "Order not found" }, { status: 404 });

    if (!["paid", "cod"].includes(order.payment)) {
      return json({ error: "Cannot ship unpaid order. Payment must be verified first." }, { status: 400 });
    }

    // Prevent duplicate active shipments
    const { data: existingShip } = await db
      .from("shipments")
      .select("id")
      .eq("order_id", orderId)
      .neq("status", "cancelled")
      .maybeSingle();
    if (existingShip) {
      return json({ error: "An active shipment already exists for this order." }, { status: 409 });
    }

    const mode = body.mode === "external_courier" ? "external_courier" : "own_staff";
    const shipmentRef = `SHP-${Date.now().toString(36).toUpperCase()}`;
    const courier = String(body.courier || "Own Delivery Staff");
    const trackingNumber = String(body.tracking_number || shipmentRef).slice(0, 150);
    const trackingUrl = String(body.tracking_url || "");
    const estimatedDelivery = body.estimated_delivery || null;

    const { data: shipment, error: shipErr } = await db
      .from("shipments")
      .insert({
        order_id: orderId,
        shipment_ref: shipmentRef,
        courier,
        tracking_number: trackingNumber,
        tracking_url: trackingUrl,
        mode,
        delivery_staff_id: body.delivery_staff_id || null,
        package_weight: String(body.package_weight || ""),
        package_count: Math.max(1, Number(body.package_count || 1)),
        shipping_date: body.shipping_date || new Date().toISOString().slice(0, 10),
        estimated_delivery: estimatedDelivery,
        instructions: String(body.instructions || ""),
        status: "shipped",
      })
      .select("*")
      .single();
    if (shipErr || !shipment) return json({ error: shipErr?.message || "Failed to create shipment" }, { status: 400 });

    // Generate cryptographically secure QR token (never contains OTP or PII)
    const { token, tokenHash } = generateOpaqueToken();
    const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
    await db.from("delivery_tokens").insert({
      shipment_id: shipment.id,
      token_hash: tokenHash,
      active: true,
      expires_at: expiresAt,
    });

    // Generate 6-digit private delivery OTP (stored as HMAC digest only)
    const { otp, otpHash } = generateDeliveryOtp(shipment.id);
    await db.from("delivery_verifications").insert({
      shipment_id: shipment.id,
      otp_hash: otpHash,
      expires_at: expiresAt,
    });

    await db
      .from("orders")
      .update({
        status: "shipped",
        tracking: trackingNumber,
        courier,
        expected_delivery: estimatedDelivery,
      })
      .eq("id", orderId);

    await db.from("order_status_history").insert({
      order_id: orderId,
      status: "shipped",
      note: `Dispatched via ${courier} (${trackingNumber})`,
      actor_id: user.id,
    });

    const siteUrl = (env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
    const verifyUrl = `${siteUrl}/delivery/verify/${token}`;
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, { width: 320, margin: 2 });

    // Send customer notifications (Shipping confirmation + separate private OTP email/WhatsApp)
    const addr = order.address || {};
    const { data: custProf } = await db
      .from("profiles")
      .select("email, whatsapp")
      .eq("id", order.owner)
      .maybeSingle();
    const custEmail = custProf?.email || addr.email || "";
    const custPhone = custProf?.whatsapp || addr.phone || "";

    if (custEmail) {
      await queueAndSendEmail(db, {
        recipient: custEmail,
        eventType: "order_shipped",
        orderId,
        subject: `Your Sri Shivani Silks order has shipped! (#${orderId.slice(0, 8)})`,
        idempotencyKey: `ship-email:${shipment.id}`,
        html: brandedEmailHtml({
          title: "Order Shipped",
          subtitle: "ON ITS WAY TO YOU",
          greeting: `Hello ${addr.name || "Customer"},`,
          bodyHtml: `<p>Your order <strong>#${orderId.slice(0, 8)}</strong> has been shipped successfully.</p>
            <p><strong>Courier:</strong> ${courier}<br/>
            <strong>Tracking Number:</strong> ${trackingNumber}<br/>
            <strong>Expected Delivery:</strong> ${estimatedDelivery || "3–5 business days"}</p>`,
          ctaText: "Track Your Order",
          ctaUrl: trackingUrl || siteUrl,
        }),
      });

      if (mode === "own_staff") {
        await queueAndSendEmail(db, {
          recipient: custEmail,
          eventType: "delivery_otp",
          orderId,
          subject: `Delivery Verification Code for Order #${orderId.slice(0, 8)}`,
          idempotencyKey: `otp-email:${shipment.id}`,
          redactPayload: true,
          html: brandedEmailHtml({
            title: "Delivery Verification Code",
            subtitle: "PRIVATE DELIVERY CODE",
            greeting: `Hello ${addr.name || "Customer"},`,
            bodyHtml: `<p>Your Sri Shivani Silks delivery verification code is:</p>
              <p style="font-size:28px;font-weight:bold;letter-spacing:6px;color:#800020;text-align:center;margin:16px 0;">${otp}</p>
              <p>Share this code <strong>only</strong> with the delivery person when your parcel is physically handed over to you. Do not share it over a phone call.</p>`,
          }),
        });
      }
    }

    if (custPhone) {
      await queueAndSendWhatsApp(db, {
        recipient: custPhone,
        eventType: "order_shipped",
        orderId,
        templateName: "order_shipped",
        params: [
          addr.name || "Customer",
          orderId.slice(0, 8),
          courier,
          trackingNumber,
          estimatedDelivery || "3-5 days",
          trackingUrl || siteUrl,
        ],
        idempotencyKey: `ship-wa:${shipment.id}`,
      });

      if (mode === "own_staff") {
        await queueAndSendWhatsApp(db, {
          recipient: custPhone,
          eventType: "delivery_otp",
          orderId,
          templateName: "delivery_verification_code",
          params: [otp],
          idempotencyKey: `otp-wa:${shipment.id}`,
          redactPayload: true,
        });
      }
    }

    await recordInAppNotification(db, {
      audience: "customer",
      recipientId: order.owner,
      eventType: "order_shipped",
      title: "Order Shipped",
      body: `Order #${orderId.slice(0, 8)} shipped via ${courier} (${trackingNumber}).`,
      orderId,
      dedupeKey: `cust-ship:${shipment.id}`,
    });

    return json({ ok: true, shipment, qrDataUrl, verifyUrl });
  } catch (err: any) {
    const msg = err?.message || "Failed to create shipment";
    return json({ error: msg }, { status: msg === "Forbidden" ? 403 : 401 });
  }
}

export async function PATCH(req: Request) {
  try {
    const { db, user } = await requireAdmin(req);
    const body = await req.json();
    const shipmentId = String(body.shipment_id || "");
    if (!shipmentId) return json({ error: "Shipment ID required" }, { status: 400 });

    if (body.action === "regenerate_qr") {
      await db
        .from("delivery_tokens")
        .update({ active: false, revoked_at: new Date().toISOString() })
        .eq("shipment_id", shipmentId)
        .eq("active", true);

      const { token, tokenHash } = generateOpaqueToken();
      const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
      await db.from("delivery_tokens").insert({
        shipment_id: shipmentId,
        token_hash: tokenHash,
        active: true,
        expires_at: expiresAt,
      });

      const siteUrl = (env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
      const verifyUrl = `${siteUrl}/delivery/verify/${token}`;
      const qrDataUrl = await QRCode.toDataURL(verifyUrl, { width: 320, margin: 2 });
      return json({ ok: true, qrDataUrl, verifyUrl });
    }

    if (body.action === "out_for_delivery") {
      const { data: ship } = await db
        .from("shipments")
        .update({ status: "out_for_delivery" })
        .eq("id", shipmentId)
        .select("*")
        .single();
      if (!ship) return json({ error: "Shipment not found" }, { status: 404 });

      await db.from("orders").update({ status: "out_for_delivery" }).eq("id", ship.order_id);
      await db.from("order_status_history").insert({
        order_id: ship.order_id,
        status: "out_for_delivery",
        note: "Parcel is out for delivery",
        actor_id: user.id,
      });
      return json({ ok: true });
    }

    if (body.action === "assign_staff") {
      await db
        .from("shipments")
        .update({ delivery_staff_id: body.delivery_staff_id || null })
        .eq("id", shipmentId);
      return json({ ok: true });
    }

    return json({ error: "Unknown action" }, { status: 400 });
  } catch (err: any) {
    const msg = err?.message || "Failed";
    return json({ error: msg }, { status: msg === "Forbidden" ? 403 : 401 });
  }
}
