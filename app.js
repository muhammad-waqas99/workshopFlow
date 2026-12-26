import { day, total, net, available, statuses } from "./model.js";
const $ = (s) => document.querySelector(s),
  root = $("#root"),
  modal = $("dialog");
const icon = (name, size = 18) =>
  `<i data-lucide="${name}" width="${size}" height="${size}"></i>`;
const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;")
    .replaceAll(">", "&gt;");
const logo =
  '<div class="brand">' +
  icon("layers-3", 29) +
  "<span>Workshop<b>Flow</b></span></div>";
const icons = () => lucide.createIcons();
let data,
  rev,
  email,
  page = "Dashboard",
  timer;
function toast(s) {
  $("#toast").textContent = s;
  clearTimeout(timer);
  timer = setTimeout(() => ($("#toast").textContent = ""), 4000);
}
async function api(path, body) {
  const r = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const result = await r.json();
  if (!r.ok) throw Error(result);
  data = result?.data;
  rev = result?.rev;
  email = result?.email;
}
function auth(register = false) {
  root.innerHTML = `<div class="login"><section>${logo}<h1>${register ? "Create your workshop" : "Welcome back"}</h1><p>${register ? "Start with an empty workspace." : "Sign in to manage your workshop."}</p>
 <form>${register ? '<label>Business name<input name="name" required maxlength="70"></label>' : ""}<label>Email<input type="email" name="email" required></label><label>Password<input name="password" type="password" minlength="8" required></label>
 <button class="primary">${register ? "Create workspace" : "Sign in"}</button></form><button id="toggle">${register ? "Back to sign in" : "Create a workshop"}</button><button id="sample">${icon("play", 15)} Explore demo</button></section></div>`;
  icons();
  $("#toggle").onclick = () => auth(!register);
  async function enter(path, body) {
    try {
      await api(path, body);
      page = "Dashboard";
      render();
    } catch (e) {
      toast(e.message);
    }
  }
  $("form").onsubmit = (e) => {
    e.preventDefault();
    enter(
      register ? "register" : "login",
      Object.fromEntries(new FormData(e.target)),
    );
  };
  $("#sample").onclick = () => enter("demo", {});
}
async function logout() {
  await api("logout", {});
  auth();
}
api("session")
  .then(() => (data ? render() : auth()))
  .catch((e) => toast(e.message));
import { sum, round, active, paid, due } from "./model.js";
let period = 30,
  search = "",
  filter = "",
  busy = false;
const money = (n) =>
  "Rs " + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const fmt = (date) =>
  date
    ? new Date(date + "T12:00").toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
const btn = (label, a, i = "", cls = "") =>
  `<button type="button" class="${cls}" data-action="${a}">${i ? icon(i, 16) : ""}${label}</button>`;
const find = (k, id) => data[k].find((x) => x.id === +id);
const name = (k, id) => esc(find(k, id)?.name || "Walk-in");
const customer = (o) => name("customers", o.customer);
const items = (o) => o.lines.map((l) => esc(l.name)).join(", ");
const badge = (s) =>
  `<span class="badge b${statuses.indexOf(s)}">${esc(s)}</span>`;
const head = (title, action = "") =>
  `<div class="row"><h2>${title}</h2>${action}</div>`;
const table = (cols, rows) =>
  `<div class="scroll"><table><thead><tr>${cols.map((c) => "<th>" + c + "</th>").join("")}</tr></thead><tbody>${rows.map((r) => "<tr>" + r.map((v) => "<td>" + v + "</td>").join("") + "</tr>").join("") || `<tr><td class="blank" colspan="${cols.length}">No records to show</td></tr>`}</tbody></table></div>`;
const ordersTable = (rows) =>
  table(
    ["Order", "Customer", "Items", "Due date", "Amount", "Status", ""],
    rows.map((o) => [
      btn("#" + o.id, "order:" + o.id, "", "link"),
      customer(o),
      items(o),
      fmt(o.due),
      money(total(o)),
      badge(o.status),
      btn("", "order:" + o.id, "chevron-right", "plain"),
    ]),
  );
