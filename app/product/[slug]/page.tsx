import Shop from "../../shop";
import { catalog } from "../../db";
import { notFound } from "next/navigation";
type Props = {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ preview?: string }>;
};
export async function generateMetadata({ params }: Props) {
  const { slug } = await params,
    p = (await catalog()).products.find((p) => p.slug === slug);
  const plainDesc = String(p?.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return {
    title: (p?.name || "Product") + " | Sri Shivani Silks",
    description: plainDesc,
    openGraph: { images: p?.images || [] },
  };
}
export default async function Detail({ params, searchParams }: Props) {
  const { slug } = await params,
    sp = searchParams ? await searchParams : {},
    data = await catalog(sp.preview === "1"),
    p = data.products.find((p) => p.slug === slug);
  if (!p) notFound();
  const plainDesc = String(p.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Product",
            name: p.name,
            image: p.images.map(
              (i) =>
                new URL(
                  i,
                  process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
                ),
            ),
            description: plainDesc,
            offers: p.variants.map((v) => ({
              "@type": "Offer",
              priceCurrency: "INR",
              price: v.price,
              availability:
                "https://schema.org/" + (v.stock ? "InStock" : "OutOfStock"),
            })),
          }).replaceAll("<", "\\u003c"),
        }}
      />
      <Shop data={data} detail={p} />
    </>
  );
}
