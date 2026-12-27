import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
mkdirSync("tmp", { recursive: true });
const port = 32200 + Math.floor(Math.random() * 500);
const origin = "http://127.0.0.1:" + port;
const child = spawn(process.execPath, ["server.js"], {
  env: { ...process.env, DB_FILE: ":memory:", PORT: String(port) },
});
child.stderr.pipe(process.stderr);
let browser;
try {
  await new Promise((resolve, reject) => {
    child.stdout.once("data", resolve);
    child.once("exit", () => reject(Error("Test server unavailable")));
  });
  browser = await chromium.launch({
    executablePath:
      process.env.BROWSER_PATH ||
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  });
  const ctx = await browser.newContext({
    viewport: { width: 1366, height: 900 },
    serviceWorkers: "block",
  });
  const outbound = [],
    errors = [];
  await ctx.route("**/*", (route) => {
    if (new URL(route.request().url()).origin === origin)
      return route.continue();
    outbound.push(route.request().url());
    return route.abort();
  });
  await ctx.addInitScript(() => {
    window.reviewedLinks = [];
    window.open = (url, ...rest) => {
      window.reviewedLinks.push([url, ...rest]);
      return null;
    };
  });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(4500);
  const locator = (s) => p.locator(s).first();
  const click = (s) => locator('[data-action="' + s + '"]').click();
  const act = (s) => locator('dialog [data-action="' + s + '"]').click();
  const field = (n) => locator('dialog [name="' + n + '"]');
  const fill = (n, v) => field(n).fill(String(v));
  const select = (n, v) => field(n).selectOption(String(v));
  const submit = () => p.click("dialog form button.primary");
  const closed = () => p.waitForSelector("dialog", { state: "hidden" });
  const done = async () => {
    await submit();
    await closed();
  };
  const close = () => act("close");
  const text = () => p.locator("dialog").innerText();
  const state = async () =>
    (await (await p.request.get(origin + "/api/session")).json()).data;
  const capture = async (name) => {
    await p.waitForTimeout(250);
    await p.screenshot({ path: "tmp/" + name + ".png" });
  };
  const print = async (name) => {
    await p.emulateMedia({ media: "print" });
    await p.pdf({ path: "tmp/" + name + ".pdf", format: "A4" });
    await p.emulateMedia({ media: null });
  };
  await p.goto(origin);
  await p.click("#sample");
  await p.waitForSelector(".metric");
  const opening = await state();
  await click("page:Customers");
  await click("person");
  await fill("name", "Sample Buyer");
  await fill("phone", "+1 (202) 555-0106");
  await done();
  const start = async () => {
    await click("newOrder");
    await p.fill("#buyerSearch", "Sample Buy");
    await act("choose:13");
    await act("add:4");
    await submit();
    await p.waitForSelector("#remaining");
  };
  for (const [width, height, motion] of [
    [1366, 900, "no-preference"],
    [768, 900, "reduce"],
    [390, 844, "reduce"],
    [320, 640, "no-preference"],
  ]) {
    await p.setViewportSize({ width, height });
    await p.emulateMedia({ reducedMotion: motion });
    await start();
    if (motion === "reduce")
      assert.equal(
        await p.evaluate(
          () =>
            window.gsap.getTweensOf(document.querySelector("dialog")).length,
        ),
        0,
      );
    const rects = () =>
      p.evaluate(() =>
        ["dialog", "[name=amount]", "#confirmed", ".review button.primary"].map(
          (s) => {
            const r = document.querySelector(s).getBoundingClientRect();
            return [r.x, r.y, r.width, r.height].map(Math.round);
          },
        ),
      );
    await p.waitForTimeout(280);
    const before = await rects();
    assert.equal(await p.innerText("#remaining"), "Rs 450");
    await fill("amount", 500);
    assert.match(await p.innerText("#error"), /exceeds.*50/);
    assert.equal(await p.innerText("#remaining"), "—");
    assert.deepEqual(await rects(), before);
    await submit();
    assert.deepEqual(await rects(), before);
    assert.equal((await state()).orders.length, opening.orders.length);
    if (width === 390 || width === 1366) await capture("over" + width);
    await fill("amount", 125);
    assert.equal(await p.innerText("#remaining"), "Rs 325");
    await submit();
    assert.match(await p.innerText("#error"), /Confirm/);
    assert.deepEqual(await rects(), before);
    await p.check("#confirmed");
    assert.deepEqual(await rects(), before);
    await select("method", "Card");
    assert.equal(await p.isChecked("#confirmed"), false);
    assert.deepEqual(await rects(), before);
    assert.ok(
      await p.locator("dialog").evaluate((d) => d.scrollWidth <= d.clientWidth),
    );
    await close();
    await close();
  }
  console.log(
    "Stable review at four widths. Invalid, unconfirmed and changed payments blocked.",
  );
  await p.setViewportSize({ width: 1366, height: 900 });
  await start();
  await submit();
  await p.waitForSelector(".statement");
  const order = (await state()).orders[0];
  await act("shareOrder:" + order.id);
  assert.match(await field("message").inputValue(), /Invoice #/);
  assert.ok(await locator("#reviewShare button.primary").isDisabled());
  await fill("destination", "+1 202 555 0122");
  await field("checkedRecipient").check();
  assert.ok(await locator("#reviewShare button.primary").isDisabled());
  assert.match(await p.innerText("#error"), /match/);
  await fill("destination", "bad");
  assert.ok(await locator("#reviewShare button.primary").isDisabled());
  await fill("destination", "+1 202 555 0106");
  await field("checkedRecipient").check();
  await select("documentKind", "1");
  assert.equal(await field("checkedRecipient").isChecked(), false);
  assert.match(await field("message").inputValue(), /Order #/);
  await print("orderReview");
  assert.deepEqual(await p.evaluate(() => window.reviewedLinks), []);
  await select("documentKind", "0");
  await capture("whatsApp");
  await print("invoiceReview");
  await field("checkedRecipient").check();
  await submit();
  const links = await p.evaluate(() => window.reviewedLinks);
  assert.equal(links.length, 1);
  const link = new URL(links[0][0]);
  assert.equal(link.origin, "https://wa.me");
  assert.equal(link.pathname, "/12025550106");
  assert.match(link.searchParams.get("text"), /Outstanding Rs 450/);
  assert.doesNotMatch(link.searchParams.get("text"), /cost|margin/i);
  await close();
  await p.waitForSelector(".statement");
  await close();
  console.log(
    "Recipient, document selection, manual draft and print fallback verified without WhatsApp traffic.",
  );

  // more checks
  assert.deepEqual(outbound, []);
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  child.kill();
}