const pages = { Dashboard: ["layout-dashboard", dashboard] };
const actions = {
  logout,
  menu: () => document.body.classList.toggle("open"),
  page: (p) => {
    page = p;
    search = filter = "";
    document.body.classList.remove("open");
    render();
    window.scrollTo(0, 0);
  },
  close: () => modal.close(),
};
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-action]");
  if (!el || busy) return;
  const [key, ...args] = el.dataset.action.split(":");
  actions[key]?.(...args);
});
function render() {
  const entries = Object.entries(pages);
  root.innerHTML = `<aside>${logo}<div class="workspace">${icon("store", 19)}<div><strong>${esc(data.name)}</strong><small>Main branch</small></div></div>
 <nav>${entries.map(([k, [i]], j) => (["WORKSPACE", "", "", "", "MANAGEMENT", "", "", "", "BUSINESS"][j] ? `<small>${j === 0 ? "Workspace" : j === 4 ? "Management" : "Business"}</small>` : "") + btn(k, "page:" + k, i, k === page ? "selected" : "")).join("")}</nav>
 <div class="account"><span class="avatar">OW</span><div><strong>Owner</strong><small>${esc(email)}</small></div>${btn("", "logout", "log-out", "plain")}</div></aside>
 <main><header>${btn("", "menu", "menu", "mobile plain")}<div class="crumb">${icon("panels-top-left")} Workspace ${icon("chevron-right", 14)} <b>${page}</b></div><div class="spacer"></div>${btn("Search", "lookup", "search", "plain")}${btn("", "alerts", "bell", "plain")}<span class="avatar">OW</span></header>
 <article><div class="row title"><div><h1>${page}</h1><p>${page === "Dashboard" ? "Here’s what’s happening at your workshop today." : esc(data.name) + " · Main branch"}</p></div><div class="tools">${page === "Dashboard" ? `<select id="period">${[7, 30, 90].map((n) => `<option value="${n}" ${n === period ? "selected" : ""}>Last ${n} days</option>`).join("")}</select>` : ""}${btn("New order", "newOrder", "plus", "primary")}</div></div>
 <div id="view">${pages[page][1]()}</div></article></main>`;
  icons();
  if ($("#period"))
    $("#period").onchange = (e) => {
      from = to = null;
      period = +e.target.value;
      render();
    };
}
const colors = [
  "#09855e",
  "#4e8cfc",
  "#e9a535",
  "#9370ed",
  "#9cb0ae",
  "#ee8672",
];
function plot(vals, i, mini = false) {
  const width = mini ? 92 : 600,
    H = mini ? 36 : 190,
    max = Math.max(...vals, 1);
  const points = vals.map((v, j) => [
    (j * width) / (vals.length - 1),
    H - (v / max) * (H - 5),
  ]);
  const path = points
    .map(([x, y], j) => (j ? "L" + x + "," + y : "M0," + y))
    .join(" ");
  return `<svg class="${mini ? "mini" : "plot"}" viewBox="0 0 ${width} ${H + 2}" preserveAspectRatio="none"><defs><linearGradient id="g${i}" x2="0" y2="1"><stop stop-color="${colors[i]}" stop-opacity=".21"/><stop offset="1" stop-color="${colors[i]}" stop-opacity="0"/></linearGradient></defs><path d="${path} V${H} H0 Z" fill="url(#g${i})"/><path d="${path}" stroke="${colors[i]}" fill="none" stroke-linejoin="round" stroke-width="2"/>${mini ? "" : points.map(([x, y], j) => `<circle cx="${x}" cy="${y}" r="5" fill="transparent"><title>${fmt(day(j - period + 1))} · ${money(vals[j])}</title></circle>`).join("")}</svg>`;
}
function dashboard() {
  const all = active(data),
    dates = Array.from({ length: period }, (_, j) => day(j - period + 1)),
    rows = all.filter((o) => dates.includes(o.date));
  const daily = dates.map((date) => all.filter((o) => o.date === date)),
    payments = all
      .flatMap((o) => o.payments)
      .concat(data.customers.flatMap((c) => c.recoveries || []));
  const billed = daily.map((g) => sum(g, total)),
    received = dates.map((date) =>
      sum(
        payments.filter((p) => p.date === date),
        (p) => p.amount,
      ),
    );
  const mix = Object.entries(
    Object.groupBy(
      rows.flatMap((o) => o.lines),
      (l) => l.name,
    ),
  ).sort((a, b) => b[1].length - a[1].length);
  const slices = mix.slice(0, 5);
  if (mix.length > 5) slices.push(["Other", mix.slice(5).flatMap((m) => m[1])]);
  const count = rows.flatMap((o) => o.lines).length;
  let pos = 0;
  const gradient = slices
    .map(([, lines], i) => {
      const start = pos;
      pos += (100 * lines.length) / count;
      return colors[i] + " " + start + "% " + pos + "%";
    })
    .join(",");
  const max = Math.max(...billed, 1);
  return `<div class="stats">${[
    ["Net sales", "wallet", money(sum(rows, total)), billed, "Reports"],
    [
      "Collections",
      "banknote",
      money(sum(received, (x) => x)),
      received,
      "Reports",
    ],
    [
      "Outstanding",
      "clock-3",
      money(sum(rows, due)),
      daily.map((g) => sum(g, due)),
      "Orders",
    ],
    [
      "Total orders",
      "package",
      rows.length,
      daily.map((g) => g.length),
      "Orders",
    ],
  ]
    .map(
      ([t, i, v, a, p], j) =>
        `<button class="card metric" data-action="page:${p}"><span><i style="color:${colors[j]};background:${colors[j]}14">${icon(i, 17)}</i>${t}</span><b>${v}</b><div><small>${period} days</small>${plot(a.slice(-14), j, true).replaceAll("g" + j, "m" + j)}</div></button>`,
    )
    .join("")}</div>
 <div class="charts"><section class="card">${head("Sales overview", btn("View report", "page:Reports", "arrow-up-right", "link"))}
 <p>Net sales · PKR</p><div class="chart">${[1, 0.75, 0.5, 0.25, 0].map((x) => `<small style="top:${100 - x * 100}%">${Math.round(x * max).toLocaleString()}</small>`).join("")}${plot(billed, 0)}</div><div class="axis">${dates
   .filter((_, i) => i % Math.ceil(period / 6) === 0)
   .map((d) => "<small>" + fmt(d).slice(0, -5) + "</small>")
   .join("")}</div></section>
 <section class="card">${head("Order mix")}<div class="ring" style="background:${count ? "conic-gradient(" + gradient + ")" : "#e5e9e8"}"><div><b>${count}</b><small>Line items</small></div></div>
 ${slices.map(([n, l], j) => `<div class="legend"><i style="background:${colors[j]}"></i>${esc(n)} <strong>${Math.round((100 * l.length) / count)}%</strong></div>`).join("") || "<p>No orders yet</p>"}</section></div>
 <section class="card list">${head("Recent orders", btn("View all", "page:Orders", "arrow-right", "link"))}${ordersTable(rows.slice(0, 6))}</section>`;
}
function show(title, content) {
  modal.innerHTML =
    head(esc(title), btn("", "close", "x", "plain")) +
    content +
    '<p id="error"></p>';
  if (!modal.open) modal.showModal();
  icons();
}
function fail(message) {
  if (modal.open) $("#error").textContent = message;
  else toast(message);
}
async function save(fn, after) {
  if (busy) return;
  busy = true;
  try {
    const copy = structuredClone(data);
    fn(copy);
    await api("save", { data: copy, rev });
    modal.close();
    render();
    toast("Changes saved");
    after?.();
  } catch (e) {
    fail(e.message);
  } finally {
    busy = false;
  }
}
function check(condition, msg) {
  if (!condition) throw Error(msg);
}
const next = (a) => Math.max(0, ...a.map((x) => x.id)) + 1;
const field = (key, label, v = "", type = "text", extra = "") =>
  `<label>${label}<input name="${key}" value="${esc(v)}" type="${type}" ${type === "number" ? 'min="0" step=".01" max="999999999"' : 'maxlength="150"'} ${extra.includes("optional") ? "" : "required"} ${extra}></label>`;
