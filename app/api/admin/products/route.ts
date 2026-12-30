import { createClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { url } from "../../../db";
import { generateSku, sanitizeRichText, slugify } from "../../../admin/utils";

const env = process.env;
const json = Response.json.bind(Response);

async function getAdminContext(req: Request) {
  if (!url || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Supabase server configuration missing");
  }
  const db = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  if (!token) throw new Error("Unauthorized");
  const {
    data: { user },
    error,
  } = await db.auth.getUser(token);
  if (error || !user) throw new Error("Unauthorized");
  const { data: role } = await db
    .from("user_roles")
    .select("role")
    .eq("id", user.id)
    .eq("role", "admin")
    .maybeSingle();
  if (!role) throw new Error("Forbidden");
  return { db, user };
}

export async function GET(req: Request) {
  try {
    const { db } = await getAdminContext(req);
    const [prodRes, costRes, orderItemsRes, catRes, colRes] = await Promise.all([
      db
        .from("products")
        .select("*,product_images(*),product_variants(*,inventory(stock))")
        .order("id", { ascending: false }),
      db.from("product_costs").select("product_id,cost_price"),
      db.from("order_items").select("sku"),
      db.from("categories").select("name,parent").order("name"),
      db.from("collections").select("name,tag").order("name"),
    ]);

    if (prodRes.error) {
      return json({ error: prodRes.error.message }, { status: 400 });
    }

    const costMap = new Map<number, number>();
    if (!costRes.error && costRes.data) {
      for (const c of costRes.data) costMap.set(c.product_id, c.cost_price);
    }

    const orderedSkus = new Set<string>(
      (orderItemsRes.data || []).map((x: { sku: string }) => x.sku),
    );

    const products = (prodRes.data || []).map((p: Record<string, any>) => ({
      ...p,
      cost_price: costMap.get(p.id) ?? 0,
      order_referenced: (p.product_variants || []).some((v: { sku: string }) =>
        orderedSkus.has(v.sku),
      ),
    }));

    return json({
      products,
      categories: catRes.data || [],
      collections: colRes.data || [],
    });
  } catch (err: any) {
    const msg = err?.message || "Unauthorized";
    return json({ error: msg }, { status: msg === "Forbidden" ? 403 : 401 });
  }
}

export async function POST(req: Request) {
  try {
    const { db } = await getAdminContext(req);
    const body = await req.json();

    const isDraft = body.status === "draft";
    const name = String(body.name || "").trim();
    if (!name) return json({ error: "Product name is required." }, { status: 400 });

    const category = String(body.category || "").trim();
    if (!category) return json({ error: "Category is required." }, { status: 400 });

    let slug = slugify(String(body.slug || name));
    if (!slug) slug = "product-" + Date.now();
    if (!/^[a-z0-9-]+$/.test(slug)) {
      return json({ error: "Slug must contain lowercase letters, numbers, and hyphens only." }, { status: 400 });
    }

    const costPrice = Math.round(Number(body.cost_price || 0));
    if (!Number.isFinite(costPrice) || costPrice < 0) {
      return json({ error: "Cost price must be 0 or greater." }, { status: 400 });
    }

    const images: Array<{
      url: string;
      alt_text?: string;
      colour?: string;
      is_primary?: boolean;
      sort_order?: number;
    }> = Array.isArray(body.images) ? body.images.filter((i: any) => i?.url) : [];

    if (!isDraft && images.length === 0) {
      return json({ error: "At least one product image is required to publish." }, { status: 400 });
    }

    const rawVariants: Array<{
      sku?: string;
      size?: string;
      colour?: string;
      material?: string;
      attributes?: Record<string, string>;
      price: number;
      mrp: number;
      stock: number;
      image_url?: string;
      active?: boolean;
    }> = Array.isArray(body.variants) && body.variants.length
      ? body.variants
      : [
          {
            sku: String(body.sku || generateSku(name)),
            size: body.main_category === "Sarees" ? "Free size" : "Standard",
            colour: String(body.colour || ""),
            material: String(body.fabric || ""),
            price: Math.round(Number(body.price || 0)),
            mrp: Math.round(Number(body.mrp || 0)),
            stock: Math.max(0, Math.round(Number(body.stock || 0))),
            active: true,
          },
        ];

    for (const v of rawVariants) {
      const price = Math.round(Number(v.price || 0));
      const mrp = Math.round(Number(v.mrp || 0));
      const stock = Math.round(Number(v.stock || 0));
      if (!isDraft && (price <= 0 || mrp < price)) {
        return json({ error: "Selling price must be > 0 and MRP must be >= selling price." }, { status: 400 });
      }
      if (stock < 0) {
        return json({ error: "Stock cannot be negative." }, { status: 400 });
      }
    }

    // Ensure unique slug for new products
    if (!body.id) {
      const { data: existing } = await db
        .from("products")
        .select("id")
        .eq("slug", slug)
        .maybeSingle();
      if (existing) {
        slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
      }
    }

    const allTags = Array.from(
      new Set([
        ...(Array.isArray(body.tags) ? body.tags : []),
        ...(Array.isArray(body.featured_sections) ? body.featured_sections : []),
      ].filter(Boolean)),
    );

    const status = ["draft", "published", "archived"].includes(body.status)
      ? body.status
      : "published";

    const baseProductPayload: Record<string, unknown> = {
      name,
      slug,
      category,
      colour: String(body.colour || ""),
      fabric: String(body.fabric || ""),
      description: sanitizeRichText(String(body.description || "")),
      length: String(body.length || ""),
      care: String(body.care || "Dry clean only"),
      tags: allTags,
      active: status === "published",
    };

    const productPayload: Record<string, unknown> = {
      ...baseProductPayload,
      status,
      name_ta: String(body.name_ta || ""),
      short_description: sanitizeRichText(String(body.short_description || "")),
      pattern: String(body.pattern || ""),
      occasion: String(body.occasion || ""),
      brand: String(body.brand || "Sri Shivani Silks"),
      origin_country: String(body.origin_country || "India"),
      weight: String(body.weight || ""),
      product_code: String(body.product_code || ""),
      attributes: body.attributes && typeof body.attributes === "object" ? body.attributes : {},
      video_url: String(body.video_url || ""),
      featured_sections: Array.isArray(body.featured_sections) ? body.featured_sections : [],
      track_inventory: body.track_inventory !== false,
      allow_backorders: Boolean(body.allow_backorders),
      low_stock_threshold: Math.max(0, Math.round(Number(body.low_stock_threshold ?? 5))),
      tax_info: String(body.tax_info || ""),
      barcode: String(body.barcode || ""),
    };

    let productId = Number(body.id || 0);
    let usedLegacySchema = false;
    if (productId) {
      let { error: upErr } = await db
        .from("products")
        .update(productPayload)
        .eq("id", productId);
      if (upErr?.code === "PGRST204") {
        usedLegacySchema = true;
        ({ error: upErr } = await db
          .from("products")
          .update(baseProductPayload)
          .eq("id", productId));
      }
      if (upErr) return json({ error: upErr.message }, { status: 400 });
    } else {
      let { data: ins, error: insErr } = await db
        .from("products")
        .insert(productPayload)
        .select("id")
        .single();
      if (insErr?.code === "PGRST204") {
        usedLegacySchema = true;
        ({ data: ins, error: insErr } = await db
          .from("products")
          .insert(baseProductPayload)
          .select("id")
          .single());
      }
      if (insErr || !ins) {
        return json({ error: insErr?.message || "Unable to create product" }, { status: 400 });
      }
      productId = ins.id;
    }

    // Save private cost price (ignore if migration 002 hasn't been run yet)
    if (!usedLegacySchema) {
      await db
        .from("product_costs")
        .upsert({ product_id: productId, cost_price: costPrice });
    }

    // Sync images
    if (images.length > 0) {
      await db.from("product_images").delete().eq("product_id", productId);
      const imageRows = images.map((img, i) => ({
        product_id: productId,
        url: img.url,
        alt_text: String(img.alt_text || name),
        colour: String(img.colour || ""),
        is_primary: Boolean(img.is_primary ?? i === 0),
        sort_order: img.sort_order ?? i,
      }));
      let { error: imgErr } = await db.from("product_images").insert(imageRows);
      if (imgErr?.code === "PGRST204") {
        ({ error: imgErr } = await db
          .from("product_images")
          .insert(images.map((img) => ({ product_id: productId, url: img.url }))));
      }
      if (imgErr) return json({ error: imgErr.message }, { status: 400 });
    }

    // Sync variants & inventory safely (preserve historical order references)
    const { data: existingVars } = await db
      .from("product_variants")
      .select("sku")
      .eq("product_id", productId);
    const prevSkus = (existingVars || []).map((v: { sku: string }) => v.sku);
    const nextSkus = new Set<string>();

    for (const v of rawVariants) {
      const sku = String(v.sku || generateSku(name, v.colour, v.size)).trim();
      nextSkus.add(sku);
      const price = Math.max(1, Math.round(Number(v.price || 1)));
      const mrp = Math.max(price, Math.round(Number(v.mrp || price)));
      const stock = Math.max(0, Math.round(Number(v.stock || 0)));

      const baseVar = {
        sku,
        product_id: productId,
        size: String(v.size || "Free size"),
        price,
        mrp,
      };
      let { error: varErr } = await db.from("product_variants").upsert({
        ...baseVar,
        colour: String(v.colour || ""),
        material: String(v.material || ""),
        attributes: v.attributes || {},
        image_url: String(v.image_url || ""),
        active: v.active !== false,
      });
      if (varErr?.code === "PGRST204") {
        ({ error: varErr } = await db.from("product_variants").upsert(baseVar));
      }
      if (varErr) return json({ error: varErr.message }, { status: 400 });

      const { error: invErr } = await db
        .from("inventory")
        .upsert({ sku, stock });
      if (invErr) return json({ error: invErr.message }, { status: 400 });
    }

    // Deactivate or delete removed variants
    for (const oldSku of prevSkus) {
      if (!nextSkus.has(oldSku)) {
        const { count } = await db
          .from("order_items")
          .select("*", { count: "exact", head: true })
          .eq("sku", oldSku);
        if ((count || 0) > 0) {
          await db
            .from("product_variants")
            .update({ active: false })
            .eq("sku", oldSku);
        } else {
          await db.from("product_variants").delete().eq("sku", oldSku);
        }
      }
    }

    revalidatePath("/");
    revalidatePath(`/product/${slug}`);

    return json({ ok: true, id: productId, slug, status });
  } catch (err: any) {
    const msg = err?.message || "Unable to save product";
    return json({ error: msg }, { status: msg === "Forbidden" ? 403 : msg === "Unauthorized" ? 401 : 400 });
  }
}

export async function PATCH(req: Request) {
  try {
    const { db } = await getAdminContext(req);
    const body = await req.json();

    if (body.action === "create_category") {
      const name = String(body.name || "").trim();
      const parent = body.parent ? String(body.parent).trim() : null;
      if (!name) return json({ error: "Category name required" }, { status: 400 });
      const { error } = await db.from("categories").insert({ name, parent });
      if (error) return json({ error: error.message }, { status: 400 });
      revalidatePath("/");
      return json({ ok: true, name, parent });
    }

    if (body.action === "status" && Array.isArray(body.ids)) {
      const status = body.status;
      if (!["draft", "published", "archived"].includes(status)) {
        return json({ error: "Invalid status" }, { status: 400 });
      }
      const { error } = await db
        .from("products")
        .update({ status, active: status === "published" })
        .in("id", body.ids);
      if (error) return json({ error: error.message }, { status: 400 });
      revalidatePath("/");
      return json({ ok: true });
    }

    if (body.action === "duplicate" && body.id) {
      const { data: src, error: srcErr } = await db
        .from("products")
        .select("*,product_images(*),product_variants(*,inventory(stock))")
        .eq("id", body.id)
        .single();
      if (srcErr || !src) return json({ error: "Product not found" }, { status: 404 });

      const suffix = Math.random().toString(36).slice(2, 6);
      const copySlug = `${src.slug}-copy-${suffix}`;
      const { id: _id, created_at: _c, updated_at: _u, product_images, product_variants, ...rest } = src;
      const { data: created, error: insErr } = await db
        .from("products")
        .insert({
          ...rest,
          name: `${src.name} (Copy)`,
          slug: copySlug,
          status: "draft",
          active: false,
        })
        .select("id")
        .single();
      if (insErr || !created) return json({ error: insErr?.message || "Duplicate failed" }, { status: 400 });

      if (product_images?.length) {
        await db.from("product_images").insert(
          product_images.map((img: any) => ({
            product_id: created.id,
            url: img.url,
            alt_text: img.alt_text || src.name,
            colour: img.colour || "",
            is_primary: img.is_primary ?? false,
            sort_order: img.sort_order ?? 0,
          })),
        );
      }
      for (const v of product_variants || []) {
        const newSku = `${v.sku}-${suffix.toUpperCase()}`;
        const stock = Array.isArray(v.inventory) ? (v.inventory[0]?.stock ?? 0) : (v.inventory?.stock ?? 0);
        await db.from("product_variants").insert({
          sku: newSku,
          product_id: created.id,
          size: v.size,
          colour: v.colour || "",
          material: v.material || "",
          attributes: v.attributes || {},
          price: v.price,
          mrp: v.mrp,
          image_url: v.image_url || "",
          active: v.active ?? true,
        });
        await db.from("inventory").insert({ sku: newSku, stock });
      }
      return json({ ok: true, id: created.id });
    }

    return json({ error: "Unknown action" }, { status: 400 });
  } catch (err: any) {
    const msg = err?.message || "Request failed";
    return json({ error: msg }, { status: msg === "Forbidden" ? 403 : 401 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { db } = await getAdminContext(req);
    const { id } = await req.json();
    if (!id) return json({ error: "Product ID required" }, { status: 400 });

    const { data: variants } = await db
      .from("product_variants")
      .select("sku")
      .eq("product_id", id);
    const skus = (variants || []).map((v: { sku: string }) => v.sku);

    let hasOrders = false;
    if (skus.length) {
      const { count } = await db
        .from("order_items")
        .select("*", { count: "exact", head: true })
        .in("sku", skus);
      hasOrders = (count || 0) > 0;
    }

    if (hasOrders) {
      const { error } = await db
        .from("products")
        .update({ status: "archived", active: false })
        .eq("id", id);
      if (error) return json({ error: error.message }, { status: 400 });
      revalidatePath("/");
      return json({ ok: true, archivedInstead: true });
    }

    const { error } = await db.from("products").delete().eq("id", id);
    if (error) return json({ error: error.message }, { status: 400 });
    revalidatePath("/");
    return json({ ok: true, archivedInstead: false });
  } catch (err: any) {
    const msg = err?.message || "Delete failed";
    return json({ error: msg }, { status: msg === "Forbidden" ? 403 : 401 });
  }
}
