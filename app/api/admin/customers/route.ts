import { createClient } from "@supabase/supabase-js";
import { url } from "../../../db";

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
  return { db, user, role: role.role };
}

export async function GET(req: Request) {
  try {
    const { db } = await requireAdmin(req);
    const [{ data: authList }, { data: profiles }, { data: addresses }, { data: orders }, { data: returns }, { data: reviews }] =
      await Promise.all([
        db.auth.admin.listUsers({ page: 1, perPage: 200 }),
        db.from("profiles").select("*"),
        db.from("addresses").select("*"),
        db.from("orders").select("*, order_items(*)").order("created_at", { ascending: false }),
        db.from("return_requests").select("*"),
        db.from("reviews").select("*"),
      ]);

    const authUsers = authList?.users || [];
    const profileMap = new Map<string, any>((profiles || []).map((p: any) => [p.id, p]));

    // Safe backfill for any registered auth users missing a profiles row
    for (const u of authUsers) {
      if (!profileMap.has(u.id)) {
        const { data: created } = await db
          .from("profiles")
          .upsert({
            id: u.id,
            email: u.email || "",
            email_verified: Boolean(u.email_confirmed_at),
            last_login_at: u.last_sign_in_at || u.created_at,
          })
          .select("*")
          .maybeSingle();
        if (created) profileMap.set(u.id, created);
      }
    }

    const customers = authUsers.map((u, idx) => {
      const prof = profileMap.get(u.id) || {};
      const userAddrs = (addresses || []).filter((a: any) => a.owner === u.id);
      const userOrders = (orders || []).filter((o: any) => o.owner === u.id);
      const paidOrders = userOrders.filter(
        (o: any) => o.payment === "paid" || (o.payment === "cod" && o.status === "delivered"),
      );
      const cancelledOrders = userOrders.filter((o: any) => o.status === "cancelled");
      const totalSpent = paidOrders.reduce((s: number, o: any) => s + (o.total || 0), 0);
      const lastAddr = userAddrs[0]?.data || userOrders[0]?.address || {};

      return {
        id: u.id,
        customer_ref: prof.customer_ref || `SSS-CUS-${String(idx + 1).padStart(5, "0")}`,
        name: prof.name || lastAddr.name || u.user_metadata?.full_name || "Customer",
        email: u.email || prof.email || "",
        phone: prof.phone || lastAddr.phone || "",
        whatsapp: prof.whatsapp || prof.phone || lastAddr.phone || "",
        whatsapp_opt_in: Boolean(prof.whatsapp_opt_in),
        avatar_url: prof.avatar_url || "",
        email_verified: Boolean(u.email_confirmed_at),
        created_at: u.created_at,
        last_login_at: u.last_sign_in_at || prof.last_login_at || u.created_at,
        status: prof.status || "active",
        city: lastAddr.city || "",
        state: lastAddr.state || "",
        pin: lastAddr.pin || "",
        addresses: userAddrs,
        orders: userOrders,
        returns: (returns || []).filter((r: any) => r.owner === u.id),
        reviews: (reviews || []).filter((rv: any) => rv.owner === u.id),
        total_orders: userOrders.length,
        successful_orders: paidOrders.length,
        cancelled_orders: cancelledOrders.length,
        total_spent: totalSpent,
        last_order_date: userOrders[0]?.created_at || null,
      };
    });

    return json({ customers });
  } catch (err: any) {
    const msg = err?.message || "Unauthorized";
    return json({ error: msg }, { status: msg === "Forbidden" ? 403 : 401 });
  }
}

export async function PATCH(req: Request) {
  try {
    const { db, user } = await requireAdmin(req);
    const body = await req.json();
    if (!body.id) return json({ error: "Customer ID required" }, { status: 400 });

    const updates: Record<string, unknown> = {};
    if (typeof body.status === "string" && ["active", "blocked"].includes(body.status)) {
      updates.status = body.status;
    }
    if (typeof body.name === "string") updates.name = body.name.trim();
    if (typeof body.phone === "string") updates.phone = body.phone.trim();
    if (typeof body.whatsapp === "string") updates.whatsapp = body.whatsapp.trim();

    const { error } = await db.from("profiles").update(updates).eq("id", body.id);
    if (error) return json({ error: error.message }, { status: 400 });

    await db
      .from("admin_activity_logs")
      .insert({ actor_id: user.id, action: "update_customer", entity: "profiles", entity_id: body.id, details: updates })
      .then(() => undefined, () => undefined);

    return json({ ok: true });
  } catch (err: any) {
    const msg = err?.message || "Unauthorized";
    return json({ error: msg }, { status: msg === "Forbidden" ? 403 : 401 });
  }
}