const num = (k, t, v = 0) => field(k, t, v, "number");
const date = (k = "date", t = "Date", v = day()) => field(k, t, v, "date");
const options = (k, label, arr, v) =>
  `<label>${label}<select name="${k}">${arr
    .map((x) => {
      let [id, n] = Array.isArray(x) ? x : [x, x];
      return `<option value="${esc(id)}" ${String(id) === String(v) ? "selected" : ""}>${esc(n)}</option>`;
    })
    .join("")}</select></label>`;
const pick = (k, t, collection, v, placeholder) =>
  options(
    k,
    t,
    [
      ...(placeholder ? [[0, placeholder]] : []),
      ...data[collection].map((x) => [x.id, x.name]),
    ],
    v,
  );
function values(form) {
  const obj = Object.fromEntries(new FormData(form));
  for (const el of form.elements)
    if (el.name)
      obj[el.name] = el.type === "number" ? +el.value : el.value.trim();
  return obj;
}
function edit(title, fields, fn, after, label = "Save") {
  show(
    title,
    `<form>${fields}<button class="primary">${label}</button></form>`,
  );
  $("dialog form").onsubmit = (e) => {
    e.preventDefault();
    const v = values(e.target);
    save((d) => fn(d, v), after);
  };
}
const match = (...values) =>
  values.join(" ").toLowerCase().includes(search.toLowerCase());
