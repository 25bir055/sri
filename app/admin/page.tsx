"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Bell,
  Boxes,
  CheckCircle2,
  CreditCard,
  FolderTree,
  LayoutDashboard,
  Mail,
  Menu,
  Package,
  PlusCircle,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  TrendingUp,
  Truck,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { client } from "../db";
import { money } from "../data";
import {
  OrderVolumeChart,
  SalesTrendChart,
  type DailyPoint,
  type StatusPoint,
} from "./charts";
import ProductsList from "./ProductsList";
import ProductEditor from "./ProductEditor";
import OrdersManager from "./OrdersManager";
import CustomersManager, { type AdminCustomer } from "./CustomersManager";
import {
  NotificationsCentrePanel,
  PaymentSettingsPanel,
  ShippingSettingsPanel,
  StoreSettingsPanel,
} from "./OperationsPanels";
import type { AdminProductForm, AdminProductRow, AdminSectionKey } from "./types";
import { emptyProductForm, rowToProductForm } from "./utils";

const NAV_GROUPS: {
  label: string;
  items: {
    key: AdminSectionKey;
    label: string;
    icon: React.ComponentType<{ size?: number }>;
  }[];
}[] = [
  {
    label: "OVERVIEW",
    items: [
      { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
      { key: "analytics", label: "Analytics", icon: BarChart3 },
      { key: "sales_reports", label: "Sales Reports", icon: TrendingUp },
    ],
  },
  {
    label: "CATALOGUE",
    items: [
      { key: "all_products", label: "All Products", icon: Package },
      { key: "add_product", label: "Add Product", icon: PlusCircle },
      { key: "categories", label: "Categories", icon: FolderTree },
      { key: "collections", label: "Collections", icon: Sparkles },
      { key: "inventory", label: "Inventory", icon: Boxes },
      { key: "low_stock", label: "Low Stock Products", icon: AlertTriangle },
    ],
  },
  {
    label: "ORDER MANAGEMENT",
    items: [
      { key: "orders_confirmed", label: "All Confirmed Orders", icon: ShoppingBag },
      { key: "orders_new_paid", label: "New Paid Orders", icon: CheckCircle2 },
      { key: "orders_packing", label: "Packing", icon: Package },
      { key: "orders_ready", label: "Ready to Ship", icon: Boxes },
      { key: "orders_shipped", label: "Shipped Orders", icon: Truck },
      { key: "orders_out", label: "Out for Delivery", icon: Truck },
      { key: "orders_delivered", label: "Delivered Orders", icon: CheckCircle2 },
      { key: "orders_cancellations", label: "Cancellation Requests", icon: AlertTriangle },
      { key: "orders_cancelled", label: "Cancelled Orders", icon: X },
      { key: "return_requests", label: "Returns & Refunds", icon: RotateCcw },
    ],
  },
  {
    label: "CUSTOMER MANAGEMENT",
    items: [
      { key: "customers", label: "All Customers", icon: Users },
      { key: "reviews", label: "Customer Reviews", icon: Star },
    ],
  },
  {
    label: "DELIVERY MANAGEMENT",
    items: [
      { key: "shipments", label: "Shipments", icon: Truck },
      { key: "delivery_partners", label: "Delivery Partners", icon: Users },
      { key: "qr_management", label: "QR Code Management", icon: QrCode },
      { key: "delivery_history", label: "Delivery History", icon: CheckCircle2 },
    ],
  },
  {
    label: "MARKETING",
    items: [
      { key: "banners", label: "Homepage Banners", icon: Sparkles },
      { key: "coupons", label: "Coupons", icon: Tag },
      { key: "special_offers", label: "Special Offers", icon: Tag },
      { key: "newsletter_subscribers", label: "Newsletter", icon: Mail },
    ],
  },
  {
    label: "NOTIFICATIONS",
    items: [
      { key: "notifications_centre", label: "Notification Centre", icon: Bell },
      { key: "notification_settings", label: "Notification Settings", icon: Settings },
    ],
  },
  {
    label: "SETTINGS",
    items: [
      { key: "store_settings", label: "Store Settings", icon: Settings },
      { key: "shipping_settings", label: "Shipping Settings", icon: Truck },
      { key: "payment_settings", label: "Payment Settings", icon: CreditCard },
      { key: "admin_profile", label: "Admin Profile", icon: UserCheck },
      { key: "roles_permissions", label: "Roles & Permissions", icon: ShieldCheck },
    ],
  },
];

type Toast = {
  id: string;
  kind: "success" | "error" | "info";
  text: string;
};

function playChime() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 880;
    gain.gain.value = 0.06;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.16);
  } catch {
    // ignore browser audio autoplay restrictions
  }
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="h-28 animate-pulse rounded-xl border border-[#eadfd6] bg-white p-5"
          >
            <div className="h-3 w-24 rounded bg-[#f3ebe4]" />
            <div className="mt-4 h-7 w-32 rounded bg-[#eadfd6]" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="h-72 animate-pulse rounded-xl border border-[#eadfd6] bg-white p-5" />
        <div className="h-72 animate-pulse rounded-xl border border-[#eadfd6] bg-white p-5" />
      </div>
    </div>
  );
}

