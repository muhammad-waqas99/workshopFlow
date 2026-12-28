import { test } from "node:test";
import assert from "node:assert/strict";
import {
  empty,
  priceLine,
  total,
  day,
  available,
  validateCatalog,
  createTicket,
  summarize,
} from "./model.js";
import { ledgerRows, correctStock, movements } from "./operations.js";
import { simulate } from "./journal.js";
test("hourly presets charge elapsed minutes, retain standard staff rate and work offline", () => {
  const d = empty("Test");
  const service = {
    id: 1,
    name: "Bench",
    sku: "TIME",
    type: "Service",
    unit: "hour",
    rate: 1000,
    cost: 100,
    category: "Modification",
    qty: 0,
    min: 0,
    defaultMinutes: 20,
  };
  d.stock.push(service);
  validateCatalog(empty("Test"), d);
  const l = priceLine(service, { durationMinutes: 20, rate: 5, qty: 2 }, true);
  assert.equal(l.rate, 1000);
  assert.equal(total({ lines: [l, l, l], discount: 0 }), 999.99);
  assert.equal(
    priceLine(service, { durationMinutes: 75, rate: 800 }).qty,
    1.25,
  );
  assert.throws(() => priceLine(service, { durationMinutes: 0, rate: 1000 }));
  assert.throws(() => priceLine(service, { durationMinutes: 1.5, rate: 1000 }));
  assert.throws(() =>
    validateCatalog(d, { ...d, stock: [{ ...service, defaultMinutes: 0 }] }),
  );
  const ticket = {
    kind: "Order",
    serviceJob: true,
    newCustomer: { name: "Buyer", phone: "0123" },
    due: day(),
    lines: [l],
    discount: 0,
  };
  const offline = simulate({ role: "admin", data: d, rev: 3 }, "ticket", {
    rev: 3,
    ticket,
    workDay: day(),
  });
  const order = createTicket(d, ticket, null, day(), 4);
  assert.deepEqual(offline.data.orders[0], order);
  assert.equal(order.lines[0].durationMinutes, 20);
});
test("stock history sequences same-day sales, receipts, counts and releases with no customer-material consumption", () => {
  const data = empty("Test");
  const s = { id: 1, qty: 10, type: "Product", unit: "piece" };
  data.stock.push(s);
  const order = {
    id: 5,
    postedRevision: 2,
    date: day(),
    lines: [
      { item: 1, qty: 3 },
      { item: 1, qty: 2, external: true },
    ],
  };
  data.orders.push(order);
  assert.equal(available(data, s), 7);
  data.purchases.push({
    item: 1,
    id: 1,
    qty: 2,
    date: day(),
    postedRevision: 3,
  });
  s.qty += 2;
  assert.throws(() => correctStock(data, s, -1, "Negative"));
  assert.throws(() => correctStock(data, s, 6.5, "Partial"));
  assert.throws(() => correctStock(data, s, 6, ""));
  correctStock(data, s, 8, "Damaged", 4);
  order.status = "Cancelled";
  order.cancelledRevision = 5;
  order.cancelledOn = day();
  assert.deepEqual(
    movements(data, s).map((r) => r.balance),
    [10, 7, 9, 8, 11],
  );
  assert.equal(available(data, s), 11);
});
test("customer ledger reconciles opening and receipts and excludes pending or cancelled activity from cash", () => {
  const d = empty("Test"),
    date = day();
  d.customers.push({
    id: 1,
    name: "Customer",
    opening: 100,
    recoveries: [{ date, amount: 40, confirmed: true }],
  });
  const invoice = {
    id: 1,
    date: day(-1),
    customer: 1,
    discount: 0,
    lines: [{ qty: 1, rate: 500, cost: 20 }],
    payments: [
      { date, amount: 150, confirmed: true },
      { date, amount: 300, confirmed: false },
    ],
  };
  d.orders.push(invoice, { ...invoice, id: 2, status: "Cancelled" });
  d.quotes.push({ ...invoice, id: 3 });
  d.expenses.push(
    { date, amount: 20 },
    { date, amount: 500, voidReason: "test" },
  );
  d.advances.push({ date, amount: 50, confirmed: true });
  d.payroll.push({
    month: "2026-01",
    payments: [{ date, amount: 60, confirmed: true }],
  });
  const customer = ledgerRows(d, { from: date, account: "1" });
  assert.equal(customer.opening, 600);
  assert.equal(customer.minus, 190);
  assert.equal(customer.balance, 410);
  assert.equal(customer.balance, summarize(d, date, date).outstanding);
  const cash = ledgerRows(d, { from: date, mode: "cash" });
  assert.deepEqual([cash.plus, cash.minus, cash.balance], [190, 130, 60]);
});
