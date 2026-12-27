export const groups: Record<string, string[]> = {
  Sarees: [
    "Pattu Silk",
    "Kanchipuram Silk",
    "Tasar Silk",
    "Soft Silk",
    "Cotton",
    "Georgette",
    "Bridal",
    "Fancy",
  ],
  Chudidars: [
    "Ready-made",
    "Unstitched",
    "Designer",
    "Party Wear",
    "Festival Wear",
  ],
  "Kids Wear": ["Girls Wear", "Boys Wear", "Traditional Wear", "Festival Wear"],
};
export const settings = {
  logo: "",
  announcement: "Complimentary shipping on orders above ₹2,000",
  contact: "",
  whatsapp: "",
  returns: "Contact us within 7 days of delivery for returns of unworn items.",
  sections: [
    "New Arrivals",
    "Best Sellers",
    "Festival",
    "Bridal",
    "Chudidars",
    "Kids Wear",
    "Offers",
  ],
};
export const shipping = {
  fee: 99,
  threshold: 2000,
  cod: false,
  pins: [] as string[],
};
export const banners = [
  {
    title: "The Bridal Edit",
    subtitle: "Kanchipuram silks",
    image: "/hero.webp",
    filter: "Bridal",
  },
  {
    title: "Festive Silks",
    subtitle: "The celebration collection",
    image: "/0.webp",
    filter: "Festival",
  },
];
export const products = [
  "Mayil Emerald Silk",
  "Kumkum Rose Bridal Silk",
  "Malligai Cotton",
  "Nila Teal Chudidar",
  "Roja Pink Chudidar",
  "Little Royals Festive Set",
  "Arasi Crimson Bridal Silk",
].map((name, i) => {
  const price = [5490, 12500, 1490, 1890, 2590, 1290, 14990][i],
    group_name =
      i === 5 ? "Kids Wear" : [3, 4].includes(i) ? "Chudidars" : "Sarees",
    image = i === 6 ? "/hero.webp" : "/" + i + ".webp";
  return {
    id: i + 1,
    name,
    slug: name.toLowerCase().replaceAll(" ", "-"),
    group_name,
    category: [
      "Pattu Silk",
      "Bridal",
      "Cotton",
      "Ready-made",
      "Designer",
      "Traditional Wear",
      "Kanchipuram Silk",
    ][i],
    fabric: ["Silk", "Silk", "Cotton", "Cotton", "Georgette", "Silk", "Silk"][
      i
    ],
    colour: name.split(" ")[1],
    description:
      "A graceful " + group_name + " selection from Sri Shivani Silks.",
    care: "Dry clean only",
    length: group_name === "Sarees" ? "5.5 m + blouse piece" : "",
    tags: [
      "Offers",
      i % 2 ? "Best Sellers" : "New Arrivals",
      i === 1 || i === 6 ? "Bridal" : "Festival",
    ],
    images: [image],
    variants: (group_name === "Sarees"
      ? ["Free size"]
      : i === 5
        ? ["4Y", "6Y"]
        : ["S", "M", "L"]
    ).map((size) => ({
      sku: "SS" + i + "-" + size,
      size,
      price,
      mrp: price + 500,
      stock: 8,
    })),
  };
});
export type Product = (typeof products)[number];
export type Catalog = {
  products: Product[];
  groups: typeof groups;
  settings: typeof settings;
  shipping: typeof shipping;
  banners: typeof banners;
  reviews: { product_id: number; body: string; rating: number }[];
};
export const demo: Catalog = {
  products,
  groups,
  settings,
  shipping,
  banners,
  reviews: [],
};
export const money = (n: number) => "₹" + n.toLocaleString("en-IN");
