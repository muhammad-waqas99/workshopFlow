import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
mkdirSync("tmp", { recursive: true });
const port = 34200 + Math.floor(Math.random() * 500);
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

  p.on("pageerror", (e) => console.log(e.message));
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
  const opening = await state();
  const api = async (path, body, context = p.request) =>
    context.post(origin + "/api/" + path, {
      headers: { Origin: origin },
      data: body,
    });
  const session = async (context = p.request) =>
    (await context.get(origin + "/api/session")).json();
  const scoped = ({ actor, rev, workspace }) => ({ actor, rev, workspace });
  const download = async (fn) => {
    const wait = p.waitForEvent("download");
    await fn();
    return JSON.parse(readFileSync(await (await wait).path(), "utf8"));
  };
  const waitStatus = async (status) =>
    p.waitForFunction(
      (status) =>
        document.querySelector("#syncStatus")?.dataset.state === status,
      status,
      { timeout: 12000 },
    );
  const person = async (name) => {
    await click("page:Customers");
    await click("person");
    await fill("name", name);
    await fill("phone", "2025550121");
    await done();
  };
  await click("page:Backups");
  const first = await download(() => click("createBackup"));
  assert.deepEqual(first.data, opening);
  assert.equal(first.format, "workshopFlow-full");
  await p.waitForSelector('[data-action="previewBackup:1"]');
  await capture("backupScreen");
  await click("page:Dashboard");
  for (const [width, height] of [
    [1366, 900],
    [768, 900],
    [390, 844],
    [320, 640],
  ]) {
    await p.setViewportSize({ width, height });
    await p.emulateMedia({ reducedMotion: "reduce" });
    await click("newOrder");
    await select("itemMode", "full");
    await p.evaluate(() => document.fonts.ready);
    const rects = () =>
      p.evaluate(() =>
        ["dialog", "#products", "#bill", "dialog button.primary"].map((s) => {
          const r = document.querySelector(s).getBoundingClientRect();
          return [r.x, r.y, r.width, r.height].map(Math.round);
        }),
      );
    const before = await rects();
    await select("itemCategory", "SS 304");
    assert.match(await p.innerText("#products"), /No matching items/);
    assert.deepEqual(await rects(), before);
    await select("itemCategory", "");
    assert.deepEqual(await rects(), before);
    assert.ok(await p.locator("#products button").count());
    await close();
  }
  await p.setViewportSize({ width: 1366, height: 900 });
  console.log("Stable full-sheet filters and empty results at four sizes.");
  const offline = async () => {
    await ctx.setOffline(true);
    await p.reload({ waitUntil: "domcontentloaded" });
    await waitStatus("Offline");
  };
  await offline();
  await click("page:Catalog");
  for (const variant of ["Brushed", "Polished"]) {
    await click("newSheet");
    await fill("name", "Sample " + variant);
    await select("category", "SS 201");
    await select(
      "subcategory",
      variant === "Brushed" ? "__create" : "Sample group",
    );
    if (variant === "Brushed") await fill("newsubcategory", "Sample group");
    await select("productType", "__create");
    await fill("newproductType", variant);
    await fill("qty", 10);
    await fill("rate", 320);
    await fill("areaRate", 10);
    await done();
  }
  await click("newService");
  await fill("name", "Custom test operation");
  await select("category", "__create");
  await fill("newcategory", "Test operation");
  await fill("serviceDetails", "Test details");
  await fill("rate", 450);
  await done();
  assert.match(await p.locator(".catalogTree").textContent(), /Sample group/);
  await person("Offline Buyer");
  await click("page:Orders");
  await click("cutting");
  assert.equal(await field("itemMode").inputValue(), "service");
  await p.fill("#buyerSearch", "Offline Buy");
  await act("choose:13");
  await select("itemCategory", "Test operation");
  await p.click("#products button");
  assert.equal(await field("details").inputValue(), "Test details");
  await select("itemMode", "cut");
  await select("itemCategory", "SS 201");
  await select("itemChild", "Sample group");
  assert.equal(await p.locator("#products button").count(), 2);
  await select("itemProductType", "Polished");
  await p.click("#products button");
  await fill("width", 2);
  await fill("length", 4);
  assert.equal(await p.innerText("#bill"), "Rs 530");
  await submit();
  await fill("amount", 100);
  await p.check("#confirmed");
  await submit();
  await p.waitForSelector("dialog .statement");
  await close();
  await click("page:Quotations");
  await click("newOrder:Quotation");
  await act("add:4");
  await submit();
  await submit();
  await p.waitForSelector('dialog [data-action="revise:1"]');
  await close();
  await click("page:Inventory");
  await click("receive");
  await select("item", "8");
  await fill("qty", 4);
  await fill("cost", 10);
  await done();
  await click("page:Expenses");
  await click("expense");
  await fill("name", "Test expense");
  await fill("amount", 120);
  await done();
  await click("page:Payroll");
  await click("advance");
  await select("staff", 2);
  await fill("amount", 5000);
  await field("confirmed").check();
  await done();
  await p.reload({ waitUntil: "domcontentloaded" });
  await waitStatus("Offline");
  await click("syncPanel");
  const recovery = await download(() => act("localCopy"));
  assert.equal(recovery.queue.length, 9);
  assert.equal(recovery.data.orders[0].serviceJob, true);
  assert.equal(recovery.data.orders[0].lines[1].stockQty, 0.25);
  await close();
  await click("page:Backups");
  await click("range:month");
  const prior = await download(() => click("exportPeriod"));
  assert.equal(prior.start.slice(-2), "01");
  assert.equal(
    new Date(prior.end + "T12:00").getDate(),
    new Date(new Date().getFullYear(), new Date().getMonth(), 0).getDate(),
  );
  await click("range:30");
  const period = await download(() => click("exportPeriod"));
  assert.equal(period.pending, 9);
  assert.equal(period.orders[0].payments[0].amount, 100);
  assert.equal(period.advances.length, 1);
  assert.equal(period.purchases[0].qty, 4);
  assert.equal(period.expenses[0].amount, 120);
  assert.equal(period.quotes.length, 1);
  await ctx.setOffline(false);
  await waitStatus("Synced");
  const synced = await state();
  assert.deepEqual(synced, recovery.data);
  const lastWrite = recovery.queue.at(-1);
  assert.equal((await api(lastWrite.path, lastWrite.body)).status(), 200);
  assert.equal(
    (await api(recovery.queue[0].path, recovery.queue[0].body)).status(),
    409,
  );
  assert.deepEqual(await state(), synced);
  assert.equal(synced.orders.length, opening.orders.length + 1);
  console.log(
    "Offline reload, custom sheets and service, customer, cutting job, deposit, quote, advance, local export and replay passed.",
  );
  await click("page:Backups");
  const second = await download(() => click("createBackup"));
  assert.deepEqual(second.data, synced);
  const body = scoped(await session());
  assert.equal((await api("restore", { ...body, file: first })).status(), 400);
  for (const file of [
    period,
    { ...first, data: { ...first.data, name: "Tamper" } },
  ]) {
    assert.equal(
      (await api("backup", { ...body, file, action: "read" })).status(),
      400,
    );
  }
  const other = await browser.newContext();
  const foreign = await (await api("demo", {}, other.request)).json();
  assert.equal(
    (
      await api(
        "backup",
        { ...scoped(foreign), action: "read", file: first },
        other.request,
      )
    ).status(),
    400,
  );
  await other.close();
  await click("previewBackup:1");
  assert.ok(await p.isDisabled('[data-action="confirmRestore"]'));
  await p.check("dialog[open] #restoreConfirm");
  await act("confirmRestore");
  await closed();
  assert.deepEqual(await state(), opening);
  await p.waitForSelector('[data-action="previewBackup:3"]');
  const safety = await download(() => click("readBackup:3"));
  assert.deepEqual(safety.data, synced);
  const chooser = p.waitForEvent("filechooser");
  await click("uploadBackup");
  await (
    await chooser
  ).setFiles({
    name: "copy.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(second)),
  });
  await p.check("dialog[open] #restoreConfirm");
  await act("confirmRestore");
  await closed();
  assert.deepEqual(await state(), synced);
  console.log(
    "Full backup versions, safety snapshot, JSON file restore and rejection of tampering, foreign, period and unconfirmed files passed.",
  );
  const latest = await session();
  const headers = {
    Origin: origin,
    "Content-Type": "application/json",
    Cookie: (await ctx.cookies()).map((c) => c.name + "=" + c.value).join("; "),
  };
  await offline();
  await person("Pending person");
  latest.data.customers[0].name = "Server only";
  const changed = await fetch(origin + "/api/save", {
    method: "POST",
    headers,
    body: JSON.stringify({ ...scoped(latest), data: latest.data }),
  });
  assert.equal(changed.status, 200);
  await ctx.setOffline(false);
  await waitStatus("Conflict");
  assert.deepEqual(await state(), latest.data);
  await click("syncPanel");
  await act("compareSync");
  await p.waitForSelector("#acceptServer");
  assert.match(await text(), /Pending person/);
  assert.ok(await p.isDisabled("#acceptServer"));
  const pending = await download(() => act("localCopy"));
  assert.equal(pending.data.customers.at(-1).name, "Pending person");
  await p.check("#acceptServer");
  await act("useServer");
  await closed();
  await waitStatus("Synced");
  assert.deepEqual(await state(), latest.data);
  console.log(
    "Concurrent save stopped sync. Local queue retained, compared and downloaded before explicit server selection.",
  );
  await click("syncPanel");
  await p.click("#archivedChanges summary");
  const archive = await download(() => p.click("#archivedChanges button"));
  assert.deepEqual(archive.queue, pending.queue);
  await close();
  const login = {
    email: "operator@example.invalid",
    password: crypto.randomUUID(),
  };
  assert.equal(
    (
      await api("access", { ...scoped(await session()), ...login, staffId: 2 })
    ).status(),
    200,
  );
  await click("logout");
  await p.fill("form [name=email]", login.email);
  await p.fill("form [name=password]", login.password);
  await p.click("form button.primary");
  await waitStatus("Synced");
  const operator = await session();
  assert.equal(operator.role, "staff");
  for (const path of ["backup", "restore"])
    assert.equal(
      (await api(path, { ...scoped(operator), action: "list" })).status(),
      403,
    );
  assert.equal(await p.locator('[data-action="page:Backups"]').count(), 0);
  const staleTab = await ctx.newPage();
  await staleTab.goto(origin);
  await staleTab.waitForSelector("#syncStatus");
  await offline();
  await click("newOrder");
  await p.fill("#buyerSearch", "Offline Buy");
  await act("choose:13");
  await act("add:4");
  await submit();
  await submit();
  await p.waitForSelector("dialog .requestDetail");
  await close();
  await staleTab.click('[data-action="logout"]');
  await staleTab.waitForSelector("#toast.issue");
  assert.match(await staleTab.innerText("#toast"), /Sync pending/);
  await staleTab.close();
  await p.click("#headerProfile");
  assert.match(await p.innerText("#profilePanel"), /Staff/);
  await click("profileLogout");
  await p.waitForSelector("#toast.issue");
  assert.match(await p.innerText("#toast"), /Sync pending/);
  assert.ok(await p.isVisible("#profilePanel"));
  await p.keyboard.press("Escape");
  await click("syncPanel");
  const own = await download(() => act("localCopy"));
  assert.deepEqual(Object.keys(own.data), ["orders", "approvals"]);
  assert.equal(own.queue.length, 1);
  assert.equal(own.data.approvals[0].lines[0].cost, undefined);
  await close();
  await ctx.setOffline(false);
  await waitStatus("Synced");
  const desk = await state();
  assert.equal(desk.orders.length, 0);
  assert.equal(desk.approvals.length, 1);
  assert.equal(desk.approvals[0].id, own.data.approvals[0].id);
  assert.equal(desk.approvals[0].createdBy, 2);
  assert.equal(desk.approvals[0].status, "Pending");
  assert.equal(desk.approvals[0].lines[0].cost, undefined);
  await p.click("#headerProfile");
  await click("profileLogout");
  await p.waitForSelector(".login");
  assert.equal(await session(), null);
  console.log(
    "Staff offline order, scoped recovery, admin restrictions and stale-tab logout guard passed.",
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(outbound, []);
} catch (e) {
  const page = browser?.contexts()[0]?.pages()[0];
  if (page) console.log((await page.locator("body").innerText()).slice(-520));
  throw e;
} finally {
  await browser?.close();
  child.kill();
}
