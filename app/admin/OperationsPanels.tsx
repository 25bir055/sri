"use client";

import { useState } from "react";
import {
  Bell,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  Truck,
  Upload,
} from "lucide-react";
import { client } from "../db";
import { HOMEPAGE_SECTIONS } from "./utils";

export function StoreSettingsPanel({
  initialData,
  onSaved,
  notify,
}: {
  initialData: Record<string, any>;
  onSaved: () => void;
  notify: (kind: "success" | "error" | "info", text: string) => void;
}) {
  const [data, setData] = useState<Record<string, any>>({
    logo: initialData?.logo || "",
    store_name: initialData?.store_name || "Sri Shivani Silks",
    store_name_ta: initialData?.store_name_ta || "ஸ்ரீ சிவானி சில்க்ஸ்",
    announcement: initialData?.announcement || "",
    contact: initialData?.contact || "",
    whatsapp: initialData?.whatsapp || "",
    admin_email: initialData?.admin_email || "",
    address: initialData?.address || "",
    returns: initialData?.returns || "",
    sections: Array.isArray(initialData?.sections) ? initialData.sections : [],
  });
  const [saving, setSaving] = useState(false);

  async function uploadLogo(file: File) {
    if (!client) return;
    const path = `brand/${crypto.randomUUID()}.webp`;
    const { error } = await client.storage.from("silks").upload(path, file, {
      contentType: file.type,
    });
    if (error) {
      notify("error", "Unable to upload logo");
      return;
    }
    const url = client.storage.from("silks").getPublicUrl(path).data.publicUrl;
    setData((prev) => ({ ...prev, logo: url }));
    notify("success", "Logo uploaded — click Save Settings to apply");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!client) return;
    setSaving(true);
    const { error } = await client
      .from("store_settings")
      .upsert({ id: 1, data });
    setSaving(false);
    if (error) notify("error", "Unable to save store settings");
    else {
      notify("success", "Store settings saved!");
      onSaved();
    }
  }

  return (
    <form onSubmit={save} className="max-w-3xl space-y-5 rounded-xl border border-[#eadfd6] bg-white p-6 shadow-xs text-xs">
      <h3 className="font-serif text-lg font-semibold text-[#650f21]">
        Store Branding &amp; Contact
      </h3>

      <div className="flex flex-wrap items-center gap-4 rounded-lg border border-[#eadfd6] bg-[#fffaf2] p-4">
        {data.logo ? (
          <img src={data.logo} alt="Store logo" className="h-14 rounded object-contain" />
        ) : (
          <div className="flex h-14 w-28 items-center justify-center rounded border border-dashed border-[#d3bca7] text-[#766967]">
            No Logo
          </div>
        )}
        <label className="outline inline-flex cursor-pointer items-center gap-1.5">
          <Upload size={14} /> Upload Store Logo
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.[0]) uploadLogo(e.target.files[0]);
            }}
          />
        </label>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="block font-medium">
          Store Name
          <input
            className="mt-1 w-full"
            value={data.store_name}
            onChange={(e) => setData({ ...data, store_name: e.target.value })}
          />
        </label>
        <label className="block font-medium">
          Store Name (Tamil)
          <input
            className="mt-1 w-full"
            value={data.store_name_ta}
            onChange={(e) => setData({ ...data, store_name_ta: e.target.value })}
          />
        </label>
        <label className="block font-medium">
          Contact Phone / Info
          <input
            className="mt-1 w-full"
            value={data.contact}
            onChange={(e) => setData({ ...data, contact: e.target.value })}
          />
        </label>
        <label className="block font-medium">
          WhatsApp Number (Country code + digits, e.g. 919876543210)
          <input
            className="mt-1 w-full"
            value={data.whatsapp}
            onChange={(e) => setData({ ...data, whatsapp: e.target.value.replace(/\D/g, "") })}
          />
        </label>
        <label className="block font-medium sm:col-span-2">
          Announcement Banner Text
          <input
            className="mt-1 w-full"
            value={data.announcement}
            onChange={(e) => setData({ ...data, announcement: e.target.value })}
          />
        </label>
        <label className="block font-medium sm:col-span-2">
          Return Policy Text
          <textarea
            rows={3}
            className="mt-1 w-full"
            value={data.returns}
            onChange={(e) => setData({ ...data, returns: e.target.value })}
          />
        </label>
      </div>

      <div>
        <p className="mb-2 font-medium text-[#421521]">
          Visible Homepage Sections
        </p>
        <div className="flex flex-wrap gap-2">
          {[...HOMEPAGE_SECTIONS, "Chudidars", "Kids Wear", "Offers"].map((sec) => {
            const on = data.sections.includes(sec);
            return (
              <button
                type="button"
                key={sec}
                onClick={() =>
                  setData({
                    ...data,
                    sections: on
                      ? data.sections.filter((x: string) => x !== sec)
                      : [...data.sections, sec],
                  })
                }
                className={`rounded-full px-3 py-1 text-xs ${
                  on
                    ? "bg-[#800020] text-white"
                    : "border border-[#eadfd6] bg-white text-[#421521]"
                }`}
              >
                {sec}
              </button>
            );
          })}
        </div>
      </div>

      <button type="submit" disabled={saving} className="solid text-xs">
        {saving ? "Saving…" : "Save Store Settings"}
      </button>
    </form>
  );
}