function list(title, action, cols, rows) {
  return `<section class="card list">${head(title, action)}<div class="search"><input id="search" placeholder="Search records…" value="${esc(search)}"></div>${table(cols, rows)}</section>`;
}
document.addEventListener("input", (e) => {
  if (e.target.id === "search") {
    search = e.target.value;
    const pos = e.target.selectionStart;
    $("#view").innerHTML = pages[page][1]();
    icons();
    $("#search").focus();
    $("#search").setSelectionRange(pos, pos);
  }
});
const inventory = () =>
  list(
    "Products & services",
    btn("Add item", "item", "plus"),
    ["Name", "Type", "SKU", "Selling price", "Cost", "Available", ""],
    data.stock
      .filter((x) => match(x.name, x.type, x.sku))
      .map((s) => [
        esc(s.name),
        esc(s.type),
        esc(s.sku),
        money(s.rate) + " / " + esc(s.unit),
        money(s.cost),
        s.type === "Service" ? "—" : available(data, s) + " " + esc(s.unit),
        btn("Edit", "item:" + s.id, "", "link"),
      ]),
  );
const balance = (c) =>
  round(
    c.opening +
      sum(
        active(data).filter((o) => o.customer === c.id),
        due,
      ) -
      sum(c.recoveries || [], (r) => r.amount),
  );
const customers = () =>
  list(
    "Customer accounts",
    btn("Add customer", "person", "plus"),
    ["Customer", "Phone", "Orders", "Balance", ""],
    data.customers
      .filter((c) => match(c.name, c.phone))
      .map((c) => [
        btn(esc(c.name), "account:" + c.id, "", "link"),
        esc(c.phone),
        active(data).filter((o) => o.customer === c.id).length,
        money(balance(c)),
        btn("Edit", "person:" + c.id, "", "link"),
      ]),
  );
