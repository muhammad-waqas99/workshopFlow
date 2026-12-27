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
import {
  summarize,
  methods,
  units,
  serviceTypes,
  priceLine,
  confirmed,
  stockUse,
} from "./model.js";
let limited = false,
  access = [],
  returnTo,
  accountTab = "Named",
  chartMode = "Money";
function animate(el, props) {
  if (
    el &&
    window.gsap &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    gsap.from(el, {
      ...props,
      duration: 0.22,
      ease: "power2.out",
      overwrite: true,
      clearProps: "transform,opacity,visibility",
    });
}
function toast(message, error = false) {
  const node = $("#toast");
  node.hidePopover?.();
  node.className = error ? "issue" : "success";
  node.innerHTML =
    icon(error ? "circle-alert" : "circle-check", 21) +
    "<span>" +
    esc(message) +
    '</span><button type="button" aria-label="Dismiss">' +
    icon("x", 16) +
    "</button>";
  node.querySelector("button").onclick = () => {
    node.hidePopover?.();
    node.replaceChildren();
  };
  icons();
  node.showPopover?.();
  animate(node, { y: 8, opacity: 0.3 });
  clearTimeout(timer);
  timer = setTimeout(
    () => node.querySelector("button")?.click(),
    error ? 6500 : 3400,
  );
}
async function post(path, body, after, msg) {
  if (busy) return;
  busy = true;
  try {
    await api(path, body);
    modal.close();
    render();
    after?.();
    toast(msg);
  } catch (e) {
    fail(e.message);
  } finally {
    busy = false;
  }
}
document.addEventListener(
  "invalid",
  (e) => {
    if (e.target.matches("input,select")) {
      e.preventDefault();
      if (e.target.form?.querySelector(":invalid") === e.target) {
        e.target.focus();
        fail(
          (e.target.labels?.[0]?.firstChild?.textContent || "Field") +
            " — " +
            e.target.validationMessage,
        );
      }
    }
  },
  true,
);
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
  limited = result?.role === "staff";
  access = result?.access || [];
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
      fail(e.message);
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
let period = 7,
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
  `<button type="button" class="${cls}" data-action="${a}" ${!label ? 'aria-label="' + esc(a.split(":")[0]) + '"' : ""}>${i ? icon(i, 16) : ""}${label}</button>`;
const find = (k, id) => data[k].find((x) => x.id === +id);
const name = (k, id) => esc(find(k, id)?.name || "Walk-in");
const customer = (o) =>
  o.customer ? name("customers", o.customer) : esc(o.walkInName || "Walk-in");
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
  close: () => {
    if (returnTo) returnTo();
    else modal.close();
  },
};
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-action]");
  if (!el || busy) return;
  const [key, ...args] = el.dataset.action.split(":");
  actions[key]?.(...args);
});
function render() {
  if (limited) page = "Orders";
  const entries = Object.entries(pages).filter(
    ([k]) => !limited || k === "Orders",
  );
  root.innerHTML = `<aside>${logo}<div class="workspace">${icon("store", 19)}<div><strong>${esc(data.name)}</strong><small>Main branch</small></div></div>
 <nav>${entries.map(([k, [i]], j) => (["WORKSPACE", "", "", "", "MANAGEMENT", "", "", "", "BUSINESS"][j] ? `<small>${j === 0 ? "Workspace" : j === 4 ? "Management" : "Business"}</small>` : "") + btn(k, "page:" + k, i, k === page ? "selected" : "")).join("")}</nav>
 <div class="account"><span class="avatar">${limited ? "ST" : "AD"}</span><div><strong>${limited ? "Staff" : "Admin"}</strong><small>${esc(email)}</small></div>${btn("", "logout", "log-out", "plain")}</div></aside>
 <main><header>${btn("", "menu", "menu", "mobile plain")}<div class="crumb">${icon("panels-top-left")} Workspace ${icon("chevron-right", 14)} <b>${page}</b></div><div class="spacer"></div>${btn("Search", "lookup", "search", "plain")}${btn("", "alerts", "bell", "plain")}<span class="avatar">${limited ? "ST" : "AD"}</span></header>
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
modal.oncancel = (e) => {
  if (returnTo) {
    e.preventDefault();
    returnTo();
  }
};
function show(title, content) {
  returnTo = null;
  modal.scrollTop = 0;
  modal.innerHTML =
    head(esc(title), btn("", "close", "x", "plain")) +
    content +
    '<p id="error"></p>';
  if (!modal.open) {
    modal.showModal();
    animate(modal, { y: 6, opacity: 0.6 });
  }
  icons();
}
function fail(message) {
  if (message === "Failed to fetch")
    message = "Connection lost. Check the server and retry.";
  if (modal.open && $("#error")) $("#error").textContent = message;
  toast(message, true);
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
  item: (id, after) => {
    const s = find("stock", id) || {};
    record(
      "stock",
      id,
      id ? "Edit item" : "Add item",
      (x) =>
        options("type", "Type", ["Product", "Material", "Service"], x.type) +
        field("sku", "SKU / code", x.sku || "WF" + next(data.stock)) +
        options(
          "unit",
          "Billing unit",
          [...new Set([...units, ...(x.unit ? [x.unit] : [])])],
          x.unit,
        ) +
        num("rate", "Selling rate", x.rate) +
        num("cost", "Cost per unit", x.cost) +
        optional("notes", "Short note", x.notes) +
        '<div class="wide fields" id="specific"></div>',
      (d, v) => {
        check(
          v.sku &&
            !d.stock.some(
              (r) =>
                r.id !== +id && r.sku?.toLowerCase() === v.sku.toLowerCase(),
            ),
          "Use a unique SKU.",
        );
        check(
          !id ||
            !d.orders.some((o) => o.lines.some((l) => l.item === +id)) ||
            (s.unit === v.unit && s.type === v.type),
          "This item has orders. Add a separate variant to change type or unit.",
        );
        if (v.type === "Service") {
          v.qty = v.min = 0;
        } else
          check(
            available(d, { ...v, id: +id }) >= 0,
            "Received quantity is below existing usage.",
          );
      },
      after,
    );
    const type = $("[name=type]"),
      unit = $("[name=unit]");
    function sync() {
      $("#specific").innerHTML =
        type.value === "Service"
          ? options(
              "category",
              "Service type",
              [["", "Use item name"], ...serviceTypes],
              s.category,
            )
          : options(
              "category",
              "Category",
              [
                ["", "Use item name"],
                "SS 201",
                "SS 304",
                "MS Sheets (HR)",
                "MS Sheets (CR)",
                "Hardware",
              ],
              s.category,
            ) +
            optional("thickness", "Thickness / grade", s.thickness) +
            num("qty", "Total received", s.qty) +
            num("min", "Low stock threshold", s.min) +
            (unit.value === "sheet"
              ? num("width", "Sheet width (ft)", s.width || 4) +
                num("length", "Sheet length (ft)", s.length || 8) +
                num("areaRate", "Cut rate / sq ft", s.areaRate)
              : "");
    }
    type.onchange = () => {
      unit.value =
        type.value === "Service"
          ? "job"
          : type.value === "Material"
            ? "sheet"
            : "piece";
      sync();
    };
    unit.onchange = sync;
    sync();
  },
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
const optional = (k, t, v = "") =>
  field(k, t + " (optional)", v, "text", "optional");
const lineInfo = (l) =>
  [
    l.category,
    l.thickness,
    l.dimensions ? `${l.count} × ${l.width} × ${l.length} ft` : "",
    l.external ? "Customer material" : "",
    l.details,
    l.notes,
  ]
    .filter(Boolean)
    .map(esc)
    .join(" · ");
const labelFor = (c) =>
  c.kind === "Sale"
    ? "Counter sale"
    : c.kind === "Quotation"
      ? "New quotation"
      : c.quoteId
        ? "Approve quotation"
        : "New order";
function chooseCustomer() {
  const c = cart;
  const selected = find("customers", c.customer);
  return `<div class="buyer"><div class="row"><b>Customer</b>${!c.fixed ? btn("New customer", "quick", "user-plus", "link") : ""}</div>
 ${
   c.fixed
     ? "<strong>" + esc(selected.name) + "</strong>"
     : `<div class="tabs">${c.kind === "Order" ? "" : btn("Walk-in", "buyer:walk", "", "" + (!c.named ? "on" : ""))}${btn("Saved customer", "buyer:named", "", c.named ? "on" : "")}</div>
 ${c.named ? `<div class="combo"><input autocomplete="off" id="buyerSearch" aria-label="Search customers" placeholder="Search by name or phone" value="${esc(selected?.name)}">${btn("", "suggest", "chevron-down", "plain")}</div><div id="matches" hidden></div>` : `<input name="walkInName" placeholder="Walk-in name (optional)" maxlength="80" aria-label="Optional walk-in name" value="${esc(c.walkInName)}">`}`
 }
 ${c.named && selected ? `<small>${esc(selected.phone) || "Missing phone for pickup"} ${!limited ? btn("Edit", "buyerEdit", "", "link") : ""}</small>` : ""}
 </div>`;
}
function customerMatches(query = "") {
  const found = data.customers.filter((c) =>
    (c.name + " " + c.phone).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const box = $("#matches");
  box.hidden = false;
  box.innerHTML =
    found
      .slice(0, 6)
      .map((c) =>
        btn(
          esc(c.name) + " <small>" + esc(c.phone) + "</small>",
          "choose:" + c.id,
        ),
      )
      .join("") +
    (found.length > 6
      ? "<small>Type more to narrow results</small>"
      : found.length
        ? ""
        : "<small>No match. Use New customer.</small>");
}
function productList(query = "") {
  const group = (s) =>
    s.type === "Service"
      ? "Services"
      : s.unit === "sheet"
        ? "Sheets"
        : "Products & materials";
  const filtered = data.stock.filter((s) =>
    [s.name, s.sku, s.category]
      .join(" ")
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  return (
    ["Services", "Sheets", "Products & materials"]
      .map((g) => {
        const rows = filtered.filter((s) => group(s) === g);
        return rows.length
          ? `<h3>${g}</h3><div class="tiles">${rows.map((s) => btn(`<span><b>${esc(s.name)}</b><small>${money(s.rate)} / ${esc(s.unit)}</small></span>`, "add:" + s.id, "plus")).join("")}</div>`
          : "";
      })
      .join("") ||
    "<p>No matching items. " +
      (limited ? "Contact your admin." : "Add an item to the catalog.") +
      "</p>"
  );
}
function lineEditor(l, j) {
  const s = find("stock", l.item),
    area = l.cut || l.dimensions;
  if (cart.quoteId)
    return `<p>${esc(l.name)} · ${l.qty} ${esc(l.unit)} · ${money(l.qty * l.rate)}</p>`;
  return `<section class="lineEditor" data-index="${j}"><div class="row"><strong>${esc(s.name)}</strong>${btn("Remove", "remove:" + j, "x", "plain")}</div>
 <small>${[s.category, s.type, s.thickness, s.unit, s.type !== "Service" && !limited ? "Available " + available(data, s) : ""].filter(Boolean).map(esc).join(" · ")}</small>
 <div class="fields">
 ${
   s.unit === "sheet"
     ? options(
         "mode",
         "Sheet pricing",
         [
           ["full", "Full sheet"],
           ["cut", "Cut to size (sq ft)"],
         ],
         l.cut ? "cut" : "full",
       )
     : s.unit === "sq ft"
       ? options(
           "mode",
           "Measurement",
           [
             ["area", "Enter area"],
             ["cut", "Width × length"],
           ],
           area ? "cut" : "area",
         )
       : ""
 }
 ${area ? num("width", "Width (ft)", l.width) + num("length", "Length (ft)", l.length) + num("count", "Pieces", l.count) : num("qty", "Quantity (" + esc(s.unit) + ")", l.qty)}
 ${field("rate", "Rate / " + esc(area ? "sq ft" : s.unit), l.rate, "number", limited || l.external ? "readonly" : "")}
 ${s.type === "Material" ? options("owner", "Material from", ["Workshop", "Customer"], l.external ? "Customer" : "Workshop") : ""}
 ${s.type === "Service" ? optional("details", "Job details", l.details) : ""}
 ${optional("notes", "Short note", l.notes)}
 </div><div class="lineSum"></div></section>`;
}
function syncCart() {
  const f = $("#cart");
  if (!f) return;
  const c = cart;
  for (const k of [
    "walkInName",
    "due",
    "notes",
    "discount",
    "amount",
    "method",
  ]) {
    const el = f.querySelector("[name=" + k + "]");
    if (el) c[k] = el.type === "number" ? +el.value : el.value.trim();
  }
  f.querySelectorAll(".lineEditor").forEach((box) => {
    const l = c.lines[+box.dataset.index],
      s = find("stock", l.item);
    for (const el of box.querySelectorAll("input"))
      l[el.name] = el.type === "number" ? +el.value : el.value;
    const area = l.cut || l.dimensions;
    if (area) l.qty = round(l.width * l.length * l.count);
    box.querySelector(".lineSum").textContent =
      (area ? l.qty + " sq ft · " : "") + money(round(l.qty * l.rate));
  });
  const bill = total(c);
  $("#bill").textContent = money(bill);
  if ($("#remaining"))
    $("#remaining").textContent = money(round(bill - c.amount));
}
function checkout() {
  const c = cart,
    quick = c.kind === "Sale",
    quote = c.kind === "Quotation";
  show(
    labelFor(c),
    `<p class="intro">${quote ? "Send an estimate. Approval creates the order." : quick ? "Hand over items now. For later pickup, use New order." : "Schedule workshop work for later pickup."}</p>
 <form id="cart"><div class="picker">${chooseCustomer()}
 ${c.quoteId ? "" : `<div class="row"><b>Choose items</b>${limited ? "" : btn("New item", "quickItem", "plus", "link")}</div><input type="search" id="productSearch" placeholder="Find a service or product" aria-label="Find a service or product"><div id="products">${productList()}</div>`}
 </div><div class="basket"><div class="row"><h2>${quick ? "Sale" : quote ? "Estimate" : "Job"} · ${c.lines.length} items</h2><b id="bill"></b></div>
 <div id="lines">${c.lines.map(lineEditor).join("") || '<p class="emptyCart">Choose an item to add it here. You can change quantity and details before saving.</p>'}</div>
 <div class="fields">${quick ? "" : date("due", quote ? "Valid until" : "Pickup date", c.due)}${limited ? "" : field("discount", "Discount", c.discount, "number", c.quoteId ? "readonly" : "")}${optional("notes", "Short note", c.notes)}</div>
 <button class="primary wide">${quote ? "Review quotation" : quick ? "Review & pay" : c.quoteId ? "Review approval" : "Review order"} ${icon("arrow-right")}</button></div></form>`,
  );
  const f = $("#cart");
  f.oninput = (e) => {
    if (e.target.id === "buyerSearch") {
      c.customer = 0;
      customerMatches(e.target.value);
    }
    if (e.target.id === "productSearch") {
      $("#products").innerHTML = productList(e.target.value);
      icons();
    }
    syncCart();
  };
  if ($("#buyerSearch"))
    $("#buyerSearch").onkeydown = (e) => {
      if (e.key === "Enter" || e.key === "ArrowDown") {
        e.preventDefault();
        if ($("#matches").hidden) customerMatches();
        $("#matches button")?.focus();
      }
    };
  f.onchange = (e) => {
    const box = e.target.closest(".lineEditor");
    if (!box) return;
    const l = c.lines[+box.dataset.index],
      s = find("stock", l.item);
    if (e.target.name === "mode") {
      const cut = e.target.value === "cut";
      l.cut = s.unit === "sheet" && cut;
      l.dimensions = cut;
      l.qty = 1;
      l.count = 1;
      l.width = l.length = 1;
    } else if (e.target.name === "owner")
      l.external = e.target.value === "Customer";
    else return;
    l.rate = l.external ? 0 : l.cut ? (s.areaRate ?? 0) : s.rate;
    box.outerHTML = lineEditor(l, +box.dataset.index);
    icons();
    syncCart();
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    syncCart();
    try {
      check(c.lines.length, "Choose a service or product first.");
      check(
        !c.named || c.customer,
        "Choose a matching customer or use New customer.",
      );
      check(
        quick || quote || find("customers", c.customer)?.phone,
        "Pickup needs a customer phone. Select or edit the customer.",
      );
      check(total(c) >= 0, "Discount exceeds the subtotal.");
      if (!c.quoteId)
        c.lines = c.lines.map((l) =>
          priceLine(find("stock", l.item), l, limited),
        );
      review();
    } catch (e) {
      fail(e.message);
    }
  };
  syncCart();
}
function review() {
  const c = cart,
    sale = c.kind === "Sale",
    quote = c.kind === "Quotation",
    collect = !limited && !quote;
  if (!c.customer && sale) c.amount = total(c);
  show(
    labelFor(c),
    `<p>${customer(c)} · ${sale ? "Immediate handover" : fmt(c.due)}</p>${lineTable(c)}
 ${head("Total " + money(total(c)), btn("Edit details", "backCart", "pencil", "link"))}
 <form id="cart">${collect ? `${field("amount", sale ? "Payment amount" : "Advance received", c.amount, "number", !c.customer ? "readonly" : "")}${options("method", "Method", methods, c.method)}<div class="row wide"><span>Balance <b id="remaining"></b></span>${c.customer ? btn("Pay in full", "full") : ""}</div><label class="check wide" id="confirmLabel"><input type="checkbox" id="confirmed">I confirm this payment was received</label>${!c.customer ? '<p class="wide">For credit, edit details and select a saved customer.</p>' : ""}` : ""}
 <button class="primary">${quote ? "Save pending quotation" : sale ? "Complete sale" : c.quoteId ? "Approve & create order" : "Create order"}</button></form><span hidden id="bill"></span>`,
  );
  const form = $("#cart");
  function update() {
    syncCart();
    if (collect) {
      $("#confirmed").checked = false;
      $("#confirmLabel").hidden = !c.amount;
      $("#confirmed").required = c.amount > 0;
    }
  }
  update();
  form.oninput = (e) => {
    if (e.target.id !== "confirmed") update();
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    syncCart();
    c.confirmed = !!$("#confirmed")?.checked;
    post(
      "ticket",
      {
        rev,
        ticket: {
          ...c,
          newCustomer: c.customer === -1 ? c.newCustomer : undefined,
        },
      },
      () => {
        if (quote) {
          actions.page("Quotations");
          actions.quote(data.quotes[0].id);
        } else actions.order(data.orders[0].id);
      },
      quote
        ? "Quotation saved for approval"
        : sale
          ? "Sale completed"
          : "Order created",
    );
  };
}
Object.assign(actions, {
  newOrder: (kind = "Order") => {
    cart = {
      kind,
      named: kind === "Order",
      customer: 0,
      lines: [],
      discount: 0,
      amount: 0,
      due: day(kind === "Quotation" ? 14 : 3),
    };
    checkout();
  },
  backCart: checkout,
  full: () => {
    $("[name=amount]").value = total(cart);
    $("[name=amount]").dispatchEvent(new Event("input", { bubbles: true }));
  },
  buyer: (m) => {
    cart.named = m === "named";
    cart.customer = 0;
    checkout();
  },
  suggest: () => {
    if ($("#matches").hidden) customerMatches();
    else $("#matches").hidden = true;
  },
  choose: (id) => {
    cart.customer = +id;
    checkout();
  },
  add: (id) => {
    const s = find("stock", id);
    cart.lines.push({ item: s.id, qty: 1, rate: s.rate });
    $("#lines").innerHTML = cart.lines.map(lineEditor).join("");
    icons();
    syncCart();
    const target = $("#lines").lastElementChild;
    target.scrollIntoView({ block: "nearest" });
    animate(target, { x: 5, opacity: 0.5 });
  },
  remove: (j) => {
    cart.lines.splice(+j, 1);
    checkout();
  },
  quickItem: () => {
    actions.item(null, () => {
      checkout();
      actions.add(data.stock.at(-1).id);
    });
    returnTo = checkout;
  },
  quick: () => {
    if (limited) {
      show(
        "New customer",
        "<form>" +
          field("name", "Name") +
          field("phone", "Phone") +
          '<button class="primary">Use customer</button></form>',
      );
      $("dialog form").onsubmit = (e) => {
        e.preventDefault();
        cart.newCustomer = values(e.target);
        cart.named = true;
        cart.customer = -1;
        data.customers = data.customers.filter((x) => x.id !== -1);
        data.customers.push({ ...cart.newCustomer, id: -1 });
        checkout();
      };
    } else
      actions.person(null, () => {
        cart.named = true;
        cart.customer = data.customers.at(-1).id;
        checkout();
      });
    returnTo = checkout;
  },
  buyerEdit: () => {
    actions.person(cart.customer, checkout);
    returnTo = checkout;
  },
  convert: (id) => {
    const q = find("quotes", id);
    cart = {
      ...structuredClone(q),
      kind: "Order",
      quoteId: q.id,
      fixed: !!q.customer,
      named: true,
      due: day(3),
      amount: 0,
    };
    checkout();
  },
});
const lineTable = (o) =>
  table(
    ["Item & details", "Quantity", "Rate", "Total"],
    o.lines.map((l) => [
      esc(l.name) + "<small>" + lineInfo(l) + "</small>",
      l.qty + " " + esc(l.unit),
      money(l.rate),
      money(round(l.qty * l.rate)),
    ]),
  );
const settlement = (o) =>
  o.status === "Cancelled"
    ? "Cancelled"
    : due(o) === 0
      ? "Paid"
      : paid(o)
        ? "Part paid"
        : "Unpaid";
const totals = (o) =>
  `<div class="summary"><span>Net sales<b>${money(total(o))}</b></span><span>Paid<b>${money(paid(o))}</b></span><span>Outstanding<b>${money(due(o))}</b></span></div>`;
const details = (
  o,
) => `<section class="document"><p>${fmt(o.date)} · ${badge(o.status)} · ${settlement(o)}</p><p>${esc(o.notes)}</p>${lineTable(o)}<p>Discount ${money(o.discount)}</p>${totals(o)}
${
  o.payments.length
    ? table(
        ["Received", "Method", "Amount"],
        o.payments
          .filter(confirmed)
          .map((p) => [fmt(p.date), esc(p.method), money(p.amount)]),
      )
    : ""
}</section>`;
const walkIns = () => active(data).filter((o) => !o.customer);
function customers() {
  const walks = walkIns();
  return (
    `<div class="tabs customerTabs">${btn("Customer accounts", "accounts:Named", "users", accountTab === "Named" ? "on" : "")}${btn("Walk-ins · " + walks.length, "accounts:Walk", "footprints", accountTab === "Walk" ? "on" : "")}</div>` +
    (accountTab === "Walk"
      ? list(
          "Walk-in visits",
          btn("Counter sale", "newOrder:Sale", "shopping-cart"),
          ["Receipt", "Date", "Name", "Items", "Paid", "Balance"],
          walks
            .filter((o) => match(o.walkInName, items(o), o.id))
            .map((o) => [
              btn("#" + o.id, "order:" + o.id, "", "link"),
              fmt(o.date),
              esc(o.walkInName || "Anonymous"),
              items(o),
              money(paid(o)),
              money(due(o)),
            ]),
        )
      : list(
          "Customers",
          btn("Add customer", "person", "plus"),
          ["Name", "Phone", "Orders", "Sales", "Received", "Outstanding", ""],
          data.customers
            .filter((c) => match(c.name, c.phone))
            .map((c) => {
              const orders = active(data).filter((o) => o.customer === c.id);
              return [
                btn(esc(c.name), "account:" + c.id, "", "link"),
                esc(c.phone),
                orders.length,
                money(sum(orders, total)),
                money(
                  sum(orders, paid) + sum(c.recoveries || [], (p) => p.amount),
                ),
                money(balance(c)),
                btn("Edit", "person:" + c.id, "", "link"),
              ];
            }),
        ))
  );
}
function paymentForm(title, limit, fn, after) {
  edit(
    title,
    date() +
      num("amount", "Amount", limit) +
      options("method", "Method", methods) +
      '<label class="check wide"><input type="checkbox" required name="confirm">I confirm this payment was received</label>',
    (d, v) => {
      check(
        v.confirm && v.amount > 0 && v.amount <= limit && v.date <= day(),
        "Check the payment, balance and date.",
      );
      fn(d, {
        amount: v.amount,
        method: v.method,
        date: v.date,
        confirmed: true,
      });
    },
    after,
    "Record payment",
  );
  returnTo = after;
}
Object.assign(actions, {
  accounts: (t) => {
    accountTab = t;
    search = "";
    render();
  },
  account: (id) => {
    const c = find("customers", id),
      orders = data.orders.filter((o) => o.customer === c.id),
      live = orders.filter((o) => o.status !== "Cancelled"),
      quotes = data.quotes.filter((q) => q.customer === c.id);
    const receipts = sum(live, paid) + sum(c.recoveries || [], (p) => p.amount);
    show(
      c.name,
      `<div class="statement"><p>${esc(data.name)} · Customer statement · ${fmt(day())}</p><p>${esc(c.phone)} · Opening ${money(c.opening)}</p>
 <div class="summary"><span>Sales<b>${money(sum(live, total))}</b></span><span>Received<b>${money(receipts)}</b></span><span>Outstanding<b>${money(balance(c))}</b></span></div>
 <div class="tools">${btn("Edit customer", "editAccount:" + id, "pencil")}${balance(c) > 0 ? btn("Receive payment", "recover:" + id, "banknote") : ""}${btn("Print / Save PDF", "print", "printer")}</div>
 ${
   (c.recoveries || []).length
     ? table(
         ["Opening balance recovery", "Received"],
         c.recoveries.map((r) => [fmt(r.date), money(r.amount)]),
       )
     : ""
 }
 <h3>Orders · ${orders.length}</h3>${orders.map((o) => `<div class="accountOrder">${head("Order #" + o.id, btn("View invoice", "invoice:" + id + ":" + o.id, "arrow-up-right", "link"))}${details(o)}</div>`).join("")}
 <h3>Quotations · ${quotes.length}</h3>${quotes.map((q) => `<p>Quote #${q.id} · ${fmt(q.date)} · ${esc(q.status)} · ${money(total(q))}</p>${lineTable(q)}`).join("")}</div>`,
    );
  },
  editAccount: (id) => {
    const back = () => actions.account(id);
    actions.person(id, back);
    returnTo = back;
  },
  invoice: (id, oid) => actions.order(oid, () => actions.account(id)),
  order: (id, back) => {
    const o = find("orders", id);
    show(
      "Invoice #" + id,
      `<div class="statement"><h3>${esc(data.name)}</h3><p>${customer(o)} · ${esc(find("customers", o.customer)?.phone)} · ${o.kind === "Sale" ? "Counter sale" : "Due " + fmt(o.due)}</p>${details(o)}
 <div class="tools">${btn("Print / Save PDF", "print", "printer")}${limited ? "" : btn("Edit details", "amend:" + id, "pencil") + (!["Delivered", "Cancelled"].includes(o.status) ? btn("Update job", "job:" + id) : "") + (due(o) > 0 && o.status !== "Cancelled" ? btn("Receive payment", "pay:" + id, "plus", "primary") : "")}</div></div>`,
    );
    returnTo = back;
  },
  amend: (id) => {
    const o = find("orders", id),
      back = returnTo,
      again = () => actions.order(id, back);
    edit(
      "Edit invoice details",
      (o.customer ? "" : optional("walkInName", "Walk-in name", o.walkInName)) +
        optional("notes", "Short note", o.notes) +
        (o.status === "Delivered" ? "" : date("due", "Due date", o.due)) +
        '<p class="wide">Posted quantities and rates are locked to preserve the original bill.</p>',
      (d, v) =>
        Object.assign(
          d.orders.find((o) => o.id === +id),
          v,
        ),
      again,
    );
    returnTo = again;
  },
  pay: (id) => {
    const back = returnTo;
    paymentForm(
      "Payment for #" + id,
      due(find("orders", id)),
      (d, v) => d.orders.find((o) => o.id === +id).payments.push(v),
      () => actions.order(id, back),
    );
  },
  recover: (id) =>
    paymentForm(
      "Receive payment · oldest orders first",
      balance(find("customers", id)),
      (d, v) => {
        let amount = v.amount;
        for (const o of active(d)
          .filter((o) => o.customer === +id && due(o) > 0)
          .reverse()) {
          const part = Math.min(amount, due(o));
          if (part) o.payments.push({ ...v, amount: part });
          amount = round(amount - part);
        }
        if (amount)
          (d.customers.find((c) => c.id === +id).recoveries ??= []).push({
            ...v,
            amount,
          });
      },
      () => actions.account(id),
    ),
  quote: (id) => {
    const q = find("quotes", id);
    show(
      "Quotation #" + q.id,
      `<p>${esc(data.name)} · ${customer(q)} · Valid until ${fmt(q.due)}</p><p>${esc(q.notes)}</p>${lineTable(q)}${head("Estimate " + money(total(q)), badge(q.status))}<div class="tools">${btn("Print / Save PDF", "print", "printer")}${q.status === "Pending" && q.due >= day() ? btn("Review approval", "convert:" + id, "check", "primary") : ""}</div>`,
    );
  },
  print: () => window.print(),
  access: (id) => {
    const current = access.find((a) => a.staffId === +id);
    show(
      "Order entry access",
      `<p>Staff can take orders and view their own jobs. Only admins can confirm payments, edit stock or see costs and payroll.</p><form>${field("email", "Staff email", current?.email, "email")}${field("password", "New password", "", "password", 'minlength="8" autocomplete="new-password"')}<button class="primary">${current ? "Update access" : "Enable staff login"}</button>${current ? btn("Revoke access", "revoke:" + id) : ""}</form>`,
    );
    $("dialog form").onsubmit = (e) => {
      e.preventDefault();
      post(
        "access",
        { staffId: +id, ...Object.fromEntries(new FormData(e.target)) },
        null,
        "Staff access saved",
      );
    };
  },
  revoke: (id) =>
    post(
      "access",
      { staffId: +id, revoke: true },
      null,
      "Staff access revoked",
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
        [
          "Quotation",
          "Customer",
          "Items",
          "Total",
          "Valid until",
          "Status",
          "",
        ],
        data.quotes
          .filter((o) => match(customer(o), items(o)))
          .map((o) => [
            btn("#" + o.id, "quote:" + o.id, "", "link"),
            customer(o),
            items(o),
            money(total(o)),
            fmt(o.due),
            o.status,
            o.status === "Pending" && o.due >= day()
              ? btn("Review approval", "convert:" + o.id)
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
  const back = modal.open ? returnTo : null,
    again = modal.open ? () => actions.order(id, back) : null;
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
    again,
  );
  returnTo = again;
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
      ["Employee", "Role", "Monthly salary", "", "Login"],
      data.staff
        .filter((s) => match(s.name, s.role))
        .map((s) => [
          esc(s.name),
          esc(s.role),
          money(s.salary),
          btn("Edit", "employee:" + s.id),
          btn(
            access.some((a) => a.staffId === s.id)
              ? "Manage access"
              : "Enable login",
            "access:" + s.id,
          ),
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
