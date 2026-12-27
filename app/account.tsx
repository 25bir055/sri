"use client";
import { useEffect, useState } from "react";
import { client } from "./db";
import { money } from "./data";
export default function Account({
  uid,
  reset,
  show,
}: {
  uid: string;
  reset: boolean;
  show: (x: string) => void;
}) {
  const [mode, set] = useState(reset ? "Reset" : "Login"),
    [msg, note] = useState(""),
    [orders, load] = useState<any[]>([]),
    [name, edit] = useState(""),
    [addresses, save] = useState<any[]>([]);
  useEffect(() => {
    if (uid && client) {
      client
        .from("orders")
        .select("*,order_items(*),return_requests(*)")
        .eq("owner", uid)
        .order("created_at", { ascending: false })
        .then(({ data, error }) =>
          error ? note("Unable to read orders") : load(data),
        );
      client
        .from("profiles")
        .select("*")
        .eq("id", uid)
        .maybeSingle()
        .then(({ data }) => edit(data?.name || ""));
      client
        .from("addresses")
        .select("*")
        .eq("owner", uid)
        .then(({ data }) => save(data || []));
    }
  }, [uid]);
  if (!client)
    return (
      <p>Preview only. Configure Supabase to sign in and place an order.</p>
    );
  const db = client;
  if (!uid || reset)
    return (
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const a = new FormData(e.currentTarget),
            email = String(a.get("email")),
            password = String(a.get("password")),
            redirectTo = location.origin;
          const { error } = await (mode === "Login"
            ? db.auth.signInWithPassword({ email, password })
            : mode === "Register"
              ? db.auth.signUp({
                  email,
                  password,
                  options: { emailRedirectTo: redirectTo },
                })
              : mode === "Forgot password"
                ? db.auth.resetPasswordForEmail(email, { redirectTo })
                : db.auth.updateUser({ password }));
          if (error) note(error.message);
          else if (mode === "Reset") show("Account");
          else
            note(
              mode === "Login" ? "Signed in" : "Check your email for a link.",
            );
        }}
      >
        <p>{mode}</p>
        {!reset && (
          <input name="email" placeholder="Email" type="email" required />
        )}
        {mode !== "Forgot password" && (
          <input
            type="password"
            name="password"
            placeholder="Password"
            required
            minLength={8}
          />
        )}
        <button className="solid">Continue</button>
        {!reset &&
          ["Login", "Register", "Forgot password"]
            .filter((x) => x !== mode)
            .map((x) => (
              <button
                type="button"
                key={x}
                onClick={() => {
                  set(x);
                  note("");
                }}
              >
                {x}
              </button>
            ))}
        {msg}
      </form>
    );
  return (
    <div className="stack">
      <input
        placeholder="Full name"
        value={name}
        onChange={(e) => edit(e.target.value)}
      />
      <button
        onClick={async () =>
          note(
            (await db.from("profiles").upsert({ id: uid, name })).error
              ? "Unable to save"
              : "Profile saved",
          )
        }
      >
        Save name
      </button>
      <button onClick={() => show("Reset")}>Change password</button>
      <button onClick={() => db.auth.signOut()}>Sign out</button>
      {msg}
      <h3>Addresses</h3>
      {addresses.map((a) => (
        <div key={a.id}>
          {Object.values(a.data).join(", ")}{" "}
          <button
            onClick={async () => {
              if (!(await db.from("addresses").delete().eq("id", a.id)).error)
                save(addresses.filter((x) => x !== a));
            }}
          >
            Remove
          </button>
        </div>
      ))}
      <h3>Orders</h3>
      {orders.map((o) => (
        <section key={o.id}>
          <strong>
            {o.status} · {o.payment} · {money(o.total)}
          </strong>
          <p>{o.id}</p>
          {o.order_items.map((x: any) => (
            <p key={x.sku}>
              {x.name} × {x.qty}
            </p>
          ))}
          <p>Tracking {o.tracking || "—"}</p>
          {o.payment === "pending" && o.status === "pending" && (
            <button
              onClick={() =>
                import("./checkout").then((m) =>
                  m.resume(o, () => location.reload(), alert),
                )
              }
            >
              Resume payment
            </button>
          )}
          {o.return_requests?.length ? (
            <p>Return {o.return_requests[0].status}</p>
          ) : (
            o.status === "delivered" && (
              <button
                onClick={async () => {
                  const reason = prompt("Reason for return");
                  if (reason) {
                    const { error } = await db
                      .from("return_requests")
                      .insert({ order_id: o.id, reason });
                    if (error) alert("Unable to request return");
                    else location.reload();
                  }
                }}
              >
                Request return
              </button>
            )
          )}
        </section>
      ))}
    </div>
  );
}
