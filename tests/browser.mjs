import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
});
try {
  let p = await browser.newPage({ viewport: { width: 1440, height: 970 } });
  p.setDefaultTimeout(6000);
  p.on("pageerror", (e) => console.log(e.message));
  p.on("response", (r) => {
    if (r.status() >= 400) console.log(r.url(), r.status());
  });
  await p.goto("http://127.0.0.1:3000");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  try {
    await click("Try sample batch");
    await p.waitForSelector("article");
    await p.waitForTimeout(500);
    await p.setViewportSize({ width: 390, height: 844 });
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      390,
    );
    await click("Next image");
    await click("Approve listing");
    await click("Edit details");
    await p.fill('input[name="title"]', "Changed title");
    await click("Save & preview");
    await click("Approve listing");
    await click("Simulate publish");
    await click("Confirm simulation");
    await p.getByText("Simulation complete", { exact: false }).waitFor();
    await click("Remove");
    await p.locator("dialog button.primary").click();
    await p.waitForTimeout(300);
    await p.locator("input[type=file]").setInputFiles("samples/Amalfi Coast");
    await p.getByText("No tags added").waitFor();
    console.log("UI workflow passed");
  } catch (e) {
    console.log((await p.locator("body").innerText()).slice(0, 700));
    throw e;
  }
} finally {
  await browser.close();
}
