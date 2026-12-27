import { createClient } from "@supabase/supabase-js";
import { demo, type Catalog } from "./data";
export const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const client = url && key ? createClient(url, key) : null;
export async function catalog(): Promise<Catalog> {
  if (!client) return demo;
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
        if (error) throw Error("Catalogue unavailable");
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
    settings: { ...demo.settings, ...s[0].data },
    shipping: h[0],
    banners: banners.length ? banners : demo.banners,
    reviews,
    products: rows
      .map((p) => ({
        ...p,
        group_name:
          categories.find((c) => c.name === p.category)?.parent || p.category,
        tags: [
          ...(p.tags || []),
          ...collections
            .filter((c) => p.tags?.includes(c.tag))
            .map((c) => c.name),
        ],
        images: p.product_images.map((i: { url: string }) => i.url),
        variants: p.product_variants.map((v: Record<string, any>) => ({
          ...v,
          stock: v.inventory?.stock ?? 0,
        })),
      }))
      .filter((p) => p.variants.length && p.images.length),
  } as Catalog;
}