export function ShippingSettingsPanel({
  initialData,
  onSaved,
  notify,
}: {
  initialData: Record<string, any>;
  onSaved: () => void;
  notify: (kind: "success" | "error" | "info", text: string) => void;
}) {
  const [fee, setFee] = useState(Number(initialData?.fee ?? 99));
  const [threshold, setThreshold] = useState(Number(initialData?.threshold ?? 2000));
  const [cod, setCod] = useState(Boolean(initialData?.cod));
  const [pinsText, setPinsText] = useState(
    Array.isArray(initialData?.pins) ? initialData.pins.join(", ") : "",
  );
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!client) return;
    setSaving(true);
    const pins = pinsText
      .split(/[\s,]+/)
      .map((p: string) => p.trim())
      .filter((p: string) => /^[1-9]\d{5}$/.test(p));
    const { error } = await client
      .from("shipping_settings")
      .upsert({ id: 1, fee, threshold, cod, pins });
    setSaving(false);
    if (error) notify("error", "Unable to save shipping settings");
    else {
      notify("success", "Shipping settings saved!");
      onSaved();
    }
  }

  return (
    <form onSubmit={save} className="max-w-2xl space-y-5 rounded-xl border border-[#eadfd6] bg-white p-6 shadow-xs text-xs">
      <div className="flex items-center gap-2 text-[#800020]">
        <Truck size={18} />
        <h3 className="font-serif text-lg font-semibold">
          Shipping &amp; Cash on Delivery
        </h3>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="block font-medium">
          Standard Shipping Fee (₹)
          <input
            type="number"
            min={0}
            className="mt-1 w-full"
            value={fee}
            onChange={(e) => setFee(Math.max(0, Number(e.target.value)))}
          />
        </label>
        <label className="block font-medium">
          Free Delivery Above (₹)
          <input
            type="number"
            min={0}
            className="mt-1 w-full"
            value={threshold}
            onChange={(e) => setThreshold(Math.max(0, Number(e.target.value)))}
          />
        </label>
      </div>

      <label className="flex items-center justify-between rounded-lg border border-[#eadfd6] bg-[#fffaf2] p-3.5">
        <div>
          <p className="font-semibold text-[#421521]">Enable Cash on Delivery (COD)</p>
          <p className="text-[11px] text-[#766967]">
            Disable for strict Razorpay prepaid-only checkout
          </p>
        </div>
        <input
          type="checkbox"
          checked={cod}
          onChange={(e) => setCod(e.target.checked)}
          className="h-4 w-4"
        />
      </label>

      <label className="block font-medium">
        Serviceable PIN Codes (comma-separated; leave empty to allow all valid Indian PINs)
        <textarea
          rows={3}
          className="mt-1 w-full"
          value={pinsText}
          onChange={(e) => setPinsText(e.target.value)}
          placeholder="638001, 600001, 641001"
        />
      </label>

      <button type="submit" disabled={saving} className="solid text-xs">
        {saving ? "Saving…" : "Save Shipping Settings"}
      </button>
    </form>
  );
}

