import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
mkdirSync("tmp", { recursive: true });
const proc = spawn(process.execPath, ["server.js"], {
  env: { ...process.env, DB_FILE: ":memory:", PORT: "3129" },
});
proc.stderr.pipe(process.stderr);
await new Promise((r) => proc.stdout.once("data", r));
const b = await chromium.launch({
  executablePath:
    process.env.BROWSER_PATH ||
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
});
const errors = [];
let p;
try {
  p = await b.newPage({ viewport: { width: 1440, height: 970 } });
  p.on("pageerror", (e) => errors.push(e.message));
  const rejected = [];
  p.on("response", (r) => {
    if (r.status() >= 400)
      rejected.push([new URL(r.url()).pathname, r.status()]);
  });
  p.setDefaultTimeout(7000);
  const click = (s) =>
    p
      .locator('[data-action="' + s + '"]')
      .first()
      .click();
  const input = (n, v) => p.locator("[name=" + n + "]").fill(v);
  const submit = async () => {
    await p.locator("dialog form button.primary").click();
    await p.waitForSelector("dialog", { state: "hidden" });
  };
  const get = async () =>
    (await (await p.request.get("http://127.0.0.1:3129/api/session")).json())
      .data;
  await p.goto("http://127.0.0.1:3129");
  await p.click("#sample");
  await p.waitForSelector(".metric");

  for (const a of await p.locator("nav button").all()) {
    await a.click();
    assert.equal(await p.locator("h1").innerText(), await a.innerText());
  }
  const action = async (k) =>
    p
      .locator('dialog [data-action="' + k + '"]')
      .first()
      .click();
  const select = (n, v) => p.selectOption("dialog [name=" + n + "]", v);
  const fill = (n, v) =>
    p
      .locator("dialog [name=" + n + "]")
      .first()
      .fill(v);
  const button = () => p.click("dialog form button.primary");
  const close = () => action("close");
  const expectOpen = async (s) => p.waitForSelector("dialog[open] " + s);
  const snapshot = async (n) => {
    await p.waitForTimeout(300);
    await p.screenshot({ path: "tmp/" + n + ".png" });
  };
  await click("page:Dashboard");
  await snapshot("overview");
  for (const n of [1, 2, 3, 7]) {
    await click("period:" + n);
    assert.equal(await p.locator(".point").count(), n);
  }
  await click("chart:Orders");
  await p.locator(".point").first().click();
  await close();
  await click("chart:Money");
  await click("newOrder:Sale");
  await fill("walkInName", "Visitor");
  await select("itemMode", "hardware");
  assert.equal(await p.locator("#products button").count(), 2);
  await action("add:33");
  await select("itemMode", "cut");
  await select("itemCategory", "SS 304");
  assert.equal(await p.locator("#products button").count(), 0);
  await select("itemCategory", "SS 201");
  assert.equal(await p.locator("#products button").count(), 24);
  await action("add:9");
  await fill("width", "2");
  await fill("length", "4");
  await fill("count", "2");
  await select("itemMode", "service");
  await action("add:-6");
  await p.locator("[name=rate]").last().fill("400");
  await fill("jobCost", "60");
  await fill("details", "Trim frame");
  await p.locator(".basket > .fields [name=notes]").fill("Deliver");
  await snapshot("mixed");
  await button();
  assert.equal(await p.locator("[name=amount]").inputValue(), "4640");
  await button();
  await expectOpen("#error:not(:empty)");
  await p.click("#cashChange summary");
  await fill("tendered", "5000");
  assert.equal(await p.innerText("#change"), "Return Rs 360");
  await p.check("#confirmed");
  await button();
  await expectOpen(".statement");
  let d = await get();
  assert.equal(d.orders[0].payments[0].amount, 4640);
  assert.equal(d.orders[0].lines[1].stockQty, 0.5);
  assert.equal(d.orders[0].notes, "Deliver");
  assert.equal(d.orders[0].walkInName, "Visitor");
  await close();
  await click("page:Customers");
  await click("accounts:Walk");
  assert.match(await p.locator("#view").innerText(), /Visitor/);
  await click("page:Quotations");
  await click("newOrder:Quotation");
  await action("add:1");
  await fill("qty", "4");
  await action("quick");
  await close();
  assert.equal(await p.locator("[name=qty]").inputValue(), "4");
  await action("quick");
  await fill("name", "Test Buyer");
  await fill("phone", "03330000000");
  await button();
  await expectOpen("#buyerSearch");
  assert.equal(await p.locator("[name=qty]").inputValue(), "4");
  await button();
  await button();
  await expectOpen('[data-action="convert:1"]');
  assert.equal((await get()).orders.length, d.orders.length);
  await action("convert:1");
  await button();
  await button();
  await expectOpen(".statement");
  const oid = (await get()).orders[0].id;
  assert.equal((await get()).orders.length, d.orders.length + 1);
  await close();
  await click("page:Customers");
  await click("accounts:Named");
  await click("account:13");
  await action("invoice:13:" + oid);
  await action("amend:" + oid);
  await fill("jobDetails0", "Edge trim");
  await fill("jobCost0", "145");
  await button();
  await expectOpen(".statement");
  assert.match(await p.locator(".internal").innerText(), /Rs 145/);
  await p.emulateMedia({ media: "print" });
  await p.pdf({ path: "tmp/invoice.pdf" });
  await p.emulateMedia({ media: null });
  await action("pay:" + oid);
  await fill("amount", "400");
  await p.check("[name=confirm]");
  await fill("amount", "400.00");
  assert.equal(await p.isChecked("[name=confirm]"), false);
  await p.check("[name=confirm]");
  await button();
  await expectOpen(".statement");
  await close();
  await expectOpen('[data-action="recover:13"]');
  assert.match(await p.locator(".statement").innerText(), /Rs 800/);
  await p.setViewportSize({ width: 390, height: 844 });
  await snapshot("profile");
  assert.equal(
    await p
      .locator(".statement")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
    true,
  );
  await p.emulateMedia({ media: "print" });
  await p.pdf({ path: "tmp/statement.pdf" });
  await p.emulateMedia({ media: "screen" });
  await close();
  await p.setViewportSize({ width: 1440, height: 970 });
  await click("account:1");
  await expectOpen(".statement");
  const records = await p.locator(".accountOrder").count();
  assert.ok(records > 20);
  await p.emulateMedia({ media: "print" });
  await p.pdf({ path: "tmp/longStatement.pdf" });
  await p.emulateMedia({ media: null });
  console.log(records, await p.locator(".accountOrder h2").last().innerText());
  await close();
  await click("newOrder");
  await p.fill("#buyerSearch", "test b");
  await action("choose:13");
  await action("add:2");
  await button();
  await button();
  await expectOpen(".statement");
  await close();
  await click("page:Inventory");
  await click("receive");
  await select("item", "9");
  await fill("qty", "2");
  await fill("cost", "6500");
  await fill("rate", "8100");
  await fill("areaRate", "265");
  await submit();
  assert.equal((await get()).stock[8].qty, 7);
  await click("item:9");
  assert.equal(await p.inputValue("dialog [name=areaRate]"), "265");
  await fill("rate", "8300");
  await submit();
  await click("item");
  await fill("name", "MS test");
  await select("category", "MS Sheets (HR)");
  await fill("rate", "100");
  await fill("qty", "4");
  await fill("areaRate", "5");
  await submit();
  assert.equal((await get()).stock.at(-1).unit, "sheet");
  await click("page:Dashboard");
  await click("newOrder:Sale");
  await select("itemMode", "full");
  await select("itemCategory", "MS Sheets (HR)");
  assert.equal(await p.locator("#products button").count(), 1);
  await select("itemCategory", "SS 201");
  await action("add:9");
  assert.equal(await p.inputValue("dialog [name=rate]"), "8300");
  await button();
  await p.check("#confirmed");
  await button();
  await expectOpen(".statement");
  await close();
  const anon = (await get()).orders[0];
  assert.equal(anon.customer, 0);
  assert.equal(anon.walkInName, "");
  assert.equal(anon.lines[0].stockQty, 1);
  assert.equal(anon.payments[0].amount, 8300);
  await click("page:Expenses");
  await click("expense");
  await fill("name", "Rent");
  await fill("amount", "900");
  await submit();
  assert.equal((await get()).expenses[0].amount, 900);
  const expenseId = (await get()).expenses[0].id;
  await click("expense:" + expenseId);
  await fill("notes", "Correction");
  await submit();
  await click("voidExpense:" + expenseId);
  await fill("reason", "Duplicate");
  await submit();
  assert.equal((await get()).expenses[0].voidReason, "Duplicate");
  await click("page:Payroll");
  await click("advance");
  await fill("amount", "200");
  await fill("note", "Travel");
  await p.check("[name=confirmed]");
  await submit();
  await click("salary");
  await fill("advance", "200");
  await submit();
  await click("salaryPaid:1");
  await p.check("[name=confirmed]");
  await submit();
  assert.ok((await get()).payroll[0].paid);
  assert.match(await p.locator("#view").innerText(), /Travel/);
  await click("payslip:1");
  assert.match(await p.locator("dialog").innerText(), /Net payable/);
  await close();
  await click("salary");
  await button();
  await expectOpen("#error:not(:empty)");
  assert.match(await p.innerText("#error"), /already has a salary/);
  assert.equal((await get()).payroll.length, 1);
  await close();
  await click("page:Reports");
  await p.selectOption("[name=reportType]", "Outstanding");
  assert.match(await p.locator("#view").innerText(), /Invoice #/);
  await p.selectOption("[name=reportType]", "Collections");
  assert.match(await p.locator("#view").innerText(), /RC-/);
  await p.selectOption("[name=reportType]", "Profit & loss");
  assert.match(await p.locator("#view").innerText(), /Payroll expense/);
  const download = p.waitForEvent("download");
  await click("download");
  await download;
  await click("page:Dashboard");
  await p.setViewportSize({ width: 390, height: 844 });
  assert.equal(await p.locator("#toast").innerText(), "");
  await snapshot("mobileNew");
  assert.equal(await p.evaluate(() => document.body.scrollWidth), 390);
  await p.emulateMedia({ reducedMotion: "reduce" });
  for (const n of [1, 2, 3, 7]) {
    await click("period:" + n);
    assert.equal(await p.evaluate(() => document.body.scrollWidth), 390);
  }
  await click("newOrder:Sale");
  await select("itemMode", "service");
  await action("add:-1");
  await fill("rate", "525");
  await snapshot("mobileSale");
  assert.ok(
    await p
      .locator("dialog")
      .evaluate((el) => el.clientWidth >= el.scrollWidth),
  );
  await button();
  await expectOpen("#confirmed");
  await close();
  assert.equal(await p.inputValue("[name=rate]"), "525");
  await close();
  await p.setViewportSize({ width: 1240, height: 810 });
  await click("page:Team");
  await click("access:1");
  await fill("email", "testStaff@example.invalid");
  await fill("password", "tempSample");
  await submit();
  await click("logout");
  await p.waitForSelector("#sample");
  await input("email", "testStaff@example.invalid");
  await input("password", "tempSample");
  await p.click("form button.primary");
  await p.waitForSelector("nav");
  assert.equal(await p.locator('nav [data-action="page:Payroll"]').count(), 0);
  await click("newOrder");
  await action("quick");
  await fill("name", "Customer XYZ");
  await fill("phone", "1234");
  await button();
  await action("add:1");
  await button();
  await button();
  await expectOpen(".requestDetail");
  assert.equal((await get()).orders.length, 0);
  assert.equal((await get()).approvals[0].status, "Pending");
  assert.equal(await p.locator('dialog [data-action^="pay:"]').count(), 0);
  assert.deepEqual(rejected, [["/api/payroll", 400]]);
  assert.deepEqual(errors, []);
  console.log(
    "Dashboard, checkout, quote, order, payment, statement, stock, payroll, export and mobile checks passed",
  );
} catch (e) {
  console.log(
    await p
      .locator("dialog")
      .innerText()
      .catch(() => ""),
  );
  throw e;
} finally {
  await b.close();
  proc.kill();
}
