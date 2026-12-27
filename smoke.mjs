import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  for (const width of [1440, 390]) {
    const p = await browser.newPage({ viewport: { width, height: 940 } });
    p.setDefaultTimeout(4000);
    p.on("pageerror", (e) => console.error(e.message));
    await p.goto("http://127.0.0.1:3000", { waitUntil: "networkidle" });
    await p.screenshot({ path: "/tmp/" + width + ".png" });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
    await click("Next banner");
    await click("Previous banner");
    await p.getByRole("textbox", { name: "Search" }).fill("Emerald");
    await click("Find");
    await p.getByLabel("Fabric").selectOption("Silk");
    await click("Wishlist");
    await click("Quick view");
    await p.locator("dialog").getByText("Add to bag").first().click();
    await click("+");
    await click("Checkout");
    await p.getByText("Preview only.", { exact: false }).waitFor();
    await click("Close");
    await p.locator("article a").first().click();
    await p.waitForURL("**/product/**");
    await p.getByText("Related products").waitFor();
    await p.goto("http://127.0.0.1:3000/admin");
    await p.getByText("Administrator access required").waitFor();
    console.log(width, "passed");
  }
} finally {
  await browser.close();
}
