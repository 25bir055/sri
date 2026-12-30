import type { SupabaseClient } from "@supabase/supabase-js";

export async function sendAdminOrderNotification(
  db: SupabaseClient,
  orderId: string,
  customerEmail?: string
) {
  try {
    // 1. Fetch Order with Items
    const { data: order, error } = await db
      .from("orders")
      .select("*, order_items(*)")
      .eq("id", orderId)
      .single();

    if (error || !order) {
      console.warn(`[Email Notification] Order #${orderId} not found for notification.`);
      return;
    }

    // 2. Fetch Store Settings for Admin Email
    const { data: settingsRow } = await db
      .from("store_settings")
      .select("data")
      .limit(1)
      .maybeSingle();

    const storeData = settingsRow?.data || {};
    const adminEmail =
      process.env.ADMIN_EMAIL ||
      storeData.admin_email ||
      storeData.contact ||
      "admin@srishivanisilks.com";

    const address = order.address || {};
    const items = order.order_items || [];

    const orderItemsRows = items
      .map(
        (item: any) => `
        <tr>
          <td style="padding: 10px; border-bottom: 1px solid #eadfd6; font-weight: bold;">${item.name || "Silk Item"}</td>
          <td style="padding: 10px; border-bottom: 1px solid #eadfd6; font-family: monospace;">${item.sku || "-"}</td>
          <td style="padding: 10px; border-bottom: 1px solid #eadfd6; text-align: center;">${item.qty || 1}</td>
          <td style="padding: 10px; border-bottom: 1px solid #eadfd6; text-align: right; font-weight: bold;">₹${(item.price || 0).toLocaleString("en-IN")}</td>
        </tr>
      `
      )
      .join("");

    const deliveryAddressStr = typeof address === "object"
      ? [address.name, address.phone, address.street, address.city, address.state, address.pin].filter(Boolean).join(", ")
      : String(address);

    const emailSubject = `🚨 NEW ORDER RECEIVED! #${order.id.slice(0, 8)} - ₹${(order.total || 0).toLocaleString("en-IN")}`;

    const htmlBody = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>New Order Notification</title>
      <style>
        body { font-family: Arial, sans-serif; background-color: #fffaf5; color: #421521; margin: 0; padding: 20px; }
        .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 10px; border: 1px solid #eadfd6; padding: 25px; box-shadow: 0 4px 12px rgba(0,0,0,0.05); }
        .header { text-align: center; border-bottom: 2px solid #800020; padding-bottom: 15px; margin-bottom: 20px; }
        .header h1 { color: #800020; font-family: Georgia, serif; margin: 0; font-size: 24px; letter-spacing: 1px; }
        .header p { color: #766967; font-size: 12px; margin: 4px 0 0 0; text-transform: uppercase; letter-spacing: 2px; }
        .badge { background: #800020; color: white; padding: 3px 8px; border-radius: 4px; font-size: 11px; font-weight: bold; display: inline-block; text-transform: uppercase; }
        .details-box { background: #fff8e7; border: 1px solid #d3bca7; border-radius: 6px; padding: 15px; margin-bottom: 20px; font-size: 13px; line-height: 1.6; }
        .table { width: 100%; border-collapse: collapse; margin-top: 15px; font-size: 13px; }
        .table th { background: #800020; color: white; padding: 10px; text-align: left; font-size: 12px; }
        .total-box { margin-top: 20px; padding: 12px; background: #fdf6e7; border-radius: 6px; font-weight: bold; font-size: 16px; color: #800020; text-align: right; border: 1px solid #e6d3b3; }
        .btn { display: inline-block; background: #800020; color: white !important; text-decoration: none; padding: 12px 24px; border-radius: 5px; font-weight: bold; font-size: 14px; margin-top: 20px; }
        .footer { text-align: center; margin-top: 25px; font-size: 11px; color: #888; border-top: 1px solid #eee; padding-top: 15px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>SRI SHIVANI SILKS</h1>
          <p>NEW ORDER NOTIFICATION</p>
        </div>

        <div class="details-box">
          <p style="margin:0 0 6px 0;"><strong>Order ID:</strong> <span style="font-family: monospace;">#${order.id}</span></p>
          <p style="margin:0 0 6px 0;"><strong>Order Date:</strong> ${new Date(order.created_at || Date.now()).toLocaleString("en-IN")}</p>
          <p style="margin:0 0 6px 0;"><strong>Customer Email:</strong> ${customerEmail || address.email || "Registered Customer"}</p>
          <p style="margin:0 0 6px 0;"><strong>Customer Phone:</strong> ${address.phone || "N/A"}</p>
          <p style="margin:0 0 6px 0;"><strong>Delivery Address:</strong> ${deliveryAddressStr}</p>
          <p style="margin:0;"><strong>Payment Mode:</strong> <span class="badge">${(order.payment || "COD").toUpperCase()}</span> (${order.status || "Pending"})</p>
        </div>

        <h3 style="font-family: Georgia, serif; color: #800020; margin-bottom: 8px;">Order Items</h3>
        <table class="table">
          <thead>
            <tr>
              <th>Item Name</th>
              <th>SKU</th>
              <th style="text-align: center;">Qty</th>
              <th style="text-align: right;">Price</th>
            </tr>
          </thead>
          <tbody>
            ${orderItemsRows}
          </tbody>
        </table>

        <div class="total-box">
          Total Amount: ₹${(order.total || 0).toLocaleString("en-IN")}
        </div>

        <div style="text-align: center;">
          <a href="${process.env.NEXT_PUBLIC_SITE_URL || ""}/admin" class="btn">View & Ship Order in Admin Dashboard →</a>
        </div>

        <div class="footer">
          Sri Shivani Silks Store System · Automated Admin Alert
        </div>
      </div>
    </body>
    </html>
    `;

    console.log(`\n================ EMAIL NOTIFICATION TO ADMIN ================`);
    console.log(`TO: ${adminEmail}`);
    console.log(`SUBJECT: ${emailSubject}`);
    console.log(`ORDER ID: ${order.id}`);
    console.log(`TOTAL: ₹${order.total}`);
    console.log(`=============================================================\n`);

    // 3. Dispatch via Resend API if API Key is configured
    if (process.env.RESEND_API_KEY) {
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM || "Sri Shivani Silks <orders@srishivanisilks.com>",
          to: [adminEmail],
          subject: emailSubject,
          html: htmlBody,
        }),
      }).catch((err) => console.error("[Resend Email Error]", err));
    }

    // 4. Dispatch via Webhook if configured
    if (process.env.EMAIL_WEBHOOK_URL) {
      await fetch(process.env.EMAIL_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event: "order.created",
          adminEmail,
          orderId: order.id,
          total: order.total,
          customerEmail,
          address,
          items,
          subject: emailSubject,
          html: htmlBody,
        }),
      }).catch((err) => console.error("[Webhook Email Error]", err));
    }
  } catch (err) {
    console.error("[sendAdminOrderNotification Failed]", err);
  }
}
