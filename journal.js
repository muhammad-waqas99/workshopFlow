import {
  due,
  validMoney,
  validDay,
  statuses,
  empty,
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
  validMoney(p.amount) &&
  p.amount > 0 &&
  methods.includes(p.method) &&
  validDay(p.date) &&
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
      (jobCost === undefined || validMoney(jobCost)) &&
      (details === undefined ||
        (typeof details === "string" && details.length <= 150)) &&
      JSON.stringify(sale) === JSON.stringify(original)
    );
  });
}

// Full snapshots and offline deltas must preserve existing records in the same way.
function validateRegisters(old, d) {
  for (const group of [
    "customers",
    "staff",
    "suppliers",
    "expenses",
    "purchases",
  ]) {
    const before = old[group],
      rows = d[group];
    if (JSON.stringify(before) === JSON.stringify(rows)) continue;
    const previous = new Map(before.map((r) => [r.id, r]));
    const seen = new Set();
    const received = new Map();
    for (const row of rows) {
      const prior = previous.get(row?.id);
      assertInput(
        row && !seen.has(row.id) && Number.isSafeInteger(row.id) && row.id > 0,
        "Check record IDs in " + group + ".",
      );
      seen.add(row.id);
      if (JSON.stringify(prior) === JSON.stringify(row)) continue;
      if (group === "purchases") {
        const item = d.stock.find((s) => s.id === +row.item);
        assertInput(!prior, "Previous stock receipts cannot be changed.");
        assertInput(
          item &&
            item.type !== "Service" &&
            !item.archived &&
            validDay(row.date) &&
            row.date <= day() &&
            Number.isFinite(row.qty) &&
            row.qty > 0 &&
            (item.unit !== "piece" || Number.isInteger(row.qty)) &&
            validMoney(row.cost) &&
            (row.supplier == null ||
              +row.supplier === 0 ||
              d.suppliers.some((s) => s.id === +row.supplier)),
          "Check receipt date, item, quantity, supplier and unit cost.",
        );
        received.set(item.id, (received.get(item.id) || 0) + row.qty);
        continue;
      }
      if (group === "expenses") {
        assertInput(
          !prior?.voidReason &&
            validMoney(row.amount) &&
            row.amount > 0 &&
            validDay(row.date) &&
            row.date <= day() &&
            (row.method === undefined || methods.includes(row.method)) &&
            typeof row.name === "string" &&
            row.name.trim(),
          "Check expense category, amount, method and date. Voided expenses stay on file.",
        );
        if (prior) {
          const { history = [], ...original } = prior;
          if (row.voidReason) {
            const { voidReason, voidDate, ...retained } = row;
            assertInput(
              typeof voidReason === "string" &&
                voidReason.trim() &&
                validDay(voidDate) &&
                JSON.stringify(retained) === JSON.stringify(prior),
              "Void the original expense with a reason.",
            );
          } else
            assertInput(
              JSON.stringify(row.history) ===
                JSON.stringify([...history, original]),
              "Keep the original expense in its edit history.",
            );
        }
        continue;
      }
      assertInput(
        typeof row.name === "string" && row.name.trim(),
        "Enter a name in " + group + ".",
      );
      if (group === "staff")
        assertInput(
          validMoney(row.salary) && (!row.joined || validDay(row.joined)),
          "Check employee salary and joining date.",
        );
      if (group === "customers")
        assertInput(
          validMoney(row.opening ?? 0) &&
            (!row.openingDate || validDay(row.openingDate)),
          "Check the customer's opening balance and date.",
        );
    }
    for (const [id, qty] of received) {
      const item = d.stock.find((s) => s.id === id),
        prior = old.stock.find((s) => s.id === id);
      assertInput(
        prior &&
          !prior.archived &&
          Math.round((item.qty - prior.qty) * 1e4) === Math.round(qty * 1e4) &&
          Math.round(qty * 1e4) > 0,
        "Receipt quantity must match the increase in stock.",
      );
    }
    assertInput(
      before.every((row) => seen.has(row.id)),
      "Existing " + group + " cannot be removed.",
    );
  }
}

export function validateEdit(old, d) {
  assertInput(
    d &&
      typeof d.name === "string" &&
      d.name.trim() &&
      Object.keys(empty("")).every(
        (k) => k === "name" || Array.isArray(d[k]),
      ) &&
      (d.approvals === undefined || Array.isArray(d.approvals)),
    "Incomplete workshop data. Reload and review your changes.",
  );
  validateRegisters(old, d);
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
    if (!prev) throw Error("Keep the original order ID.");
    if (JSON.stringify(prev) === JSON.stringify(o)) continue;
    assertInput(
      statuses.includes(o.status) &&
        !(prev.status === "Cancelled" && o.status !== "Cancelled"),
      "Choose a valid production stage. Cancelled orders remain closed.",
    );
    if (Array.isArray(o.payments))
      for (const receipt of o.payments.slice(prev.payments.length)) {
        assertInput(
          validReceipt(receipt),
          "Confirm the receipt and enter a valid payment date and amount.",
        );
        assertInput(
          receipt.date >= o.date,
          "Enter a receipt date on or after the invoice date (" + o.date + ").",
        );
      }
    if (o.due !== prev.due)
      assertInput(
        validDay(o.due) && o.due >= o.date,
        "Choose a due date on or after the order date.",
      );
    if (o.staff !== prev.staff && o.staff)
      assertInput(
        d.staff.some((s) => s.id === o.staff),
        "Choose an existing employee.",
      );
    if (
      !Array.isArray(o.payments) ||
      o.quoteId !== prev.quoteId ||
      o.postedRevision !== prev.postedRevision ||
      o.serviceJob !== prev.serviceJob ||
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
          : due(o) < 0 || o.status === "Cancelled",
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
      !Array.isArray(after) ||
      after.length < before.length ||
      after.some((p, i) =>
        i < before.length
          ? JSON.stringify(p) !== JSON.stringify(before[i])
          : !validReceipt(p) || (c.openingDate && p.date < c.openingDate),
      ) ||
      sum(after.filter(confirmed), (p) => p.amount) > (c.opening || 0)
    )
      throw Error("Confirm the receipt first.");
  }
}
