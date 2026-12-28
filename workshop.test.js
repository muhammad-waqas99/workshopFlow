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
test("staff requests need admin approval, hide costs and payments, and respect revocation", async (t) => {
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
  assert.equal(data.orders.length, 0);
  assert.equal(data.approvals.length, 1);
  const pending = data.approvals[0];
  assert.equal(pending.status, "Pending");
  assert.deepEqual(pending.payments, []);
  assert.equal(pending.lines[0].cost, undefined);
  assert.equal(total(pending), 600);
  const decision = { kind: "ApproveStaff", id: pending.id };
  const queued = await session(a);
  assert.equal(queued.data.customers.length, view.data.customers.length);
  const otherStaff = { ...creds, email: "other@example.invalid", staffId: 2 };
  assert.equal((await call("access", a, otherStaff)).status, 200);
  const other = await login("login", otherStaff);
  assert.deepEqual((await session(other)).data.approvals, []);
  assert.equal(
    (await call("ticket", other, { rev: queued.rev, ticket: decision })).status,
    400,
  );
  for (const kind of ["ApproveStaff", "RejectStaff"])
    assert.equal(
      (
        await call("ticket", s, {
          rev: queued.rev,
          ticket: { ...decision, kind },
        })
      ).status,
      400,
    );
  const altered = structuredClone(queued);
  altered.data.approvals[0].status = "Approved";
  assert.equal((await call("save", a, altered)).status, 400);
  const approve = {
    rev: queued.rev,
    ticket: decision,
    requestId: "approvalRetry123456",
  };
  assert.equal((await call("ticket", a, approve)).status, 200);
  assert.equal((await call("ticket", a, approve)).status, 200);
  const approved = (await session(s)).data;
  assert.equal(approved.customers.length, view.data.customers.length + 1);
  assert.deepEqual((await session(other)).data.orders, []);
  assert.equal(approved.orders.length, 1);
  assert.equal(approved.orders[0].payments.length, 0);
  assert.equal(approved.orders[0].lines[0].cost, undefined);
  assert.equal(total(approved.orders[0]), 600);
  assert.equal(approved.approvals[0].orderId, approved.orders[0].id);
  assert.equal(
    (await call("ticket", a, { rev: queued.rev + 1, ticket: decision })).status,
    400,
  );
  const admin = await session(a);
  const entry = {
    action: "advance",
    staff: 1,
    amount: 500,
    method: "Cash",
    date: day(),
    confirmed: true,
  };
  assert.equal(
    (await call("payroll", s, { rev: admin.rev, entry })).status,
    403,
  );
  assert.equal(
    (
      await call("payroll", a, {
        rev: admin.rev,
        entry: { ...entry, confirmed: false },
      })
    ).status,
    400,
  );
  const fake = structuredClone(admin);
  fake.data.advances.push(entry);
  assert.equal((await call("save", a, fake)).status, 400);
  assert.equal(
    (await call("payroll", a, { rev: admin.rev, entry })).status,
    200,
  );
  assert.equal(
    (await call("payroll", a, { rev: admin.rev, entry })).status,
    409,
  );
  assert.deepEqual((await session(s)).data.advances, []);
  assert.equal((await session(a)).data.advances.length, 1);

  admin.rev = (await session(a)).rev;
  admin.data.advances = (await session(a)).data.advances;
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

import { recipientNumber, chatLink } from "./sharing.js";
import { advancesFor, postPayroll, salaryDue, salaryStatus } from "./model.js";
test("recipient validation handles local and international formats, rejects mismatches and empty contacts", () => {
  assert.equal(
    recipientNumber("03001234567", "+92 300 1234567"),
    "923001234567",
  );
  assert.equal(
    recipientNumber("001 202 555 0106", "+1-202-555-0106"),
    "12025550106",
  );
  assert.throws(() => recipientNumber("03001234567", "03001234567"));
  assert.throws(() => recipientNumber("03001234567", "+92 301 1234567"));
  assert.throws(() => recipientNumber("", "+12025550106"));
  assert.throws(() => recipientNumber("", "123", true));
  assert.throws(() => recipientNumber("", "https://wa.me/123", true));
  const number = recipientNumber("", "+1 202 555 0106", true);
  assert.equal(
    new URL(chatLink(number, "Buyer & Co #4")).searchParams.get("text"),
    "Buyer & Co #4",
  );
});
test("salary and advance posting enforces confirmation and limits partial payments and recovery", () => {
  const d = empty("Test");
  d.staff.push({ id: 1, name: "Sample", salary: 40000 });
  const advance = {
    action: "advance",
    staff: 1,
    date: day(),
    amount: 5000,
    method: "Cash",
  };
  assert.throws(() => postPayroll(d, advance));
  postPayroll(d, { ...advance, confirmed: true });
  const run = {
    action: "run",
    month: "2026-08",
    bonus: 2000,
    staff: 1,
    deduction: 0,
    advance: 5000,
  };
  const p = postPayroll(d, run);
  assert.equal(advancesFor(d, 1).balance, 0);
  assert.equal(salaryStatus(p), "Unpaid");
  assert.throws(() => postPayroll(d, run));
  assert.throws(() => postPayroll(d, { ...run, month: "2026-09" }));
  const part = {
    action: "payment",
    id: p.id,
    date: day(),
    method: "Cash",
    amount: 10000,
  };
  assert.throws(() => postPayroll(d, part));
  part.confirmed = true;
  postPayroll(d, part);
  assert.equal(salaryStatus(p), "Part paid");
  assert.equal(salaryDue(p), 27000);
  assert.throws(() => postPayroll(d, { ...part, amount: 28000 }));
  postPayroll(d, { ...part, amount: 27000 });
  assert.equal(salaryStatus(p), "Paid");
  assert.equal(p.paid, day());
  assert.throws(() => postPayroll(d, part));
  assert.equal(summarize(d, day(), day()).salaries, 37000);
  assert.equal(summarize(d, day(), day()).profit, -42000);
});

import { addLabel, validateCatalog } from "./model.js";
test("stock types and labels validate against existing units, preserve identity and stop archived sales", () => {
  const old = demo(),
    d = structuredClone(old);
  const item = d.stock[8];
  item.productType = addLabel(d, "productType", "Test grade");
  validateCatalog(old, d);
  assert.throws(() => addLabel(d, "productType", " test GRADE "));
  const snapshot = structuredClone(d);
  item.unit = "invalid";
  assert.throws(() => validateCatalog(snapshot, d));
  item.unit = "sheet";
  item.width = 0;
  assert.throws(() => validateCatalog(snapshot, d));
  item.width = 4;
  item.archived = true;
  validateCatalog(snapshot, d);
  assert.throws(() =>
    createTicket(d, {
      kind: "Sale",
      discount: 0,
      lines: [{ item: item.id, qty: 1, rate: 8200 }],
    }),
  );
  d.stock.pop();
  assert.throws(() => validateCatalog(snapshot, d));
});

test("two tills cannot sell the same last piece and a lost response can be retried exactly once", async (t) => {
  const port = 35500 + Math.floor(Math.random() * 1000);
  const origin = "http://127.0.0.1:" + port;
  const proc = spawn(process.execPath, ["server.js"], {
    env: { ...process.env, DB_FILE: ":memory:", PORT: String(port) },
  });
  t.after(() => proc.kill());
  await new Promise((resolve, reject) => {
    proc.stdout.once("data", resolve);
    proc.once("exit", () => reject(Error("test port unavailable")));
  });
  let cookie = "";
  const send = (path, body) =>
    fetch(origin + "/api/" + path, {
      method: "POST",
      headers: { origin, cookie, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  const response = await send("demo", {});
  cookie = response.headers.get("set-cookie").split(";")[0];
  const session = await response.json();
  const stock = session.data.stock.at(-1);
  stock.qty = 1;
  const setup = await send("save", session);
  const { rev } = await setup.json();
  const bodies = ["till-one", "till-two"].map((name) => ({
    rev,
    requestId: crypto.randomUUID(),
    ticket: {
      kind: "Sale",
      amount: stock.rate,
      discount: 0,
      walkInName: name,
      confirmed: true,
      method: "Cash",
      lines: [{ item: stock.id, qty: 1, rate: stock.rate }],
    },
  }));
  const replies = await Promise.all(bodies.map((body) => send("ticket", body)));
  const winner = replies.findIndex((r) => r.ok);
  assert.deepEqual(replies.map((r) => r.status).sort(), [200, 409]);
  const retry = await send("ticket", bodies[winner]);
  assert.equal(retry.status, 200);
  const saved = await retry.json();
  assert.equal(saved.rev, rev + 1);
  assert.equal(saved.data.orders.length, session.data.orders.length + 1);
  assert.equal(available(saved.data, stock), 0);
  assert.equal(saved.data.orders[0].payments.length, 1);
  assert.equal(
    (await send("ticket", { ...bodies[winner], rev: saved.rev })).status,
    400,
  );
  const receipt = { ...saved, requestId: crypto.randomUUID() };
  const open = receipt.data.orders.find((o) => due(o) > 50);
  open.payments.push({
    date: day(),
    amount: 50,
    method: "Cash",
    confirmed: true,
  });
  const result = await send("save", receipt);
  assert.equal(result.status, 200);
  const confirmed = await (await send("save", receipt)).json();
  assert.equal(confirmed.rev, saved.rev + 1);
  assert.equal(
    confirmed.data.orders.find((o) => o.id === open.id).payments.length,
    open.payments.length,
  );
});

test("expired quotes can be revised and rejected without stock commitments, revenue or staff changes", () => {
  const d = demo();
  const q = createTicket(d, {
    kind: "Quotation",
    lines: [{ item: 9, qty: 1, rate: 8200 }],
    due: day(),
    discount: 0,
  });
  q.due = day(-1);
  const before = JSON.stringify(summarize(d, day(), day()));
  assert.throws(() =>
    createTicket(d, { kind: "Order", quoteId: q.id, due: day() }),
  );
  const replacement = createTicket(d, {
    kind: "Quotation",
    revisionOf: q.id,
    due: day(2),
    lines: [{ item: 9, qty: 2, rate: 8200 }],
    discount: 0,
  });
  assert.equal(q.status, "Revised");
  assert.equal(q.lines[0].qty, 1);
  assert.throws(() =>
    createTicket(d, { kind: "Reject", id: replacement.id }, 1),
  );
  createTicket(d, { kind: "Reject", id: replacement.id });
  assert.throws(() =>
    createTicket(d, { kind: "Order", quoteId: replacement.id, due: day() }),
  );
  assert.equal(JSON.stringify(summarize(d, day(), day())), before);
  assert.equal(available(d, d.stock[8]), 5);
});
