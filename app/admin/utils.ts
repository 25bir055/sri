import type { AdminProductForm, AdminProductRow } from "./types";

export const HOMEPAGE_SECTIONS = [
  "New Arrivals",
  "Best Sellers",
  "Featured Products",
  "Trending Products",
  "Wedding Collection",
  "Bridal Collection",
  "Festival Collection",
  "Special Offers",
  "Recommended Products",
] as const;

export const COLOUR_SWATCHES: { name: string; hex: string }[] = [
  { name: "Maroon", hex: "#800020" },
  { name: "Crimson", hex: "#9E1B32" },
  { name: "Rose", hex: "#C25975" },
  { name: "Pink", hex: "#E57A9E" },
  { name: "Emerald", hex: "#0F6B4B" },
  { name: "Teal", hex: "#127475" },
  { name: "Royal Blue", hex: "#1E3A8A" },
  { name: "Gold", hex: "#D4AF37" },
  { name: "Mustard", hex: "#C99700" },
  { name: "Ivory", hex: "#FFF8E7" },
  { name: "Black", hex: "#1F1F1F" },
  { name: "Purple", hex: "#5B21B6" },
];

export const CHUDIDAR_SIZES = ["XS", "S", "M", "L", "XL", "XXL", "XXXL", "Custom Size"];

export const KIDS_AGE_GROUPS = [
  "0–6 Months",
  "6–12 Months",
  "1–2 Years",
  "2–3 Years",
  "3–4 Years",
  "4–5 Years",
  "5–6 Years",
  "6–8 Years",
  "8–10 Years",
  "10–12 Years",
  "12–14 Years",
  "14–16 Years",
];

export const FABRICS = [
  "Silk",
  "Kanchipuram Silk",
  "Pattu Silk",
  "Tasar Silk",
  "Soft Silk",
  "Cotton",
  "Georgette",
  "Organza",
  "Chiffon",
  "Crepe",
  "Silk Blend",
];

export const PATTERNS = [
  "Zari Woven",
  "Floral",
  "Checks & Stripes",
  "Temple Border",
  "Solid",
  "Embroidered",
  "Printed",
  "Brocade",
];

