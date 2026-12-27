import { catalog } from "./db";
export const dynamic = "force-dynamic";
export default async function sitemap() {
  const url = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  return [
    { url },
    ...(await catalog()).products.map((p) => ({
      url: url + "/product/" + p.slug,
    })),
  ];
}
