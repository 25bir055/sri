import type { SupabaseClient } from "@supabase/supabase-js";
import { createHmac } from "node:crypto";

const env = process.env;

export function formatIndianPhone(raw: string): string {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return digits;
  return digits;
}

export function isEmailConfigured(): boolean {
  return Boolean(env.RESEND_API_KEY);
}

export function isWhatsAppConfigured(): boolean {
  return Boolean(env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID);
}

export function brandedEmailHtml(opts: {
  title: string;
  subtitle: string;
  greeting: string;
  bodyHtml: string;
  ctaText?: string;
  ctaUrl?: string;
}) {
  const siteUrl = env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const cta = opts.ctaText && opts.ctaUrl
    ? `<div style="text-align:center;margin:24px 0;">
        <a href="${opts.ctaUrl}" style="display:inline-block;background:#800020;color:#ffffff;text-decoration:none;padding:12px 26px;border-radius:6px;font-weight:bold;font-size:14px;">${opts.ctaText}</a>
       </div>`
    : "";

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>${opts.title}</title></head>
<body style="margin:0;padding:24px;background:#fffaf5;font-family:Arial,sans-serif;color:#222;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #eadfd6;border-radius:12px;overflow:hidden;">
    <div style="background:#800020;color:#fff8e7;padding:22px 24px;text-align:center;border-bottom:3px solid #d4af37;">
      <h1 style="margin:0;font-family:Georgia,serif;font-size:24px;letter-spacing:1px;">SRI SHIVANI SILKS</h1>
      <p style="margin:4px 0 0;font-size:12px;letter-spacing:2px;color:#f6daa1;">${opts.subtitle}</p>
    </div>
    <div style="padding:24px;font-size:14px;line-height:1.65;color:#222;">
      <p style="margin-top:0;">${opts.greeting}</p>
      ${opts.bodyHtml}
      ${cta}
    </div>
    <div style="background:#fffaf2;padding:16px 24px;text-align:center;font-size:12px;color:#766967;border-top:1px solid #eadfd6;">
      Sri Shivani Silks · <a href="${siteUrl}" style="color:#800020;">Visit Store</a>
    </div>
  </div>
</body>
</html>`;
}

export async function sendEmailViaResend(to: string, subject: string, html: string) {
  if (!env.RESEND_API_KEY) {
    return { ok: false, status: "failed" as const, error: "RESEND_API_KEY not configured" };
  }
  const from = env.EMAIL_FROM || "Sri Shivani Silks <onboarding@resend.dev>";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to: [to], subject, html }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "Resend error");
    return { ok: false, status: "failed" as const, error: errText.slice(0, 200) };
  }
  return { ok: true, status: "sent" as const };
}

export async function sendWhatsAppTemplate(
  toPhone: string,
  templateName: string,
  bodyParams: string[],
  fallbackText?: string,
) {
  if (!env.WHATSAPP_ACCESS_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID) {
    return { ok: false, status: "failed" as const, error: "WhatsApp Cloud API not configured" };
  }
  const formatted = formatIndianPhone(toPhone);
  if (!formatted) {
    return { ok: false, status: "failed" as const, error: "Invalid phone number" };
  }
  const version = env.WHATSAPP_API_VERSION || "v21.0";
  const endpoint = `https://graph.facebook.com/${version}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`;

  const payload = templateName
    ? {
        messaging_product: "whatsapp",
        to: formatted,
        type: "template",
        template: {
          name: templateName,
          language: { code: "en" },
          components: bodyParams.length
            ? [
                {
                  type: "body",
                  parameters: bodyParams.map((text) => ({ type: "text", text })),
                },
              ]
            : undefined,
        },
      }
    : {
        messaging_product: "whatsapp",
        to: formatted,
        type: "text",
        text: { body: fallbackText || "" },
      };

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "WhatsApp API error");
    return { ok: false, status: "failed" as const, error: errText.slice(0, 200) };
  }
  return { ok: true, status: "sent" as const };
}

export async function recordInAppNotification(
  db: SupabaseClient,
  opts: {
    audience: "admin" | "customer";
    recipientId?: string | null;
    eventType: string;
    title: string;
    body: string;
    orderId?: string;
    link?: string;
    dedupeKey: string;
  },
) {
  await db
    .from("notifications")
    .upsert(
      {
        audience: opts.audience,
        recipient_id: opts.recipientId || null,
        event_type: opts.eventType,
        title: opts.title,
        body: opts.body,
        order_id: opts.orderId || null,
        link: opts.link || "",
        dedupe_key: opts.dedupeKey,
      },
      { onConflict: "dedupe_key", ignoreDuplicates: true },
    )
    .then(() => undefined, () => undefined);
}

export async function queueAndSendEmail(
  db: SupabaseClient,
  opts: {
    recipient: string;
    eventType: string;
    orderId?: string;
    subject: string;
    html: string;
    idempotencyKey: string;
    redactPayload?: boolean;
  },
) {
  if (!opts.recipient) return;
  const key = createHmac("sha256", "notif").update(opts.idempotencyKey).digest("hex");

  const { data: existing } = await db
    .from("notification_outbox")
    .select("id,status")
    .eq("idempotency_key", key)
    .maybeSingle();
  if (existing && ["sent", "delivered"].includes(existing.status)) return;

  if (!existing) {
    await db
      .from("notification_outbox")
      .insert({
        channel: "email",
        recipient: opts.recipient,
        event_type: opts.eventType,
        order_id: opts.orderId || null,
        subject: opts.subject,
        payload: opts.redactPayload ? { redacted: true } : { html: opts.html },
        status: "queued",
        idempotency_key: key,
      })
      .then(() => undefined, () => undefined);
  }

  const res = await sendEmailViaResend(opts.recipient, opts.subject, opts.html);
  await db
    .from("notification_outbox")
    .update({
      status: res.ok ? "sent" : "failed",
      attempts: 1,
      last_error: res.ok ? "" : res.error || "",
      sent_at: res.ok ? new Date().toISOString() : null,
    })
    .eq("idempotency_key", key)
    .then(() => undefined, () => undefined);
}

export async function queueAndSendWhatsApp(
  db: SupabaseClient,
  opts: {
    recipient: string;
    eventType: string;
    orderId?: string;
    templateName: string;
    params: string[];
    idempotencyKey: string;
    redactPayload?: boolean;
  },
) {
  if (!opts.recipient) return;
  const key = createHmac("sha256", "wa").update(opts.idempotencyKey).digest("hex");

  const { data: existing } = await db
    .from("notification_outbox")
    .select("id,status")
    .eq("idempotency_key", key)
    .maybeSingle();
  if (existing && ["sent", "delivered"].includes(existing.status)) return;

  if (!existing) {
    await db
      .from("notification_outbox")
      .insert({
        channel: "whatsapp",
        recipient: formatIndianPhone(opts.recipient),
        event_type: opts.eventType,
        order_id: opts.orderId || null,
        subject: opts.templateName,
        payload: opts.redactPayload ? { redacted: true } : { params: opts.params },
        status: "queued",
        idempotency_key: key,
      })
      .then(() => undefined, () => undefined);
  }

  const res = await sendWhatsAppTemplate(opts.recipient, opts.templateName, opts.params);
  await db
    .from("notification_outbox")
    .update({
      status: res.ok ? "sent" : "failed",
      attempts: 1,
      last_error: res.ok ? "" : res.error || "",
      sent_at: res.ok ? new Date().toISOString() : null,
    })
    .eq("idempotency_key", key)
    .then(() => undefined, () => undefined);
}
