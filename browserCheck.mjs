import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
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
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 970 } });
  p.on("pageerror", (e) => console.log("ERR", e));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text());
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
  await click("page:Counter sale");
  await click("newOrder:Sale");
  await p.selectOption("[name=item]", "8");
  await click("line");
  await click("full");
  await p.click("dialog form button.primary");
  await p.waitForSelector("[data-action=print]:visible");
  await click("close");
  assert.equal((await get()).orders[0].lines[0].item, 8);
  await click("page:Payroll");
  await click("salary");
  await submit();
  await click("salary");
  await p.click("dialog form button.primary");
  await p.waitForSelector("#error:not(:empty)");
  await click("close");
  await click("page:Reports");
  const download = p.waitForEvent("download");
  await click("download");
  await download;
  await click("logout");
  await p.click("#toggle");
  await input("name", "New Shop");
  await input("email", "x@example.com");
  await input("password", "randomPass100");
  await p.click("form button");
  await p.waitForSelector(".metric");
  assert.equal((await get()).orders.length, 0);
  await click("page:Catalog");
  await click("item");
  await input("name", "MDF");
  await input("qty", "5");
  await input("rate", "1200");
  await submit();
  await click("newOrder");
  await p.selectOption("[name=item]", "1");
  await click("line");
  await click("quick");
  await input("name", "Waqas");
  await input("phone", "123456");
  await p.click("dialog form button.primary");
  await p.waitForSelector("#cart");
  await p.click("dialog form button.primary");
  await p.waitForSelector('[data-action="pay:1001"]');
  assert.equal((await get()).orders[0].lines[0].rate, 1200);
  await click("pay:1001");
  await p.click("dialog form button.primary");
  await p.waitForSelector('dialog [data-action="print"]');
  await click("close");
  await click("page:Inventory");
  assert.match(await p.locator("tbody").first().innerText(), /4 piece/);
  await p.setViewportSize({ width: 390, height: 844 });
  await click("menu");
  await click("page:Dashboard");
  assert.equal(await p.evaluate(() => document.body.scrollWidth), 390);
  console.log("smoke passed");
} finally {
  await b.close();
  proc.kill();
}
