import Shop from "../../shop";
import { catalog } from "../../db";
import { notFound } from "next/navigation";
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props) {
  const { slug } = await params,
    p = (await catalog()).products.find((p) => p.slug === slug);
  return {
    title: p?.name + " | Sri Shivani Silks",
    description: p?.description,
    openGraph: { images: p?.images || [] },
  };
}
export default async function Detail({ params }: Props) {
  const { slug } = await params,
    data = await catalog(),
    p = data.products.find((p) => p.slug === slug);
  if (!p) notFound();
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
            description: p.description,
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