function record(k, id, title, fields, validate, after) {
  const x = find(k, id) || {};
  edit(
    title,
    field("name", "Name", x.name) + fields(x),
    (d, v) => {
      check(v.name, "Name is required.");
      validate?.(d, v);
      if (id)
        Object.assign(
          d[k].find((r) => r.id === +id),
          v,
        );
      else d[k].push({ ...v, id: next(d[k]) });
    },
    after,
  );
}
Object.assign(actions, {
  item: (id) =>
    record(
      "stock",
      id,
      id ? "Edit item" : "Add item",
      (x) =>
        options("type", "Type", ["Product", "Material", "Service"], x.type) +
        field("sku", "SKU / code", x.sku || "WF" + next(data.stock)) +
        field("unit", "Unit", x.unit || "piece") +
        num("rate", "Selling rate", x.rate) +
        num("cost", "Unit cost", x.cost) +
        num("qty", "Received quantity including purchases", x.qty) +
        num("min", "Low stock threshold", x.min),
      (d, v) => {
        check(
          !d.stock.some(
            (r) => r.id !== +id && r.sku?.toLowerCase() === v.sku.toLowerCase(),
          ),
          "Use a unique SKU.",
        );
        check(
          v.type === "Service" || available(d, { ...v, id: +id }) >= 0,
          "Quantity is below existing usage.",
        );
      },
    ),
  person: (id, after) =>
    record(
      "customers",
      id,
      id ? "Edit customer" : "New customer",
      (x) =>
        field("phone", "Phone", x.phone, "tel", "optional") +
        num("opening", "Opening balance", x.opening),
      null,
      after,
    ),
  account: (id) => {
    const c = find("customers", id);
    show(
      c.name,
      `<p>${esc(c.phone)} · Opening ${money(c.opening)}</p>` +
        head(
          "Balance " + money(balance(c)),
          btn("Receive payment", "recover:" + id, "plus"),
        ) +
        ordersTable(active(data).filter((o) => o.customer === +id)) +
        table(
          ["Recovery date", "Amount"],
          (c.recoveries || []).map((r) => [fmt(r.date), money(r.amount)]),
        ),
    );
  },
  recover: (id) =>
    edit("Receive payment", date() + num("amount", "Amount"), (d, v) => {
      const c = d.customers.find((x) => x.id === +id);
      check(
        v.amount > 0 && v.amount <= balance(c),
        "Enter an amount within the outstanding balance.",
      );
      let amount = v.amount;
      const unpaid = active(d)
        .filter((o) => o.customer === +id && due(o) > 0)
        .reverse();
      for (const o of unpaid) {
        const part = Math.min(amount, due(o));
        if (part) o.payments.push({ ...v, amount: part, method: "Cash" });
        amount = round(amount - part);
      }
      if (amount) (c.recoveries ??= []).push({ ...v, amount });
    }),
  lookup: () => {
    show(
      "Search workshop",
      '<input id="lookup" placeholder="Order number, item or customer"><div id="results"></div>',
    );
    $("#lookup").focus();
    $("#lookup").oninput = (e) => {
      const q = e.target.value.toLowerCase();
      $("#results").innerHTML =
        [
          ...data.customers.map((c) => [c.name, "account:" + c.id]),
          ...data.stock.map((x) => [x.name, "item:" + x.id]),
          ...data.orders.map((o) => ["#" + o.id, "order:" + o.id]),
        ]
          .filter(([n]) => n.toLowerCase().includes(q))
          .slice(0, 10)
          .map(([n, a]) => btn(esc(n), a))
          .join("") || "No matches";
    };
  },
  alerts: () =>
    show(
      "Workshop alerts",
      head("Low stock") +
        table(
          ["Item", "Available"],
          data.stock
            .filter((s) => s.type !== "Service" && available(data, s) <= s.min)
            .map((s) => [esc(s.name), available(data, s)]),
        ) +
        head("Overdue orders") +
        ordersTable(
          active(data).filter((o) => o.due < day() && o.status !== "Delivered"),
        ),
    ),
});
let cart;
const methods = ["Cash", "Bank transfer", "Card", "Other"];
function checkout() {
  const c = cart;
  const quick = c.kind === "Sale",
    quote = c.kind === "Quotation";
  show(
    "New " + c.kind.toLowerCase(),
    `<form id="cart">
 ${pick("customer", "Customer", "customers", c.customer, "Walk-in")}${btn("Quick add customer", "quick", "user-plus")}
 ${pick("item", "Product or service", "stock", c.item, "Choose an item")}${num("qty", "Quantity", c.qty ?? 1)}${num("rate", "Unit rate", c.rate)}
 <label class="check"><input type="checkbox" name="external" ${c.external ? "checked" : ""}> Customer material</label>
 <div class="wide">${btn("Add line", "line", "plus")}${table(
   ["Item", "Qty", "Price", ""],
   c.lines.map((l, j) => [
     esc(l.name) + (l.external ? " (customer)" : ""),
     l.qty + " " + esc(l.unit),
     money(l.rate * l.qty),
     btn("", "remove:" + j, "x", "plain"),
   ]),
 )}</div>
 ${num("discount", "Discount", c.discount)}${date("due", quote ? "Valid until" : quick ? "Sale date" : "Delivery date", c.due)}
 ${quote ? "" : num("amount", "Received", c.amount) + options("method", "Payment method", methods, c.method)}
 ${field("notes", "Notes / instructions", c.notes, "text", "optional")}
 <div class="wide row"><b id="total"></b>${quote ? "" : btn("Pay in full", "full")}</div>
 <button class="primary">${quote ? "Save quote" : quick ? "Complete sale" : "Confirm order"}</button></form>`,
  );
  const f = $("#cart");
  function update() {
    Object.assign(c, values(f), {
      customer: +f.elements.customer.value,
      external: f.elements.external.checked,
    });
    $("#total").textContent =
      "Total " +
      money(total(c)) +
      (quote ? "" : " · Balance " + money(round(total(c) - c.amount)));
  }
  f.oninput = update;
  update();
  f.querySelector("[name=item]").onchange = () => {
    f.elements.rate.value =
      find("stock", f.querySelector("[name=item]").value)?.rate || 0;
    update();
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    update();
    save(
      (d) => {
        check(
          c.lines.length && total(c) >= 0,
          "Add items and check the discount.",
        );
        const o = {
          id: next(d.orders) + 1000 * (d.orders.length === 0),
          customer: c.customer,
          date: day(),
          due: c.due,
          discount: c.discount,
          notes: c.notes,
          lines: c.lines,
          payments: [],
          status: quick ? "Delivered" : "Queued",
        };
        if (quote) {
          d.quotes.unshift({ ...o, id: next(d.quotes), status: "Pending" });
          return;
        }
        check(c.amount <= total(c), "Received exceeds total.");
        check(
          (quick && c.amount === total(c)) ||
            find("customers", c.customer)?.phone,
          "Choose a customer with a phone number for pickup or credit.",
        );
        if (quick) o.date = c.due;
        if (c.amount)
          o.payments.push({ date: o.date, method: c.method, amount: c.amount });
        d.orders.unshift(o);
        for (const s of d.stock)
          check(
            s.type === "Service" || available(d, s) >= 0,
            "Insufficient stock for " + s.name,
          );
        if (c.quoteId)
          d.quotes.find((q) => q.id === c.quoteId).status = "Converted";
      },
      () => {
        if (!quote) actions.order(data.orders[0].id);
      },
    );
  };
}
Object.assign(actions, {
  newOrder: (kind = "Order") => {
    cart = {
      kind,
      lines: [],
      discount: 0,
      amount: 0,
      due: day(kind === "Quotation" ? 14 : kind === "Order" ? 3 : 0),
    };
    checkout();
  },
  quick: () =>
    actions.person(null, () => {
      cart.customer = data.customers.at(-1).id;
      checkout();
    }),
  full: () => {
    $("#cart").elements.amount.value = Math.max(0, total(cart));
    $("#cart").oninput();
  },
  line: () => {
    const s = find("stock", cart.item);
    if (!s || cart.qty <= 0 || cart.rate < 0)
      return fail("Choose an item and enter a valid quantity and price.");
    cart.lines.push({
      name: s.name,
      unit: s.unit,
      item: s.id,
      qty: cart.qty,
      cost: cart.external ? 0 : s.cost,
      type: s.type,
      rate: cart.external ? 0 : cart.rate,
      external: cart.external,
    });
    cart.qty = 1;
    cart.external = false;
    checkout();
  },
  remove: (j) => {
    cart.lines.splice(+j, 1);
    checkout();
  },
  convert: (id) => {
    cart = {
      ...structuredClone(find("quotes", id)),
      kind: "Order",
      quoteId: +id,
      due: day(3),
      amount: 0,
    };
    checkout();
  },
  order: (id) => {
    const o = find("orders", id);
    show(
      "Order #" + o.id,
      `<p>${customer(o)} · ${fmt(o.date)} · ${badge(o.status)}</p><p>${esc(o.notes)}</p>` +
        table(
          ["Item", "Qty", "Rate", "Total"],
          o.lines.map((l) => [
            esc(l.name),
            l.qty + " " + esc(l.unit),
            money(l.rate),
            money(l.qty * l.rate),
          ]),
        ) +
        head("Total " + money(total(o))) +
        `<p>Discount ${money(o.discount)} · Paid ${money(paid(o))} · Due ${money(due(o))}</p>` +
        table(
          ["Payment date", "Method", "Amount"],
          o.payments.map((p) => [fmt(p.date), esc(p.method), money(p.amount)]),
        ) +
        `<div class="tools">${btn("Print receipt", "print", "printer")}${!["Cancelled", "Delivered"].includes(o.status) ? btn("Update job", "job:" + id, "pencil") : ""}${due(o) > 0 && o.status !== "Cancelled" ? btn("Receive payment", "pay:" + id, "plus", "primary") : ""}</div>`,
    );
  },
  print: () => window.print(),
  pay: (id) =>
    edit(
      "Payment #" + id,
      date() +
        num("amount", "Received", due(find("orders", id))) +
        options("method", "Payment method", methods),
      (d, v) => {
        const o = d.orders.find((x) => x.id === +id);
        check(v.amount > 0 && v.amount <= due(o), "Check the amount due.");
        o.payments.push(v);
      },
      () => actions.order(id),
    ),
});
Object.assign(pages, {
  "Counter sale": [
    "shopping-cart",
    () =>
      head("Register", btn("Start sale", "newOrder:Sale", "plus", "primary")) +
      '<br><section class="card list">' +
      head("Today’s completed sales") +
      ordersTable(
        data.orders.filter((o) => o.date === day() && o.status === "Delivered"),
      ) +
      "</section>",
  ],
  Orders: [
    "clipboard-list",
    () =>
      list(
        "Orders",
        btn("New order", "newOrder", "plus"),
        ["Order", "Customer", "Items", "Due", "Balance", "Status"],
        data.orders
          .filter((o) => match(o.id, customer(o), items(o), o.status))
          .map((o) => [
            btn("#" + o.id, "order:" + o.id, "", "link"),
            customer(o),
            items(o),
            fmt(o.due),
            money(due(o)),
            badge(o.status),
          ]),
      ),
  ],
  Quotations: [
    "file-text",
    () =>
      list(
        "Quotations",
        btn("New quotation", "newOrder:Quotation", "plus"),
        ["Customer", "Items", "Total", "Valid until", "Status", ""],
        data.quotes
          .filter((o) => match(customer(o), items(o)))
          .map((o) => [
            customer(o),
            items(o),
            money(total(o)),
            fmt(o.due),
            o.status,
            o.status === "Pending" && o.due >= day()
              ? btn("Convert to order", "convert:" + o.id)
              : "—",
          ]),
      ),
  ],
  Customers: ["users", customers],
  Catalog: ["boxes", inventory],
});
pages.Production = [
  "factory",
  () =>
    '<div class="board">' +
    statuses
      .slice(0, 4)
      .map((s) => {
        const jobs = data.orders.filter((o) => o.status === s);
        return `<div>${head(badge(s), jobs.length)}${jobs.map((o) => `<button class="card job" data-action="job:${o.id}"><small>#${o.id} · ${fmt(o.due)}</small><b>${customer(o)}</b>${items(o)}<small>${o.staff ? name("staff", o.staff) : "Unassigned"} · ${esc(o.machine || "No machine")}</small></button>`).join("")}</div>`;
      })
      .join("") +
    "</div>",
];
actions.job = (id) => {
  const o = find("orders", id);
  edit(
    "Job #" + id,
    `<p class="wide">${customer(o)} · ${items(o)}</p>` +
      options("status", "Production stage", statuses, o.status) +
      pick("staff", "Operator", "staff", o.staff, "Unassigned") +
      date("due", "Due date", o.due) +
      field("machine", "Machine", o.machine, "text", "optional") +
      num("minutes", "Actual minutes", o.minutes) +
      field("notes", "Instructions", o.notes, "text", "optional") +
      btn("View order", "order:" + id),
    (d, v) => {
      check(
        v.status !== "Cancelled" || !paid(o),
        "A paid order cannot be cancelled here.",
      );
      Object.assign(
        d.orders.find((x) => x.id === +id),
        v,
        { staff: +v.staff },
      );
    },
  );
};
pages.Inventory = [
  "warehouse",
  () =>
    list(
      "Stock on hand",
      btn("Receive stock", "receive", "plus"),
      ["Item", "Received", "Sold / committed", "Available", "Status"],
      data.stock
        .filter((s) => s.type !== "Service" && match(s.name, s.sku))
        .map((s) => [
          esc(s.name),
          s.qty,
          round(s.qty - available(data, s)),
          available(data, s) + " " + esc(s.unit),
          available(data, s) <= s.min ? "Low stock" : "In stock",
        ]),
    ) +
    '<section class="card list">' +
    head("Purchase history", btn("Add supplier", "supplier", "plus")) +
    table(
      ["Date", "Supplier", "Item", "Qty", "Total"],
      data.purchases.map((p) => [
        fmt(p.date),
        name("suppliers", p.supplier),
        name("stock", p.item),
        p.qty,
        money(p.cost * p.qty),
      ]),
    ) +
    "</section>",
];
actions.supplier = () =>
  record("suppliers", null, "Add supplier", () =>
    field("phone", "Phone", "", "tel", "optional"),
  );
