import { test } from "node:test";
import assert from "node:assert/strict";
import { periodExport } from "./backup.js";
import { changes, applyChanges, simulate } from "./journal.js";
import {
  day,
  empty,
  createTicket,
  addLabel,
  validateCatalog,
} from "./model.js";

test("pending edits preserve ordered additions, changed items and nested labels without altering the source", () => {
  const data = empty("Sample");
  data.expenses = [{ id: 1, amount: 45 }];
  data.customers = [{ id: 1, name: "Customer", opening: 0 }];
  const after = structuredClone(data);
  after.expenses.unshift({ id: 2, amount: 80, name: "Tools", date: day() });
  after.customers[0].phone = "123";
  after.customers.push({ id: 2, name: "Other", opening: 0 });
  addLabel(after, "category", "Stock");
  addLabel(after, "subcategory", "Small", "Stock");
  addLabel(after, "subcategory", "Small", "SS 201");
  assert.throws(() => addLabel(after, "subcategory", "SMALL", "Stock"));
  assert.throws(() => addLabel(after, "subcategory", "New", "Missing"));
  validateCatalog(data, after);
  const delta = changes(data, after);
  assert.deepEqual(applyChanges(data, delta), after);
  assert.deepEqual(
    simulate({ role: "admin", rev: 1, data }, "save", { delta }).data,
    after,
  );
  assert.equal(data.expenses.length, 1);
  assert.equal(data.customers[0].phone, undefined);
  assert.throws(() => applyChanges(data, { invalid: delta.expenses }));
  assert.throws(() => changes(after, data));
  assert.throws(() =>
    simulate({ role: "staff", rev: 1, data }, "save", { delta }),
  );
});
test("offline order preserves its business date, rejects invalid edits and counts a later receipt only on its date", () => {
  const data = empty("Sample");
  const date = day(-15);
  data.customers.push({ id: 1, name: "Buyer", phone: "123", opening: 0 });
  data.stock.push({
    id: 1,
    name: "Sample sheet",
    qty: 2,
    type: "Material",
    unit: "sheet",
    width: 4,
    length: 8,
    cost: 200,
    rate: 400,
    areaRate: 20,
  });
  const ticket = {
    kind: "Order",
    customer: 1,
    due: day(-12),
    discount: 0,
    lines: [{ item: 1, qty: 1, rate: 400 }],
  };
  const result = simulate({ role: "admin", data, rev: 1 }, "ticket", {
    ticket,
    workDay: date,
  });
  assert.equal(result.data.orders[0].date, date);
  assert.equal(data.orders.length, 0);
  const after = structuredClone(result.data);
  const receipt = {
    confirmed: false,
    method: "Cash",
    date: day(),
    amount: 200,
  };
  after.orders[0].payments.push(receipt);
  const edit = () =>
    simulate(result, "save", { delta: changes(result.data, after) });
  assert.throws(edit, /receipt/);
  receipt.confirmed = true;
  receipt.date = day(-16);
  assert.throws(edit, /receipt/);
  receipt.date = day();
  const changed = edit().data;
  const current = periodExport(changed, day(-6), day());
  assert.equal(current.metrics.sales, 0);
  assert.equal(current.metrics.collections, 200);
  assert.equal(current.metrics.outstanding, 200);
  assert.deepEqual(current.orders[0], changed.orders[0]);
  assert.equal(current.stock[0].availableNow, 1);
  const old = periodExport(changed, date, date);
  assert.equal(old.metrics.sales, 400);
  assert.equal(old.metrics.collections, 0);
  assert.equal(old.metrics.outstanding, 400);
  assert.throws(() => periodExport(changed, day(), date));
});
test("service jobs require a service, mixed orders share normal stock and quote rules", () => {
  const d = empty("Sample");
  d.customers.push({ id: 1, name: "Buyer", phone: "123", opening: 0 });
  d.stock.push({
    id: 1,
    name: "Test",
    type: "Product",
    unit: "piece",
    rate: 10,
    qty: 1,
    cost: 5,
  });
  const sale = {
    customer: 1,
    due: day(),
    kind: "Order",
    serviceJob: true,
    discount: 0,
    lines: [{ item: 1, qty: 1, rate: 10 }],
  };
  assert.throws(() => createTicket(d, sale), /service/);
  sale.lines.push({ item: -1, qty: 1, rate: 100 });
  assert.equal(createTicket(d, sale).serviceJob, true);
  assert.throws(
    () =>
      createTicket(d, { ...sale, newCustomer: { name: "New", phone: "456" } }),
    /Not enough/,
  );
  assert.equal(d.customers.length, 1);
  const q = createTicket(d, { ...sale, kind: "Quotation", serviceJob: false });
  assert.throws(
    () => createTicket(d, { ...sale, quoteId: q.id }),
    /Not enough/,
  );
  assert.equal(q.status, "Pending");
  assert.equal(d.orders.length, 1);
  assert.equal(periodExport(d, day(), day()).metrics.sales, 110);
});
