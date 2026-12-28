import { test } from "node:test";
import assert from "node:assert/strict";
import {
  empty,
  day,
  createTicket,
  priceLine,
  validDay,
  postPayroll,
  available,
} from "./model.js";
import { validateEdit, simulate, changes } from "./journal.js";
import { periodExport } from "./backup.js";

function workshop() {
  const d = empty("Test workshop");
  d.customers.push({ id: 1, name: "Test buyer", phone: "1234", opening: 100 });
  d.stock.push({
    id: 1,
    sku: "TEST",
    name: "Sample part",
    type: "Product",
    category: "Hardware",
    qty: 5,
    unit: "piece",
    cost: 1,
    rate: 50,
    min: 0,
  });
  d.staff.push({ id: 1, name: "Operator", salary: 10000 });
  d.expenses.push({ id: 1, name: "Tools", amount: 45, date: day() });
  d.suppliers.push({ id: 1, name: "Supplier" });
  d.purchases.push({
    id: 1,
    item: "1",
    qty: 5,
    cost: 1,
    date: day(),
    supplier: "1",
  });
  return d;
}
const order = {
  kind: "Order",
  customer: 1,
  lines: [{ item: 1, qty: 1, rate: 50 }],
  discount: 0,
  due: day(1),
};
test("calendar dates, cents and invalid costs fail without partially adding an invoice", () => {
  assert.equal(validDay("2024-02-29"), true);
  for (const date of ["2025-02-29", "2024-04-31", "2024-13-01", "bad", null])
    assert.equal(validDay(date), false);
  const d = workshop();
  for (const bad of [
    { due: "2099-02-31" },
    { amount: 0.001 },
    { discount: 0.005 },
    { lines: [{ ...order.lines[0], rate: 0.001 }] },
  ]) {
    assert.throws(() =>
      createTicket(d, { ...order, confirmed: true, method: "Cash", ...bad }),
    );
  }
  assert.throws(() =>
    priceLine(
      { type: "Service", unit: "hour", rate: 90 },
      { rate: 90, durationMinutes: 30, jobCost: -1 },
    ),
  );
  assert.equal(d.orders.length, 0);
  assert.equal(available(d, d.stock[0]), 5);
  assert.throws(() =>
    postPayroll(
      d,
      {
        action: "advance",
        staff: 1,
        confirmed: true,
        date: day(),
        amount: 2,
        method: "Cash",
      },
      day(-1),
    ),
  );
  assert.equal(d.advances.length, 0);
  assert.throws(() => periodExport(d, "2024-02-31", day()));
});

test("register edits retain contacts, employee history, expenses and prior stock receipts", () => {
  const d = workshop();
  const expectError = (fn) => {
    const edit = structuredClone(d);
    fn(edit);
    assert.throws(() => validateEdit(d, edit));
  };
  for (const key of [
    "customers",
    "staff",
    "expenses",
    "purchases",
    "suppliers",
  ]) {
    expectError((x) => x[key].pop());
    expectError((x) => x[key].push({ ...x[key][0] }));
  }
  expectError((x) => (x.staff[0].salary = -100));
  expectError((x) => (x.customers[0].opening = -2));
  expectError((x) => (x.expenses[0].amount = 500));
  expectError((x) => (x.purchases[0].qty = 8));
  expectError((x) => x.purchases.unshift({ ...x.purchases[0], id: 2 }));
  const receipt = structuredClone(d);
  receipt.purchases.unshift({ ...receipt.purchases[0], id: 2 });
  receipt.stock[0].qty += 5;
  validateEdit(d, receipt);
  expectError((x) => (x.stock[0].qty = 1.5));
  const changed = structuredClone(d);
  changed.expenses[0] = {
    ...d.expenses[0],
    amount: 55,
    history: [d.expenses[0]],
  };
  validateEdit(d, changed);
  const voided = structuredClone(changed);
  Object.assign(voided.expenses[0], {
    voidReason: "Duplicate",
    voidDate: day(),
  });
  validateEdit(changed, voided);
});
test("online and offline edits reject impossible receipts and invalid production transitions", () => {
  const d = workshop();
  createTicket(d, order);
  for (const patch of [
    { status: "Unknown" },
    { staff: 8 },
    { due: day(-2) },
    { due: "2099-04-31" },
    ...[{ date: "2023-02-29" }, { amount: 0.001 }, { amount: 51 }].map(
      (bad) => ({
        payments: [
          { amount: 1, date: day(), method: "Cash", confirmed: true, ...bad },
        ],
      }),
    ),
  ]) {
    const edit = structuredClone(d);
    Object.assign(edit.orders[0], patch);
    assert.throws(() => validateEdit(d, edit));
    assert.throws(() =>
      simulate({ role: "admin", data: d, rev: 1 }, "save", {
        delta: changes(d, edit),
      }),
    );
  }
  const cancelled = structuredClone(d);
  cancelled.orders[0].status = "Cancelled";
  validateEdit(d, cancelled);
  assert.throws(() => validateEdit(cancelled, d));
  assert.equal(available(cancelled, cancelled.stock[0]), 5);
});
