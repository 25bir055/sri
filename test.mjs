import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite(),
  run = (s) => db.exec(s),
  one = async (s) => (await db.query(s)).rows[0];
await run(
  `create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as $$select current_setting('app.uid')::uuid$$;create schema storage;create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);create table storage.objects(bucket_id text);`,
);
await run(readFileSync("supabase/001.sql", "utf8"));
const user = crypto.randomUUID(),
  id = crypto.randomUUID();
await run(`insert into auth.users values('${user}');set role service_role`);
const reserve = (r, q = 5) =>
  one(
    `select * from reserve('${user}','${r}','{"pin":"638001"}','{"SS0-Free size":${q}}','',false,false)`,
  );
assert.equal((await reserve(id)).total, 27450);
await reserve(id);
await assert.rejects(reserve(crypto.randomUUID()));
await run(
  `update orders set gateway='g';select capture('g','p',2745000);select capture('g','p',2745000);set role authenticated;set app.uid='${crypto.randomUUID()}'`,
);
assert.equal(await one("select * from orders"), undefined);
await assert.rejects(
  run(`insert into user_roles(id,role) values('${user}','admin')`),
);
await run(`set app.uid='${user}'`);
assert.equal((await one("select * from orders")).payment, "paid");
await run("update orders set payment='refunded'");
assert.equal((await one("select payment from orders")).payment, "paid");
await run("set role service_role");
await assert.rejects(run("select capture('g','bad',1)"));
const second = crypto.randomUUID();
await reserve(second, 2);
await run(`select cancel_order('${second}');select cancel_order('${second}');`);
assert.equal(
  (await one("select stock from inventory where sku='SS0-Free size'")).stock,
  3,
);
await run(
  "insert into coupons(code,percent,expires) values('WELCOME',10,now()+interval '1 day')",
);
const pricing = `'${user}','${crypto.randomUUID()}','{"pin":"638001"}','{"SS2-Free size":1}','WELCOME',false`;
assert.equal((await one(`select * from reserve(${pricing},true)`)).total, 1440);
await assert.rejects(one(`select * from reserve(${pricing},false,99)`));
console.log("OK");
await db.close();
