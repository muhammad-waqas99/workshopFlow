import {
  due,
  paid,
  confirmed,
  sum,
  methods,
  day,
  createTicket,
  postPayroll,
  validateCatalog,
  stockUse,
  available,
  assertInput,
} from "./model.js";

// Snapshot edits only store the changed rows. Replay requires the same base revision.
export function changes(before, after) {
  const delta = {};
  for (const [key, rows] of Object.entries(after)) {
    if (!Array.isArray(rows)) continue;
    const old = before[key] || [];
    assertInput(rows.length >= old.length, "Records cannot be removed.");
    const offset = rows.length - old.length;
    const prepend =
      offset > 0 && old.length > 0 && old[0]?.id === rows[offset]?.id;
    const updates = [];
    for (let i = 0; i < old.length; i++) {
      const row = rows[prepend ? i + offset : i];
      if (JSON.stringify(row) !== JSON.stringify(old[i]))
        updates.push([i, row]);
    }
    if (updates.length || offset)
      delta[key] = {
        updates,
        prepend,
        added: prepend ? rows.slice(0, offset) : rows.slice(old.length),
      };
  }
  return delta;
}
export function applyChanges(before, delta) {
  const next = { ...before };
  for (const [key, { updates, prepend, added }] of Object.entries(delta)) {
    assertInput(
      (Object.hasOwn(before, key) && Array.isArray(before[key])) ||
        key === "catalogLabels",
      "Invalid record group.",
    );
    const rows = [...(before[key] || [])];
    for (const [i, row] of updates) {
      assertInput(
        Number.isInteger(i) && i >= 0 && i < rows.length,
        "Invalid record index.",
      );
      rows[i] = row;
    }
    next[key] = prepend ? [...added, ...rows] : [...rows, ...added];
  }
  return next;
}
export function simulate(session, path, body) {
  const next = structuredClone(session),
    d = next.data,
    staff = next.role === "staff";
  assertInput(
    !staff || path === "ticket",
    "Only admins can change workshop records.",
  );
  if (path === "save") {
    next.data = body.delta ? applyChanges(d, body.delta) : body.data;
    validateEdit(d, next.data);
  } else if (path === "payroll") postPayroll(d, body.entry, body.workDay);
  else if (path === "ticket") {
    // Staff caches contain only available quantities and the operator's own jobs.
    if (staff)
      for (const s of d.stock)
        if (s.type !== "Service")
          s.qty =
            s.available +
            d.orders
              .filter((o) => o.status !== "Cancelled")
              .flatMap((o) => o.lines)
              .reduce((n, l) => n + (l.item === s.id ? stockUse(l) : 0), 0);
    const order = createTicket(
      d,
      body.ticket,
      staff ? next.staffId : null,
      body.workDay || day(),
      body.rev + 1,
    );
    if (staff) {
      if (next.nextApproval != null) order.id = next.nextApproval++;
      for (const s of d.stock)
        if (s.type !== "Service") {
          s.available = available(d, s);
          delete s.qty;
        }
      for (const line of order.lines) delete line.cost;
    }
  } else throw Error("This action needs a connection.");
  assertInput(
    JSON.stringify(next.data).length <= 15000000,
    "Workspace limit reached. Export a backup.",
  );
  next.rev++;
  return next;
}

const validReceipt = (p) =>
  p.confirmed === true &&
  Number.isFinite(p.amount) &&
  p.amount > 0 &&
  methods.includes(p.method) &&
  /^\d{4}-\d{2}-\d{2}$/.test(p.date) &&
  p.date <= day();
// Only job details and internal job cost are editable after posting.
function sameInvoiceLines(next, previous) {
  if (!Array.isArray(next) || next.length !== previous.length) return false;
  return next.every((line, i) => {
    const old = previous[i];
    if (old.type !== "Service")
      return JSON.stringify(line) === JSON.stringify(old);
    const { jobCost, details, ...sale } = line;
    const {
      jobCost: originalCost,
      details: originalDetails,
      ...original
    } = old;
    return (
      (jobCost === undefined ||
        (Number.isFinite(jobCost) && jobCost >= 0 && jobCost <= 999999999)) &&
      (details === undefined ||
        (typeof details === "string" && details.length <= 150)) &&
      JSON.stringify(sale) === JSON.stringify(original)
    );
  });
}

export function validateEdit(old, d) {
  if (
    JSON.stringify(d?.approvals || []) !== JSON.stringify(old.approvals || [])
  )
    throw Error("Review staff requests through Approvals.");
  if (
    JSON.stringify(d?.payroll) !== JSON.stringify(old.payroll) ||
    JSON.stringify(d?.advances) !== JSON.stringify(old.advances)
  )
    throw Error("Record salary and advances through Payroll.");
  validateCatalog(old, d);
  const originals = new Map(old.orders.map((o) => [o.id, o]));
  if (
    !Array.isArray(d?.orders) ||
    d.orders.length !== old.orders.length ||
    new Set(d.orders.map((o) => o.id)).size !== old.orders.length ||
    JSON.stringify(d.quotes) !== JSON.stringify(old.quotes)
  )
    throw Error("Create orders and quotations through checkout.");
  for (const o of d.orders) {
    const prev = originals.get(o.id);
    if (
      !prev ||
      !sameInvoiceLines(o.lines, prev.lines) ||
      o.discount !== prev.discount ||
      o.date !== prev.date ||
      o.createdBy !== prev.createdBy ||
      o.approvalId !== prev.approvalId ||
      o.kind !== prev.kind ||
      (o.status === "Cancelled" && paid(o) > 0) ||
      o.customerName !== prev.customerName ||
      o.customerPhone !== prev.customerPhone ||
      o.customer !== prev.customer ||
      o.payments.length < prev.payments.length ||
      o.payments.some((p, i) =>
        i < prev.payments.length
          ? JSON.stringify(p) !== JSON.stringify(prev.payments[i])
          : !validReceipt(p) ||
            due(o) < 0 ||
            o.status === "Cancelled" ||
            p.date < o.date,
      )
    )
      throw Error(
        "Existing invoice details are locked. Confirm new receipts first.",
      );
  }
  for (const c of d.customers) {
    const prev = old.customers.find((x) => x.id === c.id);
    const before = prev?.recoveries || [],
      after = c.recoveries || [];
    if (
      after.length < before.length ||
      after.some((p, i) =>
        i < before.length
          ? JSON.stringify(p) !== JSON.stringify(before[i])
          : !validReceipt(p),
      ) ||
      sum(after.filter(confirmed), (p) => p.amount) > (c.opening || 0)
    )
      throw Error("Confirm the receipt first.");
  }
}
