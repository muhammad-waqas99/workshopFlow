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
  round(sum(o.lines, (l) => l.qty * l.rate) - o.discount);
export const net = (p) => round(p.salary + p.bonus - p.deduction - p.advance);
export const paid = (o) => sum(o.payments, (p) => p.amount);
export const due = (o) => round(total(o) - paid(o));
export const active = (d) => d.orders.filter((o) => o.status !== "Cancelled");
export function available(d, s) {
  return round(
    s.qty -
      sum(active(d), (o) =>
        sum(
          o.lines.filter((l) => l.item === s.id && !l.external),
          (l) => l.qty,
        ),
      ),
  );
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