export default function Admin() {
  const [checking, setChecking] = useState(true);
  const [allowed, allow] = useState(false);
  const [adminEmail, setAdminEmail] = useState("");
  const [loginMsg, setLoginMsg] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [section, setSection] = useState<AdminSectionKey>("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");

  const [orders, setOrders] = useState<any[]>([]);
  const [products, setProducts] = useState<AdminProductRow[]>([]);
  const [categories, setCategories] = useState<{ name: string; parent: string | null }[]>([]);
  const [collections, setCollections] = useState<{ name: string; tag: string }[]>([]);
  const [inventory, setInventory] = useState<any[]>([]);
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [shipments, setShipments] = useState<any[]>([]);
  const [staff, setStaff] = useState<any[]>([]);
  const [attempts, setAttempts] = useState<any[]>([]);
  const [banners, setBanners] = useState<any[]>([]);
  const [coupons, setCoupons] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [returns, setReturns] = useState<any[]>([]);
  const [cancellations, setCancellations] = useState<any[]>([]);
  const [subscribers, setSubscribers] = useState<any[]>([]);
  const [storeSettings, setStoreSettings] = useState<Record<string, any>>({});
  const [shippingSettings, setShippingSettings] = useState<Record<string, any>>({});
  const [notifData, setNotifData] = useState<any>({
    notifications: [],
    outbox: [],
    preferences: {},
    integrations: {},
  });

  const [editorForm, setEditorForm] = useState<AdminProductForm>(() => emptyProductForm());
  const [rev, refresh] = useState(0);
  const [rangeDays, setRangeDays] = useState<7 | 30 | 0>(30);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [realtimeState, setRealtimeState] = useState("Connecting");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [bellOpen, setBellOpen] = useState(false);

  // Simple inline add-form states for marketing/catalogue tabs
  const [newCoupon, setNewCoupon] = useState({ code: "", percent: "10", expires: "" });
  const [newBanner, setNewBanner] = useState({ title: "", subtitle: "", filter: "Bridal", image: "/hero.webp" });
  const [newCollection, setNewCollection] = useState({ name: "", tag: "" });
  const [newCat, setNewCat] = useState({ name: "", parent: "" });
  const [newStaffId, setNewStaffId] = useState("");
  const [newStaffRole, setNewStaffRole] = useState("delivery_staff");

  const notify = useCallback((kind: Toast["kind"], text: string) => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev.slice(-3), { id, kind, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  useEffect(() => {
    if (!client) {
      allow(false);
      setChecking(false);
      return;
    }
    let alive = true;
    const verifyRole = async () => {
      try {
        const {
          data: { session },
        } = await client!.auth.getSession();
        if (!alive) return;
        setAdminEmail(session?.user?.email || "");
        if (!session?.user) {
          allow(false);
          setChecking(false);
          return;
        }
        const { data } = await client!.rpc("is_admin");
        if (!alive) return;
        allow(data === true);
      } catch {
        if (alive) allow(false);
      } finally {
        if (alive) setChecking(false);
      }
    };
    verifyRole();
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      if (!alive) return;
      setAdminEmail(session?.user?.email || "");
      if (!session?.user) {
        allow(false);
        setChecking(false);
      } else {
        setChecking(true);
        verifyRole();
      }
    });
    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!allowed || !client) return;
    let alive = true;
    setLoadingData(true);

    async function loadAll() {
      const token = (await client!.auth.getSession()).data.session?.access_token;
      const authHeaders = { Authorization: "Bearer " + token };
      const safeJson = async (p: Promise<Response>) => {
        try {
          const r = await p;
          return r.ok ? r.json() : {};
        } catch {
          return {};
        }
      };

      const [
        ordRes,
        invRes,
        banRes,
        cpnRes,
        revRes,
        retRes,
        canRes,
        subRes,
        stRes,
        shRes,
        prodBundle,
        custBundle,
        shipBundle,
        notifBundle,
      ] = await Promise.all([
        client!.from("orders").select("*, order_items(*)").order("created_at", { ascending: false }),
        client!.from("inventory").select("*").order("sku"),
        client!.from("banners").select("*").order("id"),
        client!.from("coupons").select("*").order("created_at", { ascending: false }),
        client!.from("reviews").select("*").order("created_at", { ascending: false }),
        client!.from("return_requests").select("*").order("created_at", { ascending: false }),
        client!.from("cancellation_requests").select("*").order("created_at", { ascending: false }),
        client!.from("newsletter_subscribers").select("*").order("created_at", { ascending: false }),
        client!.from("store_settings").select("*").eq("id", 1).maybeSingle(),
        client!.from("shipping_settings").select("*").eq("id", 1).maybeSingle(),
        safeJson(fetch("/api/admin/products", { headers: authHeaders })),
        safeJson(fetch("/api/admin/customers", { headers: authHeaders })),
        safeJson(fetch("/api/admin/shipments", { headers: authHeaders })),
        safeJson(fetch("/api/admin/notifications", { headers: authHeaders })),
      ]);

      if (!alive) return;
      setOrders(ordRes.data || []);
      setInventory(invRes.data || []);
      setBanners(banRes.data || []);
      setCoupons(cpnRes.data || []);
      setReviews(revRes.data || []);
      setReturns(retRes.data || []);
      setCancellations(canRes.data || []);
      setSubscribers(subRes.data || []);
      setStoreSettings(stRes.data?.data || {});
      setShippingSettings(shRes.data || {});
      setProducts(prodBundle.products || []);
      setCategories(prodBundle.categories || []);
      setCollections(prodBundle.collections || []);
      setCustomers(custBundle.customers || []);
      setShipments(shipBundle.shipments || []);
      setStaff(shipBundle.staff || []);
      setAttempts(shipBundle.attempts || []);
      if (notifBundle.notifications) setNotifData(notifBundle);
      setNowMs(Date.now());
    }

    loadAll()
      .catch(() => notify("error", "Some data could not be loaded."))
      .finally(() => {
        if (alive) setLoadingData(false);
      });

    return () => {
      alive = false;
    };
  }, [allowed, rev, notify]);

  useEffect(() => {
    if (!allowed || !client) return;
    const channel = client
      .channel("admin-live-sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        (payload) => {
          const ord = payload.new as any;
          if (ord && ["paid", "cod"].includes(ord.payment) && ord.status === "confirmed") {
            notify("info", `NEW PAID ORDER: #${String(ord.id).slice(0, 8)} · ${money(ord.total || 0)}`);
            if (notifData?.preferences?.sound_enabled) playChime();
          }
          refresh((r) => r + 1);
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "inventory" },
        () => refresh((r) => r + 1),
      )
      .subscribe((status) => {
        setRealtimeState(status === "SUBSCRIBED" ? "Live" : status);
      });

    return () => {
      client?.removeChannel(channel);
    };
  }, [allowed, notify, notifData?.preferences?.sound_enabled]);

  const stats = useMemo(() => {
    const dailyMap: Record<string, { revenue: number; orders: number }> = {};
    const statusMap: Record<string, number> = {
      confirmed: 0,
      packing: 0,
      ready_to_ship: 0,
      shipped: 0,
      out_for_delivery: 0,
      delivered: 0,
      cancelled: 0,
    };

    let totalRevenue = 0;
    let todayRevenue = 0;
    let monthRevenue = 0;
    let refundAmount = 0;
    let successfulOrders = 0;

    const todayStr = new Date(nowMs).toISOString().slice(0, 10);
    const monthStr = todayStr.slice(0, 7);
    const cutoff = rangeDays > 0 ? nowMs - rangeDays * 24 * 60 * 60 * 1000 : 0;

    for (const o of orders) {
      if (o.payment === "refunded") refundAmount += o.total || 0;
      const isPaid = o.payment === "paid" || (o.payment === "cod" && o.status === "delivered");
      const isConfirmedQueue = ["paid", "cod"].includes(o.payment);
      if (isConfirmedQueue && statusMap[o.status] !== undefined) {
        statusMap[o.status] += 1;
      }
      if (isPaid && o.status !== "cancelled") {
        successfulOrders++;
        totalRevenue += o.total || 0;
        const day = String(o.created_at || "").slice(0, 10);
        if (day === todayStr) todayRevenue += o.total || 0;
        if (day.startsWith(monthStr)) monthRevenue += o.total || 0;
      }

      const ts = new Date(o.created_at).getTime();
      if (cutoff && ts < cutoff) continue;
      const day = String(o.created_at || "").slice(0, 10);
      if (!day) continue;
      if (!dailyMap[day]) dailyMap[day] = { revenue: 0, orders: 0 };
      if (isConfirmedQueue) dailyMap[day].orders += 1;
      if (isPaid && o.status !== "cancelled") dailyMap[day].revenue += o.total || 0;
    }

    const dailySeries: DailyPoint[] = Object.keys(dailyMap)
      .sort()
      .map((date) => ({
        date,
        label: date.slice(5),
        revenue: dailyMap[date].revenue,
        orders: dailyMap[date].orders,
      }));

    const statusSeries: StatusPoint[] = Object.entries(statusMap).map(
      ([status, count]) => ({ status: status.replaceAll("_", " "), count }),
    );

    const lowStock = inventory.filter((x) => x.stock > 0 && x.stock < 5);
    const outOfStock = inventory.filter((x) => x.stock <= 0);
    const newCustomersToday = customers.filter((c) =>
      String(c.created_at || "").startsWith(todayStr),
    ).length;

    return {
      todayRevenue,
      totalRevenue,
      monthRevenue,
      refundAmount,
      successfulOrders,
      newPaidOrders: orders.filter((o) => o.payment === "paid" && o.status === "confirmed").length,
      packingCount: statusMap.packing,
      readyCount: statusMap.ready_to_ship,
      shippedCount: statusMap.shipped,
      deliveredCount: statusMap.delivered,
      cancelledCount: statusMap.cancelled,
      lowStock,
      outOfStock,
      pendingReturns: returns.filter((r) => r.status === "requested").length,
      dailySeries,
      statusSeries,
      newCustomersToday,
    };
  }, [orders, inventory, customers, returns, rangeDays, nowMs]);

  const unreadAlerts = useMemo(
    () => (notifData.notifications || []).filter((n: any) => !n.read).length,
    [notifData.notifications],
  );

  if (checking) {
    return (
      <div className="min-h-screen bg-[#fffdfa] p-6 md:p-10">
        <div className="mx-auto max-w-7xl">
          <div className="mb-6 h-8 w-56 animate-pulse rounded bg-[#eadfd6]" />
          <DashboardSkeleton />
        </div>
      </div>
    );
  }

  if (!allowed || !client) {
    return (
      <main className="mx-auto max-w-md px-4 py-16">
        <div className="space-y-4 rounded-xl border border-[#eadfd6] bg-white p-6 text-center shadow-xs">
          <h2 className="font-serif text-2xl font-semibold text-[#800020]">
            Administrator access required
          </h2>
          {!client ? (
            <p className="text-sm text-[#766967]">
              Supabase is not configured in <code>.env.local</code>.
            </p>
          ) : adminEmail ? (
            <div className="space-y-3 text-sm text-[#421521]">
              <p>
                Signed in as <strong>{adminEmail}</strong>, which does not have
                administrator privileges.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                <button
                  type="button"
                  className="solid text-xs"
                  onClick={() => client!.auth.signOut()}
                >
                  Sign out &amp; switch account
                </button>
                <Link className="outline inline-block text-xs" href="/">
                  Back to store
                </Link>
              </div>
            </div>
          ) : (
            <form
              className="stack text-left"
              onSubmit={async (e) => {
                e.preventDefault();
                setSigningIn(true);
                setLoginMsg("");
                const a = new FormData(e.currentTarget);
                const { error } = await client!.auth.signInWithPassword({
                  email: String(a.get("email") || "").trim(),
                  password: String(a.get("password") || ""),
                });
                if (error) setLoginMsg(error.message);
                setSigningIn(false);
              }}
            >
              <p className="text-center text-xs text-[#766967]">
                Sign in with your administrator account to open the dashboard.
              </p>
              <input name="email" type="email" required placeholder="Admin email" />
              <input
                name="password"
                type="password"
                required
                minLength={8}
                placeholder="Password"
              />
              <button className="solid" disabled={signingIn}>
                {signingIn ? "Signing in…" : "Sign in to Admin"}
              </button>
              {loginMsg && (
                <p className="text-center text-xs text-red-700">{loginMsg}</p>
              )}
              <div className="pt-1 text-center">
                <Link className="text-xs text-[#800020] underline" href="/">
                  Sign in at the store
                </Link>
              </div>
            </form>
          )}
        </div>
      </main>
    );
  }

  const db = client;
  const isEditorView = section === "add_product" || section === "edit_product";
  const orderFilterMap: Record<string, string> = {
    orders_confirmed: "confirmed_all",
    orders_new_paid: "new_paid",
    orders_packing: "packing",
    orders_ready: "ready_to_ship",
    orders_shipped: "shipped",
    orders_out: "out_for_delivery",
    orders_delivered: "delivered",
    orders_cancellations: "cancellations",
    orders_cancelled: "cancelled",
  };

  return (
    <div className="min-h-screen bg-[#fffdfa] text-[#222]">
      {/* Mobile top bar */}
      <div className="flex items-center justify-between border-b border-[#eadfd6] bg-white px-4 py-3 lg:hidden">
        <button
          type="button"
          aria-label="Toggle admin menu"
          className="rounded-md border border-[#eadfd6] p-2 text-[#800020]"
          onClick={() => setSidebarOpen(!sidebarOpen)}
        >
          <Menu size={18} />
        </button>
        <span className="font-serif text-base font-semibold text-[#800020]">
          Sri Shivani Silks · Admin
        </span>
        <button
          type="button"
          onClick={() => setSection("notifications_centre")}
          className="relative p-1.5 text-[#800020]"
        >
          <Bell size={18} />
          {unreadAlerts > 0 && (
            <span className="absolute -top-0.5 -right-0.5 rounded-full bg-[#800020] px-1 text-[10px] text-white">
              {unreadAlerts}
            </span>
          )}
        </button>
      </div>

      <div className="flex min-h-screen">
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-30 bg-black/40 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-40 w-68 shrink-0 overflow-y-auto border-r border-[#eadfd6] bg-[#fffaf2] p-5 transition-transform lg:sticky lg:top-0 lg:block lg:h-screen lg:translate-x-0 ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="font-serif text-lg font-semibold text-[#800020]">
                SRI SHIVANI
              </p>
              <p className="text-[11px] tracking-widest text-[#766967]">
                MERCHANT ADMIN
              </p>
            </div>
            <button
              type="button"
              aria-label="Close sidebar"
              className="lg:hidden"
              onClick={() => setSidebarOpen(false)}
            >
              <X size={18} />
            </button>
          </div>

          <Link
            href="/"
            className="mb-5 flex items-center gap-2 rounded-lg border border-[#eadfd6] bg-white px-3 py-2 text-xs font-medium text-[#800020] hover:bg-[#fff8e7]"
          >
            <ArrowLeft size={14} /> Back to Storefront
          </Link>

          <div className="space-y-5">
            {NAV_GROUPS.map((group) => (
              <div key={group.label}>
                <p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-wider text-[#766967]">
                  {group.label}
                </p>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active =
                      section === item.key ||
                      (section === "edit_product" && item.key === "all_products");
                    const badge =
                      item.key === "orders_new_paid" && stats.newPaidOrders > 0
                        ? stats.newPaidOrders
                        : item.key === "orders_cancellations" &&
                            orders.filter((o) => o.status === "cancellation_requested").length > 0
                          ? orders.filter((o) => o.status === "cancellation_requested").length
                          : item.key === "low_stock" && stats.lowStock.length + stats.outOfStock.length > 0
                          ? stats.lowStock.length + stats.outOfStock.length
                          : item.key === "notifications_centre" && unreadAlerts > 0
                            ? unreadAlerts
                            : null;
                    return (
                      <button
                        type="button"
                        key={item.key}
                        onClick={() => {
                          if (item.key === "add_product") {
                            const main =
                              categories.find((c) => !c.parent && c.name === "Sarees")?.name ||
                              categories.find((c) => !c.parent)?.name ||
                              "Sarees";
                            const sub = categories.find((c) => c.parent === main)?.name || main;
                            setEditorForm(emptyProductForm(sub, main));
                          }
                          setSection(item.key);
                          setSidebarOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium transition ${
                          active
                            ? "bg-[#800020] text-white shadow-xs"
                            : "text-[#421521] hover:bg-[#f3e8df]"
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <Icon size={15} />
                          {item.label}
                        </span>
                        {badge !== null && (
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                              active ? "bg-white/20 text-white" : "bg-[#800020]/10 text-[#800020]"
                            }`}
                          >
                            {badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
          {!isEditorView && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[#eadfd6] pb-4">
              <div>
                <h1 className="font-serif text-2xl font-semibold capitalize text-[#650f21]">
                  {section.replaceAll("_", " ")}
                </h1>
                <p className="text-xs text-[#766967]">
                  Sri Shivani Silks · {adminEmail}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative hidden sm:block">
                  <Search
                    size={13}
                    className="absolute top-1/2 left-2.5 -translate-y-1/2 text-[#766967]"
                  />
                  <input
                    value={globalSearch}
                    onChange={(e) => setGlobalSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && globalSearch.trim()) {
                        setSection("all_products");
                      }
                    }}
                    placeholder="Quick jump…"
                    className="w-44 rounded-lg border border-[#eadfd6] bg-white py-1.5 pr-3 pl-7 text-xs"
                  />
                </div>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setBellOpen(!bellOpen)}
                    className="relative rounded-lg border border-[#eadfd6] bg-white p-2 text-[#800020]"
                    aria-label="Notifications"
                  >
                    <Bell size={15} />
                    {unreadAlerts > 0 && (
                      <span className="absolute -top-1 -right-1 rounded-full bg-[#800020] px-1.5 text-[10px] font-bold text-white">
                        {unreadAlerts}
                      </span>
                    )}
                  </button>
                  {bellOpen && (
                    <div className="absolute right-0 z-50 mt-2 w-80 rounded-xl border border-[#eadfd6] bg-white p-3 shadow-xl text-xs">
                      <div className="mb-2 flex items-center justify-between font-semibold text-[#800020]">
                        <span>Notifications ({unreadAlerts} unread)</span>
                        <button
                          type="button"
                          onClick={() => {
                            setBellOpen(false);
                            setSection("notifications_centre");
                          }}
                          className="underline"
                        >
                          View all
                        </button>
                      </div>
                      <div className="max-h-64 divide-y divide-[#eadfd6] overflow-y-auto">
                        {(notifData.notifications || []).slice(0, 6).map((n: any) => (
                          <button
                            type="button"
                            key={n.id}
                            onClick={() => {
                              setBellOpen(false);
                              setSection(
                                n.event_type === "cancellation_requested"
                                  ? "orders_cancellations"
                                  : "orders_confirmed",
                              );
                            }}
                            className="block w-full py-2 text-left hover:bg-[#fffaf2]"
                          >
                            <p className="font-semibold text-[#421521]">{n.title}</p>
                            <p className="text-[#766967]">{n.body}</p>
                          </button>
                        ))}
                        {!(notifData.notifications || []).length && (
                          <p className="py-4 text-center text-[#766967]">No alerts yet.</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#eadfd6] bg-white px-3 py-1 text-xs font-medium text-[#421521]">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      realtimeState === "Live" ? "animate-pulse bg-emerald-500" : "bg-amber-500"
                    }`}
                  />
                  {realtimeState}
                </span>

                <button
                  type="button"
                  onClick={() => refresh((r) => r + 1)}
                  className="outline inline-flex items-center gap-1 text-xs"
                >
                  <RefreshCw size={13} /> Refresh
                </button>
              </div>
            </div>
          )}

          {loadingData && !orders.length && !products.length ? (
            <DashboardSkeleton />
          ) : ["dashboard", "analytics", "sales_reports"].includes(section) ? (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                {[
                  { label: "Today's Revenue", val: money(stats.todayRevenue), cls: "text-[#800020]" },
                  { label: "Monthly Revenue", val: money(stats.monthRevenue), cls: "text-[#800020]" },
                  { label: "Total Revenue", val: money(stats.totalRevenue), cls: "text-[#421521]" },
                  { label: "Paid Orders", val: stats.successfulOrders, cls: "text-emerald-700" },
                  { label: "New Paid Queue", val: stats.newPaidOrders, cls: "text-blue-700" },
                  { label: "Customers", val: `${customers.length} (+${stats.newCustomersToday})`, cls: "text-[#421521]" },
                ].map((k) => (
                  <div key={k.label} className="rounded-xl border border-[#eadfd6] bg-white p-4 shadow-xs">
                    <p className="text-[11px] font-medium uppercase text-[#766967]">{k.label}</p>
                    <p className={`mt-1.5 font-serif text-xl font-semibold ${k.cls}`}>{k.val}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: "Packing / Ready", val: `${stats.packingCount} / ${stats.readyCount}` },
                  { label: "Shipped / Delivered", val: `${stats.shippedCount} / ${stats.deliveredCount}` },
                  { label: "Low / Out of Stock", val: `${stats.lowStock.length} / ${stats.outOfStock.length}` },
                  { label: "Pending Returns / Refunds", val: `${stats.pendingReturns} / ${money(stats.refundAmount)}` },
                ].map((k) => (
                  <div key={k.label} className="rounded-xl border border-[#eadfd6] bg-[#fffaf2] p-3.5 text-xs">
                    <p className="text-[#766967]">{k.label}</p>
                    <p className="mt-1 font-semibold text-[#421521]">{k.val}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <div className="rounded-xl border border-[#eadfd6] bg-white p-5 shadow-xs lg:col-span-2">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-serif text-lg font-semibold text-[#650f21]">
                        Verified Revenue Trend
                      </h3>
                      <p className="text-xs text-[#766967]">
                        Excludes unpaid and failed payment orders
                      </p>
                    </div>
                    <div className="flex gap-1 rounded-lg border border-[#eadfd6] bg-[#fffaf2] p-1 text-xs">
                      {([7, 30, 0] as const).map((d) => (
                        <button
                          type="button"
                          key={d}
                          onClick={() => setRangeDays(d)}
                          className={`rounded-md px-2.5 py-1 font-medium ${
                            rangeDays === d ? "bg-[#800020] text-white" : "text-[#421521]"
                          }`}
                        >
                          {d === 0 ? "All" : `${d}D`}
                        </button>
                      ))}
                    </div>
                  </div>
                  <SalesTrendChart data={stats.dailySeries} />
                </div>

                <div className="rounded-xl border border-[#eadfd6] bg-white p-5 shadow-xs">
                  <h3 className="mb-1 font-serif text-lg font-semibold text-[#650f21]">
                    Fulfillment Status
                  </h3>
                  <p className="mb-4 text-xs text-[#766967]">Confirmed order pipeline</p>
                  <OrderVolumeChart data={stats.statusSeries} />
                </div>
              </div>
            </div>
          ) : section === "all_products" ? (
            <ProductsList
              products={products}
              categories={categories}
              onAdd={() => {
                const main =
                  categories.find((c) => !c.parent && c.name === "Sarees")?.name ||
                  categories.find((c) => !c.parent)?.name ||
                  "Sarees";
                const sub = categories.find((c) => c.parent === main)?.name || main;
                setEditorForm(emptyProductForm(sub, main));
                setSection("add_product");
              }}
              onEdit={(p) => {
                setEditorForm(rowToProductForm(p, categories));
                setSection("edit_product");
              }}
              onRefresh={() => refresh((r) => r + 1)}
              notify={notify}
            />
          ) : isEditorView ? (
            <ProductEditor
              initialForm={editorForm}
              categories={categories}
              collections={collections}
              onCategoriesChange={setCategories}
              onBack={() => setSection("all_products")}
              onSaved={() => refresh((r) => r + 1)}
              notify={notify}
            />
          ) : orderFilterMap[section] ? (
            <OrdersManager
              key={section}
              orders={orders}
              shipments={shipments}
              cancellations={cancellations}
              staff={staff}
              initialFilter={orderFilterMap[section]}
              onRefresh={() => refresh((r) => r + 1)}
              notify={notify}
            />
          ) : section === "customers" ? (
            <CustomersManager
              customers={customers}
              onRefresh={() => refresh((r) => r + 1)}
              notify={notify}
            />
          ) : section === "inventory" || section === "low_stock" ? (
            <div className="space-y-4">
              <div className="divide-y divide-[#eadfd6] rounded-xl border border-[#eadfd6] bg-white shadow-xs">
                {(section === "low_stock"
                  ? inventory.filter((i) => i.stock < 5)
                  : inventory
                ).map((item) => (
                  <div key={item.sku} className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
                    <div>
                      <p className="font-mono font-semibold text-[#421521]">{item.sku}</p>
                      <span
                        className={`mt-1 inline-block rounded-full px-2 py-0.5 font-medium ${
                          item.stock <= 0
                            ? "bg-red-100 text-red-800"
                            : item.stock < 5
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-100 text-emerald-800"
                        }`}
                      >
                        {item.stock <= 0 ? "Out of Stock" : item.stock < 5 ? `Low Stock (${item.stock})` : `In Stock (${item.stock})`}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={item.stock <= 0}
                        onClick={() =>
                          db
                            .from("inventory")
                            .update({ stock: item.stock - 1 })
                            .eq("sku", item.sku)
                            .then(() => {
                              notify("success", `Updated ${item.sku}`);
                              refresh((r) => r + 1);
                            })
                        }
                        className="outline px-2.5 py-1"
                      >
                        −1
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          db
                            .from("inventory")
                            .update({ stock: item.stock + 5 })
                            .eq("sku", item.sku)
                            .then(() => {
                              notify("success", `Restocked ${item.sku} (+5)`);
                              refresh((r) => r + 1);
                            })
                        }
                        className="solid px-2.5 py-1"
                      >
                        +5
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : section === "categories" ? (
            <div className="space-y-5">
              <form
                className="flex flex-wrap gap-2 rounded-xl border border-[#eadfd6] bg-white p-4 text-xs"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newCat.name.trim()) return;
                  const { error } = await db
                    .from("categories")
                    .insert({ name: newCat.name.trim(), parent: newCat.parent || null });
                  if (error) notify("error", error.message);
                  else {
                    setNewCat({ name: "", parent: "" });
                    notify("success", "Category added");
                    refresh((r) => r + 1);
                  }
                }}
              >
                <input
                  required
                  value={newCat.name}
                  onChange={(e) => setNewCat({ ...newCat, name: e.target.value })}
                  placeholder="New category name"
                />
                <select
                  value={newCat.parent}
                  onChange={(e) => setNewCat({ ...newCat, parent: e.target.value })}
                >
                  <option value="">Top-level Category</option>
                  {categories.filter((c) => !c.parent).map((c) => (
                    <option key={c.name} value={c.name}>
                      Subcategory of {c.name}
                    </option>
                  ))}
                </select>
                <button type="submit" className="solid text-xs">Add Category</button>
              </form>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {categories.map((c) => (
                  <div key={c.name} className="flex items-center justify-between rounded-xl border border-[#eadfd6] bg-white p-4 text-xs">
                    <div>
                      <p className="font-semibold text-[#222]">{c.name}</p>
                      <p className="text-[#766967]">{c.parent ? `Under ${c.parent}` : "Main Category"}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`Delete category "${c.name}"?`))
                          db.from("categories").delete().eq("name", c.name).then(() => refresh((r) => r + 1));
                      }}
                      className="text-red-700"
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : section === "collections" ? (
            <div className="space-y-5">
              <form
                className="flex flex-wrap gap-2 rounded-xl border border-[#eadfd6] bg-white p-4 text-xs"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const { error } = await db.from("collections").insert({
                    name: newCollection.name.trim(),
                    tag: newCollection.tag.trim() || newCollection.name.trim(),
                  });
                  if (error) notify("error", error.message);
                  else {
                    setNewCollection({ name: "", tag: "" });
                    notify("success", "Collection added");
                    refresh((r) => r + 1);
                  }
                }}
              >
                <input
                  required
                  value={newCollection.name}
                  onChange={(e) => setNewCollection({ ...newCollection, name: e.target.value })}
                  placeholder="Collection display name"
                />
                <input
                  value={newCollection.tag}
                  onChange={(e) => setNewCollection({ ...newCollection, tag: e.target.value })}
                  placeholder="Matching product tag"
                />
                <button type="submit" className="solid text-xs">Create Collection</button>
              </form>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {collections.map((col) => (
                  <div key={col.name} className="flex items-center justify-between rounded-xl border border-[#eadfd6] bg-white p-4 text-xs">
                    <div>
                      <p className="font-semibold">{col.name}</p>
                      <p className="text-[#766967]">Tag: {col.tag}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        db.from("collections").delete().eq("name", col.name).then(() => refresh((r) => r + 1))
                      }
                      className="text-red-700"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : section === "banners" ? (
            <div className="space-y-5">
              <form
                className="grid grid-cols-1 gap-3 rounded-xl border border-[#eadfd6] bg-white p-4 text-xs sm:grid-cols-4"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const { error } = await db.from("banners").insert(newBanner);
                  if (error) notify("error", error.message);
                  else {
                    setNewBanner({ title: "", subtitle: "", filter: "Bridal", image: "/hero.webp" });
                    notify("success", "Banner added");
                    refresh((r) => r + 1);
                  }
                }}
              >
                <input
                  required
                  placeholder="Banner title"
                  value={newBanner.title}
                  onChange={(e) => setNewBanner({ ...newBanner, title: e.target.value })}
                />
                <input
                  required
                  placeholder="Subtitle"
                  value={newBanner.subtitle}
                  onChange={(e) => setNewBanner({ ...newBanner, subtitle: e.target.value })}
                />
                <input
                  required
                  placeholder="Filter tag (e.g. Bridal)"
                  value={newBanner.filter}
                  onChange={(e) => setNewBanner({ ...newBanner, filter: e.target.value })}
                />
                <button type="submit" className="solid text-xs">Add Banner</button>
              </form>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {banners.map((b) => (
                  <div key={b.id} className="overflow-hidden rounded-xl border border-[#eadfd6] bg-white shadow-xs">
                    <img src={b.image} alt={b.title} className="h-40 w-full object-cover" />
                    <div className="flex items-center justify-between p-4 text-xs">
                      <div>
                        <p className="font-serif text-base font-semibold text-[#800020]">{b.title}</p>
                        <p className="text-[#766967]">{b.subtitle} · Filter: {b.filter}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          db.from("banners").delete().eq("id", b.id).then(() => refresh((r) => r + 1))
                        }
                        className="text-red-700"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : section === "coupons" || section === "special_offers" ? (
            <div className="space-y-5">
              <form
                className="flex flex-wrap gap-2 rounded-xl border border-[#eadfd6] bg-white p-4 text-xs"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const { error } = await db.from("coupons").insert({
                    code: newCoupon.code.trim().toUpperCase(),
                    percent: Number(newCoupon.percent),
                    expires: new Date(newCoupon.expires).toISOString(),
                  });
                  if (error) notify("error", error.message);
                  else {
                    setNewCoupon({ code: "", percent: "10", expires: "" });
                    notify("success", "Coupon created");
                    refresh((r) => r + 1);
                  }
                }}
              >
                <input
                  required
                  placeholder="COUPON CODE"
                  value={newCoupon.code}
                  onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value.toUpperCase() })}
                />
                <input
                  required
                  type="number"
                  min={1}
                  max={99}
                  placeholder="% off"
                  value={newCoupon.percent}
                  onChange={(e) => setNewCoupon({ ...newCoupon, percent: e.target.value })}
                />
                <input
                  required
                  type="date"
                  value={newCoupon.expires}
                  onChange={(e) => setNewCoupon({ ...newCoupon, expires: e.target.value })}
                />
                <button type="submit" className="solid text-xs">Create Coupon</button>
              </form>
              <div className="divide-y divide-[#eadfd6] rounded-xl border border-[#eadfd6] bg-white text-xs">
                {coupons.map((c) => (
                  <div key={c.code} className="flex items-center justify-between p-4">
                    <div>
                      <p className="font-mono text-sm font-bold text-[#800020]">{c.code}</p>
                      <p className="text-[#766967]">
                        {c.percent}% discount · Expires {new Date(c.expires).toLocaleDateString("en-IN")}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        db.from("coupons").delete().eq("code", c.code).then(() => refresh((r) => r + 1))
                      }
                      className="text-red-700"
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : section === "reviews" ? (
            <div className="divide-y divide-[#eadfd6] rounded-xl border border-[#eadfd6] bg-white text-xs">
              {reviews.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-semibold text-[#800020]">{r.rating} ★ · Product #{r.product_id}</p>
                    <p className="text-[#421521]">{r.body}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        db.from("reviews").update({ approved: !r.approved }).eq("id", r.id).then(() => refresh((x) => x + 1))
                      }
                      className={r.approved ? "outline" : "solid"}
                    >
                      {r.approved ? "Approved (Hide)" : "Approve"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        db.from("reviews").delete().eq("id", r.id).then(() => refresh((x) => x + 1))
                      }
                      className="text-red-700"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
              {reviews.length === 0 && <p className="p-8 text-center text-[#766967]">No customer reviews yet.</p>}
            </div>
          ) : section === "return_requests" ? (
            <div className="divide-y divide-[#eadfd6] rounded-xl border border-[#eadfd6] bg-white text-xs">
              {returns.map((r) => (
                <div key={r.order_id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-mono font-semibold text-[#800020]">Order #{String(r.order_id).slice(0, 8)}</p>
                    <p className="text-[#421521]">Reason: {r.reason}</p>
                    <p className="text-[#766967]">Status: {r.status}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        db.from("return_requests").update({ status: "approved" }).eq("order_id", r.order_id).then(() => refresh((x) => x + 1))
                      }
                      className="solid"
                    >
                      Approve Return
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        db.from("return_requests").update({ status: "rejected" }).eq("order_id", r.order_id).then(() => refresh((x) => x + 1))
                      }
                      className="outline"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
              {returns.length === 0 && <p className="p-8 text-center text-[#766967]">No return requests.</p>}
            </div>
          ) : section === "newsletter_subscribers" ? (
            <div className="divide-y divide-[#eadfd6] rounded-xl border border-[#eadfd6] bg-white text-xs">
              {subscribers.map((s) => (
                <div key={s.email} className="flex justify-between p-4">
                  <span className="font-medium">{s.email}</span>
                  <span className="text-[#766967]">{String(s.created_at).slice(0, 10)}</span>
                </div>
              ))}
              {subscribers.length === 0 && <p className="p-8 text-center text-[#766967]">No subscribers yet.</p>}
            </div>
          ) : ["shipments", "delivery_partners", "qr_management", "delivery_history"].includes(section) ? (
            <div className="space-y-5 text-xs">
              {section === "delivery_partners" ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-[#eadfd6] bg-white p-5 space-y-2">
                    <h3 className="font-serif text-base font-semibold text-[#650f21]">
                      Delivery Staff Portal
                    </h3>
                    <p className="text-[#421521]">
                      Delivery staff sign in at <code>/delivery/login</code> and scan parcel QR codes at <code>/delivery/scan</code>.
                    </p>
                  </div>
                  <div className="divide-y divide-[#eadfd6] rounded-xl border border-[#eadfd6] bg-white">
                    {staff.map((st) => (
                      <div key={st.id} className="flex justify-between p-4">
                        <span>{st.email}</span>
                        <span className="rounded-full bg-[#fff8e7] px-2.5 py-0.5 font-medium text-[#800020]">{st.role}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : section === "delivery_history" ? (
                <div className="divide-y divide-[#eadfd6] rounded-xl border border-[#eadfd6] bg-white">
                  {attempts.map((a) => (
                    <div key={a.id} className="flex justify-between p-4">
                      <span>Shipment #{String(a.shipment_id).slice(0, 8)} · {a.status} ({a.reason})</span>
                      <span className="text-[#766967]">{new Date(a.created_at).toLocaleString("en-IN")}</span>
                    </div>
                  ))}
                  {attempts.length === 0 && <p className="p-8 text-center text-[#766967]">No delivery attempts logged yet.</p>}
                </div>
              ) : (
                <div className="divide-y divide-[#eadfd6] rounded-xl border border-[#eadfd6] bg-white">
                  {shipments.map((s) => (
                    <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div>
                        <p className="font-mono font-semibold text-[#800020]">{s.shipment_ref} · {s.courier}</p>
                        <p className="text-[#766967]">Tracking: {s.tracking_number} · Status: {s.status.replaceAll("_", " ")} · Verification: {s.verification_method}</p>
                      </div>
                      {s.status === "shipped" && (
                        <button
                          type="button"
                          onClick={async () => {
                            const token = (await db.auth.getSession()).data.session?.access_token;
                            await fetch("/api/admin/shipments", {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
                              body: JSON.stringify({ action: "out_for_delivery", shipment_id: s.id }),
                            });
                            notify("success", "Marked Out for Delivery");
                            refresh((r) => r + 1);
                          }}
                          className="solid text-xs"
                        >
                          Mark Out for Delivery
                        </button>
                      )}
                    </div>
                  ))}
                  {shipments.length === 0 && <p className="p-8 text-center text-[#766967]">No shipments created yet. Go to Orders → View → Create Shipment.</p>}
                </div>
              )}
            </div>
          ) : section === "notifications_centre" || section === "notification_settings" ? (
            <NotificationsCentrePanel
              notifications={notifData.notifications || []}
              outbox={notifData.outbox || []}
              preferences={notifData.preferences || {}}
              integrations={notifData.integrations || {}}
              onRefresh={() => refresh((r) => r + 1)}
              notify={notify}
            />
          ) : section === "store_settings" ? (
            <StoreSettingsPanel
              initialData={storeSettings}
              onSaved={() => refresh((r) => r + 1)}
              notify={notify}
            />
          ) : section === "shipping_settings" ? (
            <ShippingSettingsPanel
              initialData={shippingSettings}
              onSaved={() => refresh((r) => r + 1)}
              notify={notify}
            />
          ) : section === "payment_settings" ? (
            <PaymentSettingsPanel integrations={notifData.integrations || {}} />
          ) : section === "roles_permissions" ? (
            <div className="max-w-2xl space-y-5 rounded-xl border border-[#eadfd6] bg-white p-6 text-xs">
              <h3 className="font-serif text-lg font-semibold text-[#650f21]">
                Roles &amp; Permissions
              </h3>
              <form
                className="flex flex-wrap gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const { error } = await db
                    .from("user_roles")
                    .upsert({ id: newStaffId.trim(), role: newStaffRole });
                  if (error) notify("error", error.message);
                  else {
                    setNewStaffId("");
                    notify("success", "Role assigned");
                    refresh((r) => r + 1);
                  }
                }}
              >
                <input
                  required
                  value={newStaffId}
                  onChange={(e) => setNewStaffId(e.target.value)}
                  placeholder="User UUID from Customers"
                  className="flex-1"
                />
                <select value={newStaffRole} onChange={(e) => setNewStaffRole(e.target.value)}>
                  <option value="delivery_staff">Delivery Staff</option>
                  <option value="store_admin">Store Admin</option>
                  <option value="super_admin">Super Admin</option>
                </select>
                <button type="submit" className="solid text-xs">Assign Role</button>
              </form>
              <div className="divide-y divide-[#eadfd6]">
                {staff.map((st) => (
                  <div key={st.id} className="flex justify-between py-2.5">
                    <span>{st.email}</span>
                    <span className="font-semibold text-[#800020]">{st.role}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-xl space-y-4 rounded-xl border border-[#eadfd6] bg-white p-6 shadow-xs text-sm">
              <h3 className="font-serif text-lg font-semibold text-[#650f21]">
                Administrator Profile
              </h3>
              <p>Signed in as: <strong>{adminEmail}</strong></p>
              <button
                type="button"
                className="outline text-xs"
                onClick={() => db.auth.signOut().then(() => location.reload())}
              >
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Toast stack */}
      <div className="fixed right-4 bottom-4 z-50 space-y-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-medium text-white shadow-lg ${
              t.kind === "error"
                ? "bg-red-700"
                : t.kind === "info"
                  ? "bg-slate-800"
                  : "bg-emerald-700"
            }`}
          >
            <CheckCircle2 size={14} />
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
