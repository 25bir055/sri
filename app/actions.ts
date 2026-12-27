import { client } from "./db";
export async function api(action: string, body: object) {
  const token = (await client?.auth.getSession())?.data.session?.access_token;
  const res = await fetch("/api", {
    method: "POST",
    headers: { Authorization: "Bearer " + token },
    body: JSON.stringify({ ...body, action }),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error);
  return data;
}
