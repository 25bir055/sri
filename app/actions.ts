import { client } from "./db";
export async function api(action: string, body: object) {
  const token = (await client?.auth.getSession())?.data.session?.access_token;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) headers.Authorization = "Bearer " + token;
  const res = await fetch("/api", {
    method: "POST",
    headers,
    body: JSON.stringify({ ...body, action }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Error(data.error || "Request failed");
  return data;
}
