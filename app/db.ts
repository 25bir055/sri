import { createClient } from "@supabase/supabase-js";
import { demo, type Catalog } from "./data";
export const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const client = url && key ? createClient(url, key) : null;
export async function catalog(includeDrafts = false): Promise<Catalog> {
  if (!client) return demo;
  try {
    const [rows, categories, s, h, banners, reviews, collections] =
      await Promise.all(
        [
          "products",
          "categories",
          "store_settings",
          "shipping_settings",
          "banners",
          "reviews",
          "collections",
        ].map(async (table) => {
          const { data, error } = await client!
            .from(table)
            .select(
              table === "products"
                ? "*,product_images(*),product_variants(*,inventory(stock))"
                : "*",
            )
            .order("created_at");
          if (error) {
            if (error.code === "PGRST205") throw error;
            throw Error("Catalogue unavailable");
          }
          return data as unknown as Record<string, any>[];
        }),
      );
    const groups: Catalog["groups"] = {};
    for (const c of categories)
      if (!c.parent)
        groups[c.name] = categories
          .filter((x) => x.parent === c.name)
          .map((x) => x.name);
    return {
      groups,
      settings: { ...demo.settings, ...(s[0]?.data || {}) },
      shipping: h[0] || demo.shipping,
      banners: banners.length ? banners : demo.banners,
      reviews,
      products: rows
        .filter(
          (p) =>
            includeDrafts ||
            (p.active !== false && (!p.status || p.status === "published")),
        )
        .map((p) => {
          const sortedImgs = (p.product_images || [])
            .slice()
            .sort(
              (a: any, b: any) =>
                (b.is_primary ? 1 : 0) - (a.is_primary ? 1 : 0) ||
                (a.sort_order ?? 0) - (b.sort_order ?? 0),
            );
          return {
            ...p,
            group_name:
              categories.find((c) => c.name === p.category)?.parent ||
              p.category,
            tags: Array.from(
              new Set([
                ...(p.tags || []),
                ...(p.featured_sections || []),
                ...collections
                  .filter((c) => p.tags?.includes(c.tag))
                  .map((c) => c.name),
              ]),
            ),
            images: sortedImgs.map((i: { url: string }) => i.url),
            variants: (p.product_variants || [])
              .filter((v: Record<string, any>) => v.active !== false)
              .map((v: Record<string, any>) => ({
                ...v,
                stock: Array.isArray(v.inventory)
                  ? (v.inventory[0]?.stock ?? 0)
                  : (v.inventory?.stock ?? 0),
              })),
          };
        })
        .filter((p) => p.variants.length && p.images.length),
    } as Catalog;
  } catch (err: any) {
    if (err?.code === "PGRST205") {
      console.warn(
        "Supabase tables are not initialized (PGRST205). Run supabase/001.sql in Supabase SQL Editor. Using local demo catalog.",
      );
      return demo;
    }
    throw err;
  }
}