actions.receive = () =>
  edit(
    "Receive stock",
    date() +
      pick("supplier", "Supplier", "suppliers", 0, "Unspecified") +
      options(
        "item",
        "Item",
        data.stock
          .filter((s) => s.type !== "Service")
          .map((s) => [s.id, s.name]),
      ) +
      num("qty", "Quantity", 1) +
      num("cost", "Unit purchase cost"),
    (d, v) => {
      const s = d.stock.find((s) => s.id === +v.item);
      check(
        s && v.qty > 0,
        "Select a stock item and enter a positive quantity.",
      );
      const current = available(d, s);
      s.cost = round((current * s.cost + v.qty * v.cost) / (current + v.qty));
      s.qty = round(s.qty + v.qty);
      d.purchases.unshift({ ...v, id: next(d.purchases) });
    },
  );
pages.Team = [
  "contact",
  () =>
    list(
      "Employees",
      btn("Add employee", "employee", "plus"),
      ["Employee", "Role", "Monthly salary", ""],
      data.staff
        .filter((s) => match(s.name, s.role))
        .map((s) => [
          esc(s.name),
          esc(s.role),
          money(s.salary),
          btn("Edit", "employee:" + s.id),
        ]),
    ),
];
actions.employee = (id) =>
  record(
    "staff",
    id,
    "Employee details",
    (x) =>
      field("role", "Role", x.role) + num("salary", "Monthly salary", x.salary),
  );
