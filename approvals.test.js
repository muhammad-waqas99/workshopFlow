import { test } from "node:test";
import assert from "node:assert/strict";
import {
  empty,
  available,
  createTicket,
  summarize,
  day,
  due,
  total,
  setItemDeleted,
  validateCatalog,
} from "./model.js";
import { simulate, validateEdit } from "./journal.js";
import { periodExport } from "./backup.js";

const fixture = () => {
  const d = empty("Isolated workshop");
  d.stock.push({
    id: 1,
    name: "Handle",
    type: "Product",
    category: "Hardware",
    sku: "H1",
    unit: "piece",
    qty: 1,
    rate: 450,
    cost: 200,
    min: 0,
  });
  return d;
};
const submitted = day(-1),
  today = day();
const sale = {
  kind: "Sale",
  lines: [{ item: 1, qty: 1, rate: 1 }],
  amount: 450,
  confirmed: true,
  method: "Cash",
  discount: 100,
};
const approve = {
  kind: "ApproveStaff",
  id: 1,
  amount: 450,
  method: "Cash",
  confirmed: true,
};

test("pending sales stay out of accounts, stock and collections until admin confirms", () => {
  const d = fixture(),
    start = summarize(d, submitted, today);
  const request = createTicket(d, sale, 1, submitted);
  assert.equal(total(request), 450);
  assert.deepEqual(request.payments, []);
  assert.deepEqual(summarize(d, submitted, today), start);
  assert.equal(available(d, d.stock[0]), 1);
  assert.equal(periodExport(d, submitted, today).approvals.length, 1);
  assert.equal(periodExport(d, submitted, today).orders.length, 0);
  for (const ticket of [
    { ...approve, amount: 500 },
    { ...approve, confirmed: false },
    { ...approve, amount: 0 },
  ])
    assert.throws(() => createTicket(d, ticket));
  assert.equal(request.status, "Pending");
  assert.equal(d.orders.length, 0);
  d.stock[0].rate = 900;
  const posted = createTicket(
    d,
    { ...approve, discount: 50, lines: [], customer: 31 },
    null,
    today,
  );
  assert.equal(total(posted), 450);
  assert.equal(posted.customer, 0);
  assert.equal(posted.createdBy, 1);
  assert.equal(posted.status, "Delivered");
  assert.equal(available(d, d.stock[0]), 0);
  assert.equal(summarize(d, submitted, submitted).sales, 0);
  const report = summarize(d, today, today);
  assert.equal(report.sales, 450);
  assert.equal(report.collections, 450);
  assert.equal(report.outstanding, 0);
  assert.equal(report.profit, 250);
  assert.throws(() => createTicket(d, approve), /pending/);
  assert.throws(
    () => createTicket(d, { kind: "RejectStaff", id: 1 }),
    /pending/,
  );
  assert.equal(d.orders.length, 1);
});

test("rejection and failed approval make no stock movements or new customers", () => {
  const d = fixture();
  createTicket(d, sale, 1, submitted);
  const r = createTicket(
    d,
    {
      ...sale,
      kind: "Order",
      due: today,
      newCustomer: { name: "New", phone: "1234" },
    },
    2,
    submitted,
  );
  assert.equal(r.id, 2);
  assert.equal(d.customers.length, 0);
  createTicket(d, approve);
  const before = summarize(d, submitted, today);
  assert.throws(
    () => createTicket(d, { kind: "ApproveStaff", id: r.id }),
    /Not enough/,
  );
  assert.equal(r.status, "Pending");
  createTicket(d, { kind: "RejectStaff", id: r.id, reason: "No stock" });
  assert.equal(r.status, "Rejected");
  assert.equal(r.reason, "No stock");
  assert.deepEqual(summarize(d, submitted, today), before);
  assert.equal(d.customers.length, 0);
});

test("queued credit, recovery after item deletion and offline decisions", () => {
  const d = fixture();
  const r = createTicket(
    d,
    { ...sale, newCustomer: { name: "Buyer", phone: "1234" } },
    3,
    submitted,
  );
  const before = structuredClone(d);
  setItemDeleted(d, 1, true);
  validateCatalog(before, d);
  assert.throws(() => createTicket(d, approve), /Restore/);
  const tampered = structuredClone(d);
  tampered.stock[0].qty = 9;
  assert.throws(() => validateEdit(d, tampered), /Restore/);
  const restored = structuredClone(d);
  setItemDeleted(restored, 1, false);
  validateCatalog(d, restored);
  const session = simulate(
    { data: restored, role: "admin", rev: 4 },
    "ticket",
    { ticket: { kind: "ApproveStaff", id: r.id }, workDay: today, rev: 4 },
  );
  const record = session.data.orders[0];
  assert.equal(due(record), 450);
  assert.equal(session.data.customers.length, 1);
  assert.equal(session.data.customers[0].name, "Buyer");
  const result = summarize(session.data, submitted, today);
  assert.equal(result.sales, 450);
  assert.equal(result.profit, 250);
  assert.equal(result.collections, 0);
  assert.equal(result.outstanding, 450);
  assert.equal(session.data.approvals[0].status, "Approved");
  assert.equal(session.data.orders[0].postedRevision, 5);
  assert.equal(restored.approvals[0].status, "Pending");
});

test("offline staff cannot decide or falsify receipts, and can submit only their own queue entries", () => {
  const d = fixture();
  const item = d.stock[0];
  item.available = item.qty;
  delete item.qty;
  delete item.cost;
  const operator = {
    role: "staff",
    staffId: 8,
    data: d,
    rev: 10,
    nextApproval: 7,
  };
  const pending = simulate(operator, "ticket", {
    ticket: sale,
    rev: 10,
    workDay: today,
  });
  const row = pending.data.approvals[0];
  assert.equal(row.id, 7);
  assert.equal(row.createdBy, 8);
  assert.equal(row.lines[0].cost, undefined);
  assert.equal(pending.data.stock[0].available, 1);
  assert.deepEqual(row.payments, []);
  for (const kind of ["ApproveStaff", "RejectStaff"])
    assert.throws(
      () => simulate(pending, "ticket", { ticket: { kind, id: 7 }, rev: 11 }),
      /admin/,
    );
  assert.equal(
    simulate(pending, "ticket", { ticket: sale, rev: 11 }).data.approvals[0].id,
    8,
  );
});
