import Shop from "./shop";
import { catalog } from "./db";
export const dynamic = "force-dynamic";
export default async function Home() {
  return <Shop data={await catalog()} />;
}
