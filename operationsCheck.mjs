import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
mkdirSync("tmp", { recursive: true });
const port = 39200 + Math.floor(Math.random() * 500);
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
  await capture("opsHome");
  await click("manage");
  await act("goTo:preset");
  assert.equal(await field("unit").inputValue(), "hour");
  await close();
  for (const width of [320, 390, 768]) {
    await p.setViewportSize({ width, height: 844 });
    await p.emulateMedia({ reducedMotion: "reduce" });
    for (const page of [
      "Dashboard",
      "Ledger",
      "Inventory",
      "Services",
      "Team",
      "Payroll",
      "Backups",
    ]) {
      await p
        .locator('nav [data-action="page:' + page + '"]')
        .evaluate((b) => b.click());
      if (width === 390 && ["Dashboard", "Ledger", "Inventory"].includes(page))
        await capture("opsMobile" + page);
      const overflow = await p.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      assert.ok(overflow <= 1, page + " overflow " + overflow + " at " + width);
    }
  }
  await p.setViewportSize({ width: 1366, height: 900 });
  await click("page:Dashboard");
  console.log(
    "Dashboard shortcuts and primary pages at mobile and tablet sizes passed.",
  );

  await click("page:Backups");
  await p.waitForSelector("#dailyStatus summary");
  await p.click("#dailyStatus summary");
  const firstDaily = await download(() =>
    p.click('#dailyStatus button[data-action^="readBackup:"]'),
  );
  assert.deepEqual(firstDaily.data, opening);
  await click("page:Services");
  await click("preset");
  for (let i = 1; i <= 6; i++) {
    await fill("name", "Modification " + i);
    await fill("defaultMinutes", 15 * i);
    await fill("rate", 1200);
    await fill("cost", 100);
    await fill("serviceDetails", "Finish " + i);
    await fill("machine", "Bench");
    if (i === 6) await done();
    else {
      await field("morePresets").click();
      await p.waitForFunction(
        () =>
          document.querySelector("dialog[open] #catalogForm [name=name]")
            ?.value === "",
      );
    }
  }
  const services = (await state()).stock.slice(-6);
  assert.ok(
    services.every((x) => x.unit === "hour" && x.category === "Modification"),
  );
  const service = services.at(-1);
  assert.equal(service.defaultMinutes, 90);
  await capture("opsServices");
  await click("usePreset:" + service.id);
  assert.equal(await p.innerText("#bill"), "Rs 1,800");
  assert.equal(await field("details").inputValue(), "Finish 6");
  await fill("durationMinutes", 75);
  assert.equal(await p.innerText("#bill"), "Rs 1,500");
  await p.fill("#buyerSearch", "Ahmed");
  await act("choose:1");
  await act("buyerEdit");
  await fill("phone", "2025550112");
  await submit();
  await p.waitForSelector("#cart");
  await act("source:goods");
  assert.equal(await p.locator('#products [data-action="add:4"]').count(), 0);
  await act("add:8");
  await capture("opsMixed");
  await submit();
  await fill("amount", 200);
  await p.check("#confirmed");
  await submit();
  await p.waitForSelector("dialog[open] .statement");
  const job = (await state()).orders[0];
  assert.equal(job.lines[0].durationMinutes, 75);
  assert.equal(job.lines[0].qty, 1.25);
  assert.equal(job.lines[0].rate, 1200);
  assert.equal(job.payments[0].amount, 200);
  assert.equal(job.lines[1].item, 8);
  await close();
  await click("item:" + service.id);
  await fill("rate", 1500);
  await done();
  assert.equal((await state()).orders[0].lines[0].rate, 1200);
  console.log(
    "Six reusable presets, hourly duration and rate, product separation, mixed order and frozen invoice passed.",
  );
  await click("page:Team");
  await click("employee:2");
  await fill("salary", 41000);
  await fill("joined", "2024-02-01");
  await done();
  await click("staffNotes:2");
  await act("recommend:2");
  await fill("memo", "Training follow-up");
  await submit();
  await act("recommend:2:1");
  await fill("memo", "Training completed");
  await submit();
  await p.waitForSelector('dialog[open] [data-action="recommend:2"]');
  assert.match(await text(), /Training completed/);
  await close();
  const member = (await state()).staff[1];
  assert.equal(member.salaryHistory[0].before, 40000);
  assert.equal(member.salary, 41000);
  await click("page:Payroll");
  await click("advance");
  await select("staff", 2);
  await fill("amount", 2000);
  await field("confirmed").check();
  await done();
  await click("salary");
  await select("staff", 2);
  await fill("bonus", 1000);
  await fill("advance", 1500);
  await fill("deduction", 300);
  await fill("deductionNote", "Test deduction");
  assert.match(await p.innerText(".salaryPreview"), /40,200/);
  await done();
  await click("salaryPaid:1");
  await fill("amount", 10000);
  await field("confirmed").check();
  await done();
  await click("salaryPaid:1");
  assert.equal(await field("amount").inputValue(), "30200");
  await field("confirmed").check();
  await done();
  await click("payslip:1");
  assert.match(await text(), /Test deduction/);
  assert.doesNotMatch(await text(), /Training/);
  await close();
  await capture("opsPayroll");
  assert.equal((await state()).payroll[0].payments.length, 2);
  console.log(
    "Salary history, private recommendation follow-up, deductions, advance recovery, two payments and payslip passed.",
  );
  await click("page:Inventory");
  await click("newProduct");
  await fill("name", "Test fitting");
  await select("category", "Hardware");
  await fill("rate", 230);
  await fill("cost", 100);
  await fill("qty", 10);
  await fill("min", 3);
  await done();
  const product = (await state()).stock.at(-1);
  await click("receive:" + product.id);
  await fill("qty", 5);
  await fill("cost", 160);
  await done();
  assert.equal((await state()).stock.at(-1).cost, 120);
  await click("stockCard:" + product.id);
  await act("adjust:" + product.id);
  await fill("count", 12);
  await fill("reason", "Test stock count");
  await submit();
  await p.waitForSelector(
    'dialog[open] [data-action="adjust:' + product.id + '"]',
  );
  assert.match(await text(), /Test stock count/);
  await close();
  await click("productSale");
  assert.equal(await field("itemMode").inputValue(), "goods");
  assert.equal(await p.locator('#products [data-action="add:4"]').count(), 0);
  await act("add:" + product.id);
  await fill("qty", 2);
  await submit();
  await p.check("#confirmed");
  await submit();
  await p.waitForSelector("dialog[open] .statement");
  await close();
  const sale = (await state()).orders[0];
  assert.equal(sale.kind, "Sale");
  assert.equal(sale.payments[0].amount, 460);
  await click("stockCard:" + product.id);
  assert.match(await text(), /10 piece available/);
  await capture("opsStock");
  await close();
  await click("page:Ledger");
  await p.selectOption("[name=ledgerAccount]", "1");
  assert.match(await p.innerText("#view"), new RegExp("Invoice #" + job.id));
  await capture("opsLedger");
  await click("ledgerMode:cash");
  assert.match(await p.innerText("#view"), /Salary /);
  assert.match(await p.innerText("#view"), new RegExp("Receipt #" + sale.id));
  const csv = p.waitForEvent("download");
  await click("download");
  assert.match(readFileSync(await (await csv).path(), "utf8"), /Receipt/);
  console.log(
    "Product creation, weighted receipt, stock count, sale, movements, ledger and CSV passed.",
  );
  await click("page:Team");
  await click("access:2");
  const creds = {
    email: "desk@example.invalid",
    password: crypto.randomUUID(),
  };
  await fill("email", creds.email);
  await fill("password", creds.password);
  await done();
  const secondary = await browser.newContext();
  const operator = await (await api("login", creds, secondary.request)).json();
  assert.equal(operator.role, "staff");
  assert.equal(operator.data.staff.length, 0);
  assert.equal(operator.data.stock.at(-1).available, 10);
  assert.equal(operator.data.stock.at(-1).cost, undefined);
  for (const path of ["backup", "restore", "payroll", "access", "save"])
    assert.equal(
      (
        await api(
          path,
          { ...scoped(operator), action: "daily" },
          secondary.request,
        )
      ).status(),
      403,
    );
  await secondary.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.abort(),
  );
  const staffPage = await secondary.newPage();
  staffPage.on("pageerror", (e) => errors.push(e.message));
  staffPage.setDefaultTimeout(8000);
  await staffPage.goto(origin);
  await staffPage.waitForSelector("nav");
  assert.deepEqual(await staffPage.locator("nav button").allTextContents(), [
    "Orders",
    "Inventory",
    "Services",
  ]);
  await staffPage.click('[data-action="page:Services"]');
  await staffPage.click('[data-action="usePreset:' + service.id + '"]');
  assert.equal(await staffPage.inputValue("[name=durationMinutes]"), "90");
  assert.ok(await staffPage.isEditable("[name=durationMinutes]"));
  assert.ok(!(await staffPage.isEditable("[name=rate]")));
  await staffPage.fill("#buyerSearch", "Ahmed");
  await staffPage.click('[data-action="choose:1"]');
  await staffPage.click("dialog form button.primary");
  await staffPage.click("dialog form button.primary");
  await staffPage.waitForSelector("dialog .requestDetail");
  await staffPage.click('dialog [data-action="close"]');
  const jobRequest = (await state()).approvals[0];
  assert.equal(jobRequest.status, "Pending");
  assert.equal(jobRequest.lines[0].rate, 1500);
  const beforeSale = await state();
  await staffPage.click('[data-action="newOrder:Sale"]');
  await staffPage.fill("#productSearch", product.name);
  await staffPage.click('dialog [data-action="add:' + product.id + '"]');
  await staffPage.click("dialog form button.primary");
  assert.match(
    await staffPage.innerText("dialog form button.primary"),
    /Submit for approval/,
  );
  assert.equal(await staffPage.locator("#confirmed").count(), 0);
  await staffPage.click("dialog form button.primary");
  await staffPage.waitForSelector("dialog .requestDetail");
  const waiting = await state(),
    request = waiting.approvals[0];
  assert.equal(request.kind, "Sale");
  assert.deepEqual(waiting.orders, beforeSale.orders);
  assert.deepEqual(waiting.stock, beforeSale.stock);
  const operatorPending = await session(secondary.request);
  assert.equal(operatorPending.data.orders.length, 0);
  assert.equal(operatorPending.data.stock.at(-1).available, 10);
  assert.equal(operatorPending.data.approvals[0].lines[0].cost, undefined);
  await staffPage.click('dialog [data-action="close"]');
  await click("page:Approvals");
  await p.waitForSelector('[data-action="requestDetail:' + request.id + '"]');
  await capture("approvalList");
  await click("requestDetail:" + request.id);
  assert.equal(await field("amount").inputValue(), String(product.rate));
  await submit();
  assert.match(await p.innerText("#error"), /Confirm/);
  assert.deepEqual((await state()).orders, beforeSale.orders);
  await p.check("#confirmed");
  await submit();
  await p.waitForSelector("dialog .statement");
  const approved = await state();
  assert.equal(approved.orders.length, beforeSale.orders.length + 1);
  assert.equal(approved.orders[0].approvalId, request.id);
  assert.equal(approved.orders[0].createdBy, 2);
  assert.equal(approved.orders[0].payments[0].amount, product.rate);
  assert.equal(approved.approvals[0].status, "Approved");
  await close();
  await p.setViewportSize({ width: 375, height: 780 });
  await capture("approvalMobile");
  assert.equal(
    await p.evaluate(() => document.body.scrollWidth <= window.innerWidth),
    true,
  );
  await click("requestDetail:" + jobRequest.id);
  await act("rejectRequest:" + jobRequest.id);
  await fill("reason", "Check job details");
  await done();
  assert.equal((await state()).approvals[1].status, "Rejected");
  assert.deepEqual((await state()).orders, approved.orders);
  await staffPage.click('[data-action="retrySync"]');
  await staffPage.waitForSelector('button:has-text("Pending (0)")');
  await staffPage.click('[data-action="requests:History"]');
  await staffPage.click('[data-action="requestDetail:' + jobRequest.id + '"]');
  assert.match(await staffPage.innerText("dialog"), /Check job details/);
  const operatorAfter = await session(secondary.request);
  assert.equal(operatorAfter.data.orders.length, 1);
  assert.equal(operatorAfter.data.stock.at(-1).available, 9);
  assert.equal(operatorAfter.data.orders[0].lines[0].cost, undefined);
  await p.setViewportSize({ width: 1366, height: 900 });
  await staffPage.close();
  await p.reload();
  await p.waitForSelector(".metric");
  await click("page:Team");
  await click("access:2");
  await act("revoke:2");
  await closed();
  assert.equal(await session(secondary.request), null);
  await secondary.close();
  console.log(
    "Isolated staff login, redaction, sale approval, payment confirmation, hourly job rejection, history and revocation passed.",
  );
  const finalState = await state();
  await click("page:Backups");
  await p.waitForSelector("#dailyStatus summary");
  await p.click("#dailyStatus summary");
  await p.click('#dailyStatus button[data-action^="previewBackup:"]');
  await p.check("dialog[open] #restoreConfirm");
  await act("confirmRestore");
  await closed();
  assert.deepEqual(await state(), opening);
  await p.click('#backupList button[data-action^="previewBackup:"]');
  await p.check("dialog[open] #restoreConfirm");
  await act("confirmRestore");
  await closed();
  assert.deepEqual(await state(), finalState);
  console.log(
    "Daily restore and safety rollback preserved the full updated workshop.",
  );
  assert.deepEqual(outbound, []);
  assert.deepEqual(errors, []);
} catch (e) {
  const p = browser?.contexts()[0]?.pages()[0];
  if (p) console.log((await p.innerText("body")).slice(-650));
  throw e;
} finally {
  await browser?.close();
  child.kill();
}
