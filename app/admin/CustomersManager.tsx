"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, Download, Mail, Phone, Search } from "lucide-react";
import { money } from "../data";
import { client } from "../db";

export type AdminCustomer = {
  id: string;
  customer_ref: string;
  name: string;
  email: string;
  phone: string;
  whatsapp: string;
  whatsapp_opt_in: boolean;
  email_verified: boolean;
  created_at: string;
  last_login_at: string;
  status: string;
  city: string;
  state: string;
  pin: string;
  addresses: any[];
  orders: any[];
  returns: any[];
  reviews: any[];
  total_orders: number;
  successful_orders: number;
  cancelled_orders: number;
  total_spent: number;
  last_order_date: string | null;
};

export default function CustomersManager({
  customers,
  onRefresh,
  notify,
}: {
  customers: AdminCustomer[];
  onRefresh: () => void;
  notify: (kind: "success" | "error" | "info", text: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [purchaseFilter, setPurchaseFilter] = useState<"all" | "buyers" | "zero">("all");
  const [selected, setSelected] = useState<AdminCustomer | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter((c) => {
      if (purchaseFilter === "buyers" && c.successful_orders === 0) return false;
      if (purchaseFilter === "zero" && c.total_orders > 0) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.customer_ref.toLowerCase().includes(q)
      );
    });
  }, [customers, query, purchaseFilter]);

  function exportCsv() {
    const headers = ["Ref", "Name", "Email", "Phone", "Orders", "Total Spent", "Joined", "Status"];
    const esc = (v: unknown) => `"${String(v ?? "").replaceAll('"', '""')}"`;
    const rows = filtered.map((c) =>
      [
        c.customer_ref,
        c.name,
        c.email,
        c.phone,
        c.total_orders,
        c.total_spent,
        String(c.created_at).slice(0, 10),
        c.status,
      ]
        .map(esc)
        .join(","),
    );
    const blob = new Blob([[headers.join(","), ...rows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sri-shivani-silks-customers.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function toggleStatus(c: AdminCustomer) {
    if (!client) return;
    const next = c.status === "blocked" ? "active" : "blocked";
    const token = (await client.auth.getSession()).data.session?.access_token;
    const res = await fetch("/api/admin/customers", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify({ id: c.id, status: next }),
    });
    if (res.ok) {
      notify("success", `Customer marked ${next}`);
      setSelected({ ...c, status: next });
      onRefresh();
    } else {
      notify("error", "Unable to update customer status");
    }
  }

  if (selected) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelected(null)}
            className="outline inline-flex items-center gap-1.5 text-xs"
          >
            <ArrowLeft size={14} /> Back to All Customers
          </button>
          <button
            type="button"
            onClick={() => toggleStatus(selected)}
            className="outline text-xs"
          >
            {selected.status === "blocked" ? "Activate Account" : "Block Account"}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="rounded-xl border border-[#eadfd6] bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#800020] font-serif text-lg font-semibold text-[#fff8e7]">
                {(selected.name || "C")[0].toUpperCase()}
              </div>
              <div>
                <h2 className="font-serif text-xl font-semibold text-[#800020]">
                  {selected.name}
                </h2>
                <p className="font-mono text-xs text-[#766967]">
                  {selected.customer_ref}
                </p>
              </div>
            </div>
            <div className="space-y-1.5 text-xs text-[#421521]">
              <p className="flex items-center gap-2">
                <Mail size={13} /> {selected.email}
                {selected.email_verified && (
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] text-emerald-800">
                    Verified
                  </span>
                )}
              </p>
              <p className="flex items-center gap-2">
                <Phone size={13} /> {selected.phone || "No mobile saved"}
              </p>
              <p>
                Registered: {new Date(selected.created_at).toLocaleString("en-IN")}
              </p>
              <p>
                Last Login: {new Date(selected.last_login_at).toLocaleString("en-IN")}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#eadfd6] bg-white p-5 shadow-xs space-y-2 lg:col-span-2">
            <h3 className="font-serif text-base font-semibold text-[#650f21]">
              Purchase Summary
            </h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
              <div className="rounded-lg bg-[#fffaf2] p-3">
                <p className="text-[#766967]">Total Orders</p>
                <p className="mt-1 text-lg font-semibold">{selected.total_orders}</p>
              </div>
              <div className="rounded-lg bg-[#fffaf2] p-3">
                <p className="text-[#766967]">Successful</p>
                <p className="mt-1 text-lg font-semibold text-emerald-700">
                  {selected.successful_orders}
                </p>
              </div>
              <div className="rounded-lg bg-[#fffaf2] p-3">
                <p className="text-[#766967]">Cancelled</p>
                <p className="mt-1 text-lg font-semibold text-red-700">
                  {selected.cancelled_orders}
                </p>
              </div>
              <div className="rounded-lg bg-[#fffaf2] p-3">
                <p className="text-[#766967]">Total Spent</p>
                <p className="mt-1 text-lg font-semibold text-[#800020]">
                  {money(selected.total_spent)}
                </p>
              </div>
            </div>

            <h4 className="pt-3 text-xs font-semibold text-[#421521]">
              Saved Addresses ({selected.addresses.length})
            </h4>
            {selected.addresses.length === 0 ? (
              <p className="text-xs text-[#766967]">No saved addresses.</p>
            ) : (
              <div className="space-y-1 text-xs text-[#421521]">
                {selected.addresses.map((a) => (
                  <p key={a.id} className="rounded border border-[#eadfd6] p-2">
                    {Object.values(a.data || {}).join(", ")}
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-[#eadfd6] bg-white p-5 shadow-xs">
          <h3 className="mb-3 font-serif text-base font-semibold text-[#650f21]">
            Order History
          </h3>
          {selected.orders.length === 0 ? (
            <p className="text-xs text-[#766967]">No orders placed yet.</p>
          ) : (
            <div className="divide-y divide-[#eadfd6] text-xs">
              {selected.orders.map((o) => (
                <div key={o.id} className="flex flex-wrap justify-between gap-2 py-2.5">
                  <div>
                    <p className="font-semibold">
                      #{o.id.slice(0, 8)} · {money(o.total)}
                    </p>
                    <p className="text-[#766967]">
                      {new Date(o.created_at).toLocaleString("en-IN")} · {o.payment}
                    </p>
                  </div>
                  <span className="rounded-full bg-[#fff8e7] px-2.5 py-0.5 capitalize text-[#800020]">
                    {o.status.replaceAll("_", " ")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[240px] flex-1 max-w-md">
          <Search
            size={14}
            className="absolute top-1/2 left-3 -translate-y-1/2 text-[#766967]"
          />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, email, mobile, or SSS-CUS ID…"
            className="w-full pl-8 text-xs"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={purchaseFilter}
            onChange={(e) => setPurchaseFilter(e.target.value as any)}
          >
            <option value="all">All Registered Customers ({customers.length})</option>
            <option value="buyers">With Successful Purchases</option>
            <option value="zero">No Orders Yet</option>
          </select>
          <button
            type="button"
            onClick={exportCsv}
            className="outline inline-flex items-center gap-1.5 text-xs"
          >
            <Download size={14} /> Export CSV
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#eadfd6] bg-white shadow-xs">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#eadfd6] bg-[#fffaf2] text-[#766967]">
            <tr>
              <th className="p-3">Customer</th>
              <th className="p-3">Email</th>
              <th className="p-3">Mobile</th>
              <th className="p-3">Orders</th>
              <th className="p-3">Total Spent</th>
              <th className="p-3">Joined</th>
              <th className="p-3">Status</th>
              <th className="p-3">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eadfd6]">
            {filtered.map((c) => (
              <tr key={c.id} className="hover:bg-[#fffaf2]/60">
                <td className="p-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#800020] font-serif text-xs font-semibold text-[#fff8e7]">
                      {(c.name || "C")[0].toUpperCase()}
                    </div>
                    <div>
                      <p className="font-semibold text-[#222]">{c.name}</p>
                      <p className="font-mono text-[10px] text-[#766967]">
                        {c.customer_ref}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="p-3">{c.email}</td>
                <td className="p-3">{c.phone || "—"}</td>
                <td className="p-3">{c.total_orders}</td>
                <td className="p-3 font-semibold">{money(c.total_spent)}</td>
                <td className="p-3 text-[#766967]">
                  {String(c.created_at).slice(0, 10)}
                </td>
                <td className="p-3">
                  <span
                    className={`rounded-full px-2 py-0.5 capitalize ${
                      c.status === "blocked"
                        ? "bg-red-100 text-red-800"
                        : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    {c.status}
                  </span>
                </td>
                <td className="p-3">
                  <button
                    type="button"
                    onClick={() => setSelected(c)}
                    className="solid px-2.5 py-1 text-[11px]"
                  >
                    View Details
                  </button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="p-8 text-center text-[#766967]">
                  No customers found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