pages.Payroll = [
  "wallet",
  () =>
    list(
      "Monthly payroll",
      btn("Record salary", "salary", "plus"),
      [
        "Month",
        "Employee",
        "Base",
        "Bonus / OT",
        "Deduction",
        "Advance",
        "Net",
        "Status",
      ],
      data.payroll
        .filter((p) => match(p.month, name("staff", p.staff)))
        .map((p) => [
          p.month,
          name("staff", p.staff),
          money(p.salary),
          money(p.bonus),
          money(p.deduction),
          money(p.advance),
          money(net(p)),
          p.paid ? "Paid" : btn("Mark paid", "salaryPaid:" + p.id),
        ]),
    ) +
    '<section class="card list">' +
    head("Staff advances", btn("Give advance", "advance", "plus")) +
    table(
      ["Date", "Employee", "Amount"],
      data.advances.map((a) => [
        fmt(a.date),
        name("staff", a.staff),
        money(a.amount),
      ]),
    ) +
    "</section>",
];
actions.advance = () =>
  edit(
    "New advance",
    pick("staff", "Employee", "staff") + date() + num("amount", "Advance paid"),
    (d, v) => {
      check(v.staff && v.amount > 0, "Select employee and enter amount.");
      d.advances.unshift(v);
    },
  );
