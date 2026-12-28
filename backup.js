import {
  validDay,
  day,
  summarize,
  salaryPayments,
  available,
} from "./model.js";

export function periodExport(data, start, end) {
  const inside = (date) => date >= start && date <= end;
  if (!validDay(start) || !validDay(end) || start > end)
    throw Error("Choose a valid date range.");
  const changed = (row) => inside(row.createdOn) || inside(row.updatedOn);
  const { receipts, balances, ...summary } = summarize(data, start, end);
  const { orders: periodSales, ...metrics } = summary;
  const payroll = data.payroll.filter(
    (p) =>
      inside(p.recorded || p.paid) ||
      salaryPayments(p).some((r) => inside(r.date)),
  );
  const quotes = data.quotes.filter((q) =>
    [q.date, q.revisedOn, q.rejectedOn, q.approvedOn].some(inside),
  );
  const approvals = (data.approvals || []).filter(
    (r) => inside(r.date) || inside(r.decidedOn),
  );
  const purchases = data.purchases.filter((p) => inside(p.date));
  const advances = data.advances.filter((r) => inside(r.date));
  const expenses = data.expenses.filter(
    (e) =>
      inside(e.date) ||
      inside(e.voidDate) ||
      changed(e) ||
      e.history?.some((h) => inside(h.date)),
  );
  const invoices = data.orders.filter(
    (o) =>
      inside(o.date) ||
      o.payments.some((p) => inside(p.date)) ||
      inside(o.updatedOn),
  );
  const contacts = new Set(
    [...invoices, ...approvals, ...quotes, ...receipts, ...balances].map(
      (r) => r.customer,
    ),
  );
  const employees = new Set(
    [...invoices, ...approvals, ...payroll, ...advances].flatMap((p) => [
      +p.staff,
      p.createdBy,
    ]),
  );
  const items = new Set(
    [...invoices, ...approvals, ...quotes]
      .flatMap((r) => r.lines.map((l) => l.item))
      .concat(purchases.map((p) => +p.item)),
  );
  return {
    format: "workshopFlow-period",
    version: 1,
    created: new Date().toISOString(),
    workshop: data.name,
    start,
    end,
    basis:
      "Inclusive local dates. Linked documents contain complete current details, including related payments outside the period. Metrics use event dates. Stock and directory fields are current.",
    metrics,
    salesOrderIds: periodSales.map((o) => o.id),
    receipts,
    balances,
    orders: invoices,
    approvals,
    catalogLabels: data.catalogLabels || [],
    quotes,
    expenses,
    purchases,
    advances,
    payroll,
    salaryPayments: payroll.flatMap((p) =>
      salaryPayments(p)
        .filter((r) => inside(r.date))
        .map((r) => ({ ...r, staff: p.staff, payroll: p.id })),
    ),
    customers: data.customers.filter(
      (c) => contacts.has(c.id) || changed(c) || inside(c.openingDate),
    ),
    staff: data.staff.filter((s) => employees.has(s.id) || changed(s)),
    suppliers: data.suppliers.filter(
      (s) => changed(s) || purchases.some((p) => +p.supplier === s.id),
    ),
    stock: data.stock
      .filter(
        (s) =>
          items.has(s.id) ||
          changed(s) ||
          s.adjustments?.some((a) => inside(a.date)),
      )
      .map((s) => ({
        ...s,
        availableNow: s.type === "Service" ? null : available(data, s),
      })),
  };
}
export function downloadJson(value, label) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download =
    "workshopFlow-" + label + "-" + day() + "-" + Date.now() + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
