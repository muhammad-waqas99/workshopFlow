import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
mkdirSync("tmp", { recursive: true });
const port = 41500 + Math.floor(Math.random() * 500);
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
  const submit = () => p.click("dialog form button.primary");
  const closed = () => p.waitForSelector("dialog", { state: "hidden" });
  const done = async () => {
    await submit();
    await closed();
  };
  const close = () => act("close");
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
  const initial = await state();
  await click("page:Customers");
  await click("person");
  await submit();
  assert.equal(await field("name").getAttribute("aria-invalid"), "true");
  assert.match(await p.innerText("#error"), /Name/);
  const dismiss = () => p.click("#toast button", { timeout: 1400 });
  await dismiss();
  await fill("name", "Test customer");
  await fill("phone", "12345678");
  assert.equal(await field("name").getAttribute("aria-invalid"), null);
  assert.equal(await p.innerText("#error"), "");
  const url = origin + "/api/save";
  let release;
  const paused = new Promise((resolve) => {
    release = resolve;
  });
  let attempts = 0;
  await p.route(
    url,
    async (route) => {
      attempts++;
      await paused;
      await route.fulfill({
        status: 503,
        contentType: "text/html",
        body: "<p>Server not ready</p>",
      });
    },
    { times: 1 },
  );
  await submit();
  await p.waitForSelector('dialog[aria-busy="true"]');
  assert.ok(await field("name").isDisabled());
  await p.keyboard.press("Escape");
  await p.keyboard.press("Enter");
  assert.ok(await p.isVisible("dialog[open]"));
  release();
  await p.waitForSelector("#toast.issue");
  assert.match(await p.innerText("#error"), /server is unavailable/);
  assert.equal(await field("name").inputValue(), "Test customer");
  assert.ok(await field("name").isEnabled());
  assert.equal(attempts, 1);
  assert.deepEqual(await state(), initial);
  await capture("feedbackError");
  await dismiss();
  await p.route(
    url,
    async (route) => {
      const saved = await route.fetch();
      assert.equal(saved.status(), 200);
      await route.fulfill({
        status: 200,
        body: "{}",
        contentType: "application/json",
      });
    },
    { times: 1 },
  );
  await submit();
  await p.waitForSelector("#toast.issue");
  assert.match(await p.innerText("#error"), /Unexpected server response/);
  assert.equal(await field("phone").inputValue(), "12345678");
  await done();
  await p.waitForSelector("#toast.success");
  const online = await state();
  assert.equal(online.customers.length, initial.customers.length + 1);
  assert.equal(online.customers.at(-1).name, "Test customer");
  console.log(
    "Required fields, slow submit lock, Escape, 503, malformed response and exactly one saved customer passed.",
  );
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.setViewportSize({ width: 320, height: 700 });
  await click("person");
  await fill("name", "Offline test");
  await ctx.setOffline(true);
  await p.waitForSelector('[data-state="Offline"]');
  await done();
  await p.waitForSelector("#toast.pending");
  await capture("feedbackOffline");
  assert.ok(
    await p
      .locator("#toast")
      .evaluate(
        (el) =>
          el.getBoundingClientRect().left >= 0 &&
          el.scrollWidth <= el.clientWidth,
      ),
  );
  await ctx.setOffline(false);
  await p.waitForSelector('[data-state="Synced"]');
  await p.waitForFunction(() =>
    document.querySelector("#toast").innerText.includes("Sync complete"),
  );
  assert.equal((await state()).customers.length, initial.customers.length + 2);
  await dismiss();
  await click("person");
  await submit();
  await capture("feedbackMobile");
  await dismiss();
  assert.equal(await field("name").inputValue(), "");
  await close();
  await p.route(
    origin + "/api/session",
    (route) => route.fulfill({ status: 503, body: "Unavailable" }),
    { times: 1 },
  );
  await p.reload();
  await p.waitForSelector("#syncStatus");
  await p.waitForSelector('[data-state="Synced"]');
  assert.equal((await state()).customers.length, initial.customers.length + 2);
  for (const badRequest of ["{bad", JSON.stringify({ rev: 1, ticket: null })]) {
    const result = await p.request.post(origin + "/api/ticket", {
      headers: { Origin: origin, "Content-Type": "application/json" },
      data: badRequest,
    });
    assert.ok([400, 409].includes(result.status()));
    assert.doesNotMatch(
      await result.text(),
      /SyntaxError|TypeError|stack|undefined/,
    );
  }
  console.log(
    "Temporary server outage on reload and invalid request feedback passed.",
  );
  for (const [width, height] of [
    [1366, 760],
    [1080, 720],
    [390, 844],
    [320, 640],
  ]) {
    await p.setViewportSize({ width, height });
    await p.click("#headerProfile .avatar");
    assert.equal(
      await p.getAttribute("#headerProfile", "aria-expanded"),
      "true",
    );
    assert.match(await p.innerText("#profilePanel"), /Admin/);
    assert.match(await p.innerText("#profilePanel"), /Log out/);
    const box = await p.locator("#profilePanel").boundingBox();
    assert.ok(
      box.x >= 0 && box.x + box.width <= width && box.y + box.height <= height,
    );
    assert.ok(
      await p.evaluate(() => document.body.scrollWidth <= window.innerWidth),
    );
    if (width === 1366 || width === 320) await capture("profile" + width);
    await p.keyboard.press("Escape");
    assert.ok(await p.isHidden("#profilePanel"));
    assert.ok(
      await p
        .locator("#headerProfile")
        .evaluate((b) => b === document.activeElement),
    );
    await p.keyboard.press("Enter");
    await click("profileSync");
    await p.waitForSelector("dialog #syncDetails");
    await close();
    if (width <= 1080) await click("menu");
    assert.equal(await p.innerText('aside [data-action="logout"]'), "Log out");
    assert.ok(
      await p
        .locator('aside [data-action="logout"]')
        .evaluate(
          (b) =>
            b.getBoundingClientRect().bottom <= window.innerHeight &&
            b.getBoundingClientRect().left >= 0,
        ),
    );
    await p.click("#sidebarProfile .avatar");
    await p.waitForSelector("#profilePanel");
    await p.click("#sidebarProfile");
    assert.ok(await p.isHidden("#profilePanel"));
    if (width <= 1080) await click("menu");
  }
  await p.click("#headerProfile");
  await p.click("h1");
  assert.ok(await p.isHidden("#profilePanel"));
  await p.click("#headerProfile");
  await click("profileLogout");
  await p.waitForSelector(".login");
  assert.equal(
    await (await p.request.get(origin + "/api/session")).json(),
    null,
  );
  await p.reload();
  await p.waitForSelector(".login");
  console.log(
    "Header and sidebar profile, keyboard, mobile and logout passed.",
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(outbound, []);
  console.log(
    "Mobile, reduced motion, dismiss, offline save and reconnection toast passed.",
  );
} catch (e) {
  const p = browser?.contexts()[0]?.pages()[0];
  if (p) console.log((await p.innerText("body")).slice(-460));
  throw e;
} finally {
  await browser?.close();
  child.kill();
}
