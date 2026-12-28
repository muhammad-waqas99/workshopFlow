import {
  active,
  available,
  day,
  confirmed,
  stockUse,
  salaryPayments,
  total,
  round,
  assertInput,
} from "./model.js";
const precision = (n) => Math.round(n * 10000) / 10000;

export function correctStock(data, item, count, reason, postedRevision) {
  assertInput(
    item && !item.archived && item.type !== "Service",
    "Select an active stock item.",
  );
  assertInput(
    Number.isFinite(count) &&
      count >= 0 &&
      count === precision(count) &&
      count <= 999999999,
    "Enter a non-negative available quantity.",
  );
  assertInput(
    item.unit !== "piece" || Number.isInteger(count),
    "Count whole pieces.",
  );
  assertInput(
    typeof reason === "string" && reason.trim(),
    "Enter a reason for the stock count.",
  );
  const before = available(data, item);
  const delta = precision(count - before);
  assertInput(delta !== 0, "This count already matches stock.");
  item.qty = precision(item.qty + delta);
  item.updatedOn = day();
  (item.adjustments ??= []).push({
    date: day(),
    postedRevision,
    before,
    count,
    quantity: delta,
    reason: reason.trim().slice(0, 150),
  });
}

export function movements(data, item) {
  const rows = [];
  let baseline = item.qty;
  for (const p of data.purchases.filter((p) => +p.item === item.id)) {
    rows.push({
      date: p.date,
      sequence: p.postedRevision,
      source: "Receipt #" + p.id,
      quantity: +p.qty,
      detail:
        data.suppliers.find((s) => s.id === +p.supplier)?.name ||
        "Stock receipt",
    });
    baseline -= p.qty;
  }
  for (const a of item.adjustments || []) {
    rows.push({
      date: a.date,
      sequence: a.postedRevision,
      source: "Stock count",
      quantity: a.quantity,
      detail: a.reason,
    });
    baseline -= a.quantity;
  }
  for (const order of data.orders) {
    const used = precision(
      order.lines.reduce(
        (n, l) => n + (l.item === item.id ? stockUse(l) : 0),
        0,
      ),
    );
    if (!used) continue;
    const base = {
      order: order.id,
      detail:
        order.customerName ||
        order.walkInName ||
        data.customers.find((c) => c.id === order.customer)?.name ||
        "Walk-in",
    };
    rows.push({
      ...base,
      source: "Order #" + order.id,
      date: order.date,
      sequence: order.postedRevision,
      quantity: -used,
    });
    if (order.status === "Cancelled")
      rows.push({
        ...base,
        source: "Released #" + order.id,
        date: order.cancelledOn || order.updatedOn || order.date,
        quantity: used,
        sequence: order.cancelledRevision || order.postedRevision,
      });
  }
  rows.sort(
    (a, b) =>
      (a.date || "").localeCompare(b.date || "") ||
      (a.sequence || 0) - (b.sequence || 0),
  );
  rows.unshift({
    date: item.createdOn,
    source: "Opening / earlier stock",
    quantity: precision(baseline),
    detail: "Reconciled from total received",
  });
  let running = 0;
  return rows.map((row) => ({
    ...row,
    balance: (running = precision(running + row.quantity)),
  }));
}

export function ledgerRows(
  data,
  { account = "all", mode = "customer", from = "", to = day() } = {},
) {
  const cash = mode === "cash",
    rows = [];
  const selected = (id) =>
    cash || account === "all" || String(id || 0) === String(account);
  const entry = (date, source, party, amount, other = {}) => {
    if (!date || date <= to)
      rows.push({ date: date || "", source, party, amount, ...other });
  };
  for (const c of data.customers) {
    if (!selected(c.id)) continue;
    if (c.opening && !cash)
      entry(c.openingDate, "Opening balance", c.name, c.opening, {
        account: c.id,
      });
    for (const p of (c.recoveries || []).filter(confirmed))
      entry(p.date, "Opening payment", c.name, cash ? p.amount : -p.amount, {
        account: c.id,
        method: p.method,
      });
  }
  for (const o of active(data)) {
    if (!selected(o.customer)) continue;
    const party =
      o.customerName ||
      data.customers.find((c) => c.id === o.customer)?.name ||
      o.walkInName ||
      "Walk-in";
    const ref = { order: o.id, account: o.customer };
    if (!cash) entry(o.date, "Invoice #" + o.id, party, total(o), ref);
    for (const p of o.payments.filter(confirmed))
      entry(p.date, "Receipt #" + o.id, party, cash ? p.amount : -p.amount, {
        ...ref,
        method: p.method,
      });
  }
  if (cash) {
    for (const e of data.expenses)
      if (!e.voidReason)
        entry(e.date, "Expense #" + e.id, e.name, -e.amount, {
          method: e.method,
        });
    const person = (r) =>
      r.employeeName ||
      data.staff.find((s) => s.id === +r.staff)?.name ||
      "Employee";
    for (const a of data.advances.filter(confirmed))
      entry(a.date, "Advance", person(a), -a.amount, {
        employee: a.staff,
        method: a.method,
      });
    for (const run of data.payroll)
      for (const p of salaryPayments(run))
        entry(p.date, "Salary " + run.month, person(run), -p.amount, {
          employee: run.staff,
          method: p.method,
        });
  }
  rows.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      Number(a.amount < 0) - Number(b.amount < 0),
  );
  let opening = 0,
    plus = 0,
    minus = 0;
  const period = [];
  for (const row of rows) {
    if (row.date < from) {
      opening = round(opening + row.amount);
      continue;
    }
    if (row.amount >= 0) plus = round(plus + row.amount);
    else minus = round(minus - row.amount);
    period.push({ ...row, balance: round(opening + plus - minus) });
  }
  return {
    opening,
    plus,
    minus,
    balance: round(opening + plus - minus),
    rows: period,
  };
}
