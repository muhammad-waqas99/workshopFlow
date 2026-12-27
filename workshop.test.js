import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { empty, available, due, net } from "./model.js";
test("discounts and split payments reduce the balance, cancellations and customer materials release stock", () => {
  const d = empty("Workshop");
  const order = {
    status: "Queued",
    lines: [
      { item: 1, qty: 2, rate: 150 },
      { item: 1, qty: 1, rate: 0, external: true },
    ],
    discount: 20,
    payments: [{ amount: 100 }, { amount: 80 }],
  };
  d.orders.push(order);
  const item = { id: 1, qty: 3 };
  assert.equal(due(order), 100);
  assert.equal(available(d, item), 1);
  order.status = "Cancelled";
  assert.equal(available(d, item), 3);
  assert.equal(
    net({ salary: 40000, bonus: 2000, deduction: 0, advance: 5000 }),
    37000,
  );
});
test("owner sessions are isolated and stale submissions cannot overwrite data", async (t) => {
  const port = 33000 + Math.floor(Math.random() * 5000);
  const origin = "http://127.0.0.1:" + port;
  const server = spawn(process.execPath, ["server.js"], {
    env: { ...process.env, DB_FILE: ":memory:", PORT: String(port) },
  });
  t.after(() => server.kill());
  await new Promise((resolve, reject) => {
    server.stdout.once("data", resolve);
    server.once("exit", () => reject(Error("Cannot start test server")));
  });
  const request = (path, cookie = "", body) =>
    fetch(origin + "/api/" + path, {
      headers: { origin, cookie, "Content-Type": "application/json" },
      method: body ? "POST" : "GET",
      body: body && JSON.stringify(body),
    });
  const register = async (name) => {
    const response = await request("register", "", {
      email: name + "@example.org",
      password: "testPassword",
      name,
    });
    assert.equal(response.status, 200);
    return response.headers.get("set-cookie").split(";")[0];
  };
  const a = await register("Alpha"),
    b = await register("Beta");
  const payload = await (await request("session", a)).json();
  payload.data.customers.push({ id: 1, name: "Private" });
  assert.equal((await request("save", a, payload)).status, 200);
  assert.equal((await request("save", a, payload)).status, 409);
  assert.equal((await request("save", "", payload)).status, 401);
  const other = await (await request("session?id=1", b)).json();
  assert.equal(other.data.name, "Beta");
  assert.equal(other.data.customers.length, 0);
  await request("logout", a, {});
  assert.equal(await (await request("session", a)).json(), null);
});
import {
  day,
  createTicket,
  priceLine,
  demo,
  serviceTypes,
  catalogItems,
  summarize,
  total,
} from "./model.js";
test("reference services, billing modes and fractional stock use the quoted units", () => {
  const d = demo();
  assert.deepEqual(serviceTypes, [
    "Fiber Laser Cutting",
    "CO2 Laser Cutting",
    "CNC Wood Router",
    "Fiber Marking",
    "CNC Bending",
    "Modification",
  ]);
  for (const s of catalogItems(d).filter((s) => s.id < 0))
    assert.equal(priceLine(s, { qty: 1, rate: 90 }).rate, 90);
  const sheet = d.stock[8],
    hardware = d.stock.at(-1);
  const l = priceLine(sheet, {
    cut: true,
    width: 2,
    length: 4,
    count: 2,
    rate: 260,
  });
  assert.equal(l.stockQty, 0.5);
  const sale = createTicket(d, {
    kind: "Sale",
    discount: 20,
    amount: 12500,
    confirmed: true,
    method: "Cash",
    lines: [
      l,
      { item: sheet.id, qty: 1, rate: 8200 },
      { item: hardware.id, qty: 2, rate: 80 },
    ],
  });
  assert.equal(total(sale), 12500);
  assert.equal(available(d, sheet), 3.5);
  assert.equal(available(d, hardware), 98);
  assert.equal(sale.customer, 0);
  assert.throws(
    () =>
      priceLine(sheet, { cut: true, width: 5, length: 5, count: 1, rate: 260 }),
    /fit/,
  );
  assert.equal(
    priceLine(sheet, { qty: 1, external: true, rate: 0 }).stockQty,
    0,
  );
});
test("approval converts only once. Confirmed receipts, incurred job costs and period results stay separate", () => {
  const d = empty("Example");
  d.customers.push({ id: 1, name: "Buyer", phone: "123", opening: 250 });
  const draft = {
    kind: "Quotation",
    customer: 1,
    discount: 50,
    due: day(3),
    lines: [{ item: -3, qty: 1, rate: 1000, jobCost: 300 }],
  };
  const q = createTicket(d, draft);
  const today = () => summarize(d, day(), day());
  assert.equal(today().profit, 0);
  assert.equal(today().sales, 0);
  assert.equal(d.orders.length, 0);
  const input = {
    kind: "Order",
    quoteId: q.id,
    customer: 1,
    due: day(2),
    amount: 400,
    method: "Cash",
  };
  assert.throws(() => createTicket(d, input), /Confirm/);
  assert.equal(q.status, "Pending");
  const o = createTicket(d, { ...input, confirmed: true });
  assert.throws(() => createTicket(d, input), /valid quotes/);
  d.expenses.push({ date: day(), amount: 100 });
  d.payroll.push({
    paid: day(),
    salary: 75,
    bonus: 0,
    deduction: 0,
    advance: 0,
  });
  o.payments.push({ date: day(), amount: 150, confirmed: false });
  assert.equal(due(o), 550);
  assert.equal(today().collections, 400);
  assert.equal(today().outstanding, 800);
  assert.equal(today().sales, 950);
  assert.equal(today().profit, 475);
  assert.equal(summarize(d, day(-1), day(-1)).sales, 0);
});
test("staff access can only submit jobs, cannot see costs or change receipts and can be revoked", async (t) => {
  const origin = "http://127.0.0.1:31487";
  const proc = spawn(process.execPath, ["server.js"], {
    env: { ...process.env, DB_FILE: ":memory:", PORT: "31487" },
  });
  t.after(() => proc.kill());
  await new Promise((resolve, reject) => {
    proc.stdout.once("data", resolve);
    proc.once("exit", () => reject(Error("test port unavailable")));
  });
  const call = (path, cookie = "", body) =>
    fetch(origin + "/api/" + path, {
      headers: { origin, cookie, "Content-Type": "application/json" },
      method: body ? "POST" : "GET",
      body: body && JSON.stringify(body),
    });
  const login = async (path, body) => {
    const r = await call(path, "", body);
    assert.equal(r.status, 200);
    return r.headers.get("set-cookie").split(";")[0];
  };
  const a = await login("demo", {});
  const creds = {
    staffId: 1,
    email: "staff@example.invalid",
    password: "onlyInMemory",
  };
  assert.equal((await call("access", a, creds)).status, 200);
  const s = await login("login", creds);
  const session = async (token) => (await call("session", token)).json();
  const view = await session(s);
  assert.equal(view.role, "staff");
  assert.equal(view.data.orders.length, 0);
  assert.equal(view.data.staff.length, 0);
  assert.equal(view.data.expenses.length, 0);
  assert.equal(view.data.stock[0].cost, undefined);
  assert.equal((await call("save", s, view)).status, 403);
  assert.notEqual((await call("access", s, creds)).status, 200);
  const ticket = {
    kind: "Order",
    due: day(2),
    amount: 40,
    confirmed: true,
    method: "Cash",
    discount: 5,
    newCustomer: { name: "Example", phone: "1234" },
    lines: [{ item: 1, qty: 2, rate: 1, jobCost: 1 }],
  };
  const response = await call("ticket", s, { rev: view.rev, ticket });
  assert.equal(response.status, 200);
  const { data } = await response.json();
  assert.equal(data.orders.length, 1);
  assert.equal(data.orders[0].payments.length, 0);
  assert.equal(data.orders[0].lines[0].cost, undefined);
  assert.equal(total(data.orders[0]), 600);
  const admin = await session(a);
  admin.data.orders[0].payments.push({
    date: day(),
    amount: 55,
    method: "Cash",
  });
  assert.equal((await call("save", a, admin)).status, 400);
  assert.equal(
    (await call("access", a, { staffId: 1, revoke: true })).status,
    200,
  );
  assert.equal(await session(s), null);
});

