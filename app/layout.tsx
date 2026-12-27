import "./style.css";
export const metadata = {
  title: "Sri Shivani Silks | Elegance Woven in Tradition",
  description: "Discover sarees, chudidars and festive kids wear.",
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  ),
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
