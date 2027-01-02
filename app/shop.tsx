"use client";
import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import {
  Search,
  Heart,
  ShoppingBag,
  UserRound,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  X,
  Menu,
  MessageCircle,
  Flower2,
} from "lucide-react";
import { type Product, type Catalog, money } from "./data";
import { client } from "./db";
import { api } from "./actions";
import Account from "./account";
import Checkout from "./checkout";
type Bag = Record<string, number>;
const initial = {
  Colour: "",
  Fabric: "",
  Category: "",
  Size: "",
  Min: "",
  Max: "",
  Discount: "",
  Stock: "",
  Sort: "",
};
export default function Shop({
  data,
  detail,
}: {
  data: Catalog;
  detail?: Product;
}) {
  const { products, groups, settings: s, shipping, banners, reviews } = data;
  const [ta, lang] = useState(false),
    t = (en: string, tamil: string) => (ta ? tamil : en);
  const [slide, move] = useState(0),
    b = banners[slide],
    [menu, expand] = useState(""),
    [query, search] = useState(""),
    [listing, list] = useState(false),
    [filters, set] = useState(initial),
    [page, paginate] = useState(0);
  const [panel, show] = useState(""),
    [item, pick] = useState(detail),
    [index, select] = useState(0),
    [photo, zoom] = useState(0),
    [pin, check] = useState(""),
    [msg, note] = useState(""),
    [uid, user] = useState(""),
    [cart, bag] = useState<Bag>({}),
    [wishlist, wish] = useState<number[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (panel) {
      if (!dialog.current?.open) dialog.current?.showModal();
    } else if (dialog.current?.open) {
      dialog.current.close();
    }
    note("");
  }, [panel]);
  useEffect(() => {
    lang(localStorage.lang === "ta");
    const restore = () => {
      bag(JSON.parse(localStorage.cart || "{}"));
      wish(JSON.parse(localStorage.wish || "[]"));
    };
    restore();
    const sub = client?.auth.onAuthStateChange((event, session) => {
      user(session?.user.id || "");
      if (!session) restore();
      else api("sync_profile", {}).catch(() => undefined);
      if (event === "PASSWORD_RECOVERY") show("Reset");
    });
    return () => sub?.data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!uid || !client) return;
    let current = true;
    async function sync() {
      const db = client!;
      for (const table of ["carts", "wishlists"])
        await db.from(table).upsert({ owner: uid }, { ignoreDuplicates: true });
      const saved = await db.from("cart_items").select("*").eq("owner", uid);
      const liked = await db
        .from("wishlist_items")
        .select("*")
        .eq("owner", uid);
      if (!current || saved.error || liked.error) return;
      const merged: Bag = {
        ...Object.fromEntries(saved.data.map((x) => [x.sku, x.qty])),
        ...JSON.parse(localStorage.cart || "{}"),
      };
      const ids: number[] = Array.from(
        new Set([
          ...liked.data.map((x) => x.product_id),
          ...JSON.parse(localStorage.wish || "[]"),
        ]),
      );
      bag(merged);
      wish(ids);
      if (
        Object.keys(merged).length &&
        !(
          await db.from("cart_items").upsert(
            Object.entries(merged).map(([sku, qty]) => ({
              owner: uid,
              sku,
              qty,
            })),
          )
        ).error
      )
        localStorage.removeItem("cart");
      if (
        ids.length &&
        !(
          await db
            .from("wishlist_items")
            .upsert(ids.map((product_id) => ({ owner: uid, product_id })))
        ).error
      )
        localStorage.removeItem("wish");
    }
    sync();
    return () => {
      current = false;
    };
  }, [uid]);
  function heart(product_id: number) {
    const remove = wishlist.includes(product_id),
      next = remove
        ? wishlist.filter((x) => x !== product_id)
        : [...wishlist, product_id];
    wish(next);
    if (!uid) localStorage.setItem("wish", JSON.stringify(next));
    else
      (remove
        ? client!
            .from("wishlist_items")
            .delete()
            .eq("owner", uid)
            .eq("product_id", product_id)
        : client!.from("wishlist_items").upsert({ owner: uid, product_id })
      ).then(({ error }) => {
        if (error) alert("Unable to sync wishlist");
      });
  }
  function change(sku: string, qty: number) {
    const next = { ...cart, [sku]: qty };
    if (!qty) delete next[sku];
    bag(next);
    if (!uid) localStorage.setItem("cart", JSON.stringify(next));
    else
      (qty
        ? client!.from("cart_items").upsert({ owner: uid, sku, qty })
        : client!.from("cart_items").delete().eq("owner", uid).eq("sku", sku)
      ).then(({ error }) => {
        if (error) alert("Unable to sync bag");
      });
  }
  const lines = products.flatMap((p) =>
    p.variants
      .filter((v) => cart[v.sku])
      .map((v) => ({ ...v, p, qty: cart[v.sku] })),
  );
  function go(q: string) {
    search(q);
    expand("");
    list(true);
    set(initial);
    paginate(0);
    show("");
    window.scrollTo(0, 0);
  }
  function quick(p: Product) {
    pick(p);
    select(0);
    zoom(0);
    show("Quick view");
    dialog.current?.scrollTo(0, 0);
  }
  function add(p: Product, i = 0, buy = false) {
    const v = p.variants[i],
      qty = (cart[v.sku] || 0) + 1;
    if (qty > v.stock) return alert("Stock limit reached");
    change(v.sku, qty);
    show(buy ? "Checkout" : "Bag");
  }
  const price = (p: Product) => p.variants[0].price;
  const matches = (p: Product, q: string) =>
    [
      p.name,
      p.category,
      p.group_name,
      p.fabric,
      p.colour,
      ...p.tags,
      ...p.variants.map((v) => v.sku),
    ]
      .join(" ")
      .toLowerCase()
      .includes(q.toLowerCase().trim());
  const f = filters;
  const results = products
    .filter(
      (p) =>
        matches(p, query) &&
        (!f.Category || p.category === f.Category) &&
        (!f.Fabric || p.fabric === f.Fabric) &&
        (!f.Colour || p.colour === f.Colour) &&
        p.variants.some(
          (v) =>
            (!f.Size || v.size === f.Size) &&
            v.price >= +f.Min &&
            (!f.Max || v.price <= +f.Max) &&
            100 * (1 - v.price / v.mrp) >= +f.Discount &&
            (!f.Stock || v.stock > 0),
        ),
    )
    .sort((a, b) =>
      f.Sort === "Price ↑"
        ? price(a) - price(b)
        : f.Sort === "Price ↓"
          ? price(b) - price(a)
          : b.id - a.id,
    );
  function cards(items: Product[]) {
    return (
      <div className="cards">
        {items.map((p) => {
          const v = p.variants[0];
          return (
            <article key={p.id}>
              <div className="relative">
                <a href={"/product/" + p.slug}>
                  <img loading="lazy" src={p.images[0]} alt={p.name} />
                </a>
                <button
                  aria-label="Wishlist"
                  className="like"
                  onClick={() => heart(p.id)}
                >
                  <Heart
                    size={18}
                    fill={wishlist.includes(p.id) ? "currentColor" : "none"}
                  />
                </button>
                <small>
                  {p.tags.includes("Best Sellers")
                    ? "Best seller"
                    : p.tags.includes("New Arrivals")
                      ? "New arrival"
                      : p.category}
                </small>
              </div>
              <h3>{p.name}</h3>
              <strong>{money(v.price)}</strong> <del>{money(v.mrp)}</del>{" "}
              <em>{Math.round(100 * (1 - v.price / v.mrp))}% off</em>
              <p>
                {p.variants.some((v) => v.stock)
                  ? t("In stock", "கையிருப்பில் உள்ளது")
                  : "Sold out"}
              </p>
              <div className="flex gap-3 flex-wrap">
                <button onClick={() => quick(p)}>
                  {t("Quick view", "விவரம்")}
                </button>
                <button
                  className="solid"
                  disabled={!p.variants.some((v) => v.stock)}
                  onClick={() => (p.variants.length > 1 ? quick(p) : add(p))}
                >
                  {t("Add to bag", "பையில் சேர்")}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    );
  }
  function details(p: Product) {
    const v = p.variants[index] || p.variants[0];
    return (
      <>
        <div className="details">
          <div>
            <div className="overflow-hidden">
              <img
                className="zoom"
                src={p.images[photo] || p.images[0]}
                alt={p.name}
              />
            </div>
            {p.images.map((src, i) => (
              <button key={i} onClick={() => zoom(i)}>
                <img width="66" src={src} alt={"View " + (i + 1)} />
              </button>
            ))}
          </div>
          <div>
            <em>{p.category}</em>
            <h2>{p.name}</h2>
            <h3>
              {money(v.price)} <del>{money(v.mrp)}</del>
            </h3>
            <div
              className="rich-desc"
              dangerouslySetInnerHTML={{
                __html: String(p.description || "")
                  .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
                  .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
                  .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
                  .replace(/javascript:/gi, ""),
              }}
            />
            <p>
              {[p.fabric, p.colour, p.length].filter(Boolean).join(" · ")}
            </p>
            <p>
              {v.sku} · {v.stock} in stock · {p.care}
            </p>
            {p.variants.map((x: any, i: number) => (
              <button
                key={x.sku}
                className={v === x ? "solid" : "outline"}
                onClick={() => {
                  select(i);
                  if (x.image_url) {
                    const imgIdx = p.images.indexOf(x.image_url);
                    if (imgIdx >= 0) zoom(imgIdx);
                  }
                }}
              >
                {x.colour &&
                p.variants.some((y: any) => y.colour && y.colour !== x.colour)
                  ? `${x.colour} · ${x.size}`
                  : x.size}
              </button>
            ))}
            <hr />
            <button
              className="solid"
              disabled={!v.stock}
              onClick={() => add(p, index)}
            >
              {t("Add to bag", "பையில் சேர்")}
            </button>{" "}
            <button
              className="outline"
              disabled={!v.stock}
              onClick={() => add(p, index, true)}
            >
              {t("Buy now", "உடனே வாங்க")}
            </button>{" "}
            <button aria-label="Save product" onClick={() => heart(p.id)}>
              <Heart fill={wishlist.includes(p.id) ? "currentColor" : "none"} />
            </button>
            <p>
              <input
                placeholder="Delivery PIN code"
                value={pin}
                maxLength={6}
                onChange={(e) => check(e.target.value)}
              />
              {pin &&
                (/^[1-9]\d{5}$/.test(pin) &&
                (!shipping.pins.length || shipping.pins.includes(pin))
                  ? " Serviceable"
                  : " Check PIN")}
            </p>
            <p>{s.returns}</p>
            <h3>Reviews</h3>
            {reviews
              .filter((r) => r.product_id === p.id)
              .map((r, i) => (
                <p key={i}>
                  {r.rating}★ {r.body}
                </p>
              ))}
            {uid && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const a = new FormData(e.currentTarget);
                  const { error } = await client!.from("reviews").insert({
                    product_id: p.id,
                    body: a.get("body"),
                    rating: Number(a.get("rating")),
                  });
                  alert(
                    error ? "Unable to submit" : "Submitted for moderation",
                  );
                }}
              >
                <input required name="body" placeholder="Your review" />
                <select name="rating">
                  {[5, 4, 3, 2, 1].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                <button>Submit</button>
              </form>
            )}
          </div>
        </div>
        <h2>Related products</h2>
        {cards(
          products
            .filter((x) => x.group_name === p.group_name && x !== p)
            .slice(0, 4),
        )}
      </>
    );
  }
  const categories = Object.keys(groups),
    names: Record<string, string> = {
      Sarees: "சேலைகள்",
      Chudidars: "சுடிதார்கள்",
      "Kids Wear": "குழந்தைகள்",
      "New Arrivals": "புதிய வரவுகள்",
      "Best Sellers": "சிறந்தவை",
      Bridal: "மணமகள்",
      Festival: "பண்டிகை",
      Offers: "சலுகைகள்",
    };
  const label = (x: string) => (ta ? names[x] || x : x);
  return (
    <>
      <div className="announcement">
        ✧　
        {ta && s.announcement.startsWith("Complimentary")
          ? "₹2,000க்கு மேல் இலவச டெலிவரி"
          : s.announcement}
        　✧
      </div>
      <header>
        <button
          className="mobile"
          aria-label="Menu"
          onClick={() => expand(menu ? "" : "all")}
        >
          <Menu />
        </button>
        <Link
          className="brand"
          href="/"
          onClick={() => {
            list(false);
            search("");
            expand("");
          }}
        >
          {s.logo ? (
            <img src={s.logo} alt="Sri Shivani Silks" />
          ) : (
            <>
              <Flower2 />
              <span>
                {t("SRI SHIVANI", "ஸ்ரீ சிவானி")}
                <small>— {t("SILKS", "சில்க்ஸ்")} —</small>
              </span>
            </>
          )}
        </Link>
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault();
            go(query);
          }}
        >
          <input
            aria-label="Search"
            placeholder={t("Search sarees, chudidars and more…", "தேடுங்கள்…")}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <button aria-label="Find">
            <Search size={21} />
          </button>
        </form>
        <button
          className="lang"
          onClick={() => {
            localStorage.setItem("lang", ta ? "en" : "ta");
            lang(!ta);
          }}
        >
          {t("தமிழ்", "English")}
        </button>
        {[UserRound, Heart, ShoppingBag].map((Icon, i) => (
          <button
            className="relative"
            key={i}
            aria-label={["Account", "Saved", "Bag"][i]}
            onClick={() => show(["Account", "Saved", "Bag"][i])}
          >
            <Icon strokeWidth={1.5} />
            {i > 0 && (
              <b>
                {i === 1
                  ? wishlist.length
                  : lines.reduce((n, l) => n + l.qty, 0)}
              </b>
            )}
          </button>
        ))}
      </header>
      <nav className={menu ? "opened" : ""}>
        {[...categories, "New Arrivals", "Bridal", "Offers"].map((x) => (
          <div key={x}>
            <button
              onClick={() => (groups[x] ? expand(menu === x ? "" : x) : go(x))}
            >
              {label(x)} {groups[x] && <ChevronDown size={14} />}
            </button>
            {menu === x && (
              <aside>
                {[x, ...groups[x]].map((y) => (
                  <button key={y} onClick={() => go(y)}>
                    {x === y ? "All " : ""}
                    {label(y)}
                  </button>
                ))}
              </aside>
            )}
          </div>
        ))}
      </nav>
      {listing ? (
        <main>
          <h2>
            {query || "All styles"} · {results.length}
          </h2>
          <div className="filters">
            {Object.keys(initial).map((k) => {
              const options: Record<string, string[]> = {
                Category: products.map((p) => p.category),
                Fabric: products.map((p) => p.fabric),
                Colour: products.map((p) => p.colour),
                Size: products.flatMap((p) => p.variants.map((v) => v.size)),
                Sort: ["Price ↑", "Price ↓"],
                Stock: ["Available"],
              };
              function update(v: string) {
                set({ ...f, [k]: v });
                paginate(0);
              }
              const value = f[k as keyof typeof f];
              return options[k] ? (
                <select
                  key={k}
                  aria-label={k}
                  value={value}
                  onChange={(e) => update(e.target.value)}
                >
                  <option value="">{k}</option>
                  {[...new Set(options[k])].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              ) : (
                <input
                  key={k}
                  min="0"
                  type="number"
                  placeholder={k + (k === "Discount" ? " %" : " ₹")}
                  value={value}
                  onChange={(e) => update(e.target.value)}
                />
              );
            })}
            <button onClick={() => go("")}>Clear all</button>
          </div>
          {cards(results.slice(page * 8, page * 8 + 8))}
          {results.length > 8 && (
            <>
              <button disabled={!page} onClick={() => paginate(page - 1)}>
                Previous
              </button>{" "}
              {page + 1}{" "}
              <button
                disabled={(page + 1) * 8 >= results.length}
                onClick={() => paginate(page + 1)}
              >
                Next
              </button>
            </>
          )}
        </main>
      ) : detail ? (
        <main>{details(detail)}</main>
      ) : (
        <>
          <section className="hero">
            <img src={b.image} alt={b.subtitle} />
            <div className="copy">
              <div>── ✧ ──</div>
              <span>{b.subtitle}</span>
              <h1>{ta && slide === 0 ? "மணமகள் சேலைகள்" : b.title}</h1>
              <p>Elegance Woven in Tradition</p>
              <button onClick={() => go(b.filter)}>
                {t("Shop collection", "வாங்குங்கள்")}　→
              </button>
            </div>
            {[-1, 1].map((n) => (
              <button
                aria-label={n < 0 ? "Previous banner" : "Next banner"}
                key={n}
                className={n < 0 ? "prev" : "next"}
                onClick={() =>
                  move((slide + n + banners.length) % banners.length)
                }
              >
                {n < 0 ? <ChevronLeft /> : <ChevronRight />}
              </button>
            ))}
            <div className="dots">
              {banners.map((_, i) => (
                <button
                  aria-label={"Banner " + (i + 1)}
                  key={i}
                  className={i === slide ? "on" : ""}
                  onClick={() => move(i)}
                />
              ))}
            </div>
          </section>
          <main>
            <h2>{t("Shop by Category", "வகைகள்")}</h2>
            <div className="categories">
              {[...categories, "Bridal", "Festival", "Cotton"].map((x, i) => {
                const p = products.filter((p) => matches(p, x));
                return p.length ? (
                  <button key={x} onClick={() => go(x)}>
                    <img
                      src={p[i === 4 ? Math.min(3, p.length - 1) : 0].images[0]}
                      alt=""
                    />
                    {label(x)}
                  </button>
                ) : null;
              })}
            </div>
            {["Fabric", "Price"].map((x, i) => (
              <div className="chips" key={x}>
                Shop by {x}
                {(i
                  ? ["2000", "5000", "10000"]
                  : [...new Set(products.map((p) => p.fabric))]
                ).map((v) => (
                  <button
                    key={v}
                    onClick={() => {
                      go(i ? "" : v);
                      if (i) set({ ...initial, Max: v });
                    }}
                  >
                    {i ? "Up to ₹" : ""}
                    {v}
                  </button>
                ))}
              </div>
            ))}
            {s.sections.map((x) => {
              const rows = products.filter((p) => matches(p, x));
              return rows.length ? (
                <section key={x}>
                  <h2>{label(x)}</h2>
                  {cards(rows.slice(0, 4))}
                  <button className="more" onClick={() => go(x)}>
                    View all →
                  </button>
                </section>
              ) : null;
            })}
            <h2>Customer reviews</h2>
            {reviews.length ? (
              reviews.slice(0, 5).map((r, i) => (
                <p key={i}>
                  {r.rating} ★ {r.body}
                </p>
              ))
            ) : (
              <center>Be the first to review your purchase.</center>
            )}
          </main>
        </>
      )}
      <footer>
        <h3>ஸ்ரீ சிவானி சில்க்ஸ்</h3>
        <p>{s.contact}</p>
        <p>{s.returns}</p>
        {client ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api("subscribe", {
                  email: new FormData(e.currentTarget).get("email"),
                });
                alert("Subscribed");
              } catch {
                alert("Unable to subscribe");
              }
            }}
          >
            <input
              name="email"
              type="email"
              placeholder="Your email"
              required
            />
            <button>Subscribe</button>
          </form>
        ) : (
          <p>Preview catalogue · Accounts and checkout require Supabase</p>
        )}
        <a href="/admin">Store administration</a>
      </footer>
      {s.whatsapp && (
        <a className="wa" href={"https://wa.me/" + s.whatsapp}>
          <MessageCircle />
        </a>
      )}
      <dialog ref={dialog} onCancel={() => show("")}>
        <button
          className="float-right"
          aria-label="Close"
          onClick={() => show("")}
        >
          <X />
        </button>
        <h3>{panel}</h3>
        {panel === "Quick view" && item && details(item)}
        {panel === "Saved" &&
          (wishlist.length
            ? cards(products.filter((x) => wishlist.includes(x.id)))
            : "Your wishlist is empty.")}
        {panel === "Bag" &&
          (lines.length ? (
            <>
              {lines.map((l) => (
                <div key={l.sku} className="line">
                  <img width="55" src={l.p.images[0]} alt="" />
                  {l.p.name} · {l.size}
                  <button onClick={() => change(l.sku, l.qty - 1)}>−</button>
                  {l.qty}
                  <button
                    disabled={l.qty >= l.stock}
                    onClick={() => change(l.sku, l.qty + 1)}
                  >
                    +
                  </button>
                  {money(l.price * l.qty)}
                  <button aria-label="Remove" onClick={() => change(l.sku, 0)}>
                    <X />
                  </button>
                </div>
              ))}
              <h3>
                Subtotal {money(lines.reduce((n, l) => n + l.price * l.qty, 0))}
              </h3>
              <button className="solid" onClick={() => show("Checkout")}>
                {t("Checkout", "கட்டணம்")}
              </button>
            </>
          ) : (
            "Your bag is empty."
          ))}
        {(["Account", "Reset"].includes(panel) ||
          (panel === "Checkout" && !uid)) && (
          <Account uid={uid} reset={panel === "Reset"} show={show} />
        )}
        {panel === "Checkout" && uid && (
          <Checkout
            uid={uid}
            items={cart}
            lines={lines}
            cod={shipping.cod}
            done={async () => {
              await client!.from("cart_items").delete().eq("owner", uid);
              localStorage.removeItem("cart");
              bag({});
            }}
            onTrackOrder={() => show("Account")}
            onContinue={() => show("")}
          />
        )}
        {msg}
      </dialog>
    </>
  );
}