test("payroll expense is separate from payout and advance recovery, voids stay out", () => {
  const d = empty("Test");
  const p = {
    salary: 40000,
    bonus: 2000,
    deduction: 0,
    advance: 5000,
    recorded: day(-1),
    paid: day(),
  };
  d.payroll.push(p);
  d.expenses.push({ amount: 200, date: day(), voidReason: "Duplicate" });
  const now = summarize(d, day(), day());
  assert.equal(now.salaries, 37000);
  assert.equal(now.profit, 0);
  assert.equal(summarize(d, day(-1), day(-1)).profit, -42000);
});

test("running length uses pieces and measured feet, sheet pricing uses the saved dimensions", () => {
  const piece = priceLine(
    { id: 1, type: "Material", unit: "running foot" },
    { length: 1.25, count: 3, rate: 20 },
  );
  assert.equal(piece.qty, 3.75);
  assert.equal(
    priceLine(
      { id: 2, type: "Material", unit: "sheet", width: 5, length: 10 },
      { cut: true, width: 5, length: 5, count: 1, rate: 21 },
    ).stockQty,
    0.5,
  );
});

test("outstanding at a period end ignores later receipts and cancelled invoices", () => {
  const d = empty("Test");
  d.customers.push({
    id: 2,
    name: "A",
    opening: 300,
    recoveries: [{ amount: 150, confirmed: true, date: day() }],
  });
  const row = {
    id: 1,
    customer: 2,
    status: "Queued",
    date: day(-1),
    lines: [{ qty: 1, rate: 800 }],
    discount: 50,
    payments: [{ amount: 500, confirmed: true, date: day() }],
  };
  d.orders.push(row, { ...row, id: 2, status: "Cancelled" });
  assert.equal(summarize(d, day(-1), day(-1)).outstanding, 1050);
  assert.equal(summarize(d, day(), day()).outstanding, 400);
  assert.equal(summarize(d, day(), day()).collections, 650);
});
