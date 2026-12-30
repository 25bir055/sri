"use client";

import { useMemo, useRef, useState } from "react";
import {
  Archive,
  Copy,
  Download,
  Edit3,
  Eye,
  LayoutGrid,
  List,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { money } from "../data";
import { client } from "../db";
import type { AdminProductRow, ProductStatus } from "./types";
import { exportProductsCsv, generateSku, parseCsvRows, slugify } from "./utils";

const PAGE_SIZE = 10;

function getProductMetrics(p: AdminProductRow) {
  const first = p.product_variants?.[0];
  const mrp = first?.mrp ?? 0;
  const price = first?.price ?? 0;
  const discount = mrp > 0 && price <= mrp ? Math.round(((mrp - price) / mrp) * 100) : 0;
  const stock = (p.product_variants || []).reduce(
    (sum, v) =>
      sum +
      (Array.isArray(v.inventory)
        ? (v.inventory[0]?.stock ?? 0)
        : (v.inventory?.stock ?? 0)),
    0,
  );
  const status: ProductStatus =
    p.status || (p.active === false ? "archived" : "published");
  const thumb =
    p.product_images?.slice().sort((a, b) => (b.is_primary ? 1 : 0) - (a.is_primary ? 1 : 0))[0]
      ?.url || "/0.webp";
  const threshold = p.low_stock_threshold ?? 5;
  return { sku: first?.sku || "—", mrp, price, discount, stock, status, thumb, threshold };
}

export default function ProductsList({
  products,
  categories,
  onAdd,
  onEdit,
  onRefresh,
  notify,
}: {
  products: AdminProductRow[];
  categories: { name: string; parent: string | null }[];
  onAdd: () => void;
  onEdit: (p: AdminProductRow) => void;
  onRefresh: () => void;
  notify: (kind: "success" | "error" | "info", text: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [catFilter, setCatFilter] = useState("");
  const [stockFilter, setStockFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sortBy, setSortBy] = useState("newest");
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [csvPreview, setCsvPreview] = useState<Record<string, string>[] | null>(null);
  const [importing, setImporting] = useState(false);

  const csvInput = useRef<HTMLInputElement>(null);

  const summary = useMemo(() => {
    let published = 0;
    let draft = 0;
    let low = 0;
    let out = 0;
    for (const p of products) {
      const m = getProductMetrics(p);
      if (m.status === "published") published++;
      if (m.status === "draft") draft++;
      if (m.stock <= 0) out++;
      else if (m.stock < m.threshold) low++;
    }
    return { total: products.length, published, draft, low, out };
  }, [products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products
      .filter((p) => {
        const m = getProductMetrics(p);
        if (q) {
          const hitName = p.name.toLowerCase().includes(q);
          const hitSku = (p.product_variants || []).some((v) =>
            v.sku.toLowerCase().includes(q),
          );
          if (!hitName && !hitSku) return false;
        }
        if (catFilter && p.category !== catFilter) return false;
        if (statusFilter && m.status !== statusFilter) return false;
        if (stockFilter === "in" && m.stock < m.threshold) return false;
        if (stockFilter === "low" && (m.stock <= 0 || m.stock >= m.threshold)) return false;
        if (stockFilter === "out" && m.stock > 0) return false;
        if (minPrice && m.price < Number(minPrice)) return false;
        if (maxPrice && m.price > Number(maxPrice)) return false;
        return true;
      })
      .sort((a, b) => {
        const ma = getProductMetrics(a);
        const mb = getProductMetrics(b);
        if (sortBy === "price_asc") return ma.price - mb.price;
        if (sortBy === "price_desc") return mb.price - ma.price;
        if (sortBy === "stock_asc") return ma.stock - mb.stock;
        if (sortBy === "name") return a.name.localeCompare(b.name);
        return b.id - a.id;
      });
  }, [products, query, catFilter, stockFilter, statusFilter, minPrice, maxPrice, sortBy]);

  const pageRows = filtered.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));

  async function apiCall(method: "PATCH" | "DELETE", body: object) {
    if (!client) return null;
    const token = (await client.auth.getSession()).data.session?.access_token;
    const res = await fetch("/api/admin/products", {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Operation failed");
    return data;
  }

  async function bulkStatus(status: ProductStatus) {
    if (!selected.size) return;
    try {
      await apiCall("PATCH", { action: "status", ids: Array.from(selected), status });
      notify("success", `Updated ${selected.size} product(s) to ${status}`);
      setSelected(new Set());
      onRefresh();
    } catch (err: any) {
      notify("error", err?.message || "Bulk update failed");
    }
  }

  async function duplicateProduct(id: number) {
    try {
      await apiCall("PATCH", { action: "duplicate", id });
      notify("success", "Product duplicated as draft");
      onRefresh();
    } catch (err: any) {
      notify("error", err?.message || "Duplicate failed");
    }
  }

  async function removeProduct(p: AdminProductRow) {
    const msg = p.order_referenced
      ? `"${p.name}" is linked to existing orders, so it will be archived instead of deleted. Continue?`
      : `Permanently delete "${p.name}"?`;
    if (!confirm(msg)) return;
    try {
      const res = await apiCall("DELETE", { id: p.id });
      notify(
        res?.archivedInstead ? "info" : "success",
        res?.archivedInstead
          ? "Product archived to preserve order history"
          : "Product deleted",
      );
      onRefresh();
    } catch (err: any) {
      notify("error", err?.message || "Delete failed");
    }
  }

  function downloadCsv() {
    const csv = exportProductsCsv(filtered);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sri-shivani-silks-products.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importCsvConfirm() {
    if (!csvPreview || !client) return;
    setImporting(true);
    try {
      const token = (await client.auth.getSession()).data.session?.access_token;
      let count = 0;
      for (const r of csvPreview) {
        if (!r.name || !r.category) continue;
        const price = Math.max(1, Math.round(Number(r.price || 1000)));
        const mrp = Math.max(price, Math.round(Number(r.mrp || price)));
        const res = await fetch("/api/admin/products", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + token,
          },
          body: JSON.stringify({
            name: r.name,
            slug: slugify(r.slug || r.name),
            category: r.category,
            fabric: r.fabric || "Silk",
            colour: r.colour || "",
            status: "draft",
            price,
            mrp,
            stock: Math.max(0, Math.round(Number(r.stock || 0))),
            sku: r.sku || generateSku(r.name),
            images: [],
          }),
        });
        if (res.ok) count++;
      }
      notify("success", `Imported ${count} product(s) as drafts`);
      setCsvPreview(null);
      onRefresh();
    } catch {
      notify("error", "CSV import encountered an error");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[
          { label: "Total Products", val: summary.total, cls: "text-[#421521]" },
          { label: "Published", val: summary.published, cls: "text-emerald-700" },
          { label: "Drafts", val: summary.draft, cls: "text-stone-600" },
          { label: "Low Stock", val: summary.low, cls: "text-amber-700" },
          { label: "Out of Stock", val: summary.out, cls: "text-red-700" },
        ].map((c) => (
          <div
            key={c.label}
            className="rounded-xl border border-[#eadfd6] bg-white p-4 shadow-xs"
          >
            <p className="text-[11px] font-medium uppercase tracking-wide text-[#766967]">
              {c.label}
            </p>
            <p className={`mt-1 font-serif text-2xl font-semibold ${c.cls}`}>
              {c.val}
            </p>
          </div>
        ))}
      </div>

      {/* Controls Bar */}
      <div className="space-y-3 rounded-xl border border-[#eadfd6] bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search
              size={15}
              className="absolute top-1/2 left-3 -translate-y-1/2 text-[#766967]"
            />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              placeholder="Search by product name or SKU…"
              className="w-full pl-9 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => csvInput.current?.click()}
              className="outline inline-flex items-center gap-1.5 text-xs"
            >
              <Upload size={14} /> Import CSV
            </button>
            <input
              ref={csvInput}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const text = await f.text();
                setCsvPreview(parseCsvRows(text));
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={downloadCsv}
              className="outline inline-flex items-center gap-1.5 text-xs"
            >
              <Download size={14} /> Export CSV
            </button>
            <div className="flex rounded-lg border border-[#eadfd6] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`rounded p-1.5 ${viewMode === "table" ? "bg-[#800020] text-white" : ""}`}
                aria-label="Table view"
              >
                <List size={14} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`rounded p-1.5 ${viewMode === "grid" ? "bg-[#800020] text-white" : ""}`}
                aria-label="Grid view"
              >
                <LayoutGrid size={14} />
              </button>
            </div>
            <button
              type="button"
              onClick={onAdd}
              className="solid inline-flex items-center gap-1.5 text-xs"
            >
              <Plus size={14} /> Add New Product
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={catFilter}
            onChange={(e) => {
              setCatFilter(e.target.value);
              setPage(0);
            }}
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(0);
            }}
          >
            <option value="">All Statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>
          <select
            value={stockFilter}
            onChange={(e) => {
              setStockFilter(e.target.value);
              setPage(0);
            }}
          >
            <option value="">All Stock</option>
            <option value="in">In Stock</option>
            <option value="low">Low Stock</option>
            <option value="out">Out of Stock</option>
          </select>
          <input
            type="number"
            placeholder="Min ₹"
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            className="w-24"
          />
          <input
            type="number"
            placeholder="Max ₹"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            className="w-24"
          />
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            <option value="newest">Newest</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="stock_asc">Stock: Low to High</option>
            <option value="name">Name A–Z</option>
          </select>
        </div>

        {/* Bulk actions */}
        {selected.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-[#fff8e7] px-3 py-2 text-xs">
            <span className="font-semibold text-[#800020]">
              {selected.size} selected
            </span>
            <button
              type="button"
              onClick={() => bulkStatus("published")}
              className="rounded bg-emerald-700 px-2.5 py-1 text-white"
            >
              Publish
            </button>
            <button
              type="button"
              onClick={() => bulkStatus("draft")}
              className="rounded bg-stone-600 px-2.5 py-1 text-white"
            >
              Unpublish (Draft)
            </button>
            <button
              type="button"
              onClick={() => bulkStatus("archived")}
              className="rounded bg-amber-700 px-2.5 py-1 text-white"
            >
              Archive
            </button>
          </div>
        )}
      </div>

      {/* Table or Grid */}
      {viewMode === "table" ? (
        <div className="overflow-x-auto rounded-xl border border-[#eadfd6] bg-white shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#eadfd6] bg-[#fffaf2] text-[#766967]">
              <tr>
                <th className="p-3">
                  <input
                    type="checkbox"
                    checked={
                      pageRows.length > 0 &&
                      pageRows.every((p) => selected.has(p.id))
                    }
                    onChange={(e) => {
                      const next = new Set(selected);
                      if (e.target.checked) pageRows.forEach((p) => next.add(p.id));
                      else pageRows.forEach((p) => next.delete(p.id));
                      setSelected(next);
                    }}
                  />
                </th>
                <th className="p-3">Product</th>
                <th className="p-3">SKU</th>
                <th className="p-3">Category</th>
                <th className="p-3">MRP</th>
                <th className="p-3">Selling</th>
                <th className="p-3">Discount</th>
                <th className="p-3">Stock</th>
                <th className="p-3">Status</th>
                <th className="p-3">Updated</th>
                <th className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eadfd6]">
              {pageRows.map((p) => {
                const m = getProductMetrics(p);
                const stockCls =
                  m.stock <= 0
                    ? "bg-red-100 text-red-800"
                    : m.stock < m.threshold
                      ? "bg-amber-100 text-amber-800"
                      : "bg-emerald-100 text-emerald-800";
                const statusCls =
                  m.status === "published"
                    ? "bg-emerald-100 text-emerald-800"
                    : m.status === "archived"
                      ? "bg-red-100 text-red-800"
                      : "bg-stone-200 text-stone-700";

                return (
                  <tr key={p.id} className="hover:bg-[#fffaf2]/60">
                    <td className="p-3">
                      <input
                        type="checkbox"
                        checked={selected.has(p.id)}
                        onChange={(e) => {
                          const next = new Set(selected);
                          if (e.target.checked) next.add(p.id);
                          else next.delete(p.id);
                          setSelected(next);
                        }}
                      />
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={m.thumb}
                          alt={p.name}
                          className="h-11 w-9 rounded object-cover"
                        />
                        <div>
                          <p className="font-semibold text-[#222]">{p.name}</p>
                          <p className="text-[11px] text-[#766967]">/{p.slug}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-3 font-mono text-[11px]">{m.sku}</td>
                    <td className="p-3">{p.category}</td>
                    <td className="p-3 text-[#766967]">{money(m.mrp)}</td>
                    <td className="p-3 font-semibold text-[#222]">{money(m.price)}</td>
                    <td className="p-3">{m.discount}%</td>
                    <td className="p-3">
                      <span className={`rounded-full px-2 py-0.5 font-medium ${stockCls}`}>
                        {m.stock}
                      </span>
                    </td>
                    <td className="p-3">
                      <span
                        className={`rounded-full px-2 py-0.5 font-medium capitalize ${statusCls}`}
                      >
                        {m.status}
                      </span>
                    </td>
                    <td className="p-3 text-[#766967]">
                      {String(p.updated_at || p.created_at || "").slice(0, 10) || "—"}
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1">
                        <a
                          href={`/product/${p.slug}?preview=1`}
                          target="_blank"
                          rel="noreferrer"
                          title="View"
                          className="rounded border border-[#eadfd6] p-1"
                        >
                          <Eye size={13} />
                        </a>
                        <button
                          type="button"
                          title="Edit"
                          onClick={() => onEdit(p)}
                          className="rounded border border-[#eadfd6] p-1 text-[#800020]"
                        >
                          <Edit3 size={13} />
                        </button>
                        <button
                          type="button"
                          title="Duplicate"
                          onClick={() => duplicateProduct(p.id)}
                          className="rounded border border-[#eadfd6] p-1"
                        >
                          <Copy size={13} />
                        </button>
                        <button
                          type="button"
                          title={m.status === "published" ? "Unpublish" : "Publish"}
                          onClick={() =>
                            apiCall("PATCH", {
                              action: "status",
                              ids: [p.id],
                              status: m.status === "published" ? "draft" : "published",
                            }).then(() => {
                              notify(
                                "success",
                                m.status === "published" ? "Moved to draft" : "Published",
                              );
                              onRefresh();
                            })
                          }
                          className="rounded border border-[#eadfd6] px-1.5 py-0.5 text-[11px]"
                        >
                          {m.status === "published" ? "Unpublish" : "Publish"}
                        </button>
                        <button
                          type="button"
                          title="Archive"
                          onClick={() =>
                            apiCall("PATCH", {
                              action: "status",
                              ids: [p.id],
                              status: "archived",
                            }).then(() => {
                              notify("info", "Product archived");
                              onRefresh();
                            })
                          }
                          className="rounded border border-[#eadfd6] p-1"
                        >
                          <Archive size={13} />
                        </button>
                        <button
                          type="button"
                          title="Delete"
                          onClick={() => removeProduct(p)}
                          className="rounded border border-red-200 p-1 text-red-700"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {pageRows.length === 0 && (
                <tr>
                  <td colSpan={11} className="p-8 text-center text-[#766967]">
                    No products match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {pageRows.map((p) => {
            const m = getProductMetrics(p);
            return (
              <div
                key={p.id}
                className="rounded-xl border border-[#eadfd6] bg-white p-3 shadow-xs space-y-2"
              >
                <img
                  src={m.thumb}
                  alt={p.name}
                  className="aspect-[4/5] w-full rounded-lg object-cover"
                />
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-serif text-sm font-semibold text-[#222]">
                      {p.name}
                    </p>
                    <p className="text-[11px] text-[#766967]">
                      {p.category} · {m.sku}
                    </p>
                  </div>
                  <span className="rounded bg-[#fff8e7] px-2 py-0.5 text-[10px] font-medium capitalize text-[#800020]">
                    {m.status}
                  </span>
                </div>
                <div className="flex items-baseline justify-between text-xs">
                  <span className="font-semibold">
                    {money(m.price)}{" "}
                    {m.mrp > m.price && (
                      <del className="text-[#766967]">{money(m.mrp)}</del>
                    )}
                  </span>
                  <span>Stock: {m.stock}</span>
                </div>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onEdit(p)}
                    className="solid flex-1 text-xs"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => removeProduct(p)}
                    className="outline text-xs"
                  >
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-[#766967]">
          <span>
            Showing {page * PAGE_SIZE + 1}–
            {Math.min((page + 1) * PAGE_SIZE, filtered.length)} of {filtered.length}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage(page - 1)}
              className="outline"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage(page + 1)}
              className="outline"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* CSV Import Preview Modal */}
      {csvPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl space-y-4 rounded-xl bg-white p-6 shadow-xl">
            <h3 className="font-serif text-lg font-semibold text-[#800020]">
              CSV Import Preview ({csvPreview.length} rows)
            </h3>
            <div className="max-h-72 overflow-auto rounded border border-[#eadfd6] text-xs">
              <table className="w-full text-left">
                <thead className="bg-[#fffaf2]">
                  <tr>
                    <th className="p-2">Name</th>
                    <th className="p-2">Category</th>
                    <th className="p-2">Price</th>
                    <th className="p-2">Stock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eadfd6]">
                  {csvPreview.slice(0, 20).map((r, i) => (
                    <tr key={i}>
                      <td className="p-2">{r.name || "Missing name"}</td>
                      <td className="p-2">{r.category || "Missing category"}</td>
                      <td className="p-2">{r.price || "1000"}</td>
                      <td className="p-2">{r.stock || "0"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="outline"
                onClick={() => setCsvPreview(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={importing}
                className="solid"
                onClick={importCsvConfirm}
              >
                {importing ? "Importing…" : "Import as Drafts"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