actions.salary = () =>
  edit(
    "Monthly salary",
    pick("staff", "Employee", "staff") +
      field("month", "Payroll month", day().slice(0, 7), "month") +
      num("bonus", "Bonus / overtime") +
      num("deduction", "Other deductions") +
      num("advance", "Advance recovery"),
    (d, v) => {
      check(
        v.staff &&
          !d.payroll.some((p) => p.month === v.month && p.staff === v.staff),
        "Choose an employee without a run this month.",
      );
      v.salary = find("staff", v.staff).salary;
      check(
        net(v) >= 0 &&
          v.advance <=
            sum(
              d.advances.filter((a) => a.staff === v.staff),
              (a) => a.amount,
            ) -
              sum(
                d.payroll.filter((a) => a.staff === v.staff),
                (a) => a.advance,
              ),
        "Check net pay and outstanding advances.",
      );
      d.payroll.unshift({ ...v, id: next(d.payroll) });
    },
  );
actions.salaryPaid = (id) =>
  edit("Confirm payment", date("paid", "Payment date"), (d, v) =>
    Object.assign(
      d.payroll.find((p) => p.id === +id),
      v,
    ),
  );
pages.Expenses = [
  "receipt",
  () =>
    list(
      "Workshop expenses",
      btn("Record expense", "expense", "plus"),
      ["Date", "Category", "Notes", "Amount"],
      data.expenses
        .filter((x) => match(x.name, x.notes))
        .map((x) => [fmt(x.date), esc(x.name), esc(x.notes), money(x.amount)]),
    ),
];
actions.expense = () =>
  edit(
    "Record expense",
    date() +
      field("name", "Category") +
      field("notes", "Notes", "", "text", "optional") +
      num("amount", "Amount"),
    (d, v) => {
      check(v.amount > 0 && v.name, "Enter category and amount.");
      d.expenses.unshift({ ...v, id: next(d.expenses) });
    },
  );
let reportType = "Sales",
  from,
  to;
function report() {
  const inside = (d) => d >= (from || day(1 - period)) && d <= (to || day());
  const orders = active(data);
  const reports = {
    Sales: [
      ["Date", "Order", "Customer", "Items", "Net", "Paid", "Outstanding"],
      orders
        .filter((o) => inside(o.date))
        .map((o) => [
          o.date,
          o.id,
          customer(o),
          items(o),
          total(o),
          paid(o),
          due(o),
        ]),
      4,
    ],
    Collections: [
      ["Date", "Customer", "Method", "Amount"],
      [
        ...orders.flatMap((o) =>
          o.payments.map((p) => [p.date, customer(o), p.method, p.amount]),
        ),
        ...data.customers.flatMap((c) =>
          (c.recoveries || []).map((r) => [
            r.date,
            esc(c.name),
            "Cash",
            r.amount,
          ]),
        ),
      ].filter((r) => inside(r[0])),
      3,
    ],
    Expenses: [
      ["Date", "Category", "Amount"],
      data.expenses
        .filter((e) => inside(e.date))
        .map((e) => [e.date, esc(e.name), e.amount]),
      2,
    ],
    Salaries: [
      ["Paid on", "Month", "Employee", "Net"],
      data.payroll
        .filter((p) => p.paid && inside(p.paid))
        .map((p) => [p.paid, p.month, name("staff", p.staff), net(p)]),
      3,
    ],
    Purchases: [
      ["Date", "Item", "Qty", "Cost"],
      data.purchases
        .filter((p) => inside(p.date))
        .map((p) => [
          p.date,
          name("stock", p.item),
          p.qty,
          round(p.qty * p.cost),
        ]),
      3,
    ],
  };
  return reports;
}
pages.Reports = [
  "chart-no-axes-combined",
  () => {
    const reports = report(),
      [cols, rows, index] = reports[reportType];
    return `<section class="card list"><div class="row"><div class="tools">${options("reportType", "Report", Object.keys(reports), reportType)}${date("from", "From", from || day(1 - period))}${date("to", "To", to || day())}</div><div class="tools">${btn("CSV", "download", "download")}${btn("Print / PDF", "print", "printer")}</div></div>${head(reportType + " · " + money(sum(rows, (r) => r[index])))}${table(cols, rows)}</section>`;
  },
];
document.addEventListener("change", (e) => {
  if (page !== "Reports" || !e.target.closest("#view")) return;
  reportType = $("[name=reportType]").value;
  from = $("[name=from]").value;
  to = $("[name=to]").value;
  render();
});
actions.download = () => {
  const csv = Array.from($("#view table").rows)
    .filter((r) => !r.querySelector(".blank"))
    .map((r) =>
      Array.from(r.cells)
        .map(
          (c) =>
            '"' +
            c.textContent.replace(/^([=+@-])/, "'$1").replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }),
  );
  a.download = reportType + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 500);
};
