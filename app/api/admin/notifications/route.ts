import { createClient } from "@supabase/supabase-js";
import { url } from "../../../db";
import {
  isEmailConfigured,
  isWhatsAppConfigured,
  sendEmailViaResend,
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
    const [{ data: notifications }, { data: outbox }, { data: prefs }, { data: lastPaid }, { data: failedOrders }, { data: logs }] =
      await Promise.all([
        db.from("notifications").select("*").eq("audience", "admin").order("created_at", { ascending: false }).limit(60),
        db.from("notification_outbox").select("*").order("created_at", { ascending: false }).limit(60),
        db.from("notification_preferences").select("*").eq("id", 1).maybeSingle(),
        db.from("payments").select("created_at").order("created_at", { ascending: false }).limit(1).maybeSingle(),
        db.from("orders").select("id, total, failure_reason, created_at").eq("payment", "failed").order("created_at", { ascending: false }).limit(20),
        db.from("admin_activity_logs").select("*").order("created_at", { ascending: false }).limit(30),
      ]);

    return json({
      notifications: notifications || [],
      outbox: outbox || [],
      preferences: prefs || {
        new_paid_order: true,
        shipping_updates: true,
        delivery_updates: true,
        low_stock_alerts: true,
        return_alerts: true,
        refund_alerts: true,
        email_enabled: true,
        whatsapp_enabled: false,
        sound_enabled: true,
      },
      integrations: {
        emailConfigured: isEmailConfigured(),
        whatsappConfigured: isWhatsAppConfigured(),
        razorpayConfigured: Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && env.RAZORPAY_WEBHOOK_SECRET),
        razorpayMode: env.RAZORPAY_KEY_ID?.startsWith("rzp_live_") && env.ALLOW_LIVE === "yes" ? "Live" : "Test",
        lastVerifiedPaymentAt: lastPaid?.created_at || null,
        failedOrders: failedOrders || [],
      },
      logs: logs || [],
    });
  } catch (err: any) {
    const msg = err?.message || "Unauthorized";
    return json({ error: msg }, { status: msg === "Forbidden" ? 403 : 401 });
  }
}

export async function PATCH(req: Request) {
  try {
    const { db } = await requireAdmin(req);
    const body = await req.json();

    if (body.action === "mark_read" && body.id) {
      await db.from("notifications").update({ read: true }).eq("id", body.id);
      return json({ ok: true });
    }
    if (body.action === "mark_all_read") {
      await db.from("notifications").update({ read: true }).eq("audience", "admin").eq("read", false);
      return json({ ok: true });
    }
    if (body.action === "save_preferences" && body.preferences) {
      const p = body.preferences;
      await db.from("notification_preferences").upsert({
        id: 1,
        new_paid_order: Boolean(p.new_paid_order),
        shipping_updates: Boolean(p.shipping_updates),
        delivery_updates: Boolean(p.delivery_updates),
        low_stock_alerts: Boolean(p.low_stock_alerts),
        return_alerts: Boolean(p.return_alerts),
        refund_alerts: Boolean(p.refund_alerts),
        email_enabled: Boolean(p.email_enabled),
        whatsapp_enabled: Boolean(p.whatsapp_enabled),
        sound_enabled: Boolean(p.sound_enabled),
      });
      return json({ ok: true });
    }
    if (body.action === "retry_outbox" && body.id) {
      const { data: item } = await db.from("notification_outbox").select("*").eq("id", body.id).single();
      if (!item) return json({ error: "Outbox item not found" }, { status: 404 });
      if (item.channel === "email" && item.payload?.html) {
        const res = await sendEmailViaResend(item.recipient, item.subject, item.payload.html);
        await db
          .from("notification_outbox")
          .update({
            status: res.ok ? "sent" : "failed",
            attempts: (item.attempts || 0) + 1,
            last_error: res.ok ? "" : res.error || "",
            sent_at: res.ok ? new Date().toISOString() : null,
          })
          .eq("id", item.id);
        return json({ ok: res.ok, error: res.ok ? undefined : res.error });
      }
      return json({ error: "Cannot retry redacted or unconfigured channel item" }, { status: 400 });
    }

    return json({ error: "Unknown action" }, { status: 400 });
  } catch (err: any) {
    const msg = err?.message || "Failed";
    return json({ error: msg }, { status: msg === "Forbidden" ? 403 : 401 });
  }
}