export function NotificationsCentrePanel({
  notifications,
  outbox,
  preferences,
  integrations,
  onRefresh,
  notify,
}: {
  notifications: any[];
  outbox: any[];
  preferences: Record<string, boolean>;
  integrations: any;
  onRefresh: () => void;
  notify: (kind: "success" | "error" | "info", text: string) => void;
}) {
  const [prefs, setPrefs] = useState(preferences);
  const [saving, setSaving] = useState(false);

  async function patchNotif(body: object) {
    if (!client) return;
    const token = (await client.auth.getSession()).data.session?.access_token;
    const res = await fetch("/api/admin/notifications", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Failed");
    return json;
  }

  return (
    <div className="space-y-6">
      {/* Integration Health */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#eadfd6] bg-white p-4 shadow-xs text-xs">
          <p className="text-[#766967]">Email Provider (Resend)</p>
          <p className={`mt-1 font-semibold ${integrations?.emailConfigured ? "text-emerald-700" : "text-amber-700"}`}>
            {integrations?.emailConfigured ? "Configured" : "Not Configured"}
          </p>
        </div>
        <div className="rounded-xl border border-[#eadfd6] bg-white p-4 shadow-xs text-xs">
          <p className="text-[#766967]">WhatsApp Cloud API</p>
          <p className={`mt-1 font-semibold ${integrations?.whatsappConfigured ? "text-emerald-700" : "text-amber-700"}`}>
            {integrations?.whatsappConfigured ? "Configured" : "Not Configured"}
          </p>
        </div>
        <div className="rounded-xl border border-[#eadfd6] bg-white p-4 shadow-xs text-xs">
          <p className="text-[#766967]">Razorpay Gateway</p>
          <p className="mt-1 font-semibold text-emerald-700">
            {integrations?.razorpayConfigured ? `Connected (${integrations.razorpayMode})` : "Not Configured"}
          </p>
        </div>
      </div>

      {/* Preferences */}
      <div className="rounded-xl border border-[#eadfd6] bg-white p-5 shadow-xs space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <h3 className="font-serif text-base font-semibold text-[#650f21]">
            Notification Preferences
          </h3>
          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              try {
                await patchNotif({ action: "save_preferences", preferences: prefs });
                notify("success", "Preferences saved");
                onRefresh();
              } catch {
                notify("error", "Unable to save preferences");
              } finally {
                setSaving(false);
              }
            }}
            className="solid text-xs"
          >
            {saving ? "Saving…" : "Save Switches"}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {[
            ["new_paid_order", "New Paid Order Alerts"],
            ["shipping_updates", "Shipping Notifications"],
            ["delivery_updates", "Delivery Notifications"],
            ["low_stock_alerts", "Low Stock Alerts"],
            ["return_alerts", "Return Request Alerts"],
            ["refund_alerts", "Refund Notifications"],
            ["email_enabled", "Email Notifications"],
            ["whatsapp_enabled", "WhatsApp Notifications"],
            ["sound_enabled", "Notification Sound"],
          ].map(([k, label]) => (
            <label key={k} className="flex items-center justify-between rounded-lg border border-[#eadfd6] p-2.5">
              <span>{label}</span>
              <input
                type="checkbox"
                checked={Boolean(prefs[k])}
                onChange={(e) => setPrefs({ ...prefs, [k]: e.target.checked })}
              />
            </label>
          ))}
        </div>
      </div>

      {/* In-app Notifications */}
      <div className="rounded-xl border border-[#eadfd6] bg-white p-5 shadow-xs space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 font-serif text-base font-semibold text-[#650f21]">
            <Bell size={16} /> Recent Admin Alerts
          </h3>
          <button
            type="button"
            onClick={() => patchNotif({ action: "mark_all_read" }).then(onRefresh)}
            className="outline text-xs"
          >
            Mark all as read
          </button>
        </div>
        <div className="divide-y divide-[#eadfd6]">
          {notifications.map((n) => (
            <div key={n.id} className="flex items-center justify-between gap-3 py-2.5">
              <div>
                <p className={`font-semibold ${n.read ? "text-[#766967]" : "text-[#800020]"}`}>
                  {n.title}
                </p>
                <p className="text-[#421521]">{n.body}</p>
                <p className="text-[11px] text-[#766967]">
                  {new Date(n.created_at).toLocaleString("en-IN")}
                </p>
              </div>
              {!n.read && (
                <button
                  type="button"
                  onClick={() => patchNotif({ action: "mark_read", id: n.id }).then(onRefresh)}
                  className="outline text-[11px]"
                >
                  Mark read
                </button>
              )}
            </div>
          ))}
          {notifications.length === 0 && (
            <p className="py-4 text-center text-[#766967]">No notifications yet.</p>
          )}
        </div>
      </div>

      {/* Outbox History */}
      <div className="rounded-xl border border-[#eadfd6] bg-white p-5 shadow-xs space-y-3 text-xs">
        <h3 className="font-serif text-base font-semibold text-[#650f21]">
          Email &amp; WhatsApp Outbox History
        </h3>
        <div className="divide-y divide-[#eadfd6]">
          {outbox.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <p className="font-medium uppercase">
                  [{item.channel}] {item.event_type} → {item.recipient}
                </p>
                {item.last_error && (
                  <p className="text-red-700">{item.last_error}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-2 py-0.5 capitalize ${
                    item.status === "sent" || item.status === "delivered"
                      ? "bg-emerald-100 text-emerald-800"
                      : item.status === "failed"
                        ? "bg-red-100 text-red-800"
                        : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {item.status}
                </span>
                {item.status === "failed" && (
                  <button
                    type="button"
                    onClick={() =>
                      patchNotif({ action: "retry_outbox", id: item.id })
                        .then(() => {
                          notify("success", "Retried notification");
                          onRefresh();
                        })
                        .catch((e) => notify("error", e?.message || "Retry failed"))
                    }
                    className="outline inline-flex items-center gap-1 text-[11px]"
                  >
                    <RefreshCw size={12} /> Retry
                  </button>
                )}
              </div>
            </div>
          ))}
          {outbox.length === 0 && (
            <p className="py-4 text-center text-[#766967]">No outbound messages queued yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}

export function PaymentSettingsPanel({ integrations }: { integrations: any }) {
  return (
    <div className="max-w-3xl space-y-5 rounded-xl border border-[#eadfd6] bg-white p-6 shadow-xs text-xs">
      <div className="flex items-center gap-2 text-[#800020]">
        <ShieldCheck size={20} />
        <h3 className="font-serif text-lg font-semibold">
          Razorpay Payment Gateway &amp; Webhook Health
        </h3>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-[#eadfd6] bg-[#fffaf2] p-3">
          <p className="text-[#766967]">Connection</p>
          <p className="mt-1 flex items-center gap-1 font-semibold text-emerald-700">
            <CheckCircle2 size={14} />
            {integrations?.razorpayConfigured ? "Connected" : "Not Configured"}
          </p>
        </div>
        <div className="rounded-lg border border-[#eadfd6] bg-[#fffaf2] p-3">
          <p className="text-[#766967]">Mode</p>
          <p className="mt-1 font-semibold">{integrations?.razorpayMode || "Test"}</p>
        </div>
        <div className="rounded-lg border border-[#eadfd6] bg-[#fffaf2] p-3">
          <p className="text-[#766967]">Last Verified Payment</p>
          <p className="mt-1 font-semibold">
            {integrations?.lastVerifiedPaymentAt
              ? new Date(integrations.lastVerifiedPaymentAt).toLocaleString("en-IN")
              : "None yet"}
          </p>
        </div>
      </div>

      {integrations?.failedOrders?.length > 0 && (
        <div className="space-y-2">
          <p className="font-semibold text-red-800">
            Recent Failed Payment Attempts ({integrations.failedOrders.length})
          </p>
          <div className="divide-y divide-[#eadfd6] rounded-lg border border-[#eadfd6]">
            {integrations.failedOrders.map((f: any) => (
              <div key={f.id} className="flex justify-between p-2.5">
                <span className="font-mono">#{f.id.slice(0, 8)}</span>
                <span className="text-red-700">{f.failure_reason || "Failed"}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
