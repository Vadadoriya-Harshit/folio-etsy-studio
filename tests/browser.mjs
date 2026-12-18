import { TOTP, Secret } from "otpauth";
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
    await p.getByLabel("Email").fill(process.env.TEST_SELLER_EMAIL);
    await p
      .getByLabel("Studio password")
      .fill(process.env.TEST_SELLER_PASSWORD);
    await click("Continue");
    await p
      .getByLabel("Six-digit code")
      .fill(
        new TOTP({
          secret: Secret.fromBase32(process.env.TEST_TOTP_KEY),
        }).generate(),
      );
    await click("Verify and sign in");
    await click("Try sample batch");
    await p.waitForSelector("article");
    await click("Shop setup");
    await p.getByText("Etsy account", { exact: true }).waitFor();
    await p.keyboard.press("Escape");

    const query = p.getByLabel("Search listings");
    await query.fill("Golden Hour");
    assert.equal(await p.locator(".item").count(), 1);
    await query.fill("");
    await p.locator(".metric").nth(2).click();
    await click("Clear filters");
    await click("Session activity");
    await p.getByText("This session").waitFor();
    await p.keyboard.press("Escape");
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
    await p.route("**/api/list", async (route) => {
      const original = await route.fetch();
      const data = await original.json();
      await route.fulfill({
        json: {
          ...data,
          connected: true,
          configured: true,
          shop: { ...data.shop, id: "123" },
        },
      });
    });
    await p.route("**/api/verify", (route) =>
      route.fulfill({
        json: {
          shop: { id: "123", shipping: "1", processing: "2", currency: "USD" },
          options: {
            shipping: [{ id: "1" }],
            processing: [{ id: "2" }],
            returns: [],
            category: [],
            errors: {},
          },
          account: {
            name: "BluePottery",
            member: "79",
            id: "123",
            currency: "USD",
            active: true,
            checked: Date.now(),
          },
        },
      }),
    );
    await p.reload();
    await p.getByText("Shop #123", { exact: false }).first().waitFor();
    await click("Manage account");
    await p.getByText("Etsy member #79").waitFor();
    await p.keyboard.press("Escape");
    await p.route("**/api/verify", (route) =>
      route.fulfill({ status: 400, json: { error: "Etsy account mismatch." } }),
    );
    await p.reload();
    await p
      .getByRole("alert")
      .getByText("Etsy account mismatch.")
      .or(p.getByRole("alert").filter({ hasText: "Etsy account mismatch." }))
      .first()
      .waitFor();
    assert.equal(await p.getByText("BluePottery", { exact: true }).count(), 0);
    console.log("UI workflow passed");
  } catch (e) {
    throw e;
  }
} finally {
  await browser.close();
}
