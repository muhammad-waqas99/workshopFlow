export function day(offset = 0, from = new Date()) {
  const d = new Date(from);
  d.setDate(d.getDate() + offset);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export const statuses = [
  "Queued",
  "In progress",
  "Quality check",
  "Ready",
  "Delivered",
  "Cancelled",
];
export const round = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export const sum = (rows, fn) => round(rows.reduce((v, r) => v + fn(r), 0));
export const total = (o) =>
  round(
    sum(o.lines, (l) =>
      l.durationMinutes != null ? round(l.qty * l.rate) : l.qty * l.rate,
    ) - o.discount,
  );
export const payrollCost = (p) => round(p.salary + p.bonus - p.deduction);
export const net = (p) => round(p.salary + p.bonus - p.deduction - p.advance);
export const paid = (o) => sum(o.payments.filter(confirmed), (p) => p.amount);
export const due = (o) => round(total(o) - paid(o));
export const active = (d) => d.orders.filter((o) => o.status !== "Cancelled");
export function available(d, s) {
  const used = active(d)
    .flatMap((o) => o.lines)
    .reduce((v, l) => v + (l.item === s.id ? stockUse(l) : 0), 0);
  return Math.round((s.qty - used) * 10000) / 10000;
}
export const empty = (name) => ({
  name,
  orders: [],
  customers: [],
  stock: [],
  staff: [],
  expenses: [],
  payroll: [],
  quotes: [],
  purchases: [],
  advances: [],
  suppliers: [],
});
export function demo() {
  const d = empty("Artisan Works");
  d.customers = [
    "Ahmed Khan",
    "Studio Forma",
    "Bilal Ahmed",
    "Oak & Co.",
    "Sara Malik",
    "Hassan Ali",
    "Craft House",
    "Zain Designs",
    "Urban Interiors",
    "Al Noor Decor",
    "Ayesha Shah",
    "Fahad Raza",
  ].map((name, i) => ({ name, id: i + 1, phone: "", opening: 0 }));
  d.stock = [
    "CNC Routing",
    "Laser Cutting",
    "Wood Cutting",
    "Engraving",
    "Metal Cutting",
    "MDF 18 mm",
    "Clear acrylic",
    "Brass hinges",
  ].map((name, i) => ({
    id: i + 1,
    name,
    type: i < 5 ? "Service" : i === 7 ? "Product" : "Material",
    unit: [
      "sq ft",
      "minute",
      "piece",
      "piece",
      "job",
      "sheet",
      "sheet",
      "piece",
    ][i],
    qty: i < 5 ? 0 : i === 6 ? 4 : 75,
    min: 8,
    cost: 100 + i * 20,
    rate: 300 + i * 50,
  }));
  d.stock[7].category = "Hardware";
  for (const s of d.stock.slice(5, 7)) {
    s.width = 4;
    s.length = 8;
  }
  for (const finish of ["Golden", "Silver Polish", "Silver Matte"])
    for (const gauge of [
      "28G",
      "26G",
      "24G",
      "22G",
      "20G",
      "18G",
      "16G",
      "14G",
    ]) {
      d.stock.push({
        id: d.stock.length + 1,
        name: "SS 201 " + finish + " " + gauge,
        type: "Material",
        category: "SS 201",
        thickness: gauge,
        unit: "sheet",
        width: 4,
        length: 8,
        qty: 5,
        min: 3,
        cost: 6500,
        rate: 8200,
        areaRate: 260,
      });
    }
  d.stock.push({
    id: d.stock.length + 1,
    name: "Glass Spacer",
    type: "Product",
    category: "Hardware",
    unit: "piece",
    qty: 100,
    min: 3,
    cost: 45,
    rate: 80,
  });
  d.staff = ["Usman Ali", "Ali Raza", "Hamza Noor", "Danish Shah"].map(
    (name, i) => ({
      id: i + 1,
      name,
      role: ["CNC operator", "Designer", "Carpenter", "Laser operator"][i],
      salary: 35000 + i * 5000,
    }),
  );
  let n = 0;
  for (let i = 89; i >= 0; i--) {
    const date = day(-i);
    for (let j = 0; j < [4, 2, 5, 3, 4, 6, 2, 5, 4, 3][i % 10]; j++) {
      const status = i > 9 ? "Delivered" : statuses[(i + j * 3) % 5],
        s = d.stock[n % 5],
        qty = 5 + ((i * 13 + j * 17) % 26),
        amount = qty * s.rate;
      d.orders.unshift({
        id: 1001 + n++,
        date,
        due: day(3 - i),
        customer: ((n * 7) % 12) + 1,
        staff: (n % 4) + 1,
        lines: [{ ...s, item: s.id, qty }],
        discount: 0,
        payments: [
          {
            date,
            amount: status === "Delivered" ? amount : Math.floor(amount / 2),
            method: "Cash",
          },
        ],
        status,
        notes: "",
      });
    }
    d.expenses.unshift({
      id: i + 1,
      date,
      name: ["Sheet supplies", "Workshop utilities", "Transport", "Tooling"][
        i % 4
      ],
      amount: 2000 + ((i * 19) % 25) * 250,
    });
  }
  return d;
}
export const serviceTypes = [
  "Fiber Laser Cutting",
  "CO2 Laser Cutting",
  "CNC Wood Router",
  "Fiber Marking",
  "CNC Bending",
  "Modification",
];
export const units = [
  "piece",
  "sheet",
  "sq ft",
  "running foot",
  "kg",
  "minute",
  "hour",
  "job",
];
export const methods = ["Cash", "Bank transfer", "Card", "Other"];
export const stockUse = (l) => (l.external ? 0 : (l.stockQty ?? l.qty));
export const confirmed = (p) => p.confirmed !== false;
export const nextId = (rows) =>
  rows.reduce((id, r) => Math.max(id, r.id + 1), 1);
export function assertInput(ok, msg) {
  if (!ok) throw Error(msg);
}
const valid = (n) => Number.isFinite(n) && n >= 0 && n <= 999999999;
export const validMoney = (value) => valid(value) && round(value) === value;
export function validDay(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const date = new Date(value + "T12:00");
  return Number.isFinite(date.getTime()) && day(0, date) === value;
}
const text = (s = "") => String(s).trim().slice(0, 150);
export function catalogItems(d) {
  const extra = serviceTypes
    .map((name, i) => ({
      id: -i - 1,
      name,
      category: name,
      unit: "job",
      type: "Service",
      cost: 0,
      rate: 0,
    }))
    .filter(
      (x) =>
        !d.stock.some(
          (s) =>
            s.type === "Service" &&
            (s.category === x.name || s.name === x.name),
        ),
    );
  return [...extra, ...d.stock].filter((s) => !s.archived);
}
export const durationText = (mins) =>
  [
    Math.floor(mins / 60) ? Math.floor(mins / 60) + " h" : "",
    mins % 60 ? (mins % 60) + " min" : "",
  ]
    .filter(Boolean)
    .join(" ") || "0 min";
export function priceLine(s, l, limited = false) {
  assertInput(s, "Choose an item from the catalog.");
  assertInput(!l.cut || s.unit === "sheet", "Choose a sheet for cut billing.");
  if (!limited && s.type === "Service" && l.jobCost != null)
    assertInput(
      validMoney(l.jobCost),
      "Job cost must be zero or higher, with up to two decimal places.",
    );
  const cut = s.unit === "sheet" && l.cut === true;
  const area = cut || (s.unit === "sq ft" && !!l.dimensions);
  const linear = s.unit === "running foot" && l.length != null;
  const timed =
    s.type === "Service" && s.unit === "hour" && l.durationMinutes != null;
  if (timed)
    assertInput(
      Number.isInteger(l.durationMinutes) &&
        l.durationMinutes > 0 &&
        l.durationMinutes <= 999999,
      "Enter whole minutes greater than zero.",
    );
  const count = timed
    ? l.durationMinutes / 60
    : area || linear
      ? l.count
      : l.qty;
  assertInput(
    valid(count) && count > 0,
    "Enter a positive quantity for " + s.name + ".",
  );
  if (area || linear || ["piece", "sheet", "job"].includes(s.unit))
    assertInput(
      Number.isInteger(count),
      "Enter a whole number of pieces, sheets or jobs.",
    );
  let qty = count;
  if (area) {
    assertInput(
      valid(l.width) && valid(l.length) && l.width * l.length > 0,
      "Enter the width and length in feet.",
    );
    qty = round(count * l.width * l.length);
  }
  if (linear) {
    assertInput(valid(l.length) && l.length > 0, "Enter length in feet.");
    qty = round(l.length * count);
  }
  const external = s.type === "Material" && l.external === true;
  let stockQty = qty;
  if (cut && !external) {
    assertInput(
      s.width > 0 && s.length > 0,
      "Set full sheet dimensions in Catalog first.",
    );
    assertInput(
      (l.width <= s.width && l.length <= s.length) ||
        (l.width <= s.length && l.length <= s.width),
      "This piece does not fit the sheet.",
    );
    stockQty = Math.ceil((qty / (s.width * s.length)) * 10000) / 10000;
  }
  const rate = external
    ? 0
    : limited && s.id > 0
      ? cut
        ? s.areaRate
        : s.rate
      : l.rate;
  assertInput(
    validMoney(rate) &&
      valid(qty) &&
      qty > 0 &&
      valid(round(qty * rate)) &&
      (external || s.type === "Service" || stockQty >= 0.0001),
    "Check the quantity and rate for " + s.name + ".",
  );
  assertInput(
    external || rate > 0,
    "Enter the selling rate for " + s.name + ".",
  );
  return {
    name: s.name,
    item: s.id,
    type: s.type,
    unit: area ? "sq ft" : s.unit,
    ...(timed ? { durationMinutes: l.durationMinutes } : {}),
    ...(s.type === "Service" && s.machine ? { machine: s.machine } : {}),
    qty,
    rate,
    cost: external ? 0 : s.cost,
    ...(s.type === "Service" && !limited && valid(l.jobCost)
      ? { jobCost: l.jobCost }
      : {}),
    stockQty: external ? 0 : stockQty,
    external,
    cut,
    dimensions: area,
    ...(linear ? { count, length: l.length, linear: true } : {}),
    ...(s.unit === "sheet" && s.width && s.length
      ? { sheetWidth: s.width, sheetLength: s.length }
      : {}),
    ...(area ? { count, width: l.width, length: l.length } : {}),
    details: text(l.details),
    notes: text(l.notes),
    category: s.category || "",
    subcategory: s.subcategory || "",
    thickness: s.thickness || "",
    productType: s.productType || "",
    finish: s.finish || "",
    colour: s.colour || "",
    grade: s.grade || "",
  };
}
export function createTicket(
  d,
  v,
  staffId = null,
  workDay = day(),
  postedRevision,
) {
  // The server supplies staffId. Only the owner can decide a pending request.
  let request;
  if (v.kind === "ApproveStaff" || v.kind === "RejectStaff") {
    request = (d.approvals || []).find((r) => r.id === v.id);
    assertInput(
      !staffId && request?.status === "Pending",
      "Choose a pending staff request as admin.",
    );
    assertInput(workDay >= request.date, "Approval cannot predate submission.");
    if (v.kind === "RejectStaff") {
      Object.assign(request, {
        status: "Rejected",
        decidedOn: workDay,
        reason: text(v.reason),
      });
      return request;
    }
    const catalog = catalogItems(d);
    for (const line of request.lines) {
      const item = catalog.find((s) => s.id === line.item);
      assertInput(
        item,
        "Restore " + line.name + " before approval, or reject and resubmit.",
      );
      if (line.cut)
        assertInput(
          item.width === line.sheetWidth && item.length === line.sheetLength,
          "Sheet size has changed. Review and resubmit this request.",
        );
    }
    // Only the pickup date and confirmed collection are entered at approval.
    v = {
      kind: request.kind,
      customer: request.customer,
      newCustomer: request.newCustomer,
      walkInName: request.walkInName,
      notes: request.notes,
      serviceJob: request.serviceJob,
      due: v.due || request.due,
      amount: v.amount,
      method: v.method,
      confirmed: v.confirmed,
    };
  }
  if (v.kind === "Reject") {
    const q = d.quotes.find((q) => q.id === v.id);
    assertInput(
      !staffId && q?.status === "Pending",
      "Select a pending quotation.",
    );
    Object.assign(q, {
      status: "Rejected",
      rejectedOn: workDay,
      reason: text(v.reason),
    });
    return q;
  }
  const quote = v.kind === "Quotation",
    sale = v.kind === "Sale";
  assertInput(
    ["Order", "Sale", "Quotation"].includes(v.kind) &&
      (!staffId || v.kind !== "Quotation"),
    "Choose an allowed order type.",
  );
  const q = v.quoteId && d.quotes.find((x) => x.id === v.quoteId);
  if (v.quoteId)
    assertInput(
      !staffId &&
        q?.status === "Pending" &&
        q.due >= workDay &&
        v.kind === "Order",
      "Only pending, valid quotes can be approved.",
    );
  if (q)
    assertInput(
      q.lines.every((l) => !d.stock.some((s) => s.id === l.item && s.archived)),
      "An item was archived. Restore it before approving this quotation.",
    );
  const previous =
    v.revisionOf && quote ? d.quotes.find((o) => o.id === v.revisionOf) : null;
  if (quote && v.revisionOf)
    assertInput(
      previous?.status === "Pending" &&
        (!previous.customer || v.customer === previous.customer),
      "Revise a pending quote for the same customer.",
    );
  const source = request || q || v;
  assertInput(
    Array.isArray(source.lines) && source.lines.length,
    "Select a service or product first.",
  );
  const lines = source.lines.map((l) =>
    q || request
      ? structuredClone(l)
      : priceLine(
          catalogItems(d).find((s) => s.id === l.item),
          l,
          !!staffId,
        ),
  );
  if (v.serviceJob)
    assertInput(
      v.kind === "Order" && lines.some((line) => line.type === "Service"),
      "Choose at least one service for this job.",
    );
  let customer = v.customer || 0,
    pendingCustomer;
  if (v.newCustomer) {
    const name = text(v.newCustomer.name),
      phone = text(v.newCustomer.phone);
    assertInput(name && phone, "Enter a name and phone for the new customer.");
    customer = nextId(d.customers);
    pendingCustomer = {
      id: customer,
      name,
      phone,
      opening: 0,
      createdOn: workDay,
    };
  }
  const c = pendingCustomer || d.customers.find((x) => x.id === customer);
  assertInput(!customer || c, "Choose a saved customer.");
  assertInput(
    !q?.customer || q.customer === customer,
    "Use the customer on the quotation.",
  );
  if (request?.customer)
    assertInput(
      c.name === request.customerName &&
        (c.phone || "") === request.customerPhone,
      "Customer details have changed. Review and resubmit this request.",
    );
  const date = workDay;
  assertInput(validDay(date), "Choose a valid transaction date.");
  const o = {
    id: quote ? nextId(d.quotes) : Math.max(1001, nextId(d.orders)),
    customer,
    walkInName: customer ? "" : text(v.walkInName),
    ...(c ? { customerName: c.name, customerPhone: c.phone || "" } : {}),
    date,
    due: sale ? date : v.due,
    kind: v.kind,
    ...(v.serviceJob ? { serviceJob: true } : {}),
    discount: staffId ? 0 : source.discount,
    lines,
    notes: text(v.notes),
    payments: [],
    status: quote ? "Pending" : sale ? "Delivered" : "Queued",
  };
  assertInput(
    validDay(o.due) && o.due >= date,
    "Choose today or a later date.",
  );
  assertInput(
    validMoney(o.discount) && total(o) >= 0,
    "Discount must be within the subtotal.",
  );
  if (quote) {
    if (previous) {
      assertInput(
        previous.customer === 0 || previous.customer === customer,
        "Use the original customer.",
      );
      previous.status = "Revised";
      previous.revisedOn = date;
      previous.replacedBy = o.id;
      o.revisionOf = previous.id;
    }
    if (pendingCustomer) d.customers.push(pendingCustomer);
    d.quotes.unshift(o);
    return o;
  }
  const amount = staffId ? 0 : (v.amount ?? 0);
  assertInput(
    validMoney(amount),
    "Enter a non-negative payment with up to two decimal places.",
  );
  assertInput(amount <= total(o), "Received amount exceeds the bill.");
  if (amount) {
    assertInput(
      v.confirmed === true && methods.includes(v.method),
      "Confirm that the payment was received.",
    );
    o.payments.push({
      date,
      amount,
      method: v.method,
      confirmed: true,
      advance: !sale,
      receipt: "R" + o.id + "-1",
    });
  }
  assertInput(
    (sale && (staffId || due(o) === 0)) || c?.phone,
    "Select a customer with a phone number for credit or later pickup.",
  );
  const proposed = { ...d, orders: [o, ...d.orders] };
  for (const s of d.stock.filter(
    (s) =>
      s.type !== "Service" && lines.some((l) => l.item === s.id && !l.external),
  ))
    assertInput(
      available(proposed, s) >= 0,
      "Not enough " + s.name + ". Reduce quantity or receive stock.",
    );
  if (staffId) {
    // No invoice, contact, payment or stock movement until the admin decides.
    const queue = (d.approvals ??= []);
    o.id = nextId(queue);
    o.status = "Pending";
    o.createdBy = staffId;
    if (pendingCustomer) {
      o.customer = 0;
      o.newCustomer = { name: c.name, phone: c.phone };
    }
    queue.unshift(o);
    return o;
  }
  if (request) {
    Object.assign(request, {
      status: "Approved",
      decidedOn: date,
      orderId: o.id,
    });
    o.approvalId = request.id;
    o.createdBy = request.createdBy;
  }
  if (pendingCustomer) d.customers.push(pendingCustomer);
  if (q) {
    q.status = "Converted";
    q.approvedOn = date;
    q.orderId = o.id;
    o.quoteId = q.id;
  }
  if (postedRevision) o.postedRevision = postedRevision;
  d.orders.unshift(o);
  return o;
}
export const directCost = (l) => l.jobCost ?? stockUse(l) * (l.cost || 0);
export function openBalances(d, end) {
  const paidThrough = (payments) =>
    sum(
      (payments || []).filter((p) => confirmed(p) && p.date <= end),
      (p) => p.amount,
    );
  return [
    ...active(d)
      .filter((o) => o.date <= end)
      .map((o) => ({
        customer: o.customer,
        walkInName: o.walkInName,
        id: o.id,
        amount: round(total(o) - paidThrough(o.payments)),
      })),
    ...d.customers
      .filter((c) => !c.openingDate || c.openingDate <= end)
      .map((c) => ({
        customer: c.id,
        amount: round((c.opening || 0) - paidThrough(c.recoveries)),
      })),
  ].filter((row) => row.amount);
}
export function summarize(d, start, end) {
  const inside = (date) => date >= start && date <= end;
  const orders = active(d).filter((o) => inside(o.date));
  const receipts = [
    ...active(d).flatMap((o) =>
      o.payments.map((p) => ({
        ...p,
        order: o.id,
        customer: o.customer,
        walkInName: o.walkInName,
      })),
    ),
    ...d.customers.flatMap((c) =>
      (c.recoveries || []).map((p) => ({ ...p, customer: c.id })),
    ),
  ].filter((p) => confirmed(p) && inside(p.date));
  const sales = sum(orders, total),
    collections = sum(receipts, (p) => p.amount),
    expenses = sum(
      d.expenses.filter((e) => !e.voidReason && inside(e.date)),
      (e) => e.amount,
    ),
    payrollExpense = sum(
      d.payroll.filter((p) => inside(p.recorded || p.paid)),
      payrollCost,
    ),
    salaries = sum(
      d.payroll.flatMap(salaryPayments).filter((p) => inside(p.date)),
      (p) => p.amount,
    );
  const lines = orders.flatMap((o) => o.lines);
  const cost = sum(lines, directCost);
  const balances = openBalances(d, end);
  const outstanding = sum(balances, (row) => row.amount);
  return {
    orders,
    receipts,
    balances,
    sales,
    collections,
    expenses,
    salaries,
    payrollExpense,
    cost,
    missing: lines.filter((l) => !l.external && !(l.jobCost ?? l.cost)).length,
    outstanding: round(outstanding),
    profit: round(sales - cost - expenses - payrollExpense),
  };
}

// Older versions saved a single payment date and no list of transfers.
export function salaryPayments(p) {
  return Array.isArray(p.payments)
    ? p.payments.filter((r) => r.confirmed === true)
    : p.paid && p.confirmed !== false
      ? [
          {
            date: p.paid,
            amount: net(p),
            method: p.method,
            receipt: "S" + p.id + "-1",
            confirmed: true,
          },
        ]
      : [];
}
export const salaryPaid = (p) => sum(salaryPayments(p), (r) => r.amount);
export const salaryDue = (p) => round(net(p) - salaryPaid(p));
export const salaryStatus = (p) =>
  salaryDue(p) === 0
    ? net(p) === 0
      ? "Nothing due"
      : "Paid"
    : salaryPaid(p) > 0
      ? "Part paid"
      : "Unpaid";
export function advancesFor(d, id) {
  const issued = sum(
    d.advances.filter((a) => +a.staff === +id && confirmed(a)),
    (a) => a.amount,
  );
  const recovered = sum(
    d.payroll.filter((p) => +p.staff === +id),
    (p) => p.advance,
  );
  return { issued, recovered, balance: round(issued - recovered) };
}
export function postPayroll(d, v, workDay = day()) {
  assertInput(validDay(workDay), "Choose a valid transaction date.");
  const amountOk = validMoney;
  const employee = d.staff.find((s) => s.id === +v.staff);
  if (v.action === "run") {
    assertInput(employee, "Select an employee.");
    assertInput(
      /^\d{4}-(0[1-9]|1[0-2])$/.test(v.month),
      "Choose a payroll month.",
    );
    assertInput(
      !d.payroll.some((p) => +p.staff === employee.id && p.month === v.month),
      "This employee already has a salary for the month.",
    );
    assertInput(
      [v.advance, v.deduction, v.bonus].every(amountOk),
      "Enter valid deductions, bonus and advance recovery.",
    );
    const run = {
      staff: employee.id,
      employeeName: employee.name,
      id: nextId(d.payroll),
      month: v.month,
      recorded: workDay,
      salary: employee.salary,
      bonus: v.bonus,
      deduction: v.deduction,
      ...(v.deduction && text(v.deductionNote)
        ? { deductionNote: text(v.deductionNote) }
        : {}),
      advance: v.advance,
      payments: [],
    };
    assertInput(
      amountOk(net(run)) && run.advance <= advancesFor(d, employee.id).balance,
      "Check net pay and outstanding advances.",
    );
    d.payroll.unshift(run);
    return run;
  }
  assertInput(
    v.action === "advance" || v.action === "payment",
    "Choose a payroll action.",
  );
  assertInput(v.confirmed === true, "Confirm the money was actually paid.");
  assertInput(amountOk(v.amount) && v.amount > 0, "Enter a positive amount.");
  assertInput(methods.includes(v.method), "Choose a payment method.");
  assertInput(
    validDay(v.date) && v.date <= workDay,
    "Choose a valid payment date up to today.",
  );
  const payment = {
    date: v.date,
    method: v.method,
    amount: v.amount,
    confirmed: true,
  };
  if (v.action === "advance") {
    assertInput(employee, "Select an employee.");
    const id =
      d.advances.reduce((n, a) => Math.max(n, Number(a.id) || 0), 0) + 1;
    const issued = {
      ...payment,
      id,
      staff: employee.id,
      employeeName: employee.name,
      receipt: "A" + id,
      note: text(v.note),
    };
    d.advances.unshift(issued);
    return issued;
  }
  const run = d.payroll.find((r) => r.id === +v.id);
  assertInput(
    run && salaryDue(run) > 0,
    "This salary has no remaining balance.",
  );
  assertInput(v.amount <= salaryDue(run), "Payment exceeds salary remaining.");
  const payments = (run.payments ??= []);
  payments.push({
    ...payment,
    receipt: "S" + run.id + "-" + (payments.length + 1),
  });
  if (salaryDue(run) === 0) {
    run.paid = payments
      .map((p) => p.date)
      .sort()
      .at(-1);
    run.method = v.method;
  }
  return run;
}
export const sheetCategories = [
  "SS 201",
  "SS 304",
  "MS Sheets (HR)",
  "MS Sheets (CR)",
];
export const labelKinds = {
  category: "Category",
  productType: "Product type",
  subcategory: "Subcategory",
  operation: "Service type",
};
const labelKey = (s) => String(s).trim().replace(/\s+/g, " ").toLowerCase();
export function labelsFor(d, kind, parent = "") {
  if (kind === "subcategory")
    return [
      ...new Set(
        [
          ...(d.catalogLabels || [])
            .filter((x) => x.kind === kind && x.parent === parent)
            .map((x) => x.name),
          ...d.stock
            .filter((s) => s.category === parent)
            .map((s) => s.subcategory),
        ].filter(Boolean),
      ),
    ];
  const defaults =
    kind === "category"
      ? [...sheetCategories, "Hardware"]
      : kind === "operation"
        ? serviceTypes
        : [];
  const used = d.stock
    .filter((s) =>
      kind === "operation" ? s.type === "Service" : s.type !== "Service",
    )
    .map((s) => (kind === "productType" ? s.productType : s.category));
  const names = [
    ...defaults,
    ...(d.catalogLabels || [])
      .filter((x) => x.kind === kind)
      .map((x) => x.name),
    ...used,
  ].filter(Boolean);
  return [...new Set(names)];
}
export function addLabel(d, kind, raw, parent = "") {
  if (kind === "subcategory")
    assertInput(
      [...labelsFor(d, "category"), ...labelsFor(d, "operation")].includes(
        parent,
      ),
      "Choose a parent category first.",
    );
  assertInput(Object.hasOwn(labelKinds, kind), "Select the kind of label.");
  const name = String(raw || "")
    .trim()
    .replace(/\s+/g, " ");
  assertInput(
    name.length > 0 &&
      name.length <= 70 &&
      !["__create", "all categories"].includes(labelKey(name)),
    "Enter a distinct label up to 70 characters.",
  );
  assertInput(
    !labelsFor(d, kind, parent).some((s) => labelKey(s) === labelKey(name)),
    "That " + labelKinds[kind].toLowerCase() + " already exists.",
  );
  (d.catalogLabels ??= []).push({
    kind,
    name,
    ...(kind === "subcategory" ? { parent } : {}),
  });
  return name;
}
export function setItemDeleted(d, id, deleted, date = day()) {
  const item = d.stock.find((s) => s.id === id);
  assertInput(
    item && !!item.deletedOn !== deleted && /^\d{4}-\d{2}-\d{2}$/.test(date),
    "Choose a valid catalog item.",
  );
  if (deleted) {
    item.wasArchived = !!item.archived;
    item.archived = true;
    item.deletedOn = date;
  } else {
    item.archived = item.wasArchived;
    delete item.wasArchived;
    delete item.deletedOn;
  }
  item.updatedOn = date;
}

export function validateCatalog(old, d) {
  const previous = old.catalogLabels || [],
    labels = d.catalogLabels || [];
  assertInput(
    Array.isArray(labels) &&
      JSON.stringify(labels.slice(0, previous.length)) ===
        JSON.stringify(previous),
    "Keep existing catalog labels.",
  );
  const reference = { stock: old.stock, catalogLabels: [...previous] };
  for (const row of labels.slice(previous.length))
    addLabel(reference, row.kind, row.name, row.parent);
  assertInput(
    Array.isArray(d.stock) &&
      new Set(d.stock.map((s) => s.id)).size === d.stock.length,
    "Check catalog item identifiers.",
  );
  const prior = new Map(old.stock.map((s) => [s.id, s]));
  for (const s of d.stock) {
    const prev = prior.get(s.id);
    prior.delete(s.id);
    if (JSON.stringify(prev) === JSON.stringify(s)) continue;
    if (s.deletedOn || prev?.deletedOn) {
      assertInput(
        prev && !!s.deletedOn !== !!prev.deletedOn,
        "Restore the item before editing it.",
      );
      const expected = { stock: [structuredClone(prev)] };
      setItemDeleted(expected, s.id, !!s.deletedOn, s.updatedOn);
      assertInput(
        JSON.stringify(expected.stock[0]) === JSON.stringify(s),
        "Delete or restore one item without changing its history.",
      );
      continue;
    }
    assertInput(
      !Object.hasOwn(s, "wasArchived") && !Object.hasOwn(s, "deletedOn"),
      "Invalid deleted item.",
    );

    assertInput(
      Number.isSafeInteger(s.id) &&
        s.id > 0 &&
        s.name?.trim() &&
        ["Product", "Service", "Material"].includes(s.type),
      "Choose an item name and type.",
    );
    if (!prev || s.sku !== prev.sku)
      assertInput(
        s.sku?.trim() &&
          !d.stock.some(
            (x) => x.id !== s.id && labelKey(x.sku) === labelKey(s.sku),
          ),
        "Use a unique SKU.",
      );
    assertInput(
      units.includes(s.unit) || prev?.unit === s.unit,
      "Choose a catalog billing unit.",
    );
    const corrections = s.adjustments || [],
      past = prev?.adjustments || [];
    assertInput(
      Array.isArray(corrections) &&
        JSON.stringify(corrections.slice(0, past.length)) ===
          JSON.stringify(past),
      "Keep previous stock adjustments.",
    );
    if (corrections.length > past.length) {
      const move = corrections.at(-1);
      assertInput(
        prev &&
          s.type !== "Service" &&
          corrections.length === past.length + 1 &&
          move.reason?.trim() &&
          move.before === available(old, prev) &&
          move.count === available(d, s) &&
          Math.round((s.qty - prev.qty) * 10000) ===
            Math.round(move.quantity * 10000) &&
          move.count >= 0 &&
          (s.unit !== "piece" || Number.isInteger(move.count)),
        "Check adjustment quantity and reason.",
      );
    }
    if (prev && (s.type !== prev.type || s.unit !== prev.unit)) {
      const used =
        [
          ...old.orders,
          ...old.quotes,
          ...(old.approvals || []).filter((r) => r.status === "Pending"),
        ].some((o) => o.lines.some((l) => l.item === s.id)) ||
        old.purchases.some((p) => +p.item === s.id);
      assertInput(
        !used,
        "This item is in use. Add another variant for a different type or unit.",
      );
    }
    if (
      prev &&
      s.archived !== prev.archived &&
      JSON.stringify({
        ...prev,
        archived: s.archived,
        updatedOn: s.updatedOn,
      }) === JSON.stringify(s)
    )
      continue;
    assertInput(
      [s.cost, s.rate, s.qty, s.min].every(valid),
      "Use valid non-negative stock, cost and rates.",
    );
    if (!prev || s.rate !== prev.rate || s.cost !== prev.cost)
      assertInput(
        validMoney(s.rate) && validMoney(s.cost),
        "Enter cost and selling rate with up to two decimal places.",
      );
    if (s.type === "Service") {
      assertInput(!s.qty && !s.min, "Service jobs do not hold stock.");
      if (s.defaultMinutes != null)
        assertInput(
          s.unit === "hour" &&
            Number.isInteger(s.defaultMinutes) &&
            s.defaultMinutes > 0 &&
            s.defaultMinutes <= 999999,
          "Enter a valid default duration in minutes.",
        );
      if (s.defaultQty != null)
        assertInput(
          valid(s.defaultQty) &&
            s.defaultQty > 0 &&
            (!["piece", "job"].includes(s.unit) ||
              Number.isInteger(s.defaultQty)),
          "Enter a positive default quantity. Use whole numbers for pieces or jobs.",
        );
      if (!prev || s.rate !== prev.rate)
        assertInput(s.rate > 0, "Enter a positive standard service rate.");
    } else {
      assertInput(
        s.category !== "Hardware" || s.unit === "piece",
        "Hardware is sold in pieces.",
      );
      if (s.unit === "piece" && (!prev || prev.qty !== s.qty))
        assertInput(Number.isInteger(s.qty), "Enter a whole number of pieces.");
      assertInput(
        !sheetCategories.includes(s.category) || s.unit === "sheet",
        "Use sheets for this category.",
      );
      if (s.unit === "sheet") {
        if (
          !prev ||
          s.width !== prev.width ||
          s.length !== prev.length ||
          s.areaRate !== prev.areaRate
        )
          assertInput(
            valid(s.width) &&
              valid(s.length) &&
              s.width > 0 &&
              s.length > 0 &&
              validMoney(s.areaRate ?? 0),
            "Check sheet dimensions and cut rate.",
          );
      }
      assertInput(
        available(d, s) >= 0,
        "Received quantity cannot be less than existing use.",
      );
    }
    if (s.subcategory)
      assertInput(
        s.category &&
          labelsFor(reference, "subcategory", s.category).includes(
            s.subcategory,
          ),
        "Choose a subcategory under the selected category.",
      );
    if (s.productType && s.productType !== prev?.productType)
      assertInput(
        labelsFor(reference, "productType").includes(s.productType),
        "Choose an existing product type or add it first.",
      );
    if (s.category && (s.category !== prev?.category || s.type !== prev?.type))
      assertInput(
        labelsFor(
          reference,
          s.type === "Service" ? "operation" : "category",
        ).includes(s.category),
        "Choose a category or service type from the catalog.",
      );
  }
  assertInput(
    prior.size === 0,
    "Archive catalog items instead of removing them.",
  );
}
