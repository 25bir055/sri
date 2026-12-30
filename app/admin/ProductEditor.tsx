"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Bold,
  CheckCircle2,
  ChevronDown,
  Copy,
  Eye,
  Heart,
  Italic,
  List,
  Monitor,
  Plus,
  Save,
  Smartphone,
  Sparkles,
  Trash2,
} from "lucide-react";
import { money } from "../data";
import { client } from "../db";
import ImageManager from "./ImageManager";
import type { AdminProductForm, AdminVariant } from "./types";
import {
  CHUDIDAR_SIZES,
  COLOUR_SWATCHES,
  FABRICS,
  HOMEPAGE_SECTIONS,
  KIDS_AGE_GROUPS,
  OCCASIONS,
  PATTERNS,
  calcPricing,
  emptyProductForm,
  generateSku,
  sanitizeRichText,
  sellingFromDiscount,
  slugify,
} from "./utils";

type CategoryRow = { name: string; parent: string | null };
type CollectionRow = { name: string; tag: string };

export default function ProductEditor({
  initialForm,
  categories,
  collections,
  onCategoriesChange,
  onBack,
  onSaved,
  notify,
}: {
  initialForm: AdminProductForm;
  categories: CategoryRow[];
  collections: CollectionRow[];
  onCategoriesChange: (next: CategoryRow[]) => void;
  onBack: () => void;
  onSaved: () => void;
  notify: (kind: "success" | "error" | "info", text: string) => void;
}) {
  const [form, setForm] = useState<AdminProductForm>(initialForm);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishedSlug, setPublishedSlug] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">("desktop");
  const [manualSlug, setManualSlug] = useState(Boolean(initialForm.id));
  const [catQuery, setCatQuery] = useState("");
  const [newCatName, setNewCatName] = useState("");
  const [newCatParent, setNewCatParent] = useState(initialForm.main_category);
  const [showNewCat, setShowNewCat] = useState(false);

  // Variant generator state
  const [varColours, setVarColours] = useState<string[]>(
    initialForm.colour ? [initialForm.colour] : ["Maroon"],
  );
  const [varSizes, setVarSizes] = useState<string[]>(
    initialForm.main_category === "Sarees" ? ["Free size"] : ["M", "L"],
  );
  const [varMaterials, setVarMaterials] = useState<string[]>(
    initialForm.fabric ? [initialForm.fabric] : ["Silk"],
  );
  const [customAttrInput, setCustomAttrInput] = useState("");
  const [bulkPrice, setBulkPrice] = useState("");
  const [bulkStock, setBulkStock] = useState("");
  const [selectedVars, setSelectedVars] = useState<Set<string>>(new Set());

  const richRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setForm(initialForm);
    setDirty(false);
    setPublishedSlug(null);
    if (richRef.current) {
      richRef.current.innerHTML = sanitizeRichText(initialForm.description || "");
    }
  }, [initialForm]);

  // Warn before leaving with unsaved changes
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!dirty) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  function update<K extends keyof AdminProductForm>(key: K, val: AdminProductForm[K]) {
    setDirty(true);
    setForm((prev) => ({ ...prev, [key]: val }));
  }

  function updateAttr(key: string, val: string | string[] | boolean) {
    setDirty(true);
    setForm((prev) => ({
      ...prev,
      attributes: { ...prev.attributes, [key]: val },
    }));
  }

  const mainCategories = useMemo(
    () => categories.filter((c) => !c.parent).map((c) => c.name),
    [categories],
  );

  const subCategories = useMemo(() => {
    const subs = categories.filter((c) => c.parent === form.main_category);
    const list = subs.length ? subs.map((s) => s.name) : [form.main_category];
    if (!catQuery.trim()) return list;
    return list.filter((s) => s.toLowerCase().includes(catQuery.toLowerCase()));
  }, [categories, form.main_category, catQuery]);

  const pricing = useMemo(
    () => calcPricing(form.cost_price, form.mrp, form.price),
    [form.cost_price, form.mrp, form.price],
  );

  const allCollectionOptions = useMemo(() => {
    const set = new Set<string>([...HOMEPAGE_SECTIONS]);
    for (const c of collections) set.add(c.name);
    return Array.from(set);
  }, [collections]);

  async function createCategoryInline() {
    const name = newCatName.trim();
    if (!name || !client) return;
    const token = (await client.auth.getSession()).data.session?.access_token;
    const res = await fetch("/api/admin/products", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify({
        action: "create_category",
        name,
        parent: newCatParent || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify("error", data.error || "Unable to create category");
      return;
    }
    const nextCats = [...categories, { name, parent: newCatParent || null }];
    onCategoriesChange(nextCats);
    if (!newCatParent) {
      update("main_category", name);
      update("category", name);
    } else {
      update("main_category", newCatParent);
      update("category", name);
    }
    setNewCatName("");
    setShowNewCat(false);
    notify("success", `Category "${name}" created`);
  }

  function generateVariantCombinations() {
    const cols = varColours.length ? varColours : [form.colour || "Standard"];
    const szs = varSizes.length ? varSizes : ["Free size"];
    const mats = varMaterials.length ? varMaterials : [form.fabric || "Silk"];
    const customParts = customAttrInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const existingMap = new Map(form.variants.map((v) => [`${v.colour}|${v.size}|${v.material}`, v]));
    const generated: AdminVariant[] = [];

    for (const colour of cols) {
      for (const size of szs) {
        for (const material of mats) {
          const prev = existingMap.get(`${colour}|${size}|${material}`);
          const matchedImg =
            form.images.find((i) => i.colour === colour)?.url ||
            form.images[0]?.url ||
            "";
          generated.push({
            sku: prev?.sku || generateSku(form.name || "SSS", colour, size),
            size,
            colour,
            material,
            attributes: customParts.length ? { custom: customParts.join(" / ") } : {},
            price: prev?.price ?? (form.price || 1499),
            mrp: prev?.mrp ?? (form.mrp || form.price || 1999),
            stock: prev?.stock ?? form.stock ?? 5,
            image_url: prev?.image_url || matchedImg,
            active: prev?.active ?? true,
          });
        }
      }
    }
    update("has_variants", true);
    update("variants", generated);
    notify("info", `Generated ${generated.length} variant combinations`);
  }

  async function saveProduct(targetStatus: "draft" | "published") {
    if (!client) return;
    if (form.images.some((i) => i.uploading)) {
      notify("error", "Please wait for image uploads to finish.");
      return;
    }

    if (targetStatus === "published") {
      if (!form.name.trim()) {
        notify("error", "Product name is required to publish.");
        return;
      }
      if (!form.images.length) {
        notify("error", "Please upload at least 1 product image before publishing.");
        return;
      }
      if (form.price <= 0 || form.mrp < form.price) {
        notify("error", "Enter a valid Selling Price (> 0) and MRP (>= Selling Price).");
        return;
      }
    } else if (!form.name.trim()) {
      notify("error", "Enter at least a Product Name to save a draft.");
      return;
    }

    setSaving(true);
    try {
      const token = (await client.auth.getSession()).data.session?.access_token;
      const payload = {
        ...form,
        status: targetStatus,
        active: targetStatus === "published",
        slug: form.slug || slugify(form.name),
        variants: form.has_variants && form.variants.length
          ? form.variants
          : [
              {
                sku: form.sku || generateSku(form.name),
                size: form.main_category === "Sarees" ? "Free size" : "Standard",
                colour: form.colour,
                material: form.fabric,
                price: form.price || 1,
                mrp: Math.max(form.price || 1, form.mrp || form.price || 1),
                stock: form.stock,
                image_url: form.images[0]?.url || "",
                active: true,
              },
            ],
      };

      const res = await fetch("/api/admin/products", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");

      setDirty(false);
      setForm((prev) => ({ ...prev, id: data.id, slug: data.slug, status: data.status }));
      onSaved();

      if (targetStatus === "published") {
        setPublishedSlug(data.slug);
        notify("success", "Product published successfully!");
      } else {
        notify("success", "Draft saved!");
      }
    } catch (err: any) {
      notify("error", err?.message || "Unable to save product");
    } finally {
      setSaving(false);
    }
  }

  const primaryImage = form.images[0]?.url || "/0.webp";
  const isSaree = form.main_category.toLowerCase().includes("saree");
  const isChudidar = form.main_category.toLowerCase().includes("chudidar");
  const isKids = form.main_category.toLowerCase().includes("kid");

  const stockStatusLabel =
    form.stock <= 0
      ? { text: "Out of Stock", cls: "bg-red-100 text-red-800" }
      : form.stock < form.low_stock_threshold
        ? { text: `Low Stock (${form.stock})`, cls: "bg-amber-100 text-amber-800" }
        : { text: `In Stock (${form.stock})`, cls: "bg-emerald-100 text-emerald-800" };

  return (
    <div className="space-y-6 pb-24 lg:pb-10">
      {/* Sticky Top Action Bar */}
      <div className="sticky top-0 z-30 -mx-4 border-b border-[#eadfd6] bg-[#fffdfa]/95 px-4 py-3 backdrop-blur-sm sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (dirty && !confirm("You have unsaved changes. Leave anyway?")) return;
                onBack();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#eadfd6] bg-white px-3 py-1.5 text-xs font-medium text-[#421521] hover:bg-[#fffaf2]"
            >
              <ArrowLeft size={14} /> Back
            </button>
            <div>
              <h2 className="font-serif text-lg font-semibold text-[#800020] sm:text-xl">
                {form.id ? `Edit: ${form.name || "Product"}` : "Add New Product"}
              </h2>
              <p className="text-[11px] text-[#766967]">
                {dirty ? "Unsaved changes" : "All changes synced"} · Status:{" "}
                <span className="font-semibold uppercase">{form.status}</span>
              </p>
            </div>
          </div>

          <div className="hidden flex-wrap items-center gap-2 lg:flex">
            <button
              type="button"
              disabled={saving}
              onClick={() => saveProduct("draft")}
              className="outline inline-flex items-center gap-1.5 text-xs"
            >
              <Save size={14} /> Save Draft
            </button>
            {form.slug && (
              <a
                href={`/product/${form.slug}?preview=1`}
                target="_blank"
                rel="noreferrer"
                className="outline inline-flex items-center gap-1.5 text-xs"
              >
                <Eye size={14} /> Preview Product
              </a>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => saveProduct("published")}
              className="solid inline-flex items-center gap-1.5 text-xs"
            >
              <Sparkles size={14} />
              {saving
                ? "Saving…"
                : form.id && form.status === "published"
                  ? "Update Product"
                  : "Publish Product"}
            </button>
          </div>
        </div>
      </div>

      {/* Published Success Banner */}
      {publishedSlug && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 size={18} className="text-emerald-700" />
            <span>Product published successfully!</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={`/product/${publishedSlug}`}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white"
            >
              View Product
            </a>
            <button
              type="button"
              onClick={() => {
                setPublishedSlug(null);
                setForm(emptyProductForm(form.category, form.main_category));
                setDirty(false);
                if (richRef.current) richRef.current.innerHTML = "";
              }}
              className="rounded-lg border border-emerald-700 bg-white px-3 py-1.5 text-xs font-medium text-emerald-800"
            >
              Add Another Product
            </button>
          </div>
        </div>
      )}

      {/* Main 65% / 35% Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT 65% (8/12 on xl, 7/12 on lg) */}
        <div className="space-y-6 lg:col-span-7 xl:col-span-8">
          {/* 1. Product Images */}
          <details open className="rounded-xl border border-[#eadfd6] bg-white p-5 shadow-xs">
            <summary className="flex cursor-pointer list-none items-center justify-between font-serif text-lg font-semibold text-[#650f21]">
              <span>1. Product Photos &amp; Media *</span>
              <ChevronDown size={18} />
            </summary>
            <div className="mt-4">
              <ImageManager
                images={form.images}
                onChange={(imgs) => update("images", imgs)}
                videoUrl={form.video_url}
                onVideoChange={(v) => update("video_url", v)}
                notify={notify}
              />
            </div>
          </details>

          {/* 2. Basic Information */}
          <details open className="rounded-xl border border-[#eadfd6] bg-white p-5 shadow-xs">
            <summary className="flex cursor-pointer list-none items-center justify-between font-serif text-lg font-semibold text-[#650f21]">
              <span>2. Basic Product Information</span>
              <ChevronDown size={18} />
            </summary>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="text-xs font-medium text-[#421521]">
                Product Name <span className="text-red-600">*</span>
                <input
                  className="mt-1 w-full"
                  value={form.name}
                  placeholder="e.g. Kanchipuram Royal Maroon Silk Saree"
                  onChange={(e) => {
                    const val = e.target.value;
                    update("name", val);
                    if (!manualSlug) update("slug", slugify(val));
                  }}
                />
              </label>

              <label className="text-xs font-medium text-[#421521]">
                Product Name in Tamil (தமிழ்)
                <input
                  className="mt-1 w-full"
                  value={form.name_ta}
                  placeholder="e.g. காஞ்சிபுரம் பட்டு சேலை"
                  onChange={(e) => update("name_ta", e.target.value)}
                />
              </label>

              <label className="text-xs font-medium text-[#421521] sm:col-span-2">
                Short Description
                <input
                  className="mt-1 w-full"
                  value={form.short_description}
                  placeholder="One-line highlight shown in previews and summaries"
                  onChange={(e) => update("short_description", e.target.value)}
                />
              </label>

              <div className="sm:col-span-2">
                <span className="text-xs font-medium text-[#421521]">
                  Detailed Description (Rich Text)
                </span>
                <div className="mt-1 rounded-lg border border-[#eadfd6] bg-white">
                  <div className="flex flex-wrap gap-1 border-b border-[#eadfd6] bg-[#fffaf2] px-2 py-1.5">
                    <button
                      type="button"
                      className="rounded p-1 hover:bg-[#eadfd6]/50"
                      onClick={() => document.execCommand("bold")}
                    >
                      <Bold size={14} />
                    </button>
                    <button
                      type="button"
                      className="rounded p-1 hover:bg-[#eadfd6]/50"
                      onClick={() => document.execCommand("italic")}
                    >
                      <Italic size={14} />
                    </button>
                    <button
                      type="button"
                      className="rounded p-1 hover:bg-[#eadfd6]/50"
                      onClick={() => document.execCommand("insertUnorderedList")}
                    >
                      <List size={14} />
                    </button>
                  </div>
                  <div
                    ref={richRef}
                    contentEditable
                    suppressContentEditableWarning
                    onInput={(e) =>
                      update("description", sanitizeRichText(e.currentTarget.innerHTML))
                    }
                    className="min-h-28 p-3 text-sm outline-none"
                  />
                </div>
              </div>

              <label className="text-xs font-medium text-[#421521]">
                Fabric
                <select
                  className="mt-1 w-full"
                  value={form.fabric}
                  onChange={(e) => update("fabric", e.target.value)}
                >
                  {FABRICS.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              </label>

              <label className="text-xs font-medium text-[#421521]">
                Pattern
                <select
                  className="mt-1 w-full"
                  value={form.pattern}
                  onChange={(e) => update("pattern", e.target.value)}
                >
                  <option value="">Select pattern</option>
                  {PATTERNS.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </label>

              <div className="sm:col-span-2">
                <span className="text-xs font-medium text-[#421521]">
                  Primary Colour
                </span>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  {COLOUR_SWATCHES.map((c) => (
                    <button
                      type="button"
                      key={c.name}
                      onClick={() => update("colour", c.name)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${
                        form.colour === c.name
                          ? "border-[#800020] bg-[#fff8e7] font-semibold text-[#800020]"
                          : "border-[#eadfd6] bg-white text-[#421521]"
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-black/15"
                        style={{ backgroundColor: c.hex }}
                      />
                      {c.name}
                    </button>
                  ))}
                  <input
                    value={form.colour}
                    onChange={(e) => update("colour", e.target.value)}
                    placeholder="Or custom colour"
                    className="w-36 rounded-full border border-[#eadfd6] px-3 py-1 text-xs"
                  />
                </div>
              </div>

              <label className="text-xs font-medium text-[#421521]">
                Occasion
                <select
                  className="mt-1 w-full"
                  value={form.occasion}
                  onChange={(e) => update("occasion", e.target.value)}
                >
                  <option value="">Select occasion</option>
                  {OCCASIONS.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              </label>

              <label className="text-xs font-medium text-[#421521]">
                Wash Care Instructions
                <select
                  className="mt-1 w-full"
                  value={form.care}
                  onChange={(e) => update("care", e.target.value)}
                >
                  <option>Dry clean only</option>
                  <option>Gentle hand wash</option>
                  <option>Cold machine wash</option>
                </select>
              </label>

              <label className="text-xs font-medium text-[#421521]">
                Brand
                <input
                  className="mt-1 w-full"
                  value={form.brand}
                  onChange={(e) => update("brand", e.target.value)}
                />
              </label>

              <label className="text-xs font-medium text-[#421521]">
                Country of Origin
                <input
                  className="mt-1 w-full"
                  value={form.origin_country}
                  onChange={(e) => update("origin_country", e.target.value)}
                />
              </label>

              <label className="text-xs font-medium text-[#421521]">
                Product Weight
                <input
                  className="mt-1 w-full"
                  value={form.weight}
                  placeholder="e.g. 650 g"
                  onChange={(e) => update("weight", e.target.value)}
                />
              </label>

              <label className="text-xs font-medium text-[#421521]">
                Product Code
                <input
                  className="mt-1 w-full"
                  value={form.product_code}
                  placeholder="e.g. SSS-KANCHI-042"
                  onChange={(e) => update("product_code", e.target.value)}
                />
              </label>

              <label className="text-xs font-medium text-[#421521]">
                Product URL Slug <span className="text-red-600">*</span>
                <input
                  className="mt-1 w-full"
                  value={form.slug}
                  onChange={(e) => {
                    setManualSlug(true);
                    update("slug", slugify(e.target.value));
                  }}
                />
              </label>

              <label className="text-xs font-medium text-[#421521]">
                Primary SKU <span className="text-red-600">*</span>
                <div className="mt-1 flex gap-1.5">
                  <input
                    className="w-full"
                    value={form.sku}
                    onChange={(e) => update("sku", e.target.value)}
                  />
                  <button
                    type="button"
                    className="outline shrink-0 text-xs"
                    onClick={() =>
                      update("sku", generateSku(form.name, form.colour, "STD"))
                    }
                  >
                    Auto
                  </button>
                </div>
              </label>
            </div>
          </details>

          {/* 3. Dynamic Category-Based Details */}
          <details open className="rounded-xl border border-[#eadfd6] bg-white p-5 shadow-xs">
            <summary className="flex cursor-pointer list-none items-center justify-between font-serif text-lg font-semibold text-[#650f21]">
              <span>3. {form.main_category} Specifications</span>
              <ChevronDown size={18} />
            </summary>

            {isSaree && (
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="text-xs font-medium text-[#421521]">
                  Saree Length
                  <input
                    className="mt-1 w-full"
                    value={String(form.attributes.saree_length || form.length || "5.5 m")}
                    onChange={(e) => {
                      update("length", e.target.value);
                      updateAttr("saree_length", e.target.value);
                    }}
                  />
                </label>
                <label className="text-xs font-medium text-[#421521]">
                  Saree Width
                  <input
                    className="mt-1 w-full"
                    value={String(form.attributes.saree_width || "1.15 m")}
                    onChange={(e) => updateAttr("saree_width", e.target.value)}
                  />
                </label>
                <label className="text-xs font-medium text-[#421521]">
                  Blouse Piece Included
                  <select
                    className="mt-1 w-full"
                    value={String(form.attributes.blouse_included ?? "Yes")}
                    onChange={(e) => updateAttr("blouse_included", e.target.value)}
                  >
                    <option>Yes</option>
                    <option>No</option>
                  </select>
                </label>
                <label className="text-xs font-medium text-[#421521]">
                  Blouse Length
                  <input
                    className="mt-1 w-full"
                    value={String(form.attributes.blouse_length || "0.8 m")}
                    onChange={(e) => updateAttr("blouse_length", e.target.value)}
                  />
                </label>
                <label className="text-xs font-medium text-[#421521]">
                  Blouse Colour
                  <input
                    className="mt-1 w-full"
                    value={String(form.attributes.blouse_colour || "")}
                    onChange={(e) => updateAttr("blouse_colour", e.target.value)}
                  />
                </label>
                <label className="text-xs font-medium text-[#421521]">
                  Border Type
                  <input
                    className="mt-1 w-full"
                    placeholder="e.g. Korvai Temple Border"
                    value={String(form.attributes.border_type || "")}
                    onChange={(e) => updateAttr("border_type", e.target.value)}
                  />
                </label>
                <label className="text-xs font-medium text-[#421521]">
                  Border Colour
                  <input
                    className="mt-1 w-full"
                    value={String(form.attributes.border_colour || "")}
                    onChange={(e) => updateAttr("border_colour", e.target.value)}
                  />
                </label>
                <label className="text-xs font-medium text-[#421521]">
                  Pallu Design
                  <input
                    className="mt-1 w-full"
                    placeholder="e.g. Rich Zari Grand Pallu"
                    value={String(form.attributes.pallu_design || "")}
                    onChange={(e) => updateAttr("pallu_design", e.target.value)}
                  />
                </label>
                <label className="text-xs font-medium text-[#421521]">
                  Zari Type
                  <select
                    className="mt-1 w-full"
                    value={String(form.attributes.zari_type || "Tested Zari")}
                    onChange={(e) => updateAttr("zari_type", e.target.value)}
                  >
                    <option>Pure Zari</option>
                    <option>Tested Zari</option>
                    <option>Copper Zari</option>
                    <option>Silver Zari</option>
                    <option>None</option>
                  </select>
                </label>
                <label className="text-xs font-medium text-[#421521]">
                  Weaving Type
                  <select
                    className="mt-1 w-full"
                    value={String(form.attributes.weaving_type || "Handloom")}
                    onChange={(e) => updateAttr("weaving_type", e.target.value)}
                  >
                    <option>Handloom</option>
                    <option>Powerloom</option>
                  </select>
                </label>
                <label className="text-xs font-medium text-[#421521]">
                  Silk Type
                  <input
                    className="mt-1 w-full"
                    placeholder="e.g. Mulberry Silk"
                    value={String(form.attributes.silk_type || "")}
                    onChange={(e) => updateAttr("silk_type", e.target.value)}
                  />
                </label>
                <label className="text-xs font-medium text-[#421521]">
                  Saree Material
                  <input
                    className="mt-1 w-full"
                    value={String(form.attributes.saree_material || form.fabric)}
                    onChange={(e) => updateAttr("saree_material", e.target.value)}
                  />
                </label>
              </div>
            )}

            {isChudidar && (
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="text-xs font-medium text-[#421521]">
                  Stitching Type
                  <select
                    className="mt-1 w-full"
                    value={String(form.attributes.stitching || "Ready-made")}
                    onChange={(e) => updateAttr("stitching", e.target.value)}
                  >
                    <option>Stitched</option>
                    <option>Semi-Stitched</option>
                    <option>Unstitched</option>
                  </select>
                </label>
                <label className="text-xs font-medium text-[#421521]">
                  Top Material
                  <input
                    className="mt-1 w-full"
                    value={String(form.attributes.top_material || form.fabric)}
                    onChange={(e) => updateAttr("top_material", e.target.value)}
                  />
                </label>
                <label className="text-xs font-medium text-[#421521]">
                  Bottom Material
                  <input
                    className="mt-1 w-full"
                    value={String(form.attributes.bottom_material || "")}
                    onChange={(e) => updateAttr("bottom_material", e.target.value)}
                  />
                </label>
                <label className="text-xs font-medium text-[#421521]">
                  Dupatta Included
                  <select
                    className="mt-1 w-full"
                    value={String(form.attributes.dupatta_included ?? "Yes")}
                    onChange={(e) => updateAttr("dupatta_included", e.target.value)}
                  >
                    <option>Yes</option>
                    <option>No</option>
                  </select>
                </label>
                <label className="text-xs font-medium text-[#421521]">
                  Dupatta Material
                  <input
                    className="mt-1 w-full"
                    value={String(form.attributes.dupatta_material || "")}
                    onChange={(e) => updateAttr("dupatta_material", e.target.value)}
                  />
                </label>
                <label className="text-xs font-medium text-[#421521]">
                  Sleeve Type
                  <select
                    className="mt-1 w-full"
                    value={String(form.attributes.sleeve_type || "3/4 Sleeve")}
                    onChange={(e) => updateAttr("sleeve_type", e.target.value)}
                  >
                    <option>Full Sleeve</option>
                    <option>3/4 Sleeve</option>
                    <option>Half Sleeve</option>
                    <option>Sleeveless</option>
                  </select>
                </label>
                <label className="text-xs font-medium text-[#421521]">
                  Neck Type
                  <input
                    className="mt-1 w-full"
                    placeholder="e.g. Round Neck, Boat Neck"
                    value={String(form.attributes.neck_type || "")}
                    onChange={(e) => updateAttr("neck_type", e.target.value)}
                  />
                </label>
                <label className="text-xs font-medium text-[#421521]">
                  Fit Type
                  <select
                    className="mt-1 w-full"
                    value={String(form.attributes.fit_type || "Regular")}
                    onChange={(e) => updateAttr("fit_type", e.target.value)}
                  >
                    <option>Regular</option>
                    <option>Slim</option>
                    <option>Anarkali / Flared</option>
                    <option>Straight</option>
                  </select>
                </label>
                <div className="sm:col-span-2">
                  <span className="text-xs font-medium text-[#421521]">
                    Available Sizes
                  </span>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {CHUDIDAR_SIZES.map((sz) => {
                      const arr = Array.isArray(form.attributes.available_sizes)
                        ? form.attributes.available_sizes
                        : [];
                      const on = arr.includes(sz);
                      return (
                        <button
                          type="button"
                          key={sz}
                          onClick={() =>
                            updateAttr(
                              "available_sizes",
                              on ? arr.filter((x) => x !== sz) : [...arr, sz],
                            )
                          }
                          className={`rounded-md border px-2.5 py-1 text-xs ${
                            on
                              ? "border-[#800020] bg-[#800020] text-white"
                              : "border-[#eadfd6] bg-white text-[#421521]"
                          }`}
                        >
                          {sz}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <label className="text-xs font-medium text-[#421521] sm:col-span-2">
                  Size Chart Notes
                  <input
                    className="mt-1 w-full"
                    placeholder="e.g. M: Chest 38 in, L: Chest 40 in"
                    value={String(form.attributes.size_chart || "")}
                    onChange={(e) => updateAttr("size_chart", e.target.value)}
                  />
                </label>
              </div>
            )}

            {isKids && (
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="text-xs font-medium text-[#421521]">
                  Gender
                  <select
                    className="mt-1 w-full"
                    value={String(form.attributes.kids_gender || "Girls")}
                    onChange={(e) => updateAttr("kids_gender", e.target.value)}
                  >
                    <option>Girls</option>
                    <option>Boys</option>
                    <option>Unisex</option>
                  </select>
                </label>
                <label className="text-xs font-medium text-[#421521]">
                  Age Group
                  <select
                    className="mt-1 w-full"
                    value={String(form.attributes.age_group || "3–4 Years")}
                    onChange={(e) => updateAttr("age_group", e.target.value)}
                  >
                    {KIDS_AGE_GROUPS.map((age) => (
                      <option key={age}>{age}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-medium text-[#421521]">
                  Clothing Type
                  <input
                    className="mt-1 w-full"
                    placeholder="e.g. Pattu Pavadai / Kurta Set"
                    value={String(form.attributes.clothing_type || "")}
                    onChange={(e) => updateAttr("clothing_type", e.target.value)}
                  />
                </label>
                <label className="text-xs font-medium text-[#421521]">
                  Sleeve Type
                  <select
                    className="mt-1 w-full"
                    value={String(form.attributes.sleeve_type || "Half Sleeve")}
                    onChange={(e) => updateAttr("sleeve_type", e.target.value)}
                  >
                    <option>Half Sleeve</option>
                    <option>Full Sleeve</option>
                    <option>Sleeveless</option>
                  </select>
                </label>
                <label className="text-xs font-medium text-[#421521] sm:col-span-2">
                  Size Chart Notes
                  <input
                    className="mt-1 w-full"
                    placeholder="Age-wise chest and length measurements"
                    value={String(form.attributes.size_chart || "")}
                    onChange={(e) => updateAttr("size_chart", e.target.value)}
                  />
                </label>
              </div>
            )}

            {!isSaree && !isChudidar && !isKids && (
              <p className="mt-3 text-xs text-[#766967]">
                Custom category selected ({form.main_category}). Use variants and basic fields below.
              </p>
            )}
          </details>

          {/* 4. Pricing & Profit */}
          <details open className="rounded-xl border border-[#eadfd6] bg-white p-5 shadow-xs">
            <summary className="flex cursor-pointer list-none items-center justify-between font-serif text-lg font-semibold text-[#650f21]">
              <span>4. Pricing, Discount &amp; Profit (Private Cost)</span>
              <ChevronDown size={18} />
            </summary>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-4">
              <label className="text-xs font-medium text-[#421521]">
                Cost Price (Private ₹)
                <input
                  type="number"
                  min={0}
                  className="mt-1 w-full"
                  value={form.cost_price || ""}
                  onChange={(e) => update("cost_price", Math.max(0, Number(e.target.value)))}
                />
              </label>
              <label className="text-xs font-medium text-[#421521]">
                Original Price / MRP (₹) <span className="text-red-600">*</span>
                <input
                  type="number"
                  min={0}
                  className="mt-1 w-full"
                  value={form.mrp || ""}
                  onChange={(e) => update("mrp", Math.max(0, Number(e.target.value)))}
                />
              </label>
              <label className="text-xs font-medium text-[#421521]">
                Selling Price (₹) <span className="text-red-600">*</span>
                <input
                  type="number"
                  min={0}
                  className="mt-1 w-full"
                  value={form.price || ""}
                  onChange={(e) => update("price", Math.max(0, Number(e.target.value)))}
                />
              </label>
              <label className="text-xs font-medium text-[#421521]">
                Discount (%)
                <input
                  type="number"
                  min={0}
                  max={99}
                  className="mt-1 w-full"
                  value={pricing.discountPct || ""}
                  onChange={(e) => {
                    const pct = Number(e.target.value);
                    if (form.mrp > 0) {
                      update("price", sellingFromDiscount(form.mrp, pct));
                    }
                  }}
                />
              </label>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-[#eadfd6] bg-[#fffaf2] p-3 text-xs sm:grid-cols-3">
              <div>
                <span className="text-[#766967]">Customer Discount</span>
                <p className="mt-0.5 text-base font-semibold text-[#800020]">
                  {pricing.discountPct}% off
                </p>
              </div>
              <div>
                <span className="text-[#766967]">Estimated Gross Profit (Private)</span>
                <p
                  className={`mt-0.5 text-base font-semibold ${
                    pricing.grossProfit >= 0 ? "text-emerald-700" : "text-red-700"
                  }`}
                >
                  {money(pricing.grossProfit)}
                </p>
              </div>
              <div>
                <span className="text-[#766967]">Gross Profit Margin (Private)</span>
                <p className="mt-0.5 text-base font-semibold text-[#421521]">
                  {pricing.marginPct}%
                </p>
              </div>
            </div>
          </details>

          {/* 5. Inventory & Variants */}
          <details open className="rounded-xl border border-[#eadfd6] bg-white p-5 shadow-xs">
            <summary className="flex cursor-pointer list-none items-center justify-between font-serif text-lg font-semibold text-[#650f21]">
              <span>5. Inventory &amp; Variants</span>
              <ChevronDown size={18} />
            </summary>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <label className="text-xs font-medium text-[#421521]">
                Available Quantity
                <input
                  type="number"
                  min={0}
                  className="mt-1 w-full"
                  value={form.stock}
                  onChange={(e) => update("stock", Math.max(0, Number(e.target.value)))}
                />
              </label>
              <label className="text-xs font-medium text-[#421521]">
                Low Stock Threshold
                <input
                  type="number"
                  min={0}
                  className="mt-1 w-full"
                  value={form.low_stock_threshold}
                  onChange={(e) =>
                    update("low_stock_threshold", Math.max(0, Number(e.target.value)))
                  }
                />
              </label>
              <label className="text-xs font-medium text-[#421521]">
                Barcode (Optional)
                <input
                  className="mt-1 w-full"
                  value={form.barcode}
                  onChange={(e) => update("barcode", e.target.value)}
                />
              </label>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs">
              <span className={`rounded-full px-2.5 py-0.5 font-medium ${stockStatusLabel.cls}`}>
                {stockStatusLabel.text}
              </span>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={form.track_inventory}
                  onChange={(e) => update("track_inventory", e.target.checked)}
                />
                Track inventory
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={form.allow_backorders}
                  onChange={(e) => update("allow_backorders", e.target.checked)}
                />
                Allow backorders
              </label>
            </div>

            {form.stock < form.low_stock_threshold && (
              <div className="mt-3 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <AlertTriangle size={14} />
                Stock is below your low-stock threshold ({form.low_stock_threshold}).
              </div>
            )}

            <hr className="my-5 border-[#eadfd6]" />

            <label className="flex items-center gap-2 text-sm font-semibold text-[#421521]">
              <input
                type="checkbox"
                checked={form.has_variants}
                onChange={(e) => update("has_variants", e.target.checked)}
              />
              Does this product have multiple variants? (Colours, Sizes, Materials)
            </label>

            {form.has_variants && (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-1 gap-3 rounded-lg border border-[#eadfd6] bg-[#fffaf2] p-4 sm:grid-cols-3">
                  <div>
                    <p className="mb-1 text-xs font-medium text-[#421521]">Colours</p>
                    <div className="flex flex-wrap gap-1">
                      {COLOUR_SWATCHES.slice(0, 8).map((c) => {
                        const on = varColours.includes(c.name);
                        return (
                          <button
                            type="button"
                            key={c.name}
                            onClick={() =>
                              setVarColours(
                                on
                                  ? varColours.filter((x) => x !== c.name)
                                  : [...varColours, c.name],
                              )
                            }
                            className={`rounded px-2 py-0.5 text-[11px] ${
                              on ? "bg-[#800020] text-white" : "border border-[#eadfd6] bg-white"
                            }`}
                          >
                            {c.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <p className="mb-1 text-xs font-medium text-[#421521]">Sizes</p>
                    <div className="flex flex-wrap gap-1">
                      {["Free size", ...CHUDIDAR_SIZES.slice(0, 6)].map((s) => {
                        const on = varSizes.includes(s);
                        return (
                          <button
                            type="button"
                            key={s}
                            onClick={() =>
                              setVarSizes(
                                on ? varSizes.filter((x) => x !== s) : [...varSizes, s],
                              )
                            }
                            className={`rounded px-2 py-0.5 text-[11px] ${
                              on ? "bg-[#800020] text-white" : "border border-[#eadfd6] bg-white"
                            }`}
                          >
                            {s}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <p className="mb-1 text-xs font-medium text-[#421521]">
                      Material / Custom
                    </p>
                    <input
                      className="mb-2 w-full rounded border border-[#eadfd6] bg-white px-2 py-1 text-xs"
                      value={varMaterials.join(", ")}
                      onChange={(e) =>
                        setVarMaterials(
                          e.target.value
                            .split(",")
                            .map((x) => x.trim())
                            .filter(Boolean),
                        )
                      }
                      placeholder="Silk, Cotton"
                    />
                    <input
                      className="w-full rounded border border-[#eadfd6] bg-white px-2 py-1 text-xs"
                      value={customAttrInput}
                      onChange={(e) => setCustomAttrInput(e.target.value)}
                      placeholder="Optional custom attribute"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2 sm:col-span-3">
                    <button
                      type="button"
                      className="solid text-xs"
                      onClick={generateVariantCombinations}
                    >
                      Generate Combinations
                    </button>
                    <button
                      type="button"
                      className="outline inline-flex items-center gap-1 text-xs"
                      onClick={() =>
                        update("variants", [
                          ...form.variants,
                          {
                            sku: generateSku(form.name, form.colour, "VAR"),
                            size: "Free size",
                            colour: form.colour || "Maroon",
                            material: form.fabric || "Silk",
                            attributes: {},
                            price: form.price || 1499,
                            mrp: form.mrp || 1999,
                            stock: form.stock || 5,
                            image_url: form.images[0]?.url || "",
                            active: true,
                          },
                        ])
                      }
                    >
                      <Plus size={13} /> Add Variant
                    </button>
                  </div>
                </div>

                {form.variants.length > 0 && (
                  <>
                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#eadfd6] bg-white p-2.5 text-xs">
                      <input
                        type="number"
                        placeholder="Bulk ₹ price"
                        value={bulkPrice}
                        onChange={(e) => setBulkPrice(e.target.value)}
                        className="w-28"
                      />
                      <button
                        type="button"
                        className="outline text-xs"
                        onClick={() => {
                          const p = Number(bulkPrice);
                          if (p > 0)
                            update(
                              "variants",
                              form.variants.map((v) => ({
                                ...v,
                                price: p,
                                mrp: Math.max(v.mrp, p),
                              })),
                            );
                        }}
                      >
                        Apply Price to All
                      </button>
                      <input
                        type="number"
                        placeholder="Bulk stock"
                        value={bulkStock}
                        onChange={(e) => setBulkStock(e.target.value)}
                        className="w-24"
                      />
                      <button
                        type="button"
                        className="outline text-xs"
                        onClick={() => {
                          const st = Math.max(0, Number(bulkStock));
                          update(
                            "variants",
                            form.variants.map((v) => ({ ...v, stock: st })),
                          );
                        }}
                      >
                        Bulk Edit Stock
                      </button>
                      {form.images[0] && selectedVars.size > 0 && (
                        <button
                          type="button"
                          className="outline text-xs"
                          onClick={() =>
                            update(
                              "variants",
                              form.variants.map((v) =>
                                selectedVars.has(v.sku)
                                  ? { ...v, image_url: form.images[0].url }
                                  : v,
                              ),
                            )
                          }
                        >
                          Apply Primary Image to Selected
                        </button>
                      )}
                    </div>

                    <div className="overflow-x-auto rounded-lg border border-[#eadfd6]">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#fffaf2] text-[#766967]">
                          <tr>
                            <th className="p-2"></th>
                            <th className="p-2">Colour / Size</th>
                            <th className="p-2">SKU</th>
                            <th className="p-2">Price ₹</th>
                            <th className="p-2">MRP ₹</th>
                            <th className="p-2">Stock</th>
                            <th className="p-2">Active</th>
                            <th className="p-2">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#eadfd6]">
                          {form.variants.map((v, idx) => (
                            <tr key={`${v.sku}-${idx}`}>
                              <td className="p-2">
                                <input
                                  type="checkbox"
                                  checked={selectedVars.has(v.sku)}
                                  onChange={(e) => {
                                    const next = new Set(selectedVars);
                                    if (e.target.checked) next.add(v.sku);
                                    else next.delete(v.sku);
                                    setSelectedVars(next);
                                  }}
                                />
                              </td>
                              <td className="p-2">
                                <div className="flex gap-1">
                                  <input
                                    className="w-20"
                                    value={v.colour}
                                    onChange={(e) =>
                                      update(
                                        "variants",
                                        form.variants.map((x, i) =>
                                          i === idx ? { ...x, colour: e.target.value } : x,
                                        ),
                                      )
                                    }
                                  />
                                  <input
                                    className="w-20"
                                    value={v.size}
                                    onChange={(e) =>
                                      update(
                                        "variants",
                                        form.variants.map((x, i) =>
                                          i === idx ? { ...x, size: e.target.value } : x,
                                        ),
                                      )
                                    }
                                  />
                                </div>
                              </td>
                              <td className="p-2">
                                <input
                                  className="w-28"
                                  value={v.sku}
                                  onChange={(e) =>
                                    update(
                                      "variants",
                                      form.variants.map((x, i) =>
                                        i === idx ? { ...x, sku: e.target.value } : x,
                                      ),
                                    )
                                  }
                                />
                              </td>
                              <td className="p-2">
                                <input
                                  type="number"
                                  className="w-20"
                                  value={v.price}
                                  onChange={(e) =>
                                    update(
                                      "variants",
                                      form.variants.map((x, i) =>
                                        i === idx
                                          ? { ...x, price: Number(e.target.value) }
                                          : x,
                                      ),
                                    )
                                  }
                                />
                              </td>
                              <td className="p-2">
                                <input
                                  type="number"
                                  className="w-20"
                                  value={v.mrp}
                                  onChange={(e) =>
                                    update(
                                      "variants",
                                      form.variants.map((x, i) =>
                                        i === idx
                                          ? { ...x, mrp: Number(e.target.value) }
                                          : x,
                                      ),
                                    )
                                  }
                                />
                              </td>
                              <td className="p-2">
                                <input
                                  type="number"
                                  className="w-16"
                                  value={v.stock}
                                  onChange={(e) =>
                                    update(
                                      "variants",
                                      form.variants.map((x, i) =>
                                        i === idx
                                          ? { ...x, stock: Math.max(0, Number(e.target.value)) }
                                          : x,
                                      ),
                                    )
                                  }
                                />
                              </td>
                              <td className="p-2">
                                <input
                                  type="checkbox"
                                  checked={v.active}
                                  onChange={(e) =>
                                    update(
                                      "variants",
                                      form.variants.map((x, i) =>
                                        i === idx ? { ...x, active: e.target.checked } : x,
                                      ),
                                    )
                                  }
                                />
                              </td>
                              <td className="p-2">
                                <div className="flex gap-1">
                                  <button
                                    type="button"
                                    title="Duplicate"
                                    onClick={() =>
                                      update("variants", [
                                        ...form.variants,
                                        {
                                          ...v,
                                          sku: generateSku(form.name, v.colour, v.size),
                                        },
                                      ])
                                    }
                                    className="rounded border border-[#eadfd6] p-1"
                                  >
                                    <Copy size={12} />
                                  </button>
                                  <button
                                    type="button"
                                    title="Remove"
                                    onClick={() =>
                                      update(
                                        "variants",
                                        form.variants.filter((_, i) => i !== idx),
                                      )
                                    }
                                    className="rounded border border-red-200 p-1 text-red-700"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            )}
          </details>
        </div>

        {/* RIGHT 35% (4/12 on xl, 5/12 on lg) */}
        <div className="space-y-6 lg:col-span-5 xl:col-span-4">
          {/* Category Selection */}
          <div className="rounded-xl border border-[#eadfd6] bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-base font-semibold text-[#650f21]">
                Category
              </h3>
              <button
                type="button"
                onClick={() => setShowNewCat(!showNewCat)}
                className="text-xs font-medium text-[#800020] underline"
              >
                + Create Category
              </button>
            </div>

            {showNewCat && (
              <div className="space-y-2 rounded-lg border border-[#eadfd6] bg-[#fffaf2] p-3 text-xs">
                <input
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="New category name"
                  className="w-full"
                />
                <select
                  value={newCatParent}
                  onChange={(e) => setNewCatParent(e.target.value)}
                  className="w-full"
                >
                  <option value="">Top-level main category</option>
                  {mainCategories.map((m) => (
                    <option key={m} value={m}>
                      Subcategory of {m}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={createCategoryInline}
                  className="solid w-full text-xs"
                >
                  Save Category
                </button>
              </div>
            )}

            <label className="block text-xs font-medium text-[#421521]">
              Main Category
              <select
                className="mt-1 w-full"
                value={form.main_category}
                onChange={(e) => {
                  const main = e.target.value;
                  const firstSub =
                    categories.find((c) => c.parent === main)?.name || main;
                  update("main_category", main);
                  update("category", firstSub);
                }}
              >
                {mainCategories.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-medium text-[#421521]">
              Subcategory
              <input
                value={catQuery}
                onChange={(e) => setCatQuery(e.target.value)}
                placeholder="Search subcategories…"
                className="mt-1 mb-1.5 w-full text-xs"
              />
              <select
                className="w-full"
                value={form.category}
                onChange={(e) => update("category", e.target.value)}
              >
                {subCategories.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          </div>

          {/* Collections & Homepage Visibility */}
          <div className="rounded-xl border border-[#eadfd6] bg-white p-5 shadow-xs space-y-3">
            <h3 className="font-serif text-base font-semibold text-[#650f21]">
              Homepage &amp; Collections
            </h3>
            <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2 lg:grid-cols-1">
              {allCollectionOptions.map((col) => {
                const checked = form.featured_sections.includes(col);
                return (
                  <label key={col} className="inline-flex items-center gap-2 text-[#421521]">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...form.featured_sections, col]
                          : form.featured_sections.filter((x) => x !== col);
                        update("featured_sections", next);
                        update("tags", next);
                      }}
                    />
                    {col}
                  </label>
                );
              })}
            </div>
          </div>

          {/* Sticky Live Customer Preview */}
          <div className="sticky top-20 rounded-xl border border-[#eadfd6] bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-base font-semibold text-[#650f21]">
                Live Customer Preview
              </h3>
              <div className="flex gap-1 rounded-lg border border-[#eadfd6] bg-[#fffaf2] p-0.5">
                <button
                  type="button"
                  onClick={() => setPreviewMode("desktop")}
                  className={`rounded p-1 ${
                    previewMode === "desktop" ? "bg-[#800020] text-white" : ""
                  }`}
                >
                  <Monitor size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode("mobile")}
                  className={`rounded p-1 ${
                    previewMode === "mobile" ? "bg-[#800020] text-white" : ""
                  }`}
                >
                  <Smartphone size={14} />
                </button>
              </div>
            </div>

            <div
              className={`mx-auto rounded-lg border border-[#eadfd6] bg-[#fffdfa] p-3 transition-all ${
                previewMode === "mobile" ? "max-w-[260px]" : "w-full"
              }`}
            >
              <div className="relative aspect-[4/5] overflow-hidden rounded-md bg-[#fffaf2]">
                <img
                  src={primaryImage}
                  alt={form.name || "Preview"}
                  className="h-full w-full object-cover"
                />
                <span className="absolute top-2 left-2 bg-[#fffaf2] px-2 py-0.5 text-[11px] font-medium text-[#800020]">
                  {form.featured_sections[0] || form.category}
                </span>
                <span className="absolute top-2 right-2 rounded-full bg-[#fffaf2] p-1.5 text-[#800020]">
                  <Heart size={15} />
                </span>
              </div>

              <div className="mt-3 space-y-1">
                <p className="font-serif text-base font-semibold text-[#222]">
                  {form.name || "Product Name Preview"}
                </p>
                {form.name_ta && (
                  <p className="text-xs text-[#766967]">{form.name_ta}</p>
                )}
                <div className="flex flex-wrap items-baseline gap-2">
                  <strong className="text-base text-[#222]">
                    {money(form.price || 0)}
                  </strong>
                  {form.mrp > form.price && (
                    <>
                      <del className="text-xs text-[#766967]">{money(form.mrp)}</del>
                      <em className="text-xs font-semibold not-italic text-[#800020]">
                        {pricing.discountPct}% off
                      </em>
                    </>
                  )}
                </div>
                <p className="text-xs text-[#766967]">{stockStatusLabel.text}</p>
                {form.short_description && (
                  <p className="text-xs text-[#421521]">{form.short_description}</p>
                )}
                <div className="pt-2">
                  <span className="solid inline-block w-full text-center text-xs opacity-90">
                    Add to bag (Preview)
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Sticky Bottom Action Bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-2 border-t border-[#eadfd6] bg-white px-4 py-3 shadow-lg lg:hidden">
        <button
          type="button"
          disabled={saving}
          onClick={() => saveProduct("draft")}
          className="outline flex-1 text-xs"
        >
          Save Draft
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => saveProduct("published")}
          className="solid flex-1 text-xs"
        >
          {saving ? "Saving…" : form.id ? "Update" : "Publish"}
        </button>
      </div>
    </div>
  );
}
