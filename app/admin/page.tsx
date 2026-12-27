"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { client } from "../db";
import { api } from "../actions";
import { money } from "../data";
const schemas: Record<string, string> = {
  products:
    "id name slug category fabric colour description care length tags active",
  product_images: "id product_id url",
  product_variants: "sku product_id size price mrp",
  inventory: "sku stock",
  categories: "name parent",
  orders: "id",
  return_requests: "order_id status",
  reviews: "id approved",
  banners: "id title subtitle image filter",
  collections: "name tag",
  coupons: "code percent expires",
  shipping_settings: "id threshold fee pins cod",
  store_settings: "id data",
  newsletter_subscribers: "email",
};
const readonly = [
  "orders",
  "reviews",
  "return_requests",
  "newsletter_subscribers",
  "store_settings",
  "shipping_settings",
];
export default function Admin() {
  const [allowed, allow] = useState(false),
    [table, choose] = useState("orders"),
    [rows, set] = useState<any[]>([]),
    [row, pick] = useState<any>(),
    [message, note] = useState(""),
    [rev, refresh] = useState(0),
    [stats, summary] = useState<any>();
  useEffect(() => {
    client?.rpc("is_admin").then(({ data }) => allow(data === true));
  }, []);
  useEffect(() => {
    if (!allowed) return;
    let alive = true;
    async function read(t: string) {
      const { data, error } = await client!
        .from(t)
        .select(t === "orders" ? "*,order_items(*)" : "*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as any[];
    }
    Promise.all([
      read(table),
      read("orders"),
      read("profiles"),
      read("products"),
      read("inventory"),
    ])
      .then(([rows, o, c, p, i]) => {
        if (!alive) return;
        set(rows);
        const daily: Record<string, number> = {};
        for (const x of o)
          if (
            x.payment === "paid" ||
            (x.payment === "cod" && x.status === "delivered")
          ) {
            const day = x.created_at.slice(0, 10);
            daily[day] = (daily[day] || 0) + x.total;
          }
        summary({
          daily,
          sales: Object.values(daily).reduce((a, b) => a + b, 0),
          orders: o.length,
          customers: c.length,
          products: p.length,
          pending: o.filter((x) => ["pending", "confirmed"].includes(x.status))
            .length,
          low: i
            .filter((x) => x.stock < 5)
            .map((x) => x.sku)
            .join(", "),
        });
      })
      .catch(() => note("Read failed"));
    return () => {
      alive = false;
    };
  }, [allowed, table, rev]);
  if (!allowed || !client)
    return (
      <main>
        <h2>Administrator access required</h2>
        <Link href="/">Sign in at the store</Link>
      </main>
    );
  const db = client,
    fields = schemas[table].split(" "),
    pk = fields[0];
  function finish(error: unknown) {
    note(error ? "Update failed. Verify values and permissions." : "Saved");
    if (!error) {
      refresh(rev + 1);
      pick(undefined);
    }
  }
  return (
    <main>
      <Link href="/">← Storefront</Link>
      <h2>Store management</h2>
      {stats && (
        <>
          <h3>
            {money(stats.sales)} sales · {stats.orders} orders · {stats.pending}{" "}
            pending · {stats.customers} profiles · {stats.products} products
          </h3>
          <p>Low stock {stats.low || "—"}</p>
          {Object.keys(stats.daily)
            .slice(0, 7)
            .map((d) => (
              <div key={d}>
                {d} <meter value={stats.daily[d]} max={stats.sales} />{" "}
                {money(stats.daily[d])}
              </div>
            ))}
        </>
      )}
      <div className="chips">
        {Object.keys(schemas).map((t) => (
          <button
            className={t === table ? "solid" : ""}
            key={t}
            onClick={() => {
              choose(t);
              set([]);
              pick(undefined);
              note("");
            }}
          >
            {t}
          </button>
        ))}
      </div>
      <h3>{table}</h3>
      {message}
      {!readonly.includes(table) && (
        <button className="solid" onClick={() => pick({})}>
          Add record
        </button>
      )}
      {row && (
        <form
          className="stack"
          key={table + row[pk]}
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const a = new FormData(e.currentTarget),
                values: Record<string, unknown> = {};
              for (const [k, v] of a)
                if (typeof v === "string")
                  values[k] = ["data", "pins", "tags"].includes(k)
                    ? JSON.parse(v || "[]")
                    : ["cod", "active", "approved"].includes(k)
                      ? v === "true"
                      : v || null;
              const files = a
                .getAll("files")
                .filter((f): f is File => f instanceof File && !!f.size);
              if (files.length) {
                const urls = [];
                for (const file of files) {
                  const bucket = db.storage.from("silks"),
                    path = crypto.randomUUID();
                  const { error } = await bucket.upload(path, file, {
                    contentType: file.type,
                  });
                  if (error) throw error;
                  urls.push(bucket.getPublicUrl(path).data.publicUrl);
                }
                if (table === "product_images" && !row[pk])
                  return finish(
                    (
                      await db
                        .from(table)
                        .insert(urls.map((url) => ({ ...values, url })))
                    ).error,
                  );
                if (table === "store_settings")
                  (values.data as any).logo = urls[0];
                else values[table === "banners" ? "image" : "url"] = urls[0];
              }
              finish(
                (
                  await (row[pk]
                    ? db.from(table).update(values).eq(pk, row[pk])
                    : db.from(table).insert(values))
                ).error,
              );
            } catch {
              finish(true);
            }
          }}
        >
          {fields
            .filter((k) => k !== pk || (!row[pk] && pk !== "id"))
            .map((k) => (
              <label key={k}>
                {k}{" "}
                {["active", "approved", "cod"].includes(k) ? (
                  <select name={k} defaultValue={String(row[k] ?? true)}>
                    <option>true</option>
                    <option>false</option>
                  </select>
                ) : ["data", "tags", "pins"].includes(k) ? (
                  <textarea
                    name={k}
                    rows={k === "data" ? 12 : 2}
                    defaultValue={JSON.stringify(row[k] ?? [], null, 2)}
                  />
                ) : (
                  <input name={k} defaultValue={row[k] ?? ""} />
                )}
              </label>
            ))}
          {["store_settings", "product_images", "banners"].includes(table) && (
            <input
              name="files"
              type="file"
              multiple={table === "product_images" && !row.id}
              accept="image/jpeg,image/webp,image/png"
            />
          )}
          <button className="solid">Save</button>
          <button type="button" onClick={() => pick(undefined)}>
            Close
          </button>
        </form>
      )}
      {rows.map((x) => (
        <section key={x[pk]} className="record">
          <p>
            {Object.entries(x)
              .filter(([k]) => k !== "updated_at")
              .map(
                ([k, v]) =>
                  k + " = " + (typeof v === "object" ? JSON.stringify(v) : v),
              )
              .join(" · ")}
          </p>
          {table === "orders"
            ? ["ship", "cancel", "refund"].map((action) => (
                <button
                  className="outline"
                  key={action}
                  onClick={async () => {
                    if (confirm(action + " " + x.id + "?"))
                      try {
                        await api(action, {
                          id: x.id,
                          status:
                            x.status === "shipped" ? "delivered" : "shipped",
                          tracking:
                            action === "ship"
                              ? prompt("Tracking number", x.tracking || "")
                              : "",
                        });
                        finish(false);
                      } catch {
                        finish(true);
                      }
                  }}
                >
                  {action === "ship" && x.status === "shipped"
                    ? "Mark delivered"
                    : action}
                </button>
              ))
            : table !== "newsletter_subscribers" && (
                <button
                  className="outline"
                  onClick={() => {
                    pick(x);
                    window.scrollTo(0, 0);
                  }}
                >
                  Edit
                </button>
              )}
          {!["orders", "store_settings", "shipping_settings"].includes(
            table,
          ) && (
            <button
              onClick={async () => {
                if (confirm("Delete this record?"))
                  finish((await db.from(table).delete().eq(pk, x[pk])).error);
              }}
            >
              Delete
            </button>
          )}
        </section>
      ))}
    </main>
  );
}
