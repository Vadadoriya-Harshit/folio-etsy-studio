import sharp from "sharp";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { TOTP, Secret } from "otpauth";
import { random } from "../lib/store.js";
import { readFile } from "node:fs/promises";
import { zipSync } from "fflate";
assert.match(process.env.APP_ORIGIN, /^http:\/\/127\.0\.0\.1:\d+$/);
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 980 },
  });
  page.setDefaultTimeout(9000);
  page.on("pageerror", (e) => console.log(e.message));
  await page.goto(process.env.APP_ORIGIN);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const email = page.locator("input[name=email]");
  const password = page.locator("input[name=password]");
  await email.fill("previous@example.org");
  await password.fill(random());
  await click("Create account");
  assert.equal(await email.inputValue(), "");
  assert.equal(await password.inputValue(), "");
  await email.fill("wrong@example.org");
  await password.fill(random());
  await click("Clear fields");
  assert.equal(await email.inputValue(), "");
  assert.equal(await password.inputValue(), "");
  console.log("Blank signup and Clear fields passed");
  await page
    .locator("input[name=email]")
    .fill(random().slice(0, 10) + "@example.org");
  await page.locator("input[name=password]").fill(random());
  await click("Set up authenticator");
  const secret = await page.locator(".sellerLogin details code").textContent();
  await page
    .locator("input[name=code]")
    .fill(new TOTP({ secret: Secret.fromBase32(secret) }).generate());
  await click("Verify and sign in");
  await page.getByRole("heading", { name: "Bulk listing studio" }).waitFor();
  await click("Master settings");
  await page.getByLabel("Price", { exact: true }).fill("25");
  await click("Save settings");
  await page.locator(".bulkDialog").waitFor({ state: "hidden" });
  let attempts = 0;
  page.on("request", (r) => {
    if (r.url().includes("bulk-upload")) attempts++;
  });
  const toggle = page.getByLabel("Preview only · no upload");
  await toggle.check();
  await page
    .locator('.bulkApp input[accept=".zip"]')
    .setInputFiles({
      name: "preview.zip",
      mimeType: "application/zip",
      buffer: Buffer.from(
        zipSync({
          "Sample/main.jpg": await readFile("public/demo/00.jpg"),
          "Sample/product.json": new TextEncoder().encode(
            JSON.stringify({ facts: "Local test description." }),
          ),
        }),
      ),
    });
  await page.getByText("Local test description.", { exact: true }).waitFor();
  assert.equal(attempts, 0);
  await page.keyboard.press("Escape");
  await toggle.uncheck();
  const extra = {};
  for (let i = 0; i < 103; i++)
    extra["Silver band " + i + "/01.png"] = await sharp({
      create: {
        width: 80,
        height: 80,
        channels: 3,
        background: { r: i * 2, g: 80, b: 123 },
      },
    })
      .png()
      .toBuffer();
  await page.locator('.bulkApp input[accept=".zip"]').setInputFiles({
    name: "launch.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(
      zipSync({
        ...extra,
        "Ring A/main.jpg": await readFile("public/demo/00.jpg"),
        "Ring B/main.jpg": await readFile("public/demo/10.jpg"),
      }),
    ),
  });
  await page
    .getByLabel("Preview Ring A", { exact: true })
    .waitFor()
    .catch(async (e) => {
      console.log((await page.locator("body").innerText()).slice(0, 1000));
      throw e;
    });
  await page
    .getByText("105 products", { exact: true })
    .waitFor({ timeout: 60000 });
  assert.equal(await page.locator(".bscroll tbody tr").count(), 105);
  await page.getByLabel("Price 1", { exact: true }).fill("37");
  await page.getByText("All changes saved").waitFor();
  await page.reload();
  await page.getByLabel("Preview Ring A", { exact: true }).waitFor();
  assert.equal(
    await page.getByLabel("Price 1", { exact: true }).inputValue(),
    "37",
  );
  await page.screenshot({ path: "/tmp/sheet.png" });
  await click("Preview Ring A");
  await page.getByRole("heading", { name: "Listing preview" }).waitFor();
  await page.keyboard.press("Escape");
  await page.getByLabel("Select all visible").check();
  await click("Bulk edit");
  await page.locator("dialog .bfields input").fill("45");
  await click("Confirm · Update selected rows");
  await page.getByText("105 product(s) · changes saved", { exact: true }).waitFor();
  await page.locator(".bulkDialog").waitFor({ state: "hidden" });
  assert.equal(
    await page.getByLabel("Price 105", { exact: true }).inputValue(),
    "45",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "/tmp/phone.png" });
  console.log(
    "Browser signup, settings, ZIP upload, autosave, reload and preview passed",
  );
} finally {
  await browser.close();
}
