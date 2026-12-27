import { settings, banners, products, groups } from "./app/data.ts";
const add = (t, row) =>
  console.log(
    "insert into " +
      t +
      "(" +
      Object.keys(row) +
      ") values(" +
      Object.values(row).map((v) =>
        Array.isArray(v)
          ? "ARRAY[" + v.map((x) => "'" + x + "'") + "]"
          : "'" + String(v).replaceAll("'", "''") + "'",
      ) +
      ");",
  );
add("store_settings", { id: 1, data: JSON.stringify(settings) });
for (const [name, subs] of Object.entries(groups)) {
  add("categories", { name });
  for (const s of subs)
    add("categories", {
      name: s === "Festival Wear" ? name + " Festival Wear" : s,
      parent: name,
    });
}
for (const b of banners) add("banners", b);
for (const { group_name, images, variants, ...p } of products) {
  add("products", p);
  for (const url of images) add("product_images", { product_id: p.id, url });
  for (const { stock, ...v } of variants) {
    add("product_variants", { product_id: p.id, ...v });
    add("inventory", { sku: v.sku, stock });
  }
}
console.log("select setval('products_id_seq',7);commit;");