export const OCCASIONS = [
  "Bridal",
  "Wedding",
  "Festival",
  "Party Wear",
  "Traditional",
  "Casual",
  "Office Wear",
];

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export function generateSku(name: string, colour = "", size = "", suffix = ""): string {
  const prefix = (name || "SSS")
    .replace(/[^a-zA-Z0-9\s]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("") || "SSS";
  const col = colour ? "-" + colour.replace(/[^a-zA-Z0-9]/g, "").slice(0, 3).toUpperCase() : "";
  const sz = size ? "-" + size.replace(/\s+/g, "").slice(0, 6).toUpperCase() : "";
  const rand = suffix || Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}${col}${sz}-${rand}`.replace(/--+/g, "-");
}

export function calcPricing(costPrice: number, mrp: number, sellingPrice: number) {
  const safeCost = Math.max(0, Number.isFinite(costPrice) ? costPrice : 0);
  const safeMrp = Math.max(0, Number.isFinite(mrp) ? mrp : 0);
  const safeSell = Math.max(0, Number.isFinite(sellingPrice) ? sellingPrice : 0);

  const discountPct =
    safeMrp > 0 && safeSell <= safeMrp
      ? Math.round(((safeMrp - safeSell) / safeMrp) * 1000) / 10
      : 0;
  const grossProfit = safeSell - safeCost;
  const marginPct =
    safeSell > 0 ? Math.round((grossProfit / safeSell) * 1000) / 10 : 0;

  return {
    discountPct,
    grossProfit,
    marginPct,
  };
}

export function sellingFromDiscount(mrp: number, discountPct: number): number {
  if (!Number.isFinite(mrp) || mrp <= 0) return 0;
  const clamped = Math.min(99, Math.max(0, Number.isFinite(discountPct) ? discountPct : 0));
  return Math.max(1, Math.round(mrp * (1 - clamped / 100)));
}

export function sanitizeRichText(html: string): string {
  if (!html) return "";
  return html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "")
    .replace(/<\/?(iframe|object|embed|form|input|button)[^>]*>/gi, "");
}

export function emptyProductForm(defaultCategory = "Pattu Silk", mainCategory = "Sarees"): AdminProductForm {
  const sku = generateSku("SSS", "", "STD");
  return {
    name: "",
    name_ta: "",
    slug: "",
    main_category: mainCategory,
    category: defaultCategory,
    short_description: "",
    description: "",
    fabric: "Silk",
    colour: "Maroon",
    pattern: "Zari Woven",
    occasion: "Festival",
    brand: "Sri Shivani Silks",
    care: "Dry clean only",
    origin_country: "India",
    weight: "",
    product_code: "",
    length: mainCategory === "Sarees" ? "5.5 m + 0.8 m blouse piece" : "",
    tags: ["New Arrivals"],
    featured_sections: [],
    status: "draft",
    active: true,
    cost_price: 0,
    mrp: 0,
    price: 0,
    tax_info: "GST Included",
    sku,
    barcode: "",
    stock: 10,
    low_stock_threshold: 5,
    track_inventory: true,
    allow_backorders: false,
    has_variants: false,
    video_url: "",
    attributes: {},
    images: [],
    variants: [],
  };
}

export function rowToProductForm(
  p: AdminProductRow,
  categories: { name: string; parent: string | null }[],
): AdminProductForm {
  const parent = categories.find((c) => c.name === p.category)?.parent || p.category;
  const variants = (p.product_variants || []).map((v) => ({
    sku: v.sku,
    size: v.size,
    colour: v.colour || p.colour || "",
    material: v.material || p.fabric || "",
    attributes: v.attributes || {},
    price: v.price,
    mrp: v.mrp,
    stock: Array.isArray(v.inventory)
      ? (v.inventory[0]?.stock ?? 0)
      : (v.inventory?.stock ?? 0),
    image_url: v.image_url || "",
    active: v.active ?? true,
  }));
  const first = variants[0];
  const images = (p.product_images || [])
    .slice()
    .sort((a, b) => (b.is_primary ? 1 : 0) - (a.is_primary ? 1 : 0) || (a.sort_order ?? 0) - (b.sort_order ?? 0))
    .map((img, i) => ({
      id: img.id,
      url: img.url,
      alt_text: img.alt_text || p.name,
      colour: img.colour || "",
      is_primary: img.is_primary ?? i === 0,
      sort_order: img.sort_order ?? i,
    }));

  return {
    id: p.id,
    name: p.name,
    name_ta: p.name_ta || "",
    slug: p.slug,
    main_category: parent,
    category: p.category,
    short_description: p.short_description || "",
    description: p.description || "",
    fabric: p.fabric || "Silk",
    colour: p.colour || "",
    pattern: p.pattern || "",
    occasion: p.occasion || "",
    brand: p.brand || "Sri Shivani Silks",
    care: p.care || "Dry clean only",
    origin_country: p.origin_country || "India",
    weight: p.weight || "",
    product_code: p.product_code || "",
    length: p.length || "",
    tags: p.tags || [],
    featured_sections: p.featured_sections || p.tags || [],
    status: p.status || (p.active === false ? "archived" : "published"),
    active: p.active ?? true,
    cost_price: p.cost_price ?? 0,
    mrp: first?.mrp ?? 0,
    price: first?.price ?? 0,
    tax_info: p.tax_info || "GST Included",
    sku: first?.sku || generateSku(p.name),
    barcode: p.barcode || "",
    stock: first?.stock ?? 0,
    low_stock_threshold: p.low_stock_threshold ?? 5,
    track_inventory: p.track_inventory ?? true,
    allow_backorders: p.allow_backorders ?? false,
    has_variants: variants.length > 1 || Boolean(variants[0]?.colour),
    video_url: p.video_url || "",
    attributes: p.attributes || {},
    images,
    variants,
  };
}

export async function processImageFile(
  file: File,
  options: { maxDim?: number; quality?: number; rotateDeg?: number; cropSquare?: boolean } = {},
): Promise<File> {
  const { maxDim = 1600, quality = 0.85, rotateDeg = 0, cropSquare = false } = options;
  const bitmap = await createImageBitmap(file);
  const swap = rotateDeg % 180 !== 0;
  let srcW = bitmap.width;
  let srcH = bitmap.height;
  let sx = 0;
  let sy = 0;

  if (cropSquare) {
    const side = Math.min(srcW, srcH);
    sx = Math.floor((srcW - side) / 2);
    sy = Math.floor((srcH - side) / 2);
    srcW = side;
    srcH = side;
  }

  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const drawW = Math.round(srcW * scale);
  const drawH = Math.round(srcH * scale);
  const canvas = document.createElement("canvas");
  canvas.width = swap ? drawH : drawW;
  canvas.height = swap ? drawW : drawH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;

  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rotateDeg * Math.PI) / 180);
  ctx.drawImage(bitmap, sx, sy, srcW, srcH, -drawW / 2, -drawH / 2, drawW, drawH);
  bitmap.close();

  const outType = file.type === "image/png" ? "image/png" : "image/webp";
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, outType, quality),
  );
  if (!blob) return file;
  const ext = outType === "image/png" ? ".png" : ".webp";
  const baseName = file.name.replace(/\.[^.]+$/, "");
  return new File([blob], baseName + ext, { type: outType });
}

export function exportProductsCsv(products: AdminProductRow[]): string {
  const headers = [
    "id",
    "name",
    "slug",
    "category",
    "sku",
    "mrp",
    "price",
    "stock",
    "status",
    "fabric",
    "colour",
  ];
  const esc = (v: unknown) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const lines = [headers.join(",")];
  for (const p of products) {
    const v = p.product_variants?.[0];
    const stock = (p.product_variants || []).reduce(
      (sum, item) =>
        sum +
        (Array.isArray(item.inventory)
          ? (item.inventory[0]?.stock ?? 0)
          : (item.inventory?.stock ?? 0)),
      0,
    );
    lines.push(
      [
        p.id,
        p.name,
        p.slug,
        p.category,
        v?.sku || "",
        v?.mrp || 0,
        v?.price || 0,
        stock,
        p.status || (p.active === false ? "archived" : "published"),
        p.fabric || "",
        p.colour || "",
      ]
        .map(esc)
        .join(","),
    );
  }
  return lines.join("\n");
}

export function parseCsvRows(text: string): Record<string, string>[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const splitLine = (line: string) => {
    const out: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        out.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };
  const headers = splitLine(lines[0]).map((h) => h.toLowerCase());
  return lines.slice(1).map((line) => {
    const vals = splitLine(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? "";
    });
    return obj;
  });
}
