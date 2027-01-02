"use client";

import { useEffect, useState } from "react";
import { client } from "./db";
import { money } from "./data";
import { api } from "./actions";
import {
  User,
  Package,
  MapPin,
  Tag,
  KeyRound,
  LogOut,
  Copy,
  Check,
  Truck,
  RotateCcw,
  ShoppingBag,
  Plus,
  Trash2,
  Edit3,
  Clock,
  ShieldCheck,
  ChevronRight,
  FileText,
  Search,
  X,
  Printer,
  Sparkles,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  Phone,
  Mail,
  Gift
} from "lucide-react";

export default function Account({
  uid,
  reset,
  show,
}: {
  uid: string;
  reset: boolean;
  show: (x: string) => void;
}) {
  const [mode, setMode] = useState<string>(reset ? "Reset" : "Login");
  const [msg, note] = useState<{ text: string; type: "success" | "error" | "info" }>({ text: "", type: "info" });
  const [activeTab, setActiveTab] = useState<"orders" | "profile" | "addresses" | "coupons" | "security">("orders");

  // Account state
  const [orders, loadOrders] = useState<any[]>([]);
  const [name, editName] = useState("");
  const [phone, editPhone] = useState("");
  const [email, setEmail] = useState("");
  const [addresses, saveAddresses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Orders sub-filtering & search
  const [orderQuery, setOrderQuery] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState<"all" | "pending" | "delivered" | "returns">("all");

  // Interactive Modals / Drawers
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<any | null>(null);
  const [returnOrder, setReturnOrder] = useState<any | null>(null);
  const [returnReason, setReturnReason] = useState("Defective or damaged item");
  const [returnNotes, setReturnNotes] = useState("");
  const [cancelOrder, setCancelOrder] = useState<any | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelBusy, setCancelBusy] = useState(false);

  // Address Form State
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);
  const [editingAddrId, setEditingAddrId] = useState<string | null>(null);
  const [addrForm, setAddrForm] = useState({
    name: "",
    phone: "",
    street: "",
    city: "",
    state: "",
    pin: "",
    type: "Home",
  });

  // Password Change state
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState("");

  useEffect(() => {
    setMode(reset ? "Reset" : "Login");
    note({ text: "", type: "info" });
  }, [reset]);

  useEffect(() => {
    if (uid && client) {
      setLoading(true);

      // Fetch Auth User email
      client.auth.getUser().then(({ data }) => {
        if (data?.user?.email) setEmail(data.user.email);
      });

      // Fetch Orders (with fallback if cancellation_requests migration not yet applied)
      client
        .from("orders")
        .select("*,order_items(*),return_requests(*),cancellation_requests(*)")
        .eq("owner", uid)
        .order("created_at", { ascending: false })
        .then(async ({ data, error }) => {
          if (error) {
            const fb = await client!
              .from("orders")
              .select("*,order_items(*),return_requests(*)")
              .eq("owner", uid)
              .order("created_at", { ascending: false });
            if (fb.error) note({ text: "Unable to read orders", type: "error" });
            else loadOrders(fb.data || []);
          } else {
            loadOrders(data || []);
          }
        });

      // Fetch Profile
      client
        .from("profiles")
        .select("*")
        .eq("id", uid)
        .maybeSingle()
        .then(({ data }) => {
          if (data) {
            editName(data.name || "");
            editPhone(data.phone || "");
          }
        });

      // Fetch Addresses
      client
        .from("addresses")
        .select("*")
        .eq("owner", uid)
        .then(({ data }) => {
          saveAddresses(data || []);
          setLoading(false);
        });
    } else {
      setLoading(false);
    }
  }, [uid]);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  if (!client) {
    return (
      <div className="p-6 text-center rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
        <Sparkles className="w-8 h-8 mx-auto mb-2 text-amber-600" />
        <h3 className="font-serif text-lg font-bold">Preview Mode</h3>
        <p className="text-sm">Configure Supabase credentials in your environment to test live authentication, orders, and addresses.</p>
      </div>
    );
  }

  const db = client;

  // Unauthenticated / Auth form view
  if (!uid || reset) {
    return (
      <div className="max-w-md mx-auto py-2 px-1">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-full bg-[#800020]/10 text-[#800020] flex items-center justify-center mx-auto mb-3">
            <User size={24} />
          </div>
          <h2 className="font-serif text-2xl font-bold text-[#421521] m-0 border-0 after:hidden before:hidden">
            {mode === "Login"
              ? "Sign In to Your Account"
              : mode === "Register"
                ? "Create an Account"
                : mode === "Forgot password"
                  ? "Reset Password"
                  : "Update Password"}
          </h2>
          <p className="text-xs text-gray-500 mt-1">
            {mode === "Login"
              ? "Access your saved addresses, track orders, and view wishlist."
              : "Join Sri Shivani Silks to experience handcrafted elegance."}
          </p>
        </div>

        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const a = new FormData(e.currentTarget),
              emailVal = String(a.get("email") || ""),
              passwordVal = String(a.get("password") || ""),
              redirectTo = location.origin;

            note({ text: "Processing...", type: "info" });
            const { error } = await (mode === "Login"
              ? db.auth.signInWithPassword({ email: emailVal, password: passwordVal })
              : mode === "Register"
                ? db.auth.signUp({
                    email: emailVal,
                    password: passwordVal,
                    options: { emailRedirectTo: redirectTo },
                  })
                : mode === "Forgot password"
                  ? db.auth.resetPasswordForEmail(emailVal, { redirectTo })
                  : db.auth.updateUser({ password: passwordVal }));

            if (error) {
              note({ text: error.message, type: "error" });
            } else if (mode === "Reset") {
              note({ text: "Password updated successfully!", type: "success" });
              show("Account");
            } else {
              note({
                text: mode === "Login" ? "Signed in successfully!" : "Check your email for confirmation link.",
                type: "success",
              });
            }
          }}
        >
          {msg.text && (
            <div
              className={`p-3 rounded text-xs flex items-center gap-2 ${
                msg.type === "error"
                  ? "bg-red-50 text-red-700 border border-red-200"
                  : msg.type === "success"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-blue-50 text-blue-700 border border-blue-200"
              }`}
            >
              {msg.type === "error" ? (
                <AlertCircle size={16} />
              ) : (
                <CheckCircle2 size={16} />
              )}
              {msg.text}
            </div>
          )}

          {!reset && (
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3 top-3 text-gray-400" size={16} />
                <input
                  name="email"
                  placeholder="name@example.com"
                  type="email"
                  className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-[#800020] outline-none"
                  required
                />
              </div>
            </div>
          )}

          {mode !== "Forgot password" && (
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Password</label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-3 text-gray-400" size={16} />
                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  placeholder="••••••••"
                  className="w-full pl-9 pr-9 py-2 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-[#800020] outline-none"
                  required
                  minLength={8}
                />
                <button
                  type="button"
                  className="absolute right-3 top-3 text-gray-400 hover:text-gray-600"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          )}

          <button className="w-full py-2.5 bg-[#800020] text-white font-medium rounded hover:bg-[#600018] transition flex items-center justify-center gap-2">
            <span>{mode === "Login" ? "Sign In" : mode === "Register" ? "Create Account" : "Continue"}</span>
            <ChevronRight size={16} />
          </button>

          {!reset && (
            <div className="pt-3 border-t border-gray-200 flex flex-wrap justify-between gap-2 text-xs">
              {["Login", "Register", "Forgot password"]
                .filter((x) => x !== mode)
                .map((x) => (
                  <button
                    type="button"
                    key={x}
                    className="text-[#800020] hover:underline font-medium"
                    onClick={() => {
                      setMode(x);
                      note({ text: "", type: "info" });
                    }}
                  >
                    {x === "Forgot password" ? "Forgot password?" : x === "Login" ? "Already have an account? Sign In" : "Need an account? Register"}
                  </button>
                ))}
            </div>
          )}
        </form>
      </div>
    );
  }

  // Handle re-ordering items into shopping bag
  const handleReorder = async (order: any) => {
    try {
      const itemsToAdd: Record<string, number> = {};
      order.order_items.forEach((item: any) => {
        itemsToAdd[item.sku] = item.qty;
      });

      // Update Supabase cart_items
      for (const [sku, qty] of Object.entries(itemsToAdd)) {
        await db.from("cart_items").upsert({ owner: uid, sku, qty });
      }

      // Sync local state
      const currentCart = JSON.parse(localStorage.getItem("cart") || "{}");
      const updatedCart = { ...currentCart, ...itemsToAdd };
      localStorage.setItem("cart", JSON.stringify(updatedCart));

      note({ text: "Items added to your shopping bag!", type: "success" });
      setTimeout(() => show("Bag"), 800);
    } catch {
      note({ text: "Unable to re-order items", type: "error" });
    }
  };

  // Handle saving profile changes
  const handleSaveProfile = async () => {
    note({ text: "Saving profile...", type: "info" });
    const { error } = await db.from("profiles").upsert({ id: uid, name, phone });
    if (error) note({ text: "Unable to save profile", type: "error" });
    else note({ text: "Profile details updated successfully!", type: "success" });
  };

  // Handle address creation & edit
  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingAddrId) {
        const { error } = await db
          .from("addresses")
          .update({ data: addrForm })
          .eq("id", editingAddrId);
        if (error) throw error;
        saveAddresses(addresses.map((a) => (a.id === editingAddrId ? { ...a, data: addrForm } : a)));
      } else {
        const { data, error } = await db
          .from("addresses")
          .insert({ owner: uid, data: addrForm })
          .select()
          .single();
        if (error) throw error;
        saveAddresses([...addresses, data || { id: Date.now().toString(), data: addrForm }]);
      }
      setIsAddressModalOpen(false);
      setEditingAddrId(null);
      setAddrForm({ name: "", phone: "", street: "", city: "", state: "", pin: "", type: "Home" });
      note({ text: "Address saved successfully!", type: "success" });
    } catch {
      note({ text: "Failed to save address", type: "error" });
    }
  };

  // Handle return request submission
  const handleSubmitReturn = async () => {
    if (!returnOrder) return;
    if (returnOrder.status !== "delivered") {
      note({ text: "Returns can only be requested for delivered orders.", type: "error" });
      setReturnOrder(null);
      return;
    }

    const fullReason = `${returnReason}${returnNotes ? ` - ${returnNotes}` : ""}`;
    const { error } = await db.from("return_requests").insert({
      order_id: returnOrder.id,
      owner: uid,
      reason: fullReason,
      status: "requested",
    });

    if (error) {
      const errMsg = error.message || error.details || "Unable to request return";
      console.error(`Return request error [${error.code || "UNKNOWN"}]: ${errMsg}`);

      let userFriendlyText = errMsg;
      if (error.code === "23505") {
        userFriendlyText = "A return request has already been submitted for this order.";
      } else if (error.code === "42501" || errMsg.includes("row-level security")) {
        userFriendlyText = "Return requests are only allowed for delivered orders.";
      }

      note({ text: userFriendlyText, type: "error" });
    } else {
      note({ text: "Return request submitted successfully!", type: "success" });
      setReturnOrder(null);
      setReturnReason("Defective or damaged item");
      setReturnNotes("");
      // Refresh orders
      const { data } = await db
        .from("orders")
        .select("*,order_items(*),return_requests(*)")
        .eq("owner", uid)
        .order("created_at", { ascending: false });
      if (data) loadOrders(data);
    }
  };

  // Filter orders based on status & search term
  const filteredOrders = orders.filter((o) => {
    const matchesSearch =
      !orderQuery ||
      o.id.toLowerCase().includes(orderQuery.toLowerCase()) ||
      (o.tracking && o.tracking.toLowerCase().includes(orderQuery.toLowerCase())) ||
      o.order_items.some((item: any) =>
        item.name.toLowerCase().includes(orderQuery.toLowerCase())
      );

    if (!matchesSearch) return false;

    if (orderStatusFilter === "pending") return o.status === "pending" || o.payment === "pending";
    if (orderStatusFilter === "delivered") return o.status === "delivered";
    if (orderStatusFilter === "returns") return o.return_requests?.length > 0;
    return true;
  });

  return (
    <div className="w-full max-w-5xl mx-auto text-[#421521] space-y-6 py-2">
      {/* Toast Notice Banner */}
      {msg.text && (
        <div
          className={`p-3 rounded-lg text-sm flex items-center justify-between gap-3 shadow-sm transition-all ${
            msg.type === "error"
              ? "bg-red-50 text-red-800 border border-red-200"
              : msg.type === "success"
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-amber-50 text-amber-800 border border-amber-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {msg.type === "error" ? (
              <AlertCircle size={18} className="text-red-600" />
            ) : (
              <CheckCircle2 size={18} className="text-emerald-600" />
            )}
            <span>{msg.text}</span>
          </div>
          <button
            onClick={() => note({ text: "", type: "info" })}
            className="text-gray-400 hover:text-gray-600"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Profile Welcome & Summary Card */}
      <div className="bg-gradient-to-r from-[#800020] to-[#500014] text-white rounded-xl p-5 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-[#d4af37] text-[#800020] font-serif font-bold text-2xl flex items-center justify-center border-2 border-white/40 shadow-inner">
            {(name || email || "User").charAt(0).toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-serif text-2xl font-bold text-white m-0 p-0 border-0 after:hidden before:hidden">
                {name ? `Welcome back, ${name}!` : "Welcome back!"}
              </h2>
              <span className="px-2 py-0.5 text-[11px] font-semibold bg-[#d4af37] text-[#421521] rounded-full uppercase tracking-wider">
                Silk VIP Member
              </span>
            </div>
            <p className="text-xs text-amber-100/80 mt-1 flex items-center gap-2">
              <Mail size={13} />
              <span>{email || "Registered Customer"}</span>
            </p>
          </div>
        </div>

        {/* Quick KPI stats */}
        <div className="flex items-center gap-3 border-t md:border-t-0 md:border-l border-white/15 pt-3 md:pt-0 md:pl-6">
          <div className="bg-white/10 backdrop-blur px-3 py-2 rounded-lg text-center min-w-[80px]">
            <span className="block text-xl font-bold text-amber-200">{orders.length}</span>
            <span className="text-[11px] text-white/80">Orders</span>
          </div>
          <div className="bg-white/10 backdrop-blur px-3 py-2 rounded-lg text-center min-w-[80px]">
            <span className="block text-xl font-bold text-amber-200">{addresses.length}</span>
            <span className="text-[11px] text-white/80">Addresses</span>
          </div>
          <div className="bg-white/10 backdrop-blur px-3 py-2 rounded-lg text-center min-w-[80px]">
            <span className="block text-xl font-bold text-amber-200">250</span>
            <span className="text-[11px] text-white/80">Points</span>
          </div>
        </div>
      </div>

      {/* Dynamic Tab Navigation Bar */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-gray-200 pb-2 scrollbar-none">
        {[
          { id: "orders", label: "My Orders", icon: Package, count: orders.length },
          { id: "profile", label: "Profile Details", icon: User },
          { id: "addresses", label: "Saved Addresses", icon: MapPin, count: addresses.length },
          { id: "coupons", label: "Coupons & Offers", icon: Tag, count: 3 },
          { id: "security", label: "Security & Login", icon: ShieldCheck },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition whitespace-nowrap ${
                isActive
                  ? "bg-[#800020] text-white shadow-sm"
                  : "bg-white text-gray-700 hover:bg-gray-100 border border-gray-200"
              }`}
            >
              <Icon size={16} />
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={`text-xs px-2 py-0.2 rounded-full font-bold ${
                    isActive ? "bg-white/20 text-white" : "bg-gray-100 text-gray-700"
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: MY ORDERS VIEW */}
      {activeTab === "orders" && (
        <div className="space-y-4">
          {/* Order Search & Filters */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-gray-50 p-3 rounded-lg border border-gray-200">
            <div className="relative w-full sm:w-72">
              <Search size={16} className="absolute left-3 top-3 text-gray-400" />
              <input
                type="text"
                placeholder="Search orders, items or SKU..."
                value={orderQuery}
                onChange={(e) => setOrderQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-gray-300 rounded-md focus:ring-1 focus:ring-[#800020] outline-none"
              />
              {orderQuery && (
                <button
                  onClick={() => setOrderQuery("")}
                  className="absolute right-2 top-2.5 text-gray-400 hover:text-gray-600"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 overflow-x-auto w-full sm:w-auto">
              {[
                { id: "all", label: "All Orders" },
                { id: "pending", label: "Pending" },
                { id: "delivered", label: "Delivered" },
                { id: "returns", label: "Returns" },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setOrderStatusFilter(f.id as any)}
                  className={`px-3 py-1 text-xs rounded-full font-medium border transition ${
                    orderStatusFilter === f.id
                      ? "bg-[#800020] text-white border-[#800020]"
                      : "bg-white text-gray-600 border-gray-200 hover:bg-gray-100"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Orders List */}
          {loading ? (
            <div className="py-12 text-center text-gray-500">
              <Clock className="w-8 h-8 animate-spin mx-auto mb-2 text-[#800020]" />
              <p className="text-sm">Loading your orders...</p>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="bg-white rounded-xl border border-dashed border-gray-300 p-8 text-center space-y-3">
              <div className="w-14 h-14 bg-amber-50 text-amber-700 rounded-full flex items-center justify-center mx-auto">
                <Package size={28} />
              </div>
              <h3 className="font-serif text-lg font-bold text-gray-800">No Orders Found</h3>
              <p className="text-xs text-gray-500 max-w-sm mx-auto">
                {orderQuery || orderStatusFilter !== "all"
                  ? "No orders match your filter criteria. Try clearing search filters."
                  : "You haven't placed any orders yet. Explore our exquisite handloom saree collection today!"}
              </p>
              <button
                onClick={() => show("")}
                className="px-4 py-2 bg-[#800020] text-white text-xs font-semibold rounded hover:bg-[#600018] transition inline-flex items-center gap-2"
              >
                <ShoppingBag size={14} />
                <span>Start Shopping</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredOrders.map((o) => {
                const isDelivered = o.status === "delivered";
                const isPending = o.payment === "pending" && o.status === "pending";
                const hasReturn = o.return_requests?.length > 0;

                return (
                  <div
                    key={o.id}
                    className="bg-white rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition overflow-hidden"
                  >
                    {/* Order Card Header */}
                    <div className="bg-gray-50 p-4 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-mono font-bold text-gray-800 bg-white px-2 py-1 rounded border border-gray-200 flex items-center gap-1.5">
                          <span>#{o.id.slice(0, 8)}</span>
                          <button
                            onClick={() => copyToClipboard(o.id, "ord-" + o.id)}
                            title="Copy Order ID"
                            className="text-gray-400 hover:text-gray-700"
                          >
                            {copiedId === "ord-" + o.id ? (
                              <Check size={13} className="text-emerald-600" />
                            ) : (
                              <Copy size={13} />
                            )}
                          </button>
                        </span>

                        <span
                          className={`px-2.5 py-1 rounded-full font-bold uppercase tracking-wider text-[10px] ${
                            isDelivered
                              ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                              : isPending
                                ? "bg-amber-100 text-amber-800 border border-amber-300"
                                : "bg-blue-100 text-blue-800 border border-blue-300"
                          }`}
                        >
                          {o.status || "Processing"}
                        </span>

                        <span className="text-gray-500">
                          Payment: <strong className="text-gray-800 uppercase">{o.payment || "Online"}</strong>
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-base font-bold text-[#800020]">
                          {money(o.total)}
                        </span>
                        <button
                          onClick={() => setInvoiceOrder(o)}
                          className="px-2.5 py-1 text-xs border border-gray-300 bg-white hover:bg-gray-50 rounded flex items-center gap-1 text-gray-700"
                        >
                          <FileText size={13} />
                          <span>Invoice</span>
                        </button>
                      </div>
                    </div>

                    {/* Order Visual Timeline / Stepper */}
                    <div className="px-5 py-3 bg-amber-50/50 border-b border-gray-100">
                      <div className="flex items-center justify-between max-w-xl mx-auto text-[11px] relative">
                        <div className="flex items-center gap-1.5 font-medium text-emerald-700">
                          <div className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-[10px]">✓</div>
                          <span>Order Placed</span>
                        </div>
                        <div className="flex-1 h-0.5 bg-emerald-300 mx-2" />
                        <div className={`flex items-center gap-1.5 font-medium ${isDelivered || o.status === "shipped" ? "text-emerald-700" : "text-amber-700"}`}>
                          <div className={`w-5 h-5 rounded-full flex items-center justify-center font-bold text-[10px] ${isDelivered || o.status === "shipped" ? "bg-emerald-600 text-white" : "bg-amber-500 text-white animate-pulse"}`}>
                            {isDelivered || o.status === "shipped" ? "✓" : "2"}
                          </div>
                          <span>Processing</span>
                        </div>
                        <div className={`flex-1 h-0.5 mx-2 ${isDelivered ? "bg-emerald-300" : "bg-gray-200"}`} />
                        <div className={`flex items-center gap-1.5 font-medium ${isDelivered ? "text-emerald-700" : "text-gray-400"}`}>
                          <div className={`w-5 h-5 rounded-full flex items-center justify-center font-bold text-[10px] ${isDelivered ? "bg-emerald-600 text-white" : "bg-gray-200 text-gray-600"}`}>
                            {isDelivered ? "✓" : "3"}
                          </div>
                          <span>Delivered</span>
                        </div>
                      </div>
                    </div>

                    {/* Order Items */}
                    <div className="p-4 space-y-3">
                      {o.order_items.map((x: any, idx: number) => (
                        <div key={x.sku || idx} className="flex items-center justify-between text-xs py-1 border-b last:border-b-0 border-gray-100">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded bg-gray-100 border border-gray-200 flex items-center justify-center font-serif text-gray-500 font-bold">
                              <ShoppingBag size={18} className="text-[#800020]" />
                            </div>
                            <div>
                              <p className="font-semibold text-gray-800 m-0">{x.name}</p>
                              <p className="text-gray-500 m-0 text-[11px]">SKU: {x.sku} · Qty: {x.qty}</p>
                            </div>
                          </div>
                          <span className="font-semibold text-gray-700">{money(x.price || o.total / (x.qty || 1))}</span>
                        </div>
                      ))}

                      {/* Tracking link info */}
                      {o.tracking && (
                        <div className="mt-2 p-2 bg-blue-50 rounded border border-blue-100 text-xs text-blue-900 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Truck size={15} className="text-blue-600" />
                            <span>Tracking Code: <strong>{o.tracking}</strong></span>
                          </div>
                          <button
                            onClick={() => copyToClipboard(o.tracking, "trk-" + o.id)}
                            className="text-blue-700 hover:underline flex items-center gap-1 font-medium"
                          >
                            {copiedId === "trk-" + o.id ? "Copied!" : "Copy Tracking"}
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Order Actions Footer */}
                    <div className="bg-gray-50 p-3 border-t border-gray-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        {hasReturn ? (
                          <span className="text-amber-700 font-semibold bg-amber-50 px-2.5 py-1 rounded border border-amber-200 inline-flex items-center gap-1">
                            <RotateCcw size={13} />
                            <span>Return Request: {o.return_requests[0].status || "Submitted"}</span>
                          </span>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-2 ml-auto">
                        {(o.payment === "pending" || o.payment === "failed") &&
                          o.status !== "cancelled" && (
                          <button
                            onClick={() =>
                              import("./checkout").then((m) =>
                                m.resume(o, () => location.reload(), (t) => note({ text: t, type: "error" }))
                              )
                            }
                            className="px-3 py-1.5 bg-[#800020] text-white font-medium rounded hover:bg-[#600018] transition"
                          >
                            Retry Payment
                          </button>
                        )}

                        {["pending", "confirmed", "processing", "packing", "ready_to_ship"].includes(o.status) &&
                          !(o.cancellation_requests?.length > 0) && (
                          <button
                            onClick={() => {
                              setCancelOrder(o);
                              setCancelReason("");
                            }}
                            className="px-3 py-1.5 border border-red-300 bg-red-50 text-red-800 hover:bg-red-100 rounded font-medium"
                          >
                            Cancel Order
                          </button>
                        )}

                        {!hasReturn && isDelivered && (
                          <button
                            onClick={() => setReturnOrder(o)}
                            className="px-3 py-1.5 border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 rounded font-medium flex items-center gap-1"
                          >
                            <RotateCcw size={13} />
                            <span>Request Return</span>
                          </button>
                        )}

                        <button
                          onClick={() => handleReorder(o)}
                          className="px-3 py-1.5 border border-gray-300 bg-white hover:bg-gray-100 rounded font-medium text-gray-700 flex items-center gap-1"
                        >
                          <ShoppingBag size={13} />
                          <span>Re-order Items</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PROFILE DETAILS VIEW */}
      {activeTab === "profile" && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm space-y-6">
          <div className="border-b border-gray-100 pb-4 flex items-center justify-between">
            <div>
              <h3 className="font-serif text-xl font-bold text-gray-800 m-0">Personal Profile</h3>
              <p className="text-xs text-gray-500 mt-1">Manage your identity and communication preferences.</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-[#800020]/10 text-[#800020] flex items-center justify-center">
              <User size={20} />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Full Name</label>
              <div className="relative">
                <User className="absolute left-3 top-3 text-gray-400" size={16} />
                <input
                  type="text"
                  placeholder="Your Full Name"
                  value={name}
                  onChange={(e) => editName(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-[#800020] outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Phone Number</label>
              <div className="relative">
                <Phone className="absolute left-3 top-3 text-gray-400" size={16} />
                <input
                  type="tel"
                  placeholder="+91 9876543210"
                  value={phone}
                  onChange={(e) => editPhone(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-[#800020] outline-none"
                />
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-gray-700 mb-1">Registered Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3 top-3 text-gray-400" size={16} />
                <input
                  type="email"
                  disabled
                  value={email}
                  className="w-full pl-9 pr-3 py-2 text-sm bg-gray-100 border border-gray-200 text-gray-600 rounded cursor-not-allowed"
                />
              </div>
              <span className="text-[11px] text-gray-400 mt-1 block">Email cannot be changed directly for security reasons.</span>
            </div>
          </div>

          <div className="pt-4 border-t border-gray-100 flex items-center justify-between">
            <button
              onClick={() => db.auth.signOut()}
              className="px-4 py-2 border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold rounded flex items-center gap-2"
            >
              <LogOut size={14} />
              <span>Sign Out</span>
            </button>

            <button
              onClick={handleSaveProfile}
              className="px-5 py-2 bg-[#800020] text-white text-xs font-semibold rounded hover:bg-[#600018] transition flex items-center gap-2 shadow-sm"
            >
              <Check size={14} />
              <span>Save Profile Changes</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: SAVED ADDRESSES VIEW */}
      {activeTab === "addresses" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-white p-4 rounded-xl border border-gray-200">
            <div>
              <h3 className="font-serif text-lg font-bold text-gray-800 m-0">Delivery Addresses</h3>
              <p className="text-xs text-gray-500 mt-0.5">Manage your shipping destinations for faster checkout.</p>
            </div>
            <button
              onClick={() => {
                setEditingAddrId(null);
                setAddrForm({ name: "", phone: "", street: "", city: "", state: "", pin: "", type: "Home" });
                setIsAddressModalOpen(true);
              }}
              className="px-3 py-2 bg-[#800020] text-white text-xs font-semibold rounded hover:bg-[#600018] transition flex items-center gap-1.5"
            >
              <Plus size={15} />
              <span>Add New Address</span>
            </button>
          </div>

          {addresses.length === 0 ? (
            <div className="bg-white rounded-xl border border-dashed border-gray-300 p-8 text-center space-y-3">
              <MapPin size={32} className="mx-auto text-amber-600" />
              <h3 className="font-serif text-base font-bold text-gray-800">No Saved Addresses</h3>
              <p className="text-xs text-gray-500 max-w-sm mx-auto">
                Add an address to make your shopping experience swift and seamless.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {addresses.map((a, idx) => {
                const data = a.data || {};
                const addressStr = typeof data === "object"
                  ? [data.name, data.phone, data.street, data.city, data.state, data.pin].filter(Boolean).join(", ")
                  : String(data);

                return (
                  <div
                    key={a.id || idx}
                    className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm relative hover:border-amber-300 transition"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-900 rounded uppercase tracking-wider">
                        {data.type || "Delivery Address"}
                      </span>
                      {idx === 0 && (
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          DEFAULT
                        </span>
                      )}
                    </div>

                    <p className="font-bold text-sm text-gray-800 mb-1">{data.name || name || "Customer"}</p>
                    <p className="text-xs text-gray-600 leading-relaxed mb-3">{addressStr}</p>

                    <div className="pt-3 border-t border-gray-100 flex items-center justify-between text-xs">
                      <span className="text-gray-500 font-mono text-[11px]">{data.phone || phone}</span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            setEditingAddrId(a.id);
                            setAddrForm({
                              name: data.name || "",
                              phone: data.phone || "",
                              street: data.street || "",
                              city: data.city || "",
                              state: data.state || "",
                              pin: data.pin || "",
                              type: data.type || "Home",
                            });
                            setIsAddressModalOpen(true);
                          }}
                          className="p-1.5 text-gray-500 hover:text-[#800020] rounded hover:bg-gray-100"
                          title="Edit Address"
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          onClick={async () => {
                            if (confirm("Delete this address?")) {
                              const { error } = await db.from("addresses").delete().eq("id", a.id);
                              if (!error) saveAddresses(addresses.filter((x) => x.id !== a.id));
                            }
                          }}
                          className="p-1.5 text-red-500 hover:text-red-700 rounded hover:bg-red-50"
                          title="Delete Address"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: COUPONS & OFFERS VIEW */}
      {activeTab === "coupons" && (
        <div className="space-y-4">
          <div className="bg-gradient-to-r from-amber-50 to-orange-50 p-5 rounded-xl border border-amber-200 flex items-center justify-between">
            <div>
              <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-200 text-amber-900 rounded uppercase">
                Loyalty Perks
              </span>
              <h3 className="font-serif text-xl font-bold text-amber-950 mt-1 m-0">Exclusive Silk Vouchers</h3>
              <p className="text-xs text-amber-800 mt-1">Apply these promotional codes at checkout for instant savings.</p>
            </div>
            <Gift size={36} className="text-amber-600 hidden sm:block" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                code: "SHIVANI10",
                title: "10% OFF Handloom Sarees",
                desc: "Valid on orders above ₹2,000",
                expiry: "31 Dec 2026",
              },
              {
                code: "BRIDAL500",
                title: "Flat ₹500 OFF Bridal Collection",
                desc: "Valid on Kanchipuram Bridal Sarees",
                expiry: "15 Jan 2027",
              },
              {
                code: "FREESHIP",
                title: "Complimentary Express Delivery",
                desc: "No minimum purchase required",
                expiry: "No Expiry",
              },
            ].map((coupon) => (
              <div
                key={coupon.code}
                className="bg-white rounded-xl border-2 border-dashed border-amber-300 p-4 shadow-sm space-y-3 relative overflow-hidden"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-[#800020] bg-amber-100/60 px-2.5 py-1 rounded text-sm tracking-wider">
                    {coupon.code}
                  </span>
                  <button
                    onClick={() => copyToClipboard(coupon.code, "cpn-" + coupon.code)}
                    className="px-2.5 py-1 text-xs bg-[#800020] text-white hover:bg-[#600018] rounded font-semibold transition flex items-center gap-1"
                  >
                    {copiedId === "cpn-" + coupon.code ? (
                      <>
                        <Check size={13} />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy size={13} />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <div>
                  <h4 className="font-bold text-sm text-gray-800">{coupon.title}</h4>
                  <p className="text-xs text-gray-500 mt-0.5">{coupon.desc}</p>
                </div>
                <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-[11px] text-gray-400">
                  <span>Expires: {coupon.expiry}</span>
                  <Tag size={12} className="text-amber-600" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: SECURITY & LOGIN OPTIONS */}
      {activeTab === "security" && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm space-y-6">
          <div className="border-b border-gray-100 pb-4">
            <h3 className="font-serif text-xl font-bold text-gray-800 m-0">Account Security</h3>
            <p className="text-xs text-gray-500 mt-1">Manage password and security options.</p>
          </div>

          <form
            className="space-y-4 max-w-md"
            onSubmit={async (e) => {
              e.preventDefault();
              if (newPassword.length < 8) {
                setPasswordMsg("Password must be at least 8 characters");
                return;
              }
              if (newPassword !== confirmPassword) {
                setPasswordMsg("Passwords do not match");
                return;
              }
              setPasswordMsg("");
              note({ text: "Updating password...", type: "info" });
              const { error } = await db.auth.updateUser({ password: newPassword });
              if (error) {
                note({ text: error.message, type: "error" });
              } else {
                note({ text: "Password changed successfully!", type: "success" });
                setNewPassword("");
                setConfirmPassword("");
              }
            }}
          >
            {passwordMsg && (
              <div className="p-2 text-xs text-red-600 bg-red-50 border border-red-200 rounded">
                {passwordMsg}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">New Password</label>
              <input
                type="password"
                placeholder="Enter new password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-[#800020] outline-none"
                minLength={8}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Confirm New Password</label>
              <input
                type="password"
                placeholder="Re-enter new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-[#800020] outline-none"
                minLength={8}
                required
              />
            </div>

            <button className="px-4 py-2 bg-[#800020] text-white text-xs font-semibold rounded hover:bg-[#600018] transition flex items-center gap-2">
              <KeyRound size={14} />
              <span>Update Password</span>
            </button>
          </form>
        </div>
      )}

      {/* --- MODAL 1: ADD / EDIT ADDRESS MODAL --- */}
      {isAddressModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3">
              <h3 className="font-serif text-lg font-bold text-gray-800 m-0">
                {editingAddrId ? "Edit Delivery Address" : "Add New Address"}
              </h3>
              <button
                onClick={() => setIsAddressModalOpen(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveAddress} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Recipient Name</label>
                  <input
                    required
                    type="text"
                    placeholder="Full Name"
                    value={addrForm.name}
                    onChange={(e) => setAddrForm({ ...addrForm, name: e.target.value })}
                    className="w-full p-2 border border-gray-300 rounded outline-none focus:border-[#800020]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Phone Number</label>
                  <input
                    required
                    type="tel"
                    placeholder="10-digit Mobile"
                    value={addrForm.phone}
                    onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })}
                    className="w-full p-2 border border-gray-300 rounded outline-none focus:border-[#800020]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Flat / Building / Street Address</label>
                <input
                  required
                  type="text"
                  placeholder="Door No, Street Name, Area"
                  value={addrForm.street}
                  onChange={(e) => setAddrForm({ ...addrForm, street: e.target.value })}
                  className="w-full p-2 border border-gray-300 rounded outline-none focus:border-[#800020]"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">City / District</label>
                  <input
                    required
                    type="text"
                    placeholder="City"
                    value={addrForm.city}
                    onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
                    className="w-full p-2 border border-gray-300 rounded outline-none focus:border-[#800020]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">State</label>
                  <input
                    required
                    type="text"
                    placeholder="State"
                    value={addrForm.state}
                    onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })}
                    className="w-full p-2 border border-gray-300 rounded outline-none focus:border-[#800020]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Pincode</label>
                  <input
                    required
                    maxLength={6}
                    type="text"
                    placeholder="638104"
                    value={addrForm.pin}
                    onChange={(e) => setAddrForm({ ...addrForm, pin: e.target.value })}
                    className="w-full p-2 border border-gray-300 rounded outline-none focus:border-[#800020]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Address Label</label>
                <select
                  value={addrForm.type}
                  onChange={(e) => setAddrForm({ ...addrForm, type: e.target.value })}
                  className="w-full p-2 border border-gray-300 rounded outline-none bg-white"
                >
                  <option value="Home">Home (All day delivery)</option>
                  <option value="Work">Work (Delivery 9 AM - 6 PM)</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div className="pt-3 border-t border-gray-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddressModalOpen(false)}
                  className="px-4 py-2 border border-gray-300 rounded text-gray-700 hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#800020] text-white rounded font-semibold hover:bg-[#600018]"
                >
                  Save Address
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- MODAL 2: RETURN REQUEST MODAL --- */}
      {returnOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3">
              <h3 className="font-serif text-lg font-bold text-gray-800 m-0">Request Product Return</h3>
              <button
                onClick={() => setReturnOrder(null)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X size={18} />
              </button>
            </div>

            <div className="text-xs space-y-3">
              <p className="text-gray-600">
                Requesting return for Order <strong className="font-mono">#{returnOrder.id.slice(0, 8)}</strong>
              </p>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Reason for Return</label>
                <select
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  className="w-full p-2 border border-gray-300 rounded outline-none bg-white"
                >
                  <option value="Defective or damaged item">Defective or damaged item</option>
                  <option value="Wrong size or dimensions">Wrong size or dimensions</option>
                  <option value="Color mismatch from picture">Color mismatch from picture</option>
                  <option value="Product not as expected">Product not as expected</option>
                  <option value="Other reason">Other reason</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Additional Comments (Optional)</label>
                <textarea
                  rows={3}
                  placeholder="Provide any extra context..."
                  value={returnNotes}
                  onChange={(e) => setReturnNotes(e.target.value)}
                  className="w-full p-2 border border-gray-300 rounded outline-none resize-none"
                />
              </div>

              <div className="p-2.5 bg-amber-50 rounded border border-amber-200 text-amber-900 text-[11px]">
                <p className="font-bold m-0 mb-0.5">Return Policy Guidelines</p>
                <p className="m-0">Returns are processed within 3-5 business days upon pickup inspection.</p>
              </div>

              <div className="pt-3 border-t border-gray-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReturnOrder(null)}
                  className="px-4 py-2 border border-gray-300 rounded text-gray-700 hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSubmitReturn}
                  className="px-4 py-2 bg-[#800020] text-white rounded font-semibold hover:bg-[#600018]"
                >
                  Submit Return
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL 3: DIGITAL TAX INVOICE PREVIEW MODAL --- */}
      {invoiceOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3">
              <div className="flex items-center gap-2">
                <FileText size={20} className="text-[#800020]" />
                <h3 className="font-serif text-lg font-bold text-gray-800 m-0">Official Tax Invoice</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="p-1.5 text-gray-600 hover:text-black border border-gray-300 rounded flex items-center gap-1 text-xs"
                >
                  <Printer size={14} />
                  <span>Print</span>
                </button>
                <button
                  onClick={() => setInvoiceOrder(null)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Invoice Print Document View */}
            <div className="space-y-4 text-xs font-sans p-2">
              <div className="flex justify-between items-start border-b pb-4">
                <div>
                  <h2 className="font-serif text-xl font-bold text-[#800020] m-0">SRI SHIVANI SILKS</h2>
                  <p className="text-gray-500 m-0">Elegance Woven in Tradition</p>
                  <p className="text-gray-500 m-0 text-[11px]">GSTIN: 33AAAAA0000A1Z5</p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-sm text-gray-800 m-0">INVOICE</p>
                  <p className="text-gray-500 font-mono text-[11px]">#{invoiceOrder.id}</p>
                  <p className="text-gray-500 text-[11px]">Date: {invoiceOrder.created_at ? new Date(invoiceOrder.created_at).toLocaleDateString("en-IN") : "—"}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 bg-gray-50 p-3 rounded border border-gray-200 text-[11px]">
                <div>
                  <strong className="block text-gray-700 mb-1">Billed & Shipped To:</strong>
                  <p className="m-0 font-bold text-gray-800">{name || "Valued Customer"}</p>
                  <p className="m-0 text-gray-600">{email}</p>
                  {phone && <p className="m-0 text-gray-600">{phone}</p>}
                </div>
                <div>
                  <strong className="block text-gray-700 mb-1">Payment Method:</strong>
                  <p className="m-0 font-bold text-gray-800 uppercase">{invoiceOrder.payment || "Online"}</p>
                  <p className="m-0 text-gray-600">Status: <span className="font-semibold text-emerald-700">{invoiceOrder.status}</span></p>
                </div>
              </div>

              {/* Items Table */}
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-100 border-b border-gray-300 text-gray-700">
                    <th className="p-2 font-bold">Item Description</th>
                    <th className="p-2 font-bold text-center">SKU</th>
                    <th className="p-2 font-bold text-center">Qty</th>
                    <th className="p-2 font-bold text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {invoiceOrder.order_items.map((item: any, i: number) => (
                    <tr key={i}>
                      <td className="p-2 font-medium text-gray-800">{item.name}</td>
                      <td className="p-2 text-center font-mono text-[11px] text-gray-500">{item.sku}</td>
                      <td className="p-2 text-center text-gray-700">{item.qty}</td>
                      <td className="p-2 text-right font-semibold text-gray-800">{money(item.price || invoiceOrder.total / item.qty)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="border-t pt-3 flex flex-col items-end gap-1 text-xs">
                <div className="flex justify-between w-48 text-gray-600">
                  <span>Subtotal:</span>
                  <span>{money(invoiceOrder.total)}</span>
                </div>
                <div className="flex justify-between w-48 text-gray-600">
                  <span>Shipping Fee:</span>
                  <span className="text-emerald-700 font-medium">FREE</span>
                </div>
                <div className="flex justify-between w-48 border-t border-gray-300 pt-1 text-sm font-bold text-[#800020]">
                  <span>Total Paid:</span>
                  <span>{money(invoiceOrder.total)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cancellation Request Modal */}
      {cancelOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-xl text-xs">
            <div className="flex items-center justify-between border-b border-gray-200 pb-2">
              <h3 className="font-serif text-lg font-bold text-[#800020]">
                Request Order Cancellation
              </h3>
              <button onClick={() => setCancelOrder(null)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <p className="text-gray-700">
              Order ID: <strong className="font-mono">#{cancelOrder.id.slice(0, 8)}</strong> ·{" "}
              Total: <strong>{money(cancelOrder.total)}</strong>
            </p>
            <div className="rounded-lg bg-gray-50 p-2.5 text-[11px] text-gray-700">
              {(cancelOrder.order_items || []).map((it: any) => `${it.name} × ${it.qty}`).join(", ")}
            </div>
            <label className="block font-medium text-gray-700">
              Cancellation Reason *
              <textarea
                rows={3}
                required
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Tell us why you want to cancel this order…"
                className="mt-1 w-full rounded border border-gray-300 p-2"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelOrder(null)}
                className="px-3 py-1.5 border border-gray-300 rounded text-gray-700"
              >
                Go Back
              </button>
              <button
                type="button"
                disabled={cancelBusy}
                onClick={async () => {
                  if (cancelReason.trim().length < 3) {
                    note({ text: "Please enter a cancellation reason.", type: "error" });
                    return;
                  }
                  setCancelBusy(true);
                  try {
                    await api("request_cancellation", {
                      id: cancelOrder.id,
                      reason: cancelReason.trim(),
                    });
                    loadOrders((prev) =>
                      prev.map((x) =>
                        x.id === cancelOrder.id
                          ? { ...x, status: "cancellation_requested", cancellation_requests: [{ status: "requested", reason: cancelReason.trim() }] }
                          : x,
                      ),
                    );
                    setCancelOrder(null);
                    note({
                      text: "Your cancellation request has been submitted. Please wait for admin approval.",
                      type: "success",
                    });
                  } catch (e: any) {
                    note({ text: e?.message || "Unable to submit cancellation request.", type: "error" });
                  } finally {
                    setCancelBusy(false);
                  }
                }}
                className="px-3 py-1.5 bg-[#800020] text-white rounded font-semibold"
              >
                {cancelBusy ? "Submitting…" : "Confirm Cancellation Request"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
