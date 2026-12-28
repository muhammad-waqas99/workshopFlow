import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
mkdirSync("tmp", { recursive: true });
const port = 40600 + Math.floor(Math.random() * 500);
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
    serviceWorkers: "allow",
  });
  const outbound = [],
    errors = [];
  await ctx.route("**/*", (route) => {
    if (new URL(route.request().url()).origin === origin)
      return route.continue();
    outbound.push(route.request().url());
    return route.abort();
  });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));

  p.on("pageerror", (e) => console.log(e.stack));
  p.setDefaultTimeout(6500);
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
  await p.goto(origin);
  await p.click("#sample");
  await p.waitForSelector(".metric");
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  await click("manage");
  await capture("addMenu");
  await act("goTo:catalogSetup:category");
  await fill("name", "Test parts");
  await done();
  await click("manage");
  await act("goTo:newService");
  assert.equal(await field("unit").inputValue(), "hour");
  await fill("name", "Test Hourly");
  await select("category", "Modification");
  await fill("defaultMinutes", 90);
  await fill("rate", 1200);
  assert.match(await p.innerText("#hourlyCharge"), /1,800/);
  await capture("addHourly");
  await done();
  const service = (await state()).stock.at(-1);
  assert.equal(service.unit, "hour");
  await click("page:Catalog");
  await capture("addCatalog");
  await click("newMaterial");
  await fill("name", "Test material");
  await select("unit", "kg");
  await fill("qty", 3);
  await fill("rate", 70);
  await done();
  const material = (await state()).stock.at(-1);
  assert.equal(material.type, "Material");
  assert.equal(material.unit, "kg");
  await click("newHardware");
  await fill("name", "Test screw");
  assert.equal(await field("category").inputValue(), "Hardware");
  assert.equal(await field("unit").inputValue(), "piece");
  await fill("qty", 20);
  await fill("rate", 25);
  await done();
  const hardware = (await state()).stock.at(-1);
  assert.equal(hardware.name, "Test screw");
  assert.equal(hardware.category, "Hardware");
  assert.equal(hardware.unit, "piece");
  await click("page:Dashboard");
  await click("newOrder:Sale");
  await fill("walkInName", "Sample visitor");
  await act("source:service");
  assert.equal(await field("itemProductType").count(), 0);
  await act("add:" + service.id);
  assert.equal(await p.innerText("#bill"), "Rs 1,800");
  await act("source:goods");
  await select("itemCategory", "Test parts");
  for (const n of ["itemChild", "itemProductType"])
    assert.ok(await field(n).isEnabled());
  await select("itemChild", "__create");
  assert.equal(await field("parent").inputValue(), "Test parts");
  await fill("name", "Sample group");
  await submit();
  await p.waitForSelector("#cart");
  assert.equal(await field("itemChild").inputValue(), "Sample group");
  await select("itemProductType", "__create");
  await fill("name", "Sample type");
  await submit();
  await p.waitForSelector("#cart");
  assert.equal(await field("itemProductType").inputValue(), "Sample type");
  await act("quickItem");
  await capture("orderChoices");
  await act("orderEntry:product");
  assert.equal(await field("category").inputValue(), "Test parts");
  assert.equal(await field("subcategory").inputValue(), "Sample group");
  assert.equal(await field("productType").inputValue(), "Sample type");
  await fill("name", "Sample product");
  await fill("qty", 3);
  await fill("rate", 200);
  await capture("addProduct");
  await submit();
  await p.waitForSelector("#cart");
  assert.equal(await field("walkInName").inputValue(), "Sample visitor");
  assert.equal(await p.innerText("#bill"), "Rs 2,000");
  await select("itemCategory", "");
  await select("itemChild", "Sample group");
  await select("itemProductType", "Sample type");
  assert.equal(await p.locator("#products button").count(), 1);
  await submit();
  await p.check("#confirmed");
  await submit();
  await p.waitForSelector("dialog[open] .statement");
  const sale = (await state()).orders[0];
  assert.equal(sale.lines[0].durationMinutes, 90);
  assert.equal(sale.lines[1].productType, "Sample type");
  assert.equal(sale.payments[0].amount, 2000);
  await close();
  await click("page:Catalog");
  await p.click(".catalogTree > summary");
  await capture("browseCatalog");
  const productId = sale.lines[1].item,
    serviceId = sale.lines[0].item;
  const group = p
    .locator(".groupRail button")
    .filter({ hasText: "Test parts" });
  await group.click();
  assert.match(await p.innerText(".groupPanel:visible"), /Sample group/);
  await click("treeEdit:" + productId);
  await fill("name", "Updated product");
  await done();
  await click("treeDelete:" + productId);
  await close();
  assert.equal(
    (await state()).stock.find((s) => s.id === productId).name,
    "Updated product",
  );
  await click("treeDelete:" + productId);
  await done();
  const deleted = await state();
  assert.ok(deleted.stock.find((s) => s.id === productId).deletedOn);
  assert.deepEqual(deleted.orders[0], sale);
  assert.equal(
    await p.locator('[data-action="item:' + productId + '"]').count(),
    0,
  );
  await click("newOrder");
  await p.fill("#productSearch", "Updated product");
  assert.equal(
    await p.locator('[data-action="add:' + productId + '"]').count(),
    0,
  );
  await close();
  await p.click(".deletedCatalog summary");
  await click("restoreItem:" + productId);
  await done();
  await p.waitForSelector('[data-action="item:' + productId + '"]');
  for (const width of [768, 390, 320]) {
    await p.setViewportSize({ width, height: 740 });
    await p.locator(".catalogTree summary").scrollIntoViewIfNeeded();
    await p.selectOption("select[name=mobileGroup]", { index: 0 });
    if (width === 390) await capture("mobileBrowse");
    assert.ok(
      await p
        .locator(".catalogExplorer")
        .evaluate((el) =>
          [el, ...el.querySelectorAll(".browseItem")].every(
            (r) => r.scrollWidth <= r.clientWidth + 1,
          ),
        ),
    );
  }
  await p.setViewportSize({ width: 1366, height: 900 });
  await click("page:Services");
  await click("removeItem:" + serviceId);
  await done();
  assert.equal(
    await p.locator('[data-action="usePreset:' + serviceId + '"]').count(),
    0,
  );
  await click("page:Catalog");
  await p.click(".deletedCatalog summary");
  await click("restoreItem:" + serviceId);
  await done();
  const restored = await state();
  assert.equal(restored.stock.find((s) => s.id === productId).qty, 3);
  assert.equal(restored.stock.find((s) => s.id === serviceId).archived, false);
  assert.deepEqual(restored.orders[0], sale);
  await p.setViewportSize({ width: 360, height: 740 });
  await click("newOrder");
  await act("quickItem");
  await act("orderEntry:service");
  await capture("hourlyMobile");
  assert.ok(
    await p
      .locator("dialog")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  );
  await close();
  assert.ok(await p.isVisible("#cart"));
  assert.deepEqual(errors, []);
  assert.deepEqual(outbound, []);
  console.log(
    "Separate inventory and service forms, new labels, filtered cart, hourly checkout, responsive category browsing, edit, delete, restore, invoice retention and mobile return passed.",
  );
} catch (e) {
  const p = browser?.contexts()[0]?.pages()[0];
  if (p) console.log((await p.innerText("body")).slice(-460));
  throw e;
} finally {
  await browser?.close();
  child.kill();
}
