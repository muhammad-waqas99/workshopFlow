import { catalogItems, setItemDeleted } from "./model.js";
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
const icons = () => window.lucide?.createIcons();
let data,
  rev,
  email,
  page = "Dashboard",
  timer;
import {
  summarize,
  payrollCost,
  directCost,
  methods,
  units,
  priceLine,
  confirmed,
} from "./model.js";
let actor,
  limited = false,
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
const toastNode = $("#toast");
let toastTime = 0,
  toastStart = 0;
function pauseToast() {
  if (!timer) return;
  clearTimeout(timer);
  timer = null;
  toastTime = Math.max(0, toastTime - (performance.now() - toastStart));
}
function resumeToast() {
  if (
    !toastNode.childElementCount ||
    timer ||
    document.hidden ||
    toastNode.matches(":hover,:focus-within")
  )
    return;
  toastStart = performance.now();
  timer = setTimeout(dismissToast, Math.max(900, toastTime));
}
function dismissToast() {
  pauseToast();
  toastNode.hidePopover?.();
  toastNode.replaceChildren();
  toastNode.className = "";
  if (toastNode.parentNode !== document.body) document.body.append(toastNode);
}
toastNode.addEventListener("pointerenter", pauseToast);
toastNode.addEventListener("pointerleave", resumeToast);
toastNode.addEventListener("focusin", pauseToast);
toastNode.addEventListener("focusout", () => queueMicrotask(resumeToast));
document.addEventListener("visibilitychange", () =>
  document.hidden ? pauseToast() : resumeToast(),
);
modal.addEventListener("close", () => {
  if (!modal.open && modal.contains(toastNode)) dismissToast();
});
function toast(message, error = false, title = "") {
  const kind = error === true ? "issue" : error || "success";
  const [symbol, heading] = {
    issue: ["circle-alert", "Check this step"],
    success: ["circle-check", "Saved"],
    pending: ["cloud-off", "Saved on this device"],
    info: ["info", "Workshop update"],
  }[kind];
  dismissToast();
  // A modal makes its siblings inert, including the dismiss button on a toast.
  if (modal.open) modal.append(toastNode);
  toastNode.className = kind;
  toastNode.setAttribute(
    "role",
    kind === "issue" && !modal.open ? "alert" : "status",
  );
  toastNode.setAttribute("aria-atomic", "true");
  toastNode.innerHTML =
    icon(symbol, 21) +
    "<div><strong>" +
    esc(title || heading) +
    "</strong><span>" +
    esc(message) +
    '</span></div><button type="button" aria-label="Dismiss notification">' +
    icon("x", 16) +
    "</button>";
  toastNode.querySelector("button").onclick = dismissToast;
  icons();
  toastNode.showPopover?.();
  animate(toastNode, { y: 6, opacity: 0.3 });
  toastTime = kind === "issue" ? 10000 : kind === "pending" ? 6500 : 4200;
  resumeToast();
}

function errorMessage(error) {
  const message = typeof error === "string" ? error : error?.message;
  if (error?.name === "TimeoutError" || error?.name === "AbortError")
    return "The request timed out. Check your connection and review the records before retrying.";
  if (error?.name === "QuotaExceededError" || error?.name === "SecurityError")
    return "Device storage is blocked or full. Allow site storage and check available disk space.";
  if (message === "Failed to fetch" || message === "Load failed")
    return "Connection lost. Reconnect and retry the same form.";
  if (error instanceof TypeError || error instanceof SyntaxError || !message)
    return "This action could not finish. Check the current records before trying again.";
  return message;
}
function lockForm(scope) {
  if (!scope) return () => {};
  const fields = Array.from(
    scope.querySelectorAll(
      "button:enabled, input:enabled, select:enabled, textarea:enabled",
    ),
  );
  const focused = document.activeElement;
  scope.setAttribute("aria-busy", "true");
  for (const control of fields) control.disabled = true;
  return () => {
    scope.removeAttribute("aria-busy");
    for (const control of fields) control.disabled = false;
    if (
      focused?.isConnected &&
      scope.contains(focused) &&
      (!modal.contains(focused) || modal.open)
    )
      focused.focus({ preventScroll: true });
  };
}
async function post(path, body, after, msg) {
  if (busy) return;
  busy = true;
  let unlock = () => {},
    committed = false;
  try {
    dismissToast();
    const payload = typeof body === "function" ? body() : body;
    unlock = lockForm(modal.open ? modal : null);
    await api(path, payload);
    committed = true;
    modal.close();
    render();
    after?.();
    if (syncInfo().pending)
      toast(
        "Waiting for sync. Keep this device connected when the server is back.",
        "pending",
      );
    else toast(msg);
  } catch (e) {
    if (committed) {
      console.error(e);
      fail(
        "Already saved. Reload to see the updated records. Do not submit again.",
      );
    } else fail(e);
  } finally {
    unlock();
    busy = false;
  }
}
document.addEventListener("input", (event) => {
  if ($("#reviewShare")) return;
  if (event.target.dataset.invalidField) {
    event.target.removeAttribute("aria-invalid");
    event.target.removeAttribute("aria-errormessage");
    delete event.target.dataset.invalidField;
  }
  const e = $("#error");
  if (e?.textContent && !$(".review [aria-invalid=true]")) e.textContent = "";
  if ($("#toast").classList.contains("issue")) dismissToast();
});
document.addEventListener(
  "invalid",
  (e) => {
    if (e.target.matches("input,select,textarea")) {
      e.preventDefault();
      if (e.target.form?.querySelector(":invalid") === e.target) {
        const control = e.target;
        control.dataset.invalidField = "true";
        control.setAttribute("aria-invalid", "true");
        if (modal.open) control.setAttribute("aria-errormessage", "error");
        if (e.target.form.classList.contains("review")) {
          e.target.focus({ preventScroll: true });
          $("#error").textContent =
            e.target.id === "confirmed"
              ? "Confirm the payment received, or enter zero if unpaid."
              : e.target.validationMessage;
          return;
        }
        e.target.focus();
        fail(
          control.type === "checkbox"
            ? "Confirm this step before continuing."
            : (control.labels?.[0]?.firstChild?.textContent?.trim() ||
                "Field") +
                " — " +
                (control.validity.valueMissing
                  ? "Please fill this in."
                  : control.validationMessage),
        );
      }
    }
  },
  true,
);
import {
  request,
  archivedCopies,
  readArchive,
  syncInfo,
  monitor,
  flush,
  recoveryCopy,
  comparison,
  useServer,
  remote,
} from "./offline.js";
function adopt(result) {
  actor = result?.actor;
  limited = result?.role === "staff";
  access = result?.access || [];
  data = result?.data ? structuredClone(result.data) : undefined;
  rev = result?.rev;
  email = result?.email;
}
async function api(path, body) {
  adopt(await request(path, body, actor, rev));
}
if ("serviceWorker" in navigator)
  navigator.serviceWorker
    .register("/worker.js")
    .catch(() => toast("Offline reload unavailable in this browser.", true));
let waitedForSync = false,
  previousStatus = "";
function updateStatus() {
  const node = $("#syncStatus");
  if (!node) return;
  const info = syncInfo();
  if (info.pending) waitedForSync = true;
  if (previousStatus !== info.status && !busy) {
    if (info.status === "Conflict")
      toast(
        info.issue || "Open Sync to review both copies.",
        true,
        "Sync paused",
      );
    else if (info.status === "Offline" && previousStatus === "Synced")
      toast(
        "Changes will stay on this device until it reconnects.",
        "info",
        "Working offline",
      );
  }
  previousStatus = info.status;
  node.dataset.state = info.status;
  node.textContent = info.status + (info.pending ? " · " + info.pending : "");
  node.title = info.issue || "Connection and pending changes";
  const profileStatus = $("#profileStatus");
  if (profileStatus) profileStatus.textContent = node.textContent;
  if (modal.open && $("#syncDetails") && info.status !== "Syncing" && !busy)
    actions.syncPanel();
}
window.addEventListener("syncStatus", updateStatus);
monitor((session) => {
  if (!data || session.actor !== actor || busy) return;
  if (modal.open && session.rev !== rev) {
    toast("New records available. Reload when finished.", "info");
    return;
  }
  adopt(session);
  if (!modal.open) render();
  if (waitedForSync && !syncInfo().pending) {
    waitedForSync = false;
    toast(
      "Your device changes are now on the workshop server.",
      false,
      "Sync complete",
    );
  }
});
function auth(register = false) {
  dismissToast();
  root.innerHTML = `<div class="login"><section>${logo}<h1>${register ? "Create your workshop" : "Welcome back"}</h1><p>${register ? "Start with an empty workspace." : "Use your admin or staff email to sign in."}</p>
 <form>${register ? '<label>Business name<input name="name" required maxlength="70"></label>' : ""}<label>Email<input type="email" name="email" required></label><label>Password<input name="password" type="password" minlength="8" required></label>
 <button class="primary">${register ? "Create workspace" : "Sign in"}</button></form><button id="toggle">${register ? "Back to sign in" : "Create a workshop"}</button><button id="sample">${icon("play", 15)} Explore demo</button></section></div>`;
  icons();
  $("#toggle").onclick = () => auth(!register);
  async function enter(path, body) {
    if (busy) return;
    busy = true;
    const unlock = lockForm($(".login"));
    try {
      await api(path, body);
      search = "";
      accountTab = "Named";
      quoteTab = "Pending";
      requestTab = "Pending";
      from = to = null;
      reportType = "Sales";
      ledgerAccount = "all";
      ledgerMode = "customer";
      ledgerStart = ledgerEnd = "";
      stockFilter = "active";
      page = "Dashboard";
      render();
    } catch (e) {
      fail(e);
    } finally {
      unlock();
      busy = false;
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
  if (busy) return;
  busy = true;
  try {
    await api("logout", {});
    cart = null;
    returnTo = null;
    $("#printDocument")?.remove();
    modal.innerHTML = "";
    document.body.classList.remove("open");
    auth();
  } catch (e) {
    if (e.name === "TypeError" || e.name === "TimeoutError")
      fail(
        "Could not verify logout. Reconnect and try again before leaving this device.",
      );
    else fail(e);
  } finally {
    busy = false;
  }
}
api("session")
  .then(() => (data ? render() : auth()))
  .catch((e) => {
    auth();
    fail(e);
  });
import { sum, round, active, paid, due } from "./model.js";
let period = 7,
  search = "",
  quoteTab = "Pending",
  busy = false;
const money = (n) =>
  "Rs " + (n ?? 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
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
const find = (k, id) =>
  (k === "stock" && +id < 0 ? catalogItems(data) : data[k]).find(
    (x) => x.id === +id,
  );
const name = (k, id) => esc(find(k, id)?.name || "Walk-in");
const customer = (o) =>
  o.customer
    ? o.customerName
      ? esc(o.customerName)
      : name("customers", o.customer)
    : esc(o.walkInName || "Walk-in");
const items = (o) =>
  (o.serviceJob ? "Cutting & modification · " : "") +
  o.lines.map((l) => esc(l.name)).join(", ");
const badge = (s) =>
  `<span class="badge b${statuses.indexOf(s)}">${esc(s)}</span>`;
const head = (title, action = "") =>
  `<div class="row"><h2>${title}</h2>${action}</div>`;
const table = (cols, rows) =>
  `<div class="scroll"><table><thead><tr>${cols.map((c) => "<th>" + c + "</th>").join("")}</tr></thead><tbody>${rows.map((r) => "<tr>" + r.map((v, i) => '<td data-label="' + esc(cols[i]) + '">' + v + "</td>").join("") + "</tr>").join("") || `<tr><td class="blank" colspan="${cols.length}">No records to show</td></tr>`}</tbody></table></div>`;
const ordersTable = (rows, debt = false) =>
  table(
    [
      "Order",
      "Customer",
      "Items",
      "Due date",
      debt ? "Outstanding" : "Amount",
      "Status",
      "",
    ],
    rows.map((o) => [
      btn("#" + o.id, "order:" + o.id, "", "link"),
      customer(o),
      items(o),
      fmt(o.due),
      money(debt ? due(o) : total(o)),
      badge(o.status),
      btn("", "order:" + o.id, "chevron-right", "plain"),
    ]),
  );
const pages = { Dashboard: ["layout-dashboard", dashboard] };
function profileButton(location) {
  const side = location === "sidebar",
    role = limited ? "Staff" : "Admin";
  return `<button type="button" class="profileButton" id="${location}Profile" data-action="profile:${location}" aria-label="Open profile · ${role}" aria-controls="profilePanel" aria-expanded="false">
    <span class="avatar" aria-hidden="true">${limited ? "ST" : "AD"}</span>
    ${side ? '<span class="profileIdentity"><strong>' + role + "</strong><small>" + esc(email) + "</small></span>" : ""}
    ${icon(side ? "chevron-up" : "chevron-down", 15)}
  </button>`;
}
function profilePanel() {
  return `<section id="profilePanel" aria-label="Profile" hidden>
    <div class="profileDetails"><span class="avatar" aria-hidden="true">${limited ? "ST" : "AD"}</span>
    <div><strong>${limited ? "Staff" : "Admin"}</strong><small>${esc(email)}</small></div></div>
    <div class="profileWorkshop">${icon("store", 16)}<span>${esc(data.name)}</span></div>
    <button type="button" data-action="profileSync">${icon("refresh-cw", 16)}Sync details<span id="profileStatus"></span></button>
    ${btn("Log out", "profileLogout", "log-out", "signOut")}
  </section>`;
}
function closeProfile(restoreFocus = false) {
  const trigger = $('.profileButton[aria-expanded="true"]');
  if (!trigger) return;
  $("#profilePanel").hidden = true;
  trigger.setAttribute("aria-expanded", "false");
  if (restoreFocus) trigger.focus({ preventScroll: true });
}
function toggleProfile(location) {
  const trigger = $("#" + location + "Profile"),
    panel = $("#profilePanel");
  const opening =
    panel.hidden || trigger.getAttribute("aria-expanded") !== "true";
  closeProfile();
  if (!opening) return;
  trigger.setAttribute("aria-expanded", "true");
  panel.dataset.anchor = location;
  panel.hidden = false;
  panel.querySelector("button").focus({ preventScroll: true });
}
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && $("#profilePanel:not([hidden])")) {
    event.preventDefault();
    closeProfile(true);
  }
});
document.addEventListener("focusin", (event) => {
  if (!event.target.closest("#profilePanel,.profileButton")) closeProfile();
});
window.addEventListener("resize", () => closeProfile());
const actions = {
  logout,
  profile: toggleProfile,
  profileSync: () => {
    closeProfile(true);
    actions.syncPanel();
  },
  profileLogout: logout,
  menu: () => document.body.classList.toggle("open"),
  page: (p) => {
    page = p;
    search = "";
    quoteTab = "Pending";
    requestTab = "Pending";
    document.body.classList.remove("open");
    render();
    window.scrollTo(0, 0);
    if (p === "Approvals" || (limited && p === "Orders")) checkRequests();
  },
  close: () => {
    dismissToast();
    if (returnTo) returnTo();
    else modal.close();
  },
};
document.addEventListener("click", (e) => {
  if (!e.target.closest("#profilePanel,.profileButton")) closeProfile();
  if ($("#matches") && !e.target.closest(".buyer")) hideMatches();
  const el = e.target.closest("[data-action]");
  if (!el || busy) return;
  const [key, ...args] = el.dataset.action.split(":");
  try {
    const action = actions[key]?.(...args);
    if (action?.catch) action.catch(fail);
  } catch (error) {
    fail(error);
  }
});
function render() {
  dismissToast();
  if (limited && !["Orders", "Inventory", "Services"].includes(page))
    page = "Orders";
  const browseScroll =
    page === "Catalog" && $(".catalogTree")?.open
      ? [$(".groupRail").scrollTop, $(".groupPanel:not([hidden])").scrollTop]
      : null;
  const groups = limited
    ? { "Order desk": ["Orders", "Inventory", "Services"] }
    : {
        Workspace: [
          "Dashboard",
          "Orders",
          "Counter sale",
          "Approvals",
          "Quotations",
          "Customers",
        ],
        Workshop: ["Production", "Inventory", "Services", "Catalog"],
        Business: [
          "Ledger",
          "Team",
          "Payroll",
          "Expenses",
          "Reports",
          "Backups",
        ],
      };
  const entries = Object.entries(groups)
    .map(
      ([title, keys]) =>
        "<small>" +
        title +
        "</small>" +
        keys
          .filter((k) => pages[k])
          .map((k) =>
            btn(
              k === "Approvals" ? approvalLabel(pendingCount()) : k,
              "page:" + k,
              pages[k][0],
              k === page ? "selected" : "",
            ),
          )
          .join(""),
    )
    .join("");
  root.innerHTML = `<aside>${logo}<div class="workspace">${icon("store", 19)}<div><strong>${esc(data.name)}</strong><small>Main branch</small></div></div>
 <nav>${entries}</nav>
 <div class="account">${profileButton("sidebar")}${btn("Log out", "logout", "log-out", "signOut")}</div></aside>
 ${profilePanel()}
 <main><header>${btn("", "menu", "menu", "mobile plain")}<div class="crumb">${icon("panels-top-left")} Workspace ${icon("chevron-right", 14)} <b>${page}</b></div><div class="spacer"></div><button id="syncStatus" data-action="syncPanel" aria-live="polite"></button>${limited ? "" : '<button type="button" class="plain" data-action="lookup" aria-label="Search">' + icon("search", 16) + "<span>Search</span></button>"}${limited ? "" : btn("", "alerts", "bell", "plain")}${profileButton("header")}</header>
 <article><div class="row title"><div><h1>${page}</h1><p>${page === "Dashboard" ? "Last " + period + " " + (period === 1 ? "day" : "days") + " · " + fmt(day(1 - period)) + (period === 1 ? "" : " – " + fmt(day())) : limited ? (page === "Orders" ? "Your orders · Staff access" : "Staff access · View only") : esc(data.name) + " · Main branch"}</p></div><div class="tools">${page === "Dashboard" || (limited && page === "Orders") ? btn("Counter sale", "newOrder:Sale", "shopping-cart") : ""}${page === "Counter sale" ? btn("Start sale", "newOrder:Sale", "plus", "primary") : page === "Quotations" ? btn("New quotation", "newOrder:Quotation", "plus", "primary") : (["Dashboard", "Orders", "Production"].includes(page) ? btn("Cutting and Modification Services", "cutting", "scissors") : "") + btn("New order", "newOrder", "plus", "primary")}</div></div>
 <div id="view" data-view="${page}" class="${["Payroll", "Inventory", "Ledger", "Team", "Services", "Backups", "Catalog", "Approvals"].includes(page) || (limited && page === "Orders") ? "operational" : ""}">${pages[page][1]()}</div></article></main>`;
  icons();
  if (browseScroll) {
    $(".groupRail").scrollTop = browseScroll[0];
    $(".groupPanel:not([hidden])").scrollTop = browseScroll[1];
  }
  updateStatus();
  if (page === "Backups") actions.backupList();
  $("nav .selected")?.scrollIntoView({ block: "nearest" });
}
const palette = ["#355af6", "#ff8045", "#a68cf5", "#12a68b", "#74849d"];
function trendSeries(rows, keys) {
  const single = rows.length === 1;
  const max = Math.max(1, ...rows.flatMap((r) => keys.map((k) => r[k])));
  const scale = Math.pow(10, Math.floor(Math.log10(max)) - 1);
  const ceiling = Math.ceil(max / (4 * scale)) * 4 * scale;
  const x = (j) => (single ? 300 : (600 * j) / (rows.length - 1)),
    y = (v) => 184 - (v * 176) / ceiling;
  const series = keys
    .map((key, i) => {
      const points = rows.map((r, j) => [x(j), y(r[key])]);
      if (single)
        return `<rect x="${230 + 75 * i}" width="65" height="${184 - y(rows[0][key])}" y="${y(rows[0][key])}" fill="${palette[i]}" rx="5"/>`;
      let d = "M" + points[0].join(" ");
      points.slice(1).forEach(([a, b], j) => {
        const [px, py] = points[j],
          mid = (px + a) / 2;
        d += " C" + mid + " " + py + " " + mid + " " + b + " " + a + " " + b;
      });
      return `<path d="${d} V184 H0 Z" fill="url(#shade${i})"/><path d="${d}" stroke="${palette[i]}" stroke-width="2.7" stroke-linejoin="round" fill="none" vector-effect="non-scaling-stroke"/>${points.map(([a, b]) => `<circle cx="${a}" cy="${b}" r="4" fill="white" stroke="${palette[i]}" stroke-width="2"/>`).join("")}`;
    })
    .join("");
  return `<div class="trend">${[0, 1, 2, 3, 4].map((j) => `<span style="top:${(8 + j * 44) / 1.84}%">${((ceiling * (4 - j)) / 4).toLocaleString("en-US")}</span>`).join("")}
 <svg viewBox="0 0 600 184" preserveAspectRatio="none" aria-hidden="true"><defs>${palette
   .slice(0, 2)
   .map(
     (color, i) =>
       `<linearGradient id="shade${i}" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".2"/><stop offset="1" stop-color="${color}" stop-opacity=".01"/></linearGradient>`,
   )
   .join("")}</defs>${series}</svg>
 ${rows.map((r, j) => `<button class="point" data-action="daily:${r.date}" style="left:${x(j) / 6}%;width:${single ? 100 : 100 / (rows.length - 1)}%" aria-label="${fmt(r.date)}"><small ${j % Math.ceil(rows.length / 7) ? "hidden" : ""}>${fmt(r.date).slice(0, -5)}</small><span class="hint" style="--shift:${single || (j && j !== rows.length - 1) ? "-50%" : j ? "-100%" : "0%"}">${fmt(r.date)}${keys.map((k) => `<b>${k} · ${chartMode === "Money" ? money(r[k]) : r[k]}</b>`).join("")}</span></button>`).join("")}</div>`;
}
function dayMetrics(date) {
  const m = summarize(data, date, date);
  return {
    ...m,
    date,
    ordersCount: m.orders.length,
    workshop: m.orders.filter((o) => o.kind !== "Sale").length,
    counter: m.orders.filter((o) => o.kind === "Sale").length,
  };
}
function breakdown(rows) {
  const lines = rows.flatMap((o) =>
    o.lines.map((l) => ({
      ...l,
      value:
        total(o) + o.discount
          ? (l.qty * l.rate * total(o)) / (total(o) + o.discount)
          : 0,
    })),
  );
  const groups = Object.entries(
    Object.groupBy(lines, (l) => l.category || l.name),
  )
    .map(([name, parts]) => [name, sum(parts, (l) => l.value)])
    .sort((a, b) => b[1] - a[1]);
  const peak = groups[0]?.[1] || 1;
  return (
    groups
      .slice(0, 6)
      .map(
        ([n, v]) =>
          `<div class="barItem"><div class="row">${esc(n)}<strong>${money(v)}</strong></div><div><i style="width:${(100 * v) / peak}%"></i></div></div>`,
      )
      .join("") || "<p>No orders in this period.</p>"
  );
}
function dashboard() {
  const all = active(data),
    days = Array.from({ length: period }, (_, j) =>
      dayMetrics(day(j + 1 - period)),
    );
  const m = summarize(data, day(1 - period), day()),
    previous = summarize(data, day(1 - 2 * period), day(-period));
  const queue = all.filter((o) => o.status !== "Delivered"),
    counts = statuses
      .slice(0, 4)
      .map((s) => queue.filter((o) => o.status === s).length);
  const low = data.stock.filter(
      (s) => !s.archived && s.type !== "Service" && available(data, s) <= s.min,
    ),
    late = queue.filter((o) => o.due < day());
  const cards = [
    ["Net sales", "sales", "chart-no-axes-combined", "Sales"],
    ["Collections", "collections", "wallet", "Collections"],
    ["Outstanding", "outstanding", "clock-3", "debt"],
    ["Expenses", "expenses", "receipt", "Expenses"],
  ];
  const keys =
    chartMode === "Money" ? ["sales", "collections"] : ["workshop", "counter"];
  let pos = 0;
  const segments = counts
    .map((v, i) => {
      const start = pos;
      pos += v / queue.length;
      return !v
        ? ""
        : `<circle cx="80" cy="80" r="65" pathLength="100" fill="none" stroke="${palette[i]}" stroke-width="21" stroke-dasharray="${Math.max(0.1, (v * 100) / queue.length - 0.9)} ${100 - Math.max(0.1, (v * 100) / queue.length - 0.9)}" stroke-dashoffset="${-start * 100}" transform="rotate(-90 80 80)"/>`;
    })
    .join("");
  return `${quickDesk(low)}<div class="row analyticsTop"><h2>Workshop performance</h2><div class="tabs periods" aria-label="Last days">${[1, 2, 3, 7, 30, 90].map((n) => btn(n + "D", "period:" + n, "", period === n ? "on" : "")).join("")}</div></div><div class="stats">${cards
    .map(([label, k, i, a], j) => {
      const value = m[k],
        diff = round(value - previous[k]);
      const delta = previous[k]
        ? (diff > 0 ? "+" : "") + round((diff * 100) / previous[k]) + "%"
        : diff
          ? "New"
          : "No change";
      return `<button class="card metric" data-action="drill:${a}"><span>${icon(i, 18)} ${label} ${icon("arrow-up-right", 15)}</span><b>${money(value)}</b><div><small>${k === "outstanding" ? "All open balances" : delta + " vs prior " + period + "d"}</small></div></button>`;
    })
    .join("")}</div>
 <div class="charts"><section class="card trendPanel">${head(chartMode === "Money" ? "Sales & collections" : "Orders by channel", `<div class="tabs">${["Money", "Orders"].map((k) => btn(k, "chart:" + k, "", chartMode === k ? "on" : "")).join("")}</div>`)}
 <div class="keys">${keys.map((k, j) => `<span><i style="background:${palette[j]}"></i>${k} <b>${chartMode === "Money" ? money(m[k]) : sum(days, (d) => d[k])}</b></span>`).join("")}</div>
 ${trendSeries(days, keys)}</section>
 <section class="card production">${head("Production now", btn("Board", "page:Production", "arrow-up-right", "link"))}
 <div class="dial"><div><svg viewBox="0 0 160 160"><circle cx="80" cy="80" r="65" fill="none" stroke="#f0f3f8" stroke-width="21"/>${segments}</svg><b>${queue.length}<small>Open jobs</small></b></div>
 <section>${counts.map((n, i) => btn(`<i style="background:${palette[i]}"></i>${statuses[i]} <b>${n}</b>`, "stage:" + i, "", "plain")).join("")}</section></div>
 ${btn(late.length + " overdue · " + low.length + " low stock", "alerts", "triangle-alert", "warnings")}</section></div>
 <div class="charts bottom"><section class="card list">${head("Recent orders", btn("View all", "page:Orders", "arrow-right", "link"))}
 ${table(
   ["Order", "Customer", "Net sales", "Payment", "Stage"],
   m.orders
     .slice(0, 6)
     .map((o) => [
       btn("#" + o.id, "order:" + o.id, "", "link"),
       customer(o),
       money(total(o)),
       settlement(o),
       badge(o.status),
     ]),
 )}</section>
 <section class="card profit">${head("Profit & loss", btn("How it works", "definitions", "info", "link"))}
 ${[
   ["Net sales", m.sales],
   ["Direct cost", -m.cost],
   ["Expenses", -m.expenses],
   ["Payroll expense", -m.payrollExpense],
 ]
   .map(
     ([n, v]) => `<div class="row">${n}<strong>${money(v || 0)}</strong></div>`,
   )
   .join("")}
 <div class="row result">Estimated ${m.profit < 0 ? "loss" : "profit"}<b>${money(Math.abs(m.profit))}</b></div><small>${m.missing ? m.missing + " items have zero or missing costs." : "Based on recorded costs."}</small></section></div>
 <div class="charts"><section class="card">${head("Top sales by item or category")}${breakdown(m.orders)}</section><section class="card list">${head("Low stock now", btn("Inventory", "page:Inventory", "arrow-up-right", "link"))}${table(
   ["Item", "Available", "Minimum"],
   low.map((s) => [esc(s.name), available(data, s), s.min]),
 )}</section></div><section class="card list">${head("Payment breakdown", btn("All receipts", "drill:Collections", "arrow-right", "link"))}${table(
   ["Method", "Entries", "Collected"],
   Object.entries(Object.groupBy(m.receipts, (p) => p.method || "Cash")).map(
     ([k, v]) => [esc(k), v.length, money(sum(v, (p) => p.amount))],
   ),
 )}</section>`;
}
Object.assign(actions, {
  period: (n) => {
    period = +n;
    from = to = null;
    render();
  },
  chart: (k) => {
    chartMode = k;
    render();
    animate($(".trend svg"), { opacity: 0.6 });
  },
  stage: (i) =>
    show(
      statuses[i],
      ordersTable(data.orders.filter((o) => o.status === statuses[i])),
    ),
  daily: (d) => {
    const m = dayMetrics(d);
    show(
      fmt(d),
      head("Sales " + money(m.sales)) +
        ordersTable(m.orders) +
        head("Collections " + money(m.collections)) +
        table(
          ["Customer", "Method", "Received"],
          m.receipts.map((p) => [
            customer(p),
            esc(p.method || "Cash"),
            money(p.amount),
          ]),
        ),
    );
  },
  balances: () => {
    modal.close();
    actions.drill("Outstanding");
  },
  drill: (k) => {
    if (k === "debt") {
      show(
        "Outstanding today",
        ordersTable(
          active(data).filter((o) => due(o) > 0),
          true,
        ) +
          head(
            "Opening balances remaining",
            btn("Open report", "balances", "file-text", "link"),
          ) +
          table(
            ["Customer", "Amount"],
            data.customers
              .filter((c) => c.opening)
              .map((c) => [
                esc(c.name),
                money(
                  c.opening -
                    sum(
                      (c.recoveries || []).filter(confirmed),
                      (p) => p.amount,
                    ),
                ),
              ]),
          ),
      );
      return;
    }
    from = day(1 - period);
    to = day();
    reportType = k;
    actions.page("Reports");
  },
  definitions: () =>
    show(
      "How totals work",
      `<div class="help"><b>Net sales</b><p>Orders and counter sales after discounts, by creation date. Includes unpaid work. Excludes cancelled orders and all quotations.</p><b>Collections</b><p>Confirmed payments by receipt date, including advances and recoveries. Existing receipts from the previous version are treated as confirmed.</p><b>Outstanding</b><p>All unpaid orders and opening balances today, less receipts. Production and low stock also show current counts.</p><b>Expenses & estimated result</b><p>Sales less recorded direct costs, operating expenses and payroll posted during the period. Payroll excludes advance recovery. Older salaries use the payment date if no posting date exists. See Salaries for actual payouts. Avoid entering payroll or material costs again as expenses. Missing costs can overstate profit.</p><b>Period</b><p>Calendar days including today, compared with the previous equal period. Older records without channel labels count as workshop orders. Select a day in the chart to see its transactions.</p></div>`,
    ),
});
// Put a printable copy in normal page flow so long dialogs can span pages.
window.addEventListener("beforeprint", () => {
  if (!modal.open) return;
  document.getElementById("printDocument")?.remove();
  const paper = document.createElement("div");
  paper.id = "printDocument";
  for (const el of ($("#sharePaper")?.content || modal).children)
    paper.append(el.cloneNode(true));
  for (const el of paper.querySelectorAll("button, .tools, #error, .internal"))
    el.remove();
  document.body.append(paper);
});
window.addEventListener("afterprint", () =>
  document.getElementById("printDocument")?.remove(),
);
modal.oncancel = (e) => {
  if (busy) {
    e.preventDefault();
    return;
  }
  dismissToast();
  if (returnTo) {
    e.preventDefault();
    returnTo();
  }
};
function show(title, content) {
  dismissToast();
  returnTo = null;
  modal.scrollTop = 0;
  modal.innerHTML =
    head(esc(title), btn("", "close", "x", "plain")) +
    content +
    '<p id="error" role="alert" aria-live="polite"></p>';
  if (!modal.open) {
    modal.showModal();
    animate(modal, { opacity: 0.6 });
  }
  icons();
  modal.scrollTop = 0;
}
function fail(error) {
  const message = errorMessage(error);
  if (modal.open && $("#error")) $("#error").textContent = message;
  const title =
    error?.status === 409
      ? "Review changes"
      : error?.status === 401
        ? "Sign-in required"
        : error?.status >= 500
          ? "Check the server"
          : undefined;
  if (!modal.open || !$(".review") || error?.status)
    toast(message, true, title);
}
function save(fn, after, message) {
  return post(
    "save",
    () => {
      const copy = structuredClone(data);
      fn(copy);
      return { data: copy, rev };
    },
    after,
    message || "Changes saved.",
  );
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
      obj[el.name] =
        el.type === "checkbox"
          ? el.checked
          : el.type === "number"
            ? +el.value
            : el.value.trim();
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
    const messages = {
      "Delete item": "Item moved to Catalog → Deleted items.",
      "Record payment": "Payment recorded. The outstanding balance is updated.",
      Restore: "Item restored.",
      Archive: "Item archived. Existing invoices are unchanged.",
      "Receive stock": "Stock received. Inventory and costs are updated.",
      "Void expense": "Expense voided. Its history is preserved.",
    };
    const byForm = {
      "New customer":
        "Customer added. You can select this account in checkout.",
      "Edit customer": "Customer details updated.",
      "Record expense": "Expense recorded in the ledger and reports.",
      "Edit expense": "Expense updated. Its previous details are retained.",
      "Add employee": "Employee added to Team.",
      "Edit employee": "Employee details updated.",
      "Add supplier": "Supplier added for stock receipts.",
    };
    save((d) => fn(d, v), after, messages[label] || byForm[title]);
  };
}
const match = (...values) =>
  values.join(" ").toLowerCase().includes(search.toLowerCase());
function list(title, action, cols, rows) {
  return `<section class="card list">${head(title, action)}<div class="search"><input id="search" aria-label="Search records" placeholder="Search records…" value="${esc(search)}"></div>${table(cols, rows)}</section>`;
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
import { labelsFor, labelKinds, addLabel, sheetCategories } from "./model.js";
const catalogActions = (s, tree = false) =>
  '<div class="tools itemActions">' +
  btn("Edit", (tree ? "treeEdit:" : "item:") + s.id, "pencil", "link") +
  (tree
    ? ""
    : btn(s.archived ? "Restore" : "Archive", "archive:" + s.id, "", "link")) +
  deleteButton(s, tree) +
  "</div>";
const deleteButton = (s, tree = false) =>
  btn(
    "Delete",
    (tree ? "treeDelete:" : "removeItem:") + s.id,
    "trash-2",
    "link deleteItem",
  );
actions.treeEdit = (id) => actions.item(id);
function catalogTree() {
  const groups = new Map();
  const operations = labelsFor(data, "operation");
  for (const key of [...labelsFor(data, "category"), ...operations])
    groups.set(key, []);
  for (const item of data.stock) {
    if (item.deletedOn) continue;
    const key = item.category || "Uncategorized";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  const names = Array.from(groups.keys()).sort(
    (a, b) => Number(!groups.get(a).length) - Number(!groups.get(b).length),
  );
  const old = $(".catalogTree");
  const selected = Math.max(
    0,
    names.indexOf(old?.querySelector("[aria-pressed=true] span")?.textContent),
  );
  const buttons = names
    .map(
      (group, i) =>
        '<button type="button" aria-pressed="' +
        (selected === i) +
        '" aria-controls="group' +
        i +
        '" data-action="browseGroup:' +
        i +
        '">' +
        icon(operations.includes(group) ? "wrench" : "folder", 16) +
        "<span>" +
        esc(group) +
        "</span><b>" +
        groups.get(group).length +
        "</b></button>",
    )
    .join("");
  const panels = names
    .map((group, i) => {
      const items = groups.get(group);
      const children = labelsFor(data, "subcategory", group);
      if (items.some((s) => !s.subcategory)) children.push("");
      const count = items.length + (items.length === 1 ? " item" : " items");
      return (
        '<section class="groupPanel" id="group' +
        i +
        '" ' +
        (i === selected ? "" : "hidden") +
        ">" +
        '<div class="groupTitle"><h3>' +
        esc(group) +
        "</h3><span>" +
        count +
        "</span></div>" +
        (children
          .map((child) => {
            const rows = items.filter((s) => (s.subcategory || "") === child);
            return (
              (child || children.length > 1
                ? "<h4>" +
                  esc(child || "Other items") +
                  " · " +
                  rows.length +
                  "</h4>"
                : "") +
              (rows
                .map(
                  (s) =>
                    '<div class="browseItem"><div><strong>' +
                    esc(s.name) +
                    "</strong><small>" +
                    [s.type, s.productType, s.sku, s.archived ? "Archived" : ""]
                      .filter(Boolean)
                      .map(esc)
                      .join(" · ") +
                    "</small></div>" +
                    '<div class="groupRate">' +
                    money(s.rate) +
                    "<small>per " +
                    esc(s.unit) +
                    "</small></div>" +
                    catalogActions(s, true) +
                    "</div>",
                )
                .join("") || "<p>No items in this subcategory.</p>")
            );
          })
          .join("") ||
          "<p>No items yet. Choose this category when adding an item below.</p>") +
        "</section>"
      );
    })
    .join("");
  return (
    '<details class="card catalogTree" ' +
    (old?.open ? "open" : "") +
    "><summary>" +
    icon("folders", 19) +
    "<span>Browse by category</span>" +
    icon("chevron-down", 17) +
    "</summary>" +
    '<div class="catalogExplorer"><div class="groupRail" role="group" aria-label="Categories">' +
    buttons +
    "</div>" +
    options(
      "mobileGroup",
      "Category",
      names.map((n, i) => [i, n + " (" + groups.get(n).length + ")"]),
      selected,
    ) +
    panels +
    "</div></details>"
  );
}
actions.browseGroup = (i) => {
  const root = $(".catalogTree");
  root
    .querySelectorAll(".groupRail button")
    .forEach((b, j) => b.setAttribute("aria-pressed", j === +i));
  root.querySelector("[name=mobileGroup]").value = i;
  root.querySelectorAll(".groupPanel").forEach((panel, j) => {
    panel.hidden = j !== +i;
    if (!panel.hidden) panel.scrollTop = 0;
  });
};
document.addEventListener("change", (e) => {
  if (e.target.name === "mobileGroup") actions.browseGroup(e.target.value);
});

function deletedCatalog() {
  const removed = data.stock.filter((s) => s.deletedOn);
  if (!removed.length) return "";
  return (
    '<details class="card deletedCatalog" ' +
    ($(".deletedCatalog")?.open ? "open" : "") +
    "><summary>" +
    icon("trash-2", 17) +
    "<span>Deleted items (" +
    removed.length +
    ")</span>" +
    icon("chevron-down", 17) +
    "</summary>" +
    table(
      ["Item", "Type", "Deleted", ""],
      removed.map((s) => [
        esc(s.name) + "<small>" + esc(s.sku) + "</small>",
        esc(s.type),
        fmt(s.deletedOn),
        btn("Restore", "restoreItem:" + s.id, "undo-2"),
      ]),
    ) +
    "</details>"
  );
}
actions.removeItem = (id) => {
  const item = find("stock", id);
  if (limited || !item || item.deletedOn) return;
  const fromHistory = modal.open && !!$("dialog .moveTable");
  const refs = [...data.quotes, ...(data.approvals || [])].filter(
    (q) => q.status === "Pending" && q.lines.some((l) => l.item === item.id),
  ).length;
  edit(
    "Delete item?",
    '<div class="wide deleteNotice"><h3>' +
      esc(item.name) +
      "</h3><p>" +
      [
        item.sku,
        item.type,
        item.type !== "Service"
          ? available(data, item) + " " + item.unit + " on hand"
          : "",
      ]
        .filter(Boolean)
        .map(esc)
        .join(" · ") +
      "</p><p>This hides the item from checkout and active lists. Past bills and stock history stay intact. Restore it from Catalog → Deleted items.</p>" +
      (refs
        ? "<p><b>" +
          refs +
          " pending record(s) need this item restored before approval.</b></p>"
        : "") +
      "</div>" +
      btn("Cancel", "close"),
    (d) => setItemDeleted(d, +id, true),
    null,
    "Delete item",
  );
  if (fromHistory) returnTo = () => actions.stockCard(id);
  $("dialog form .primary").classList.add("confirmDelete");
  $('dialog form [data-action="close"]').focus();
};
actions.treeDelete = actions.removeItem;
actions.restoreItem = (id) => {
  const s = find("stock", id);
  if (limited || !s?.deletedOn) return;
  edit(
    "Restore item",
    '<p class="wide">Restore ' +
      esc(s.name) +
      (s.wasArchived ? " to archived items?" : " to the active catalog?") +
      "</p>" +
      btn("Cancel", "close"),
    (d) => setItemDeleted(d, +id, false),
    null,
    "Restore",
  );
};
const inventory = () =>
  catalogTree() +
  deletedCatalog() +
  list(
    "Products & services",
    '<div class="catalogButtons">' +
      btn("Categories & types", "catalogSetup", "tags") +
      btn("New sheet", "newSheet", "layers") +
      btn("New product", "newProduct", "package") +
      btn("New hardware", "newHardware", "wrench") +
      btn("New material", "newMaterial", "boxes") +
      btn("New service", "newService", "clock", "primary") +
      "</div>",
    ["Name / Category", "Type", "SKU", "Rate", "Cost", "Available", ""],
    data.stock
      .filter((s) => !s.deletedOn)
      .filter((s) =>
        match(
          s.name,
          s.type,
          s.sku,
          s.category,
          s.productType,
          s.subcategory,
          s.grade,
          s.thickness,
          s.colour,
          s.finish,
          s.serviceDetails,
          s.machine,
          s.archived ? "Archived" : "",
        ),
      )
      .map((s) => [
        esc(s.name) +
          "<small>" +
          esc(
            [s.category, s.subcategory, s.productType]
              .filter(Boolean)
              .join(" · "),
          ) +
          "</small>",
        s.archived ? "Archived" : esc(s.type),
        esc(s.sku),
        money(s.rate) + " / " + esc(s.unit),
        money(s.cost),
        s.type === "Service" ? "—" : available(data, s) + " " + esc(s.unit),
        catalogActions(s),
      ]),
  );
actions.archive = (id) => {
  const s = find("stock", id);
  if (limited || !s || s.deletedOn) return;
  edit(
    s.archived ? "Restore item" : "Archive item",
    '<p class="wide">' +
      esc(s.name) +
      (s.archived
        ? " will be available in new sales."
        : " will be hidden from checkout. Existing bills and inventory history will stay on file.") +
      "</p>",
    (d) => {
      Object.assign(
        d.stock.find((x) => x.id === +id),
        { archived: !s.archived, updatedOn: day() },
      );
    },
    null,
    s.archived ? "Restore" : "Archive",
  );
};
actions.catalogSetup = (kind, context = null) => {
  const fixed = !!kind;
  const initial = kind || "category";
  const fromOrder = context === "checkout";
  if (limited) return;
  const orderMode = fromOrder ? cart.mode : "";
  const preferred = fromOrder
    ? orderMode === "hardware"
      ? "Hardware"
      : cart.category
    : "";
  const parents = fromOrder
    ? filterParents(orderMode)
    : [
        ...new Set([
          ...labelsFor(data, "category"),
          ...labelsFor(data, "operation"),
        ]),
      ];
  let saved;
  edit(
    fixed ? "New " + labelKinds[initial].toLowerCase() : "Categories & types",
    (fixed
      ? '<input type="hidden" name="kind" value="' + initial + '">'
      : options("kind", "Add to", Object.entries(labelKinds), initial)) +
      '<div id="parentField">' +
      options(
        "parent",
        "Parent category",
        [["", "Choose category"], ...parents],
        preferred,
      ) +
      "</div>" +
      field("name", fixed ? labelKinds[initial] + " name" : "Name") +
      '<p class="wide" id="currentLabels"></p>' +
      (fromOrder
        ? '<p class="wide">Save this label, then use Add new to create a matching item.</p>'
        : ""),
    (d, v) => {
      saved = { name: addLabel(d, v.kind, v.name, v.parent), parent: v.parent };
    },
    fromOrder
      ? () => {
          if (initial === "subcategory") {
            cart.category = orderMode === "hardware" ? "" : saved.parent;
            cart.subcategory = saved.name;
            cart.productType = "";
          } else if (initial === "productType") cart.productType = saved.name;
          checkout();
        }
      : null,
    "Save " + (fixed ? labelKinds[initial].toLowerCase() : "label"),
  );
  if (fromOrder) returnTo = checkout;
  const f = $("dialog form").elements;
  function update() {
    const child = f.kind.value === "subcategory";
    $("#parentField").hidden = !child;
    f.parent.required = child;
    $("#currentLabels").textContent =
      child && !f.parent.value
        ? "Choose the category this subcategory belongs to."
        : labelsFor(data, f.kind.value, f.parent.value).join(" · ") ||
          "No saved entries yet.";
  }
  f.kind.onchange = f.parent.onchange = update;
  update();
};
const catalogEntries = {
  product: {
    type: "Product",
    name: "product",
    unit: "piece",
    icon: "package",
    hint: "Stock and selling price",
  },
  sheet: {
    type: "Material",
    name: "sheet",
    unit: "sheet",
    icon: "layers",
    hint: "Full sheet and cut rates",
  },
  hardware: {
    type: "Product",
    name: "hardware",
    unit: "piece",
    category: "Hardware",
    icon: "wrench",
    hint: "Hardware sold by piece",
  },
  material: {
    type: "Material",
    name: "material",
    unit: "",
    icon: "boxes",
    hint: "Other stock and units",
  },
  service: {
    type: "Service",
    name: "service",
    unit: "hour",
    icon: "timer",
    hint: "Hourly rate and duration",
  },
};
function addEntry(kind, fromOrder = false) {
  if (limited) return;
  const entry = catalogEntries[kind];
  const defaults = { unit: entry.unit, category: entry.category || "" };
  const c = fromOrder ? cart : null;
  if (c) {
    const service = entry.type === "Service";
    const category = c.mode === "hardware" ? "Hardware" : c.category;
    const compatible = service ? c.mode === "service" : c.mode !== "service";
    if (compatible) {
      if (
        category &&
        (!entry.category || entry.category === category) &&
        (service ||
          ((kind === "sheet"
            ? category !== "Hardware"
            : !sheetCategories.includes(category)) &&
            (kind !== "material" || category !== "Hardware")))
      )
        defaults.category = category;
      if (defaults.category === category && category && c.subcategory)
        defaults.subcategory = c.subcategory;
      if (!category && c.subcategory) {
        const matches = filterParents(
          service
            ? "service"
            : kind === "sheet"
              ? "full"
              : kind === "hardware"
                ? "hardware"
                : kind === "material"
                  ? "other"
                  : "goods",
        ).filter((parent) =>
          labelsFor(data, "subcategory", parent).includes(c.subcategory),
        );
        if (matches.length === 1) {
          defaults.category = matches[0];
          defaults.subcategory = c.subcategory;
          if (sheetCategories.includes(defaults.category))
            defaults.unit = "sheet";
        }
      }
      if (!service && c.productType) defaults.productType = c.productType;
    }
  }
  const after = c
    ? () => {
        const item = data.stock.at(-1);
        checkout();
        actions.add(item.id);
      }
    : null;
  actions.item(null, after, entry.type, kind === "sheet", null, {
    kind,
    defaults,
  });
  if (c) returnTo = checkout;
}
actions.newProduct = () => addEntry("product");
actions.newSheet = () => addEntry("sheet");
actions.newHardware = () => addEntry("hardware");
actions.newMaterial = () => addEntry("material");
actions.newService = () => addEntry("service");
function catalogChoices() {
  return (
    '<div class="entryChoices">' +
    Object.entries(catalogEntries)
      .map(([key, entry]) =>
        btn(
          "<span>" +
            entry.name[0].toUpperCase() +
            entry.name.slice(1) +
            "<small>" +
            entry.hint +
            "</small></span>",
          "orderEntry:" + key,
          entry.icon,
        ),
      )
      .join("") +
    "</div>"
  );
}
actions.orderEntry = (kind) => addEntry(kind, true);
function classification(
  key,
  kind,
  value,
  parent = "",
  label = labelKinds[kind],
) {
  return (
    options(
      key,
      label,
      [
        ["", "None"],
        ...labelsFor(data, kind, parent),
        ["__create", "+ New " + label.toLowerCase()],
      ],
      value,
    ) +
    '<label class="createLabel" hidden>New ' +
    label.toLowerCase() +
    '<input name="new' +
    key +
    '" maxlength="70" disabled></label>'
  );
}
const balance = (c) =>
  round(
    (c.opening || 0) +
      sum(
        active(data).filter((o) => o.customer === c.id),
        due,
      ) -
      sum((c.recoveries || []).filter(confirmed), (r) => r.amount),
  );
function record(k, id, title, fields, validate, after) {
  const x = find(k, id) || {};
  edit(
    title,
    field("name", "Name", x.name) + fields(x),
    (d, v) => {
      check(v.name, "Name is required.");
      validate?.(d, v);
      v.updatedOn = day();
      if (!id) v.createdOn = day();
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
  item: (
    id,
    after,
    initialType,
    asSheet = false,
    preset = null,
    creation = null,
  ) => {
    if (limited || (id && find("stock", id)?.deletedOn)) return;
    const entry = catalogEntries[creation?.kind];
    const creating = !!(entry || preset);
    const s = find("stock", id) || preset || creation?.defaults || {},
      baseType = s.type || initialType || "Product";
    let code = +id || next(data.stock);
    while (
      data.stock.some(
        (x) => x.id !== +id && x.sku?.toLowerCase() === "wf" + code,
      )
    )
      code++;
    const unitFor = (t) =>
      t === "Service" ? "hour" : t === "Material" ? "sheet" : "piece";
    const selected =
      creation?.kind === "material" ? "" : s.unit || unitFor(baseType);
    const title = entry
      ? "New " + entry.name
      : preset
        ? "New service preset"
        : id
          ? "Edit item"
          : initialType === "Service"
            ? "New service"
            : asSheet
              ? "New sheet"
              : initialType === "Product"
                ? "New product"
                : "Add item";
    show(
      title,
      `<form id="catalogForm">
    ${field("name", entry ? entry.name[0].toUpperCase() + entry.name.slice(1) + " name" : "Name", s.name)}${creating ? '<input type="hidden" name="type" value="' + baseType + '">' : options("type", "Type", ["Product", "Material", "Service"], baseType)}
    ${field("sku", "SKU / variant code", s.sku || "WF" + code)}
    ${options("unit", "Billing unit", creation?.kind === "hardware" ? ["piece"] : asSheet ? ["sheet"] : creation?.kind === "material" ? [["", "Choose a unit"], ...units.filter((u) => u !== "sheet")] : [...new Set([...units, selected])], selected)}
    <div class="wide fields" id="specific"></div>
    ${num("rate", "Selling rate", s.rate)}${num("cost", "Cost per unit", s.cost)}
    <output id="hourlyCharge" class="wide" hidden></output><div class="wide">${optional("notes", "Short note", s.notes)}</div>
    <label class="check wide" hidden id="duplicateWarning"><input type="checkbox" name="duplicate">This name exists. Keep a separate item with a different SKU.</label>
    <button class="primary">Save ${preset ? "preset" : entry?.name || "item"}</button>${preset ? '<button name="morePresets" type="submit">Save & add another</button>' : ""}</form>`,
    );
    const form = $("#catalogForm"),
      f = form.elements;
    let lastType = baseType;
    const drafts = { [baseType]: { ...s } };
    f.unit.required = true;
    function previewHour() {
      const output = $("#hourlyCharge");
      const hourly = f.type.value === "Service" && f.unit.value === "hour";
      output.hidden = !hourly;
      if (!hourly) return;
      const minutes = +f.defaultMinutes.value,
        rate = +f.rate.value;
      output.textContent =
        minutes > 0 && Number.isInteger(minutes) && rate > 0
          ? durationText(minutes) +
            " at " +
            money(rate) +
            " / hour = " +
            money(round(rate * (minutes / 60)))
          : "Enter an hourly rate and duration in minutes. You can change the duration on each order.";
    }
    form.addEventListener("input", () => {
      if (f.defaultMinutes) previewHour();
    });

    function remember() {
      const obj = (drafts[lastType] ??= {});
      for (const el of $("#specific").querySelectorAll("[name]"))
        obj[el.name] = el.value;
    }
    function sync() {
      const kind = f.type.value,
        unit = f.unit.value,
        service = kind === "Service",
        sheet = unit === "sheet";
      const x = drafts[kind] || {};
      f.rate.parentElement.firstChild.textContent = service
        ? unit === "hour"
          ? "Rate per hour (Rs)"
          : "Standard rate / " + unit
        : sheet
          ? "Full sheet rate"
          : unit
            ? "Selling rate / " + unit
            : "Selling rate";
      f.cost.parentElement.firstChild.textContent =
        service && unit === "hour" ? "Cost per hour (Rs)" : "Cost per unit";
      f.rate.min = service ? "0.01" : "0";
      const child = x.category
        ? classification(
            "subcategory",
            "subcategory",
            x.subcategory,
            x.category,
          )
        : ' <small class="categoryGuide">Choose a ' +
          (service ? "service type" : "category") +
          " to add a subcategory.</small>";
      $("#specific").innerHTML = service
        ? classification("category", "operation", x.category) +
          child +
          (unit === "hour"
            ? '<label>Default duration (minutes)<input type="number" name="defaultMinutes" min="1" max="999999" step="1" required value="' +
              esc(x.defaultMinutes ?? 60) +
              '"></label>'
            : ["running foot", "sheet"].includes(unit)
              ? ""
              : num(
                  "defaultQty",
                  "Default quantity (" + esc(unit) + ")",
                  x.defaultQty ?? 1,
                )) +
          optional("machine", "Expected machine", x.machine) +
          '<div class="wide">' +
          optional("serviceDetails", "Service details", x.serviceDetails) +
          "</div>"
        : (creation?.kind === "hardware"
            ? options("category", "Category", ["Hardware"], "Hardware")
            : classification("category", "category", x.category)) +
          child +
          classification(
            "productType",
            "productType",
            x.productType,
            "",
            sheet ? "Sheet type" : "Product type",
          ) +
          num("qty", "Total received", x.qty).replace(
            'step=".01"',
            'step=".0001"',
          ) +
          (id && s.type !== "Service"
            ? optional("countReason", "Quantity correction reason")
            : "") +
          num("min", "Low stock threshold", x.min) +
          (sheet
            ? num("width", "Sheet width (ft)", x.width ?? 4) +
              num("length", "Sheet length (ft)", x.length ?? 8) +
              num("areaRate", "Cut rate / sq ft", x.areaRate)
            : "") +
          (x.category === "Hardware"
            ? ""
            : optional("grade", "Grade / material", x.grade) +
              optional("thickness", "Thickness with unit", x.thickness)) +
          optional("finish", "Finish", x.finish) +
          optional("colour", "Colour", x.colour);
      for (const el of $("#specific").querySelectorAll("[name]"))
        if (x[el.name] != null) el.value = x[el.name];
      if (creation?.kind === "material" || asSheet) {
        for (const option of Array.from(f.category.options)) {
          if (
            option.value === "Hardware" ||
            (!asSheet && sheetCategories.includes(option.value))
          )
            option.remove();
        }
      }
      toggle();
      previewHour();
      lastType = kind;
    }
    function toggle() {
      for (const select of $("#specific").querySelectorAll("select")) {
        const input = f["new" + select.name];
        if (!input) continue;
        input.disabled = input.parentElement.hidden =
          select.value !== "__create";
        input.required = !input.disabled;
      }
    }
    f.type.onchange = () => {
      remember();
      f.unit.value = unitFor(f.type.value);
      sync();
    };
    f.unit.onchange = () => {
      remember();
      const x = drafts[lastType];
      if (
        (x.category === "Hardware" && f.unit.value !== "piece") ||
        (sheetCategories.includes(x.category) && f.unit.value !== "sheet")
      )
        x.category = "";
      sync();
    };
    $("#specific").onchange = (e) => {
      if (e.target.name === "category") {
        remember();
        drafts[lastType].subcategory = "";
        drafts[lastType].newsubcategory = "";
        const category = e.target.value;
        if (category === "Hardware") f.unit.value = "piece";
        if (sheetCategories.includes(category)) f.unit.value = "sheet";
        sync();
      } else toggle();
    };
    function warn() {
      const value = f.name.value.trim().toLowerCase();
      const duplicate = data.stock.some(
        (x) => x.id !== +id && x.name.trim().toLowerCase() === value,
      );
      $("#duplicateWarning").hidden = !duplicate;
      f.duplicate.required = duplicate;
      f.duplicate.checked = false;
    }
    f.name.oninput = warn;
    sync();
    form.onsubmit = (e) => {
      e.preventDefault();
      const v = values(form);
      save(
        (d) => {
          check(v.name && v.sku, "Name and SKU are required.");
          const service = v.type === "Service";
          for (const key of ["category", "subcategory", "productType"]) {
            if (v[key] === "__create")
              v[key] = addLabel(
                d,
                service && key === "category" ? "operation" : key,
                v["new" + key],
                v.category,
              );
            delete v["new" + key];
          }
          if (!v.category) v.subcategory = "";
          delete v.duplicate;
          delete v.morePresets;
          const updated = {
            ...s,
            ...v,
            updatedOn: day(),
            ...(!id ? { createdOn: day() } : {}),
            id: id ? +id : next(d.stock),
          };
          for (const key of service
            ? ["productType", "grade", "thickness", "finish", "colour"]
            : ["machine", "serviceDetails"])
            delete updated[key];
          if (updated.unit !== "sheet" || service)
            for (const key of ["width", "length", "areaRate"])
              delete updated[key];
          if (!service || updated.unit !== "hour")
            delete updated.defaultMinutes;
          if (
            !service ||
            ["hour", "running foot", "sheet"].includes(updated.unit)
          )
            delete updated.defaultQty;
          if (service) updated.qty = updated.min = 0;
          if (id && s.type !== "Service" && !service && updated.qty !== s.qty) {
            const corrected = updated.qty;
            updated.qty = s.qty;
            correctStock(
              d,
              updated,
              Math.round((available(d, s) + corrected - s.qty) * 1e4) / 1e4,
              v.countReason,
              rev + 1,
            );
          }
          delete updated.countReason;
          if (id) d.stock[d.stock.findIndex((r) => r.id === +id)] = updated;
          else d.stock.push(updated);
        },
        e.submitter?.name === "morePresets"
          ? () => actions.preset(data.stock.at(-1).id)
          : after,
        v.name + (id ? " updated in Catalog." : " added to Catalog."),
      );
    };
  },
  person: (id, after) =>
    record(
      "customers",
      id,
      id ? "Edit customer" : "New customer",
      (x) =>
        field("phone", "Phone", x.phone, "tel", "optional") +
        num("opening", "Opening balance", x.opening),
      (d, v) =>
        check(
          v.opening >=
            sum(
              (find("customers", id)?.recoveries || []).filter(confirmed),
              (p) => p.amount,
            ),
          "Opening balance must cover receipts already recorded.",
        ),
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
          ...data.stock
            .filter((s) => !s.deletedOn)
            .map((x) => [x.name, "item:" + x.id]),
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
            .filter(
              (s) =>
                !s.archived &&
                s.type !== "Service" &&
                available(data, s) <= s.min,
            )
            .map((s) => [esc(s.name), available(data, s)]),
        ) +
        head("Overdue orders") +
        ordersTable(
          active(data).filter((o) => o.due < day() && o.status !== "Delivered"),
        ),
    ),
});
let requestTab = "Pending";
const requests = () => data.approvals || [];
const pendingCount = () =>
  requests().filter((r) => r.status === "Pending").length;
function approvalLabel(count) {
  return (
    'Approvals<span class="requestCount" ' +
    (count ? "" : "hidden") +
    ">" +
    count +
    "</span>"
  );
}
const requestName = (r) =>
  r.newCustomer ? esc(r.newCustomer.name) : customer(r);
const requestKind = (r) =>
  r.kind === "Sale"
    ? "Counter sale"
    : r.serviceJob
      ? "Service job"
      : "Pickup order";
const requestInfo = (r) =>
  '<div class="requestInfo"><strong>' +
  requestKind(r) +
  " · " +
  requestName(r) +
  "</strong>" +
  (r.newCustomer ? " · New customer" : "") +
  (r.customerPhone ? " · " + esc(r.customerPhone) : "") +
  "<p>" +
  (limited ? "Submitted" : "Submitted by " + name("staff", r.createdBy)) +
  " · " +
  fmt(r.date) +
  (r.kind === "Order" ? " · Pickup " + fmt(r.due) : "") +
  "</p>" +
  (r.notes ? "<p>" + esc(r.notes) + "</p>" : "") +
  "</div>";
function requestPanel() {
  const pending = requestTab === "Pending";
  const rows = requests().filter((r) => pending === (r.status === "Pending"));
  return (
    '<section class="card list approvalPanel">' +
    head(
      limited ? "My requests" : "Staff requests",
      btn("Refresh", "retrySync", "refresh-cw"),
    ) +
    '<div class="tools">' +
    btn(
      "Pending (" + pendingCount() + ")",
      "requests:Pending",
      "",
      pending ? "primary" : "",
    ) +
    btn("History", "requests:History", "", pending ? "" : "primary") +
    "</div>" +
    "<p>" +
    (pending
      ? "Only approved requests affect sales, profit or stock. Payments need separate confirmation."
      : "Approved and rejected requests, including the final decision date.") +
    "</p>" +
    (rows.length
      ? table(
          [
            "Request",
            ...(limited ? [] : ["Staff"]),
            "Customer",
            "Items",
            "Total",
            pending ? "Submitted" : "Decision",
            "",
          ],
          rows.map((r) => [
            "<b>#" + r.id + "</b><small>" + requestKind(r) + "</small>",
            ...(limited ? [] : [name("staff", r.createdBy)]),
            requestName(r),
            items(r),
            money(total(r)),
            pending
              ? fmt(r.date)
              : badge(r.status) + "<small>" + fmt(r.decidedOn) + "</small>",
            btn(
              pending && !limited ? "Review" : "View",
              "requestDetail:" + r.id,
              "chevron-right",
              "link",
            ),
          ]),
        )
      : '<div class="noRequests">' +
        icon("inbox", 19) +
        (pending ? "No requests waiting for approval." : "No decisions yet.") +
        "</div>") +
    "</section>"
  );
}
actions.requests = (tab) => {
  requestTab = tab;
  render();
};
actions.requestDetail = (id) => {
  const r = find("approvals", id);
  if (!r) return;
  if (!limited && r.status === "Pending") {
    cart = {
      ...structuredClone(r),
      approvalId: r.id,
      customer: r.newCustomer ? -1 : r.customer,
      amount: 0,
      method: "Cash",
    };
    review();
    return;
  }
  show(
    "Request #" + r.id + " · " + r.status,
    '<section class="requestDetail">' +
      requestInfo(r) +
      lineTable(r) +
      head("Total " + money(total(r))) +
      (r.status === "Pending"
        ? "<p>Waiting for admin approval. No invoice, stock movement or payment has been posted.</p>"
        : "<p>" +
          r.status +
          " · " +
          fmt(r.decidedOn) +
          (r.reason ? " · " + esc(r.reason) : "") +
          "</p>" +
          (r.orderId
            ? btn(
                "Open invoice #" + r.orderId,
                "requestOrder:" + r.id,
                "receipt",
              )
            : "")) +
      "</section>",
  );
};
actions.requestOrder = (id) => {
  const r = find("approvals", id);
  if (r?.orderId) actions.order(r.orderId, () => actions.requestDetail(id));
};
actions.rejectRequest = (id) => {
  const r = find("approvals", id);
  if (limited || r?.status !== "Pending") return;
  show(
    "Reject request #" + r.id + "?",
    requestInfo(r) +
      "<form>" +
      optional("reason", "Reason visible to staff") +
      '<button class="primary confirmDelete">Reject request</button></form>',
  );
  returnTo = () => actions.requestDetail(id);
  $("dialog form").onsubmit = (e) => {
    e.preventDefault();
    post(
      "ticket",
      {
        rev,
        ticket: {
          kind: "RejectStaff",
          id: r.id,
          reason: values(e.target).reason,
        },
      },
      null,
      "Request rejected",
    );
  };
};
pages.Approvals = ["clipboard-check", requestPanel];

let checkingRequests = false;
async function checkRequests() {
  const ready = () =>
    actor &&
    data &&
    !busy &&
    !modal.open &&
    !document.hidden &&
    navigator.onLine &&
    syncInfo().status === "Synced" &&
    !syncInfo().pending;
  if (checkingRequests || !ready()) return;
  checkingRequests = true;
  try {
    const status = await remote("revision");
    if (!ready() || status?.actor !== actor || status.rev === rev) return;
    const count = $("nav .requestCount");
    if (count) {
      count.textContent = status.pending;
      count.hidden = !status.pending;
    }
    // Refresh only the queue, never replace a form or pending local work.
    if (page === "Approvals" || (limited && page === "Orders" && !search))
      await actions.retrySync();
  } catch {
    // Normal offline and session handling remains with the sync monitor.
  } finally {
    checkingRequests = false;
  }
}
setInterval(checkRequests, 15000);

let cart;
const optional = (k, t, v = "") =>
  field(k, t + " (optional)", v, "text", "optional");
const lineInfo = (l) =>
  [
    l.category,
    l.subcategory,
    l.machine,
    l.linear ? l.count + " × " + l.length + " ft" : "",
    l.sheetWidth ? "Sheet " + l.sheetWidth + " × " + l.sheetLength + " ft" : "",
    l.thickness,
    l.productType,
    l.grade,
    l.finish,
    l.colour,
    l.dimensions ? `${l.count} × ${l.width} × ${l.length} ft` : "",
    l.external ? "Customer material" : "",
    l.details,
    l.notes,
  ]
    .filter(Boolean)
    .map(esc)
    .join(" · ");
const labelFor = (c) =>
  c.serviceJob
    ? "Cutting and Modification Services"
    : c.kind === "Sale"
      ? "Counter sale"
      : c.kind === "Quotation"
        ? c.revisionOf
          ? "Revise quotation #" + c.revisionOf
          : "New quotation"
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
     : `<div class="tabs">${c.kind === "Order" ? "" : btn("Walk-in", "buyer:walk", "", "" + (!c.named ? "on" : ""))}${c.kind === "Order" ? "" : btn("Saved customer", "buyer:named", "", c.named ? "on" : "")}</div>
 ${c.named ? `<div class="combo"><input autocomplete="off" id="buyerSearch" aria-label="Search customers" aria-controls="matches" aria-expanded="false" placeholder="Search by name or phone" value="${esc(selected?.name)}">${btn("", "suggest", "chevron-down", "plain").replace('aria-label="suggest"', 'aria-label="Show customer suggestions"')}</div><div id="matches" hidden></div>` : `<input name="walkInName" placeholder="Walk-in name (optional)" maxlength="80" aria-label="Optional walk-in name" value="${esc(c.walkInName)}">`}`
 }
 ${c.named && selected ? `<small>${esc(selected.phone) || "Missing phone for pickup"} ${!limited ? btn("Edit", "buyerEdit", "", "link") : ""}</small>` : ""}
 </div>`;
}
function hideMatches() {
  if (!$("#matches")) return;
  $("#matches").hidden = true;
  $("#buyerSearch").setAttribute("aria-expanded", "false");
}
function customerMatches(query = "") {
  const found = data.customers.filter((c) =>
    (c.name + " " + c.phone).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const box = $("#matches");
  box.hidden = false;
  $("#buyerSearch").setAttribute("aria-expanded", "true");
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
const modeNames = [
  ["all", "All items"],
  ["goods", "All products & materials"],
  ["service", "Services & modifications"],
  ["cut", "Sheet (Cut Sq.Ft.)"],
  ["full", "Sheet (Full 4x8)"],
  ["hardware", "Hardware (Pcs)"],
  ["other", "Other products & materials"],
];
function filterParents(mode) {
  if (mode === "hardware") return ["Hardware"];
  if (mode === "service") return labelsFor(data, "operation");
  return labelsFor(data, "category").filter((name) => {
    if (mode === "cut" || mode === "full") return name !== "Hardware";
    if (mode === "other")
      return name !== "Hardware" && !sheetCategories.includes(name);
    return true;
  });
}
function itemFilters() {
  const m = cart.mode || "all";
  const sheets = m === "cut" || m === "full";
  const isService = m === "service";
  const valid = catalogItems(data).filter((s) => inMode(s, m));
  const categories = isService
    ? labelsFor(data, "operation")
    : m === "all" || m === "goods"
      ? labelsFor(data, "category")
      : [
          ...new Set([
            ...(sheets ? sheetCategories : []),
            ...valid.map((s) => s.category).filter(Boolean),
            ...(cart.category ? [cart.category] : []),
          ]),
        ];
  const category = m === "hardware" ? "Hardware" : cart.category;
  const parents = category
    ? [category]
    : m === "all"
      ? [...categories, ...labelsFor(data, "operation")]
      : categories;
  const children = [
    ...new Set(
      parents.flatMap((parent) => labelsFor(data, "subcategory", parent)),
    ),
  ];
  const types = [
    ...new Set(
      valid
        .filter(
          (s) =>
            s.type !== "Service" &&
            (!category || s.category === category) &&
            (!cart.subcategory || s.subcategory === cart.subcategory),
        )
        .map((s) => s.productType)
        .filter(Boolean),
    ),
  ];
  if ((m === "all" || m === "goods") && !cart.category && !cart.subcategory) {
    for (const label of data.catalogLabels || [])
      if (
        label.kind === "productType" &&
        !types.includes(label.name) &&
        !data.stock.some((s) => s.productType === label.name)
      )
        types.push(label.name);
  }
  if (cart.productType && !types.includes(cart.productType))
    types.push(cart.productType);
  const extra = (name, label, all, items, value) => {
    const choices = [["", items.length ? all : "None assigned"], ...items];
    if (!limited)
      choices.push(["__create", "+ New " + label.toLowerCase() + "…"]);
    return options(name, label, choices, value);
  };
  return (
    options("itemMode", "Show", modeNames, m) +
    options(
      "itemCategory",
      isService ? "Service type" : "Category",
      m === "hardware" ? ["Hardware"] : [["", "All categories"], ...categories],
      category,
    ) +
    extra(
      "itemChild",
      "Subcategory",
      "All subcategories",
      children,
      cart.subcategory,
    ) +
    (isService
      ? ""
      : extra(
          "itemProductType",
          sheets ? "Sheet type" : "Product type",
          "All types",
          types,
          cart.productType,
        ))
  );
}
function inMode(s, mode) {
  const service = s.type === "Service",
    sheet = !service && s.unit === "sheet",
    hardware = !service && !sheet && s.category === "Hardware";
  return {
    all: true,
    goods: !service,
    service,
    cut: sheet,
    full: sheet,
    hardware,
    other: !service && !sheet && !hardware,
  }[mode];
}
function updateFilters() {
  for (const select of document.querySelectorAll("#itemFilters select"))
    select.disabled = select.options.length === 1;
}
function productList(query = "") {
  const m = cart.mode || "all";
  const group = (s) =>
    s.type === "Service"
      ? "Services & modifications"
      : s.unit === "sheet"
        ? "Sheets"
        : s.category === "Hardware"
          ? "Hardware"
          : "Other products & materials";
  const filtered = catalogItems(data).filter((s) => {
    return (
      inMode(s, m) &&
      (!cart.subcategory || s.subcategory === cart.subcategory) &&
      (!cart.productType || s.productType === cart.productType) &&
      (!cart.category || (s.category || s.name) === cart.category) &&
      [
        s.name,
        s.sku,
        s.category,
        s.thickness,
        s.productType,
        s.subcategory,
        s.grade,
        s.finish,
        s.colour,
        s.serviceDetails,
        s.machine,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase())
    );
  });
  return (
    [
      "Services & modifications",
      "Sheets",
      "Hardware",
      "Other products & materials",
    ]
      .map((g) => {
        const rows = filtered.filter((s) => group(s) === g);
        return !rows.length
          ? ""
          : `<h3>${g}</h3><div class="tiles">${rows
              .map((s) => {
                const cut = m === "cut",
                  rate = cut ? s.areaRate : s.rate;
                return btn(
                  `<span><b>${esc(s.name)}</b><small>${rate ? money(rate) + " / " + esc(cut ? "sq ft" : s.unit) : "Enter rate"}</small></span>`,
                  "add:" + s.id,
                  "plus",
                );
              })
              .join("")}</div>`;
      })
      .join("") ||
    "<p>No matching items. " +
      (limited
        ? "Try another filter."
        : "Use Add new to assign these labels, or change filters.") +
      "</p>"
  );
}
function lineEditor(l, j) {
  const s = find("stock", l.item),
    area = l.cut || l.dimensions;
  if (cart.quoteId)
    return `<p>${esc(l.name)} · ${l.durationMinutes != null ? durationText(l.durationMinutes) : l.qty + " " + esc(l.unit)} · ${money(l.qty * l.rate)}</p>`;
  return `<section class="lineEditor" data-index="${j}"><div class="row"><strong>${esc(s.name)}</strong>${btn("Remove", "remove:" + j, "x", "plain")}</div>
 <small>${[s.category, s.subcategory, s.type, s.productType, s.grade, s.finish, s.colour, s.serviceDetails, s.machine, s.thickness, s.unit, s.width && s.length ? s.width + " × " + s.length + " ft" : "", s.notes, s.type !== "Service" ? "Available " + (limited ? s.available : available(data, s)) : "", l.cut && !l.external ? "Stock use estimated by area" : ""].filter(Boolean).map(esc).join(" · ")}</small>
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
 ${s.unit === "hour" && l.durationMinutes != null ? '<label>Duration (minutes)<input type="number" min="1" step="1" max="999999" required name="durationMinutes" value="' + esc(l.durationMinutes) + '"></label>' : s.unit === "running foot" ? num("length", "Length (ft)", l.length) + num("count", "Pieces", l.count) : area ? num("width", "Width (ft)", l.width) + num("length", "Length (ft)", l.length) + num("count", "Pieces", l.count) : num("qty", "Quantity (" + esc(s.unit) + ")", l.qty)}
 ${field("rate", "Rate / " + esc(area ? "sq ft" : s.unit), l.rate, "number", (limited && s.id > 0) || l.external ? "readonly" : "")}
 ${s.type === "Material" ? options("owner", "Material from", ["Workshop", "Customer"], l.external ? "Customer" : "Workshop") : ""}
 ${s.type === "Service" ? optional("details", "Job details", l.details) + (limited ? "" : field("jobCost", "Job cost (optional)", l.jobCost ?? "", "number", "optional")) : ""}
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
    const el = f.querySelector(
      k === "notes" ? ".basket > .fields [name=notes]" : "[name=" + k + "]",
    );
    if (el) c[k] = el.type === "number" ? +el.value : el.value.trim();
  }
  f.querySelectorAll(".lineEditor").forEach((box) => {
    const l = c.lines[+box.dataset.index],
      s = find("stock", l.item);
    for (const el of box.querySelectorAll("input"))
      l[el.name] =
        el.type === "number"
          ? el.name === "jobCost" && !el.value
            ? undefined
            : +el.value
          : el.value;
    const area = l.cut || l.dimensions;
    if (l.durationMinutes != null) l.qty = l.durationMinutes / 60;
    if (area) l.qty = round(l.width * l.length * l.count);
    if (s.unit === "running foot") l.qty = round(l.length * l.count);
    box.querySelector(".lineSum").textContent =
      (l.durationMinutes != null
        ? durationText(l.durationMinutes) + " · "
        : area
          ? l.qty + " sq ft · "
          : s.unit === "running foot"
            ? l.qty + " ft · "
            : "") +
      "Total bill " +
      money(round(l.qty * l.rate));
  });
  if ($(".basket h2"))
    $(".basket h2").textContent = "Items · " + c.lines.length;
  const bill = total(c);
  $("#bill").textContent = money(bill);
  if ($("#remaining"))
    $("#remaining").textContent =
      c.amount > bill || c.amount < 0 ? "—" : money(round(bill - c.amount));
}
function checkout() {
  const c = cart,
    quick = c.kind === "Sale",
    quote = c.kind === "Quotation";
  show(
    labelFor(c),
    `<p class="intro">${quote ? "Send an estimate. Approval creates the order." : limited ? "Submit for admin approval. Wait for approval before handing over items." : quick ? "Hand over items now. For later pickup, use New order." : c.serviceJob ? "Start with a service. Add materials if needed, then schedule pickup." : "Choose products, sheets or services for later pickup."}</p>
 <form id="cart"><div class="picker">${chooseCustomer()}
 ${c.quoteId ? "" : `<div class="row">${orderModes(c.mode)}${limited ? "" : btn("Add new", "quickItem", "plus", "link")}</div><div class="fields" id="itemFilters">${itemFilters()}</div><input type="search" id="productSearch" placeholder="Find a service or product" aria-label="Find a service or product"><div id="products">${productList()}</div>`}
 </div><div class="basket"><div class="row"><h2>${quick ? "Sale" : quote ? "Estimate" : "Job"} · ${c.lines.length} items</h2><b id="bill"></b></div>
 <div id="lines">${c.lines.map(lineEditor).join("") || '<p class="emptyCart">Choose an item to add it here. You can change quantity and details before saving.</p>'}</div>
 <div class="fields">${quick ? "" : date("due", quote ? "Valid until" : "Pickup date", c.due)}${limited ? "" : field("discount", "Discount", c.discount, "number", c.quoteId ? "readonly" : "")}${optional("notes", "Short note", c.notes)}</div>
 <button class="primary wide">${quote ? "Review quotation" : quick ? (limited ? "Review sale" : "Review & pay") : c.quoteId ? "Review approval" : "Review order"} ${icon("arrow-right")}</button></div></form>`,
  );
  if (c.quoteId || c.revisionOf)
    returnTo = () => actions.quote(c.quoteId || c.revisionOf);
  updateFilters();
  const f = $("#cart");
  f.oninput = (e) => {
    if (e.target.id === "buyerSearch") {
      c.customer = 0;
      $(".buyer>small")?.remove();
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
      if (e.key === "Escape" && !$("#matches").hidden) {
        e.preventDefault();
        hideMatches();
        return;
      }
      if (e.key === "Enter" || e.key === "ArrowDown") {
        e.preventDefault();
        if ($("#matches").hidden) customerMatches(e.target.value);
        $("#matches button")?.focus();
      }
    };
  f.onchange = (e) => {
    if (e.target.closest("#itemFilters")) {
      if (
        !limited &&
        ["itemChild", "itemProductType"].includes(e.target.name) &&
        e.target.value === "__create"
      ) {
        syncCart();
        actions.catalogSetup(
          e.target.name === "itemChild" ? "subcategory" : "productType",
          "checkout",
        );
        return;
      }
      if (e.target.name === "itemMode") {
        c.mode = e.target.value;
        c.category = "";
      } else if (e.target.name === "itemCategory") c.category = e.target.value;
      if (e.target.name !== "itemProductType")
        c.subcategory = e.target.name === "itemChild" ? e.target.value : "";
      c.productType = e.target.name === "itemProductType" ? e.target.value : "";
      $(".sourceTabs").outerHTML = orderModes(c.mode);
      $("#itemFilters").innerHTML = itemFilters();
      updateFilters();
      f.elements[e.target.name].focus({ preventScroll: true });
      $("#productSearch").value = "";
      $("#products").innerHTML = productList();
      icons();
      return;
    }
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
      l.width = l.cut ? s.width || 1 : 1;
      l.length = l.cut ? s.length || 1 : 1;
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
        !c.serviceJob ||
          c.lines.some((l) => find("stock", l.item)?.type === "Service"),
        "Select a service for this job. Use New order for goods only.",
      );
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
      fail(e);
    }
  };
  syncCart();
}
function review() {
  const c = cart,
    sale = c.kind === "Sale",
    quote = c.kind === "Quotation",
    approval = c.approvalId,
    collect = !limited && !quote;
  if (collect && !c.customer && sale) c.amount = total(c);
  show(
    approval ? "Review request #" + approval : labelFor(c),
    `${approval ? requestInfo(c) : "<p>" + customer(c) + " · " + (sale ? (limited ? "Counter sale" : "Immediate handover") : fmt(c.due)) + "</p>"}${lineTable(c)}${limited ? "<p>Admin approval is required before this is posted. The admin will confirm any payment.</p>" : ""}
 ${head("Total " + money(total(c)), approval ? btn("Reject", "rejectRequest:" + approval, "x", "link deleteItem") : btn("Edit details", "backCart", "pencil", "link"))}
 <form id="cart" class="review">${approval && !sale ? date("due", "Pickup date", c.due < day() ? day() : c.due) : ""}${collect ? `${field("amount", sale ? "Payment amount" : "Advance received", c.amount, "number", !c.customer ? "readonly" : "")}${options("method", "Method", methods, c.method)}<div class="row wide"><span>Balance <b id="remaining" aria-live="polite"></b></span>${c.customer ? btn("Pay in full", "full") : ""}</div>${sale ? `<details class="wide" id="cashChange"><summary>Calculate cash change</summary>${field("tendered", "Cash handed over", "", "number", "optional")}<b id="change" role="status"></b></details>` : ""}<label class="check wide" id="confirmLabel"><input type="checkbox" id="confirmed">I confirm this payment was received</label>${!c.customer ? (approval ? '<p class="wide">Walk-in sales require full payment. Reject this request if unpaid.</p>' : '<p class="wide">For credit, edit details and select a saved customer.</p>') : ""}` : ""}
 <button class="primary">${limited ? "Submit for approval" : approval ? (sale ? "Approve sale" : "Approve order") : quote ? "Save pending quotation" : sale ? "Complete sale" : c.quoteId ? "Approve & create order" : "Create order"}</button></form><span hidden id="bill"></span>`,
  );
  if (!approval) returnTo = checkout;
  const form = $("#cart");
  function update() {
    syncCart();
    if (collect) {
      if (sale) {
        const cash = $("[name=tendered]");
        const unavailable = c.method !== "Cash" || !c.amount;
        $("#cashChange").style.visibility = unavailable ? "hidden" : "visible";
        cash.disabled = unavailable;
        const difference = round(+cash.value - c.amount);
        $("#change").textContent =
          cash.value === ""
            ? ""
            : (difference < 0 ? "Short " : "Return ") +
              money(Math.abs(difference));
      }
      $("#confirmed").checked = false;

      const amount = form.elements.amount;
      const tooMuch = c.amount > total(c);
      const invalid = tooMuch || c.amount < 0;
      const warning = tooMuch
        ? "Amount exceeds the bill by " +
          money(round(c.amount - total(c))) +
          ". Enter up to " +
          money(total(c)) +
          "."
        : c.amount < 0
          ? "Enter zero or a positive payment."
          : "";
      amount.max = total(c);
      amount.setAttribute("aria-describedby", "error");
      amount.setAttribute("aria-invalid", String(invalid));
      amount.setCustomValidity(warning);
      $("#error").textContent = warning;
      $("#confirmed").disabled = !c.amount || invalid;
      $("#confirmLabel").classList.toggle("muted", $("#confirmed").disabled);
      $("#confirmed").required = c.amount > 0 && !invalid;
      $("#confirmed").setCustomValidity("");
    }
  }
  update();
  form.oninput = (e) => {
    if (e.target.id !== "confirmed") update();
    else $("#error").textContent = "";
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    syncCart();
    c.confirmed = !!$("#confirmed")?.checked;
    if (
      sale &&
      c.method === "Cash" &&
      $("[name=tendered]")?.value &&
      +$("[name=tendered]").value < c.amount
    )
      return fail("Cash handed over is below the payment amount.");
    post(
      "ticket",
      {
        rev,
        ticket: approval
          ? {
              kind: "ApproveStaff",
              id: approval,
              due: c.due,
              amount: c.amount,
              method: c.method,
              confirmed: c.confirmed,
            }
          : {
              ...c,
              newCustomer: c.customer === -1 ? c.newCustomer : undefined,
            },
      },
      () => {
        if (limited) {
          actions.page("Orders");
          actions.requestDetail(data.approvals[0].id);
        } else if (quote) {
          quoteTab = "Pending";
          actions.page("Quotations");
          actions.quote(data.quotes[0].id);
        } else actions.order(data.orders[0].id);
      },
      limited
        ? "Submitted for admin approval"
        : approval
          ? "Request approved"
          : quote
            ? "Quotation saved for approval"
            : sale
              ? "Sale completed"
              : "Order created",
    );
  };
}
Object.assign(actions, {
  cutting: () => actions.newOrder("Order", true),
  newOrder: (kind = "Order", serviceJob = false, mode = "all") => {
    if (limited) data.customers = data.customers.filter((c) => c.id > 0);
    cart = {
      kind,
      serviceJob,
      mode: serviceJob ? "service" : mode,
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
    else hideMatches();
  },
  choose: (id) => {
    cart.customer = +id;
    checkout();
  },
  add: (id) => {
    const s = find("stock", id);
    const cut = cart.mode === "cut" && s.unit === "sheet";
    cart.lines.push({
      item: s.id,
      details: s.type === "Service" ? s.serviceDetails || "" : "",
      qty: s.type === "Service" ? s.defaultQty || 1 : 1,
      ...(s.type === "Service" && s.unit === "hour"
        ? { durationMinutes: s.defaultMinutes || 60 }
        : {}),
      rate: cut ? s.areaRate || 0 : s.rate,
      cut,
      count: 1,
      width: cut ? s.width || 1 : 1,
      length: cut ? s.length || 1 : 1,
    });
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
    if (limited) return;
    syncCart();
    show(
      "Add to this order",
      "<p>Choose what to create. Saving also adds it to the catalog.</p>" +
        catalogChoices(),
    );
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
      l.durationMinutes != null
        ? durationText(l.durationMinutes)
        : l.qty + " " + esc(l.unit),
      money(l.rate) + (l.durationMinutes != null ? " / hour" : ""),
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
) => `<section class="document"><p>${fmt(o.date)} · ${badge(o.status)} · ${settlement(o)}</p><p>${esc(o.notes)}</p>${lineTable(o)}<p>Total bill ${money(round(total(o) + o.discount))} · Discount ${money(o.discount)}</p>${o.status === "Cancelled" ? "<p>Cancelled · excluded from totals</p>" : totals(o)}
${
  o.payments.length
    ? table(
        ["Received", "Receipt", "Method", "Amount"],
        o.payments
          .filter(confirmed)
          .map((p) => [
            fmt(p.date),
            esc(p.receipt || "—") + (p.advance ? " · Advance" : ""),
            esc(p.method),
            money(p.amount),
          ]),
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
                  sum(orders, paid) +
                    sum(
                      (c.recoveries || []).filter(confirmed),
                      (p) => p.amount,
                    ),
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
      check(v.confirm, "Confirm the payment was received.");
      check(v.date <= day(), "The payment date cannot be in the future.");
      check(
        v.amount > 0 && v.amount <= limit,
        "Enter a payment above zero and up to " + money(limit) + ".",
      );
      fn(d, {
        receipt: "RC-" + rev,
        amount: v.amount,
        method: v.method,
        date: v.date,
        confirmed: true,
      });
    },
    after,
    "Record payment",
  );
  $("dialog form").oninput = (e) => {
    if (e.target.name !== "confirm") $("dialog [name=confirm]").checked = false;
  };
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
    const receipts =
      sum(live, paid) +
      sum((c.recoveries || []).filter(confirmed), (p) => p.amount);
    show(
      c.name,
      `<div class="statement"><p>${esc(data.name)} · Customer statement · ${fmt(day())}</p><p>${esc(c.phone)} · Opening ${money(c.opening)}</p>
 <div class="summary"><span>Sales<b>${money(sum(live, total))}</b></span><span>Received<b>${money(receipts)}</b></span><span>Outstanding<b>${money(balance(c))}</b></span></div>
 <div class="tools">${btn("Open ledger", "ledgerAccount:" + id, "book-open-text")}${btn("Edit customer", "editAccount:" + id, "pencil")}${balance(c) > 0 ? btn("Receive payment", "recover:" + id, "banknote") : ""}${btn("Print / Save PDF", "print", "printer")}</div>
 ${
   (c.recoveries || []).length
     ? table(
         ["Opening balance recovery", "Received"],
         c.recoveries
           .filter(confirmed)
           .map((r) => [fmt(r.date), money(r.amount)]),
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
      `<div class="statement"><h3>${esc(data.name)}</h3><p>${customer(o)} · ${esc(o.customerPhone ?? find("customers", o.customer)?.phone)} · ${o.kind === "Sale" ? "Counter sale" : "Due " + fmt(o.due)}</p>${details(o)}${limited || o.status === "Cancelled" ? "" : `<p class="internal">Admin only · Direct cost ${money(sum(o.lines, directCost))} · Margin ${money(round(total(o) - sum(o.lines, directCost)))}</p>`}
 <div class="tools">${btn("Print / Save PDF", "print", "printer")}${limited || o.status === "Cancelled" ? "" : btn("WhatsApp", "shareOrder:" + id, "message-circle")}${limited ? "" : btn("Edit details", "amend:" + id, "pencil") + (!["Delivered", "Cancelled"].includes(o.status) ? btn("Update job", "job:" + id) : "") + (due(o) > 0 && o.status !== "Cancelled" ? btn("Receive payment", "pay:" + id, "plus", "primary") : "")}</div></div>`,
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
        o.lines
          .map((l, i) =>
            l.type === "Service"
              ? `<div class="fields wide"><strong class="wide">${esc(l.name)}</strong>${optional("jobDetails" + i, "Job details", l.details)}${field("jobCost" + i, "Internal cost (optional)", l.jobCost ?? "", "number", "optional")}</div>`
              : "",
          )
          .join("") +
        (o.status === "Delivered" ? "" : date("due", "Due date", o.due)) +
        '<p class="wide">Posted quantities and rates are locked to preserve the original bill.</p>',
      (d, v) => {
        const target = d.orders.find((r) => r.id === +id);
        target.lines.forEach((l, i) => {
          if (l.type !== "Service") return;
          l.details = v["jobDetails" + i];
          if ($("dialog [name=jobCost" + i + "]").value === "")
            delete l.jobCost;
          else l.jobCost = v["jobCost" + i];
          delete v["jobDetails" + i];
          delete v["jobCost" + i];
        });
        Object.assign(target, v, { updatedOn: day() });
      },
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
  revise: (id) => {
    const q = find("quotes", id);
    if (!q || q.status !== "Pending") return;
    if (
      q.lines.some(
        (l) => !find("stock", l.item) || find("stock", l.item).archived,
      )
    )
      return fail("Restore archived items or start a new quotation.");
    cart = {
      kind: "Quotation",
      revisionOf: q.id,
      customer: q.customer || 0,
      walkInName: q.walkInName,
      fixed: !!q.customer,
      named: !!q.customer,
      lines: structuredClone(q.lines),
      discount: q.discount,
      notes: q.notes,
      amount: 0,
      due: q.due < day() ? day() : q.due,
    };
    checkout();
  },
  reject: (id) => {
    show(
      "Reject quotation #" + id,
      '<form><p class="wide">This closes the estimate without creating an order or changing stock.</p>' +
        optional("reason", "Reason") +
        '<button class="primary">Confirm rejection</button></form>',
    );
    returnTo = () => actions.quote(id);
    $("dialog form").onsubmit = (e) => {
      e.preventDefault();
      post(
        "ticket",
        {
          rev,
          ticket: { kind: "Reject", id: +id, reason: values(e.target).reason },
        },
        () => actions.quote(id),
        "Quotation closed",
      );
    };
  },
  shareQuote: (id) => {
    const q = find("quotes", id);
    if (!q || q.status !== "Pending" || q.due < day()) return;
    const who = q.customer
      ? find("customers", q.customer)
      : { name: q.walkInName || "Walk-in" };
    if (!who) return fail("Check the linked customer first.");
    const title = "Quotation #" + q.id;
    shareReview(
      who,
      [
        {
          title,
          message: [
            data.name,
            title,
            who.name,
            "Estimate " + money(total(q)),
            "Valid until " + fmt(q.due),
            "Pending approval",
          ].join("\n"),
        },
      ],
      () => actions.quote(id),
      !q.customer,
    );
  },
  quoteFilter: (t) => {
    quoteTab = t;
    search = "";
    render();
  },
  quote: (id) => {
    const q = find("quotes", id);
    show(
      "Quotation #" + q.id,
      `<p>${esc(data.name)} · ${customer(q)} · Valid until ${fmt(q.due)}</p><p>${esc(q.notes)}</p>${lineTable(q)}<p>Discount ${money(q.discount)}</p>${head("Estimate " + money(total(q)), badge(q.status === "Pending" && q.due < day() ? "Expired" : q.status))}${q.revisionOf ? "<p>Revision of #" + q.revisionOf + "</p>" : ""}${q.replacedBy ? btn("View revision #" + q.replacedBy, "quote:" + q.replacedBy) : ""}${q.reason ? "<p class=internal>" + esc(q.reason) + "</p>" : ""}<div class="tools">${btn("Print / Save PDF", "print", "printer")}${q.status === "Pending" ? btn("Revise", "revise:" + id, "pencil") + btn("Reject", "reject:" + id) : ""}${q.status === "Pending" && q.due >= day() ? btn("WhatsApp", "shareQuote:" + id, "message-circle") + btn("Review approval", "convert:" + id, "check", "primary") : ""}</div>`,
    );
  },
  print: () => window.print(),
  access: (id) => {
    const current = access.find((a) => a.staffId === +id);
    show(
      "Order entry access",
      `<p>Staff can submit orders and counter sales for approval, view their own jobs and check stock and selling rates. Only admins can confirm payments, edit stock or see costs and payroll.</p><form>${field("email", "Staff email", current?.email, "email")}${field("password", "New password", "", "password", 'minlength="8" autocomplete="new-password"')}<button class="primary">${current ? "Update access" : "Enable staff login"}</button>${current ? btn("Revoke access", "revoke:" + id) : ""}</form>`,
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
      '<div class="workIntro"><p>Immediate handover. Use New order for pickup.</p>' +
      btn("Sell products", "productSale", "package", "primary") +
      "</div>" +
      '<br><section class="card list">' +
      head("Today’s completed sales") +
      ordersTable(
        data.orders.filter(
          (o) =>
            o.date === day() &&
            o.status === "Delivered" &&
            (!o.kind || o.kind === "Sale"),
        ),
      ) +
      "</section>",
  ],
  Orders: [
    "clipboard-list",
    () =>
      (limited
        ? requestPanel()
        : pendingCount()
          ? '<div class="tools pendingShortcut">' +
            btn(
              pendingCount() + " staff requests to review",
              "page:Approvals",
              "clipboard-check",
            ) +
            "</div>"
          : "") +
      list(
        limited ? "Approved orders" : "Orders",
        "",
        ["Order", "Customer", "Items", "Due", "Balance", "Status"],
        data.orders
          .filter((o) => match(o.id, customer(o), items(o), o.status))
          .map((o) => [
            btn("#" + o.id, "order:" + o.id, "", "link"),
            customer(o),
            items(o),
            fmt(o.due),
            o.status === "Cancelled" ? "—" : money(due(o)),
            badge(o.status),
          ]),
      ),
  ],
  Quotations: [
    "file-text",
    () =>
      list(
        "Quotation queue",
        btn(
          "Pending",
          "quoteFilter:Pending",
          "",
          quoteTab === "Pending" ? "primary" : "",
        ) +
          btn(
            "Approved",
            "quoteFilter:Approved",
            "",
            quoteTab === "Approved" ? "primary" : "",
          ) +
          btn(
            "History",
            "quoteFilter:History",
            "",
            quoteTab === "History" ? "primary" : "",
          ),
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
          .filter(
            (o) =>
              (quoteTab === "Pending"
                ? o.status === "Pending"
                : quoteTab === "Approved"
                  ? o.status === "Converted"
                  : !["Pending", "Converted"].includes(o.status)) &&
              match(o.id, customer(o), items(o)),
          )
          .map((o) => [
            btn("#" + o.id, "quote:" + o.id, "", "link"),
            customer(o),
            items(o),
            money(total(o)),
            fmt(o.due),
            o.status === "Pending" && o.due < day() ? "Expired" : o.status,
            o.orderId
              ? btn("Order #" + o.orderId, "order:" + o.orderId, "", "link")
              : o.status === "Pending" && o.due >= day()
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
    `<div class="wide"><p>${customer(o)} · ${items(o)}</p>${lineTable(o)}<p>Bill ${money(round(total(o) + o.discount))} · Discount ${money(o.discount)} · Direct cost ${money(sum(o.lines, directCost))}</p>${totals(o)}</div>` +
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
        {
          staff: +v.staff,
          updatedOn: day(),
          ...(v.status === "Cancelled"
            ? { cancelledOn: day(), cancelledRevision: rev + 1 }
            : {}),
        },
      );
    },
    again,
  );
  returnTo = again;
};
pages.Inventory = [
  "warehouse",
  () =>
    limited
      ? list(
          "Stock availability",
          "",
          ["Item", "Type", "Available", "Rate", ""],
          data.stock
            .filter(
              (s) =>
                s.type !== "Service" &&
                !s.archived &&
                match(s.name, s.sku, s.category),
            )
            .map((s) => [
              esc(s.name) + "<small>" + esc(s.sku) + "</small>",
              esc(s.category || s.type),
              s.available + " " + esc(s.unit),
              money(s.rate),
              btn("Order", "useGoods:" + s.id, "plus", "link"),
            ]),
        )
      : stockHeader() +
        list(
          "Stock on hand",
          '<div class="tools">' +
            btn("Add item", "item", "plus") +
            btn("Restock", "receive", "package-plus") +
            "</div>",
          [
            "Item / category",
            "Cost",
            "Selling rate",
            "Received",
            "Sold / committed",
            "Available",
            "Status",
            "",
          ],
          data.stock
            .filter(
              (s) =>
                stockVisible(s) &&
                match(
                  s.name,
                  s.sku,
                  s.category,
                  s.productType,
                  s.unit,
                  s.thickness,
                  s.grade,
                  s.finish,
                  s.colour,
                ),
            )
            .map((s) => [
              btn(esc(s.name), "stockCard:" + s.id, "", "link") +
                "<small>" +
                esc(s.sku || "") +
                " " +
                esc(s.category) +
                " " +
                esc(s.unit) +
                "</small>",
              money(s.cost),
              money(s.rate) +
                " / " +
                esc(s.unit) +
                (s.areaRate
                  ? "<small>" + money(s.areaRate) + " / sq ft</small>"
                  : ""),
              s.qty,
              Math.round((s.qty - available(data, s)) * 10000) / 10000,
              available(data, s) + " " + esc(s.unit),
              badge(
                s.archived
                  ? "Archived"
                  : available(data, s) <= 0
                    ? "Out of stock"
                    : available(data, s) <= s.min
                      ? "Low stock"
                      : "In stock",
              ),
              btn("Edit", "item:" + s.id, "", "link") +
                (s.archived
                  ? btn("Restore", "archive:" + s.id, "", "link")
                  : btn("Restock", "receive:" + s.id, "", "link")) +
                btn("History", "stockCard:" + s.id, "", "link") +
                deleteButton(s),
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
actions.receive = (initial) => {
  if (!data.stock.some((s) => s.type !== "Service" && !s.archived))
    return fail("Add a product or material before receiving stock.");
  const back = modal.open && initial ? () => actions.stockCard(initial) : null;
  edit(
    "Receive stock",
    date() +
      pick("supplier", "Supplier", "suppliers", 0, "Unspecified") +
      options(
        "item",
        "Item",
        data.stock
          .filter((s) => s.type !== "Service" && !s.archived)
          .map((s) => [s.id, s.name]),
      ) +
      num("qty", "Quantity", 1) +
      num("cost", "Unit purchase cost") +
      '<div id="newRates" class="fields wide"></div>',
    (d, v) => {
      check(v.date <= day(), "Choose today or an earlier receipt date.");
      const s = d.stock.find((s) => s.id === +v.item);
      check(
        s &&
          !s.archived &&
          s.type !== "Service" &&
          v.qty > 0 &&
          (s.unit !== "piece" || Number.isInteger(v.qty)),
        "Select an active item and enter a positive quantity. Use whole pieces.",
      );
      const current = available(d, s);
      s.cost = round((current * s.cost + v.qty * v.cost) / (current + v.qty));
      s.qty = Math.round((s.qty + v.qty) * 1e4) / 1e4;
      s.rate = v.rate;
      if (s.unit === "sheet") s.areaRate = v.areaRate;
      s.updatedOn = day();
      d.purchases.unshift({
        ...v,
        id: next(d.purchases),
        postedRevision: rev + 1,
      });
    },
    back,
    "Receive stock",
  );
  if (back) returnTo = back;
  const chooser = $("[name=item]");
  function showRates() {
    const s = find("stock", chooser.value);
    if (!s) return;
    $("[name=cost]").value = s.cost;
    $("#newRates").innerHTML =
      num("rate", "Full / unit selling rate", s.rate) +
      (s.unit === "sheet" ? num("areaRate", "Rate / sq ft", s.areaRate) : "");
  }
  if (initial) chooser.value = initial;
  chooser.onchange = showRates;
  showRates();
};
pages.Team = [
  "contact",
  () =>
    teamHeader() +
    list(
      "Employees",
      btn("Add employee", "employee", "plus"),
      ["Employee", "Role", "Monthly salary", "Recommendations", "", "Login"],
      data.staff
        .filter((s) =>
          match(
            s.name,
            s.role,
            s.phone,
            access.find((a) => a.staffId === s.id)?.email,
          ),
        )
        .map((s) => [
          btn(esc(s.name), "employeeLedger:" + s.id, "", "link"),
          esc(s.role),
          money(s.salary),
          btn(
            "Notes · " +
              (s.recommendations || []).filter((r) => !r.resolved).length +
              " open",
            "staffNotes:" + s.id,
            "notebook-pen",
            "link",
          ),
          btn("Edit", "employee:" + s.id),
          btn(
            access.some((a) => a.staffId === s.id)
              ? "Manage access"
              : "Enable login",
            "access:" + s.id,
          ) +
            "<small>" +
            esc(access.find((a) => a.staffId === s.id)?.email) +
            "</small>",
        ]),
    ),
];
actions.employee = (id) =>
  record(
    "staff",
    id,
    "Employee details",
    (x) =>
      field("role", "Role", x.role) +
      optional("phone", "Phone", x.phone) +
      num("salary", "Monthly salary", x.salary) +
      field("joined", "Joining date (optional)", x.joined, "date", "optional") +
      '<p class="wide">Changes to the base salary apply to future payroll runs. Posted salaries keep their original amounts.</p>',
    (d, v) => {
      const prev = d.staff.find((s) => s.id === +id);
      if (prev && prev.salary !== v.salary)
        (prev.salaryHistory ??= []).unshift({
          date: day(),
          before: prev.salary,
          after: v.salary,
        });
    },
  );
import {
  salaryPayments,
  salaryPaid,
  salaryDue,
  salaryStatus,
  advancesFor,
} from "./model.js";
const employeeName = (r) =>
  esc(r.employeeName || find("staff", r.staff)?.name || "Employee");
const slipAction = (p) =>
  btn("Payslip", "payslip:" + p.id, "file-text", "link");
const receiptAction = (r, i) =>
  btn("Receipt", "teamReceipt:advance:" + i, "file-text", "link");
const paymentRows = (p) =>
  salaryPayments(p).map((r, i) => [
    fmt(r.date),
    esc(r.method || "—"),
    money(r.amount),
    btn(
      "Receipt",
      "teamReceipt:payment:" + p.id + ":" + i,
      "file-text",
      "link",
    ),
  ]);
const payRow = (p) => {
  const last = salaryPayments(p)
    .map((r) => r.date)
    .sort()
    .at(-1);
  return [
    employeeName(p) + "<small>" + esc(p.month) + "</small>",
    money(p.salary) + "<small>Bonus " + money(p.bonus) + "</small>",
    money(p.deduction) + "<small>" + esc(p.deductionNote) + "</small>",
    money(p.advance),
    money(net(p)),
    money(salaryPaid(p)),
    money(salaryDue(p)),
    esc(salaryStatus(p)) +
      "<small>" +
      (last ? "Last paid " + fmt(last) : "—") +
      "</small>",
    slipAction(p) +
      (salaryDue(p) > 0 ? btn("Pay", "salaryPaid:" + p.id, "banknote") : ""),
  ];
};
const advanceTable = (id) =>
  table(
    ["Date", "Employee", "Paid via", "Amount", "Note", ""],
    data.advances
      .map((a, i) =>
        !confirmed(a) || (id && +a.staff !== +id)
          ? null
          : [
              fmt(a.date),
              employeeName(a),
              esc(a.method || "—"),
              money(a.amount),
              esc(a.note),
              receiptAction(a, i),
            ],
      )
      .filter(Boolean),
  );
pages.Payroll = [
  "wallet",
  () =>
    payrollStrip() +
    list(
      "Monthly payroll",
      btn("Record salary", "salary", "plus"),
      [
        "Employee / month",
        "Base salary",
        "Deductions",
        "Advance deducted",
        "Net payable",
        "Paid",
        "Due",
        "Status",
        "",
      ],
      data.payroll
        .filter((p) => match(p.month, employeeName(p), salaryStatus(p)))
        .map(payRow),
    ) +
    '<section class="card list">' +
    head("Advance balances", btn("Give advance", "advance", "plus")) +
    table(
      ["Employee", "Issued", "Applied to salary", "Remaining"],
      data.staff.map((s) => {
        const { issued, recovered, balance } = advancesFor(data, s.id);
        return [
          btn(esc(s.name), "employeeLedger:" + s.id, "", "link"),
          money(issued),
          money(recovered),
          money(balance),
        ];
      }),
    ) +
    head("Staff advances") +
    advanceTable() +
    "</section>",
];
actions.employeeLedger = (id) => {
  const employee = find("staff", id);
  const { issued, recovered, balance } = advancesFor(data, id);
  const runs = data.payroll.filter((p) => +p.staff === +id);
  show(
    "Employee statement",
    `<div class="statement employeeRecord">${head(esc(employee.name), btn("Print / Save PDF", "print", "printer"))}
 <p>${esc(data.name)} · ${esc(employee.role)} · ${fmt(day())}</p>
 ${employeeBasics(employee)}<div class="summary"><span>Advances issued<b>${money(issued)}</b></span><span>Applied to salary<b>${money(recovered)}</b></span><span>Unrecovered<b>${money(balance)}</b></span></div>
 ${head("Salary history")}${table(
   [
     "Month",
     "Bonus",
     "Deductions",
     "Advance",
     "Net",
     "Paid",
     "Due",
     "Status",
     "",
   ],
   runs.map((p) => [
     p.month,
     money(p.bonus),
     money(p.deduction) + "<small>" + esc(p.deductionNote) + "</small>",
     money(p.advance),
     money(net(p)),
     money(salaryPaid(p)),
     money(salaryDue(p)),
     salaryStatus(p),
     slipAction(p),
   ]),
 )}
 ${head("Salary payments")}${table(["Date", "Method", "Amount", ""], runs.flatMap(paymentRows))}
 ${head("Advances")}${advanceTable(id)}</div>`,
  );
};
function payrollForm(title, fields, action, label, extra = {}) {
  if (!data.staff.length) return fail("Add an employee in Team first.");
  const paying = action !== "run";
  show(
    title,
    `<form class="confirmMoney">${fields}${paying ? '<label class="check wide"><input type="checkbox" name="confirmed" required>I confirm this money has been paid to the employee</label>' : ""}<button class="primary">${label}</button></form>`,
  );
  const form = $(".confirmMoney");
  form.oninput = (e) => {
    if (paying && e.target.name !== "confirmed")
      form.elements.confirmed.checked = false;
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const v = values(form);
    if (paying && !v.confirmed)
      return fail("Confirm the money was paid first.");
    post(
      "payroll",
      { rev, entry: { ...v, action, ...extra } },
      null,
      paying
        ? "Payment recorded. Receipt available in Payroll."
        : "Salary posted. Record payment when paid.",
    );
  };
  return form;
}
const payFields = (amount) =>
  date("date", "Paid on") +
  options("method", "Paid via", methods) +
  num("amount", "Amount paid", amount);
actions.advance = () =>
  payrollForm(
    "Employee advance",
    pick("staff", "Employee", "staff") +
      payFields(0) +
      optional("note", "Note"),
    "advance",
    "Record paid advance",
  );
actions.salary = () => {
  const form = payrollForm(
    "Monthly salary",
    pick("staff", "Employee", "staff") +
      field("month", "Payroll month", day().slice(0, 7), "month") +
      num("bonus", "Bonus / overtime") +
      num("deduction", "Other deductions") +
      optional("deductionNote", "Deduction reason") +
      num("advance", "Advance to deduct") +
      '<div class="wide salaryPreview" role="status"></div><p class="wide">Only the entered advance is applied once. Posting a salary records the expense. Payment is separate.</p>',
    "run",
    "Post salary",
  );
  if (!form) return;
  const preview = () => {
    const v = values(form),
      s = find("staff", v.staff);
    const remaining = advancesFor(data, v.staff).balance;
    const payable = net({ ...v, salary: s.salary });
    form.elements.advance.max = remaining;
    $(".salaryPreview").textContent =
      "Base " +
      money(s.salary) +
      " · Available advance " +
      money(remaining) +
      " · " +
      (payable < 0 || v.advance > remaining
        ? "Check deductions"
        : "Net payable " + money(payable));
  };
  form.addEventListener("input", (e) => {
    if (e.target.name === "staff") form.elements.advance.value = 0;
    preview();
  });
  preview();
};
actions.salaryPaid = (id) => {
  const p = find("payroll", id);
  if (salaryDue(p) <= 0) return fail("No remaining salary is due.");
  const form = payrollForm(
    "Record salary payment",
    '<p class="wide">' +
      employeeName(p) +
      " · " +
      p.month +
      " · Due " +
      money(salaryDue(p)) +
      "</p>" +
      payFields(salaryDue(p)),
    "payment",
    "Confirm payment",
    { id: p.id },
  );
  if (form) form.elements.amount.max = salaryDue(p);
};
function bindTeamShare(person, title, message, back) {
  $("#teamShare").onclick = () =>
    shareReview(person, [{ title, message }], back);
}
const teamTools = () =>
  '<div class="tools">' +
  btn("Print / Save PDF", "print", "printer") +
  '<button type="button" id="teamShare">' +
  icon("message-circle", 16) +
  " WhatsApp</button></div>";
actions.payslip = (id, back) => {
  const p = find("payroll", id),
    person = find("staff", p.staff);
  if (back === undefined && modal.open && $(".employeeRecord"))
    back = () => actions.employeeLedger(p.staff);
  if (!back) back = null;
  const title = "Payslip #" + p.id + " · " + p.month;
  const rows = [
    ["Monthly pay", p.salary],
    ["Bonus / overtime", p.bonus],
    ["Deductions", p.deduction],
    ["Advance applied", p.advance],
    ["Net payable", net(p)],
    ["Paid", salaryPaid(p)],
    ["Remaining", salaryDue(p)],
  ];
  show(
    title,
    `<div class="statement">${head(employeeName(p))}<p>${esc(data.name)} · ${salaryStatus(p)}</p>
 ${p.deductionNote ? "<p>Deduction reason · " + esc(p.deductionNote) + "</p>" : ""}${table(
   ["Component", "Amount"],
   rows.map(([k, n]) => [k, money(n)]),
 )}
 ${salaryPayments(p).length ? table(["Paid on", "Method", "Amount", ""], paymentRows(p)) : ""}${teamTools()}</div>`,
  );
  returnTo = back;
  const msg = [
    data.name,
    title,
    p.employeeName || person.name,
    salaryStatus(p),
    ...rows.map(([label, value]) => label + " " + money(value)),
    ...salaryPayments(p).map((r) => fmt(r.date) + " · " + money(r.amount)),
  ].join("\n");
  bindTeamShare(person, title, msg, () => actions.payslip(id, back));
};
actions.teamReceipt = (kind, id, index, previous) => {
  const p = kind === "payment" ? find("payroll", id) : null;
  const r = p ? salaryPayments(p)[+index] : data.advances[+id];
  if (!r || !confirmed(r) || limited)
    return fail("Select a confirmed payment.");
  const person = find("staff", (p || r).staff);
  const back = previous || (modal.open ? returnTo : null);
  const origin =
    previous !== undefined
      ? previous
      : !modal.open
        ? null
        : $("#teamShare") && p
          ? () => actions.payslip(p.id, back)
          : () => actions.employeeLedger(person.id);
  const title =
    (p ? "Salary payment" : "Advance") +
    " receipt #" +
    (r.receipt || "H" + (data.advances.length - +id));
  const who = (p || r).employeeName || person.name;
  const lines = [
    ["Employee", who],
    ["Paid on", fmt(r.date)],
    ["Method", r.method || "—"],
    ["Amount paid", money(r.amount)],
    ...(p ? [["Salary month", p.month]] : r.note ? [["Note", r.note]] : []),
  ];
  show(
    title,
    `<div class="statement"><p>${esc(data.name)}</p>${table(
      ["Payment", "Details"],
      lines.map(([k, n]) => [k, esc(n)]),
    )}${teamTools()}</div>`,
  );
  returnTo = origin;
  bindTeamShare(
    person,
    title,
    [
      data.name,
      title,
      ...lines.filter(([k]) => k !== "Note").map(([k, n]) => k + " · " + n),
    ].join("\n"),
    () => actions.teamReceipt(kind, id, index, origin || false),
  );
};
pages.Expenses = [
  "receipt",
  () =>
    list(
      "Workshop expenses",
      btn("Record expense", "expense", "plus"),
      ["Date", "Category", "Notes", "Method", "Amount", ""],
      data.expenses
        .filter((x) => match(x.name, x.notes))
        .map((x) => [
          fmt(x.date),
          esc(x.name),
          esc(x.notes),
          esc(x.method || "—"),
          money(x.amount),
          x.voidReason
            ? "Voided · " + esc(x.voidReason)
            : btn("Edit", "expense:" + x.id, "", "link") +
              btn("Void", "voidExpense:" + x.id, "", "link"),
        ]),
    ),
];
actions.expense = (id) => {
  const x = find("expenses", id) || {};
  edit(
    id ? "Edit expense" : "Record expense",
    date("date", "Date", x.date) +
      field("name", "Category", x.name, "text", 'list="expenseCategories"') +
      '<datalist id="expenseCategories"><option>Electricity</option><option>Rent</option><option>Tea / Refreshment</option><option>Maintenance</option></datalist>' +
      optional("notes", "Notes", x.notes) +
      options("method", "Paid via", methods, x.method) +
      num("amount", "Amount", x.amount),
    (d, v) => {
      check(
        v.amount > 0 && v.name && !x.voidReason && v.date <= day(),
        "Enter a category, positive amount and date up to today.",
      );
      if (id) {
        const old = d.expenses.find((r) => r.id === +id);
        const { history, ...previous } = old;
        Object.assign(old, v, {
          updatedOn: day(),
          history: [...(history || []), previous],
        });
      } else d.expenses.unshift({ ...v, id: next(d.expenses) });
    },
  );
};
actions.voidExpense = (id) => {
  const x = find("expenses", id);
  edit(
    "Void expense",
    '<p class="wide">' +
      esc(x.name) +
      " · " +
      money(x.amount) +
      " will be excluded from totals. Its history stays on file.</p>" +
      field("reason", "Reason"),
    (d, v) => {
      check(v.reason, "Enter a reason.");
      Object.assign(
        d.expenses.find((r) => r.id === +id),
        { voidReason: v.reason, voidDate: day() },
      );
    },
    null,
    "Void expense",
  );
};
let reportType = "Sales",
  from,
  to;
function report() {
  const inside = (d) => d >= (from || day(1 - period)) && d <= (to || day());
  const orders = active(data);
  const m = summarize(data, from || day(1 - period), to || day());
  const reports = {
    "Profit & loss": [
      ["Estimate", "Amount"],
      [
        ["Sales", m.sales],
        ["Direct cost", -m.cost],
        ["Expenses", -m.expenses],
        ["Payroll expense", -m.payrollExpense],
      ],
      1,
    ],
    Outstanding: [
      ["As of", "Customer", "Source", "Balance"],
      m.balances.map((b) => [
        to || day(),
        customer(b),
        b.id ? "Invoice #" + b.id : "Opening balance",
        b.amount,
      ]),
      3,
    ],
    Sales: [
      [
        "Date",
        "Order",
        "Customer",
        "Items",
        "Net",
        "Paid now",
        "Outstanding now",
      ],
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
      ["Date", "Customer", "Method", "Amount", "Receipt", "Allocation"],
      m.receipts.map((p) => [
        p.date,
        customer(p),
        esc(p.method || "Cash"),
        p.amount,
        esc(p.receipt || "—"),
        p.order
          ? (p.advance ? "Advance · #" : "Invoice #") + p.order
          : "Opening balance",
      ]),
      3,
    ],
    Expenses: [
      ["Date", "Category", "Amount"],
      data.expenses
        .filter((e) => !e.voidReason && inside(e.date))
        .map((e) => [e.date, esc(e.name), e.amount]),
      2,
    ],
    "Payroll expense": [
      ["Posted", "Month", "Employee", "Expense"],
      data.payroll
        .filter((p) => inside(p.recorded || p.paid))
        .map((p) => [
          p.recorded || p.paid,
          p.month,
          name("staff", p.staff),
          payrollCost(p),
        ]),
      3,
    ],
    "Staff advances": [
      ["Date", "Employee", "Method", "Amount", "Note"],
      data.advances
        .filter((a) => confirmed(a) && inside(a.date))
        .map((a) => [
          a.date,
          name("staff", a.staff),
          esc(a.method || "—"),
          a.amount,
          esc(a.note),
        ]),
      3,
    ],

    Salaries: [
      ["Paid on", "Month", "Employee", "Amount paid", "Method", "Receipt"],
      data.payroll.flatMap((p) =>
        salaryPayments(p)
          .filter((r) => inside(r.date))
          .map((r) => [
            r.date,
            p.month,
            employeeName(p),
            r.amount,
            esc(r.method || "—"),
            esc(r.receipt),
          ]),
      ),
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
    return `<section class="card list"><div class="row"><div class="tools">${options("reportType", "Report", Object.keys(reports), reportType)}${reportType === "Outstanding" ? "" : date("from", "From", from || day(1 - period))}${date("to", reportType === "Outstanding" ? "As of" : "To", to || day())}</div><div class="tools">${btn("CSV", "download", "download")}${btn("Print / PDF", "print", "printer")}</div></div>${head(reportType + " · " + money(sum(rows, (r) => r[index])))}${table(cols, rows)}</section>`;
  },
];
document.addEventListener("change", (e) => {
  if (page !== "Reports" || !e.target.closest("#view")) return;
  if (
    !$("[name=to]").value ||
    ($("[name=from]") && !$("[name=from]").value) ||
    ($("[name=from]")?.value > $("[name=to]").value &&
      $("[name=reportType]").value !== "Outstanding")
  ) {
    render();
    fail(
      "Choose valid dates. The start date must be on or before the end date.",
    );
    return;
  }
  reportType = $("[name=reportType]").value;
  from = $("[name=from]")?.value || $("[name=to]").value;
  to = $("[name=to]").value;
  render();
});
actions.download = () => {
  const source = $("#view table");
  if (!source || !source.querySelector("tbody tr td:not(.blank)"))
    return fail("No rows to download. Try another date range or filter.");
  const csv = Array.from(source.rows)
    .filter((r) => !r.querySelector(".blank"))
    .map((r) =>
      Array.from(r.cells)
        .map(
          (c) =>
            '"' +
            c.textContent.replace(/^(\s*[=+@-])/, "'$1").replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }),
  );
  a.download =
    (page === "Ledger" ? "Ledger-" + ledgerMode : reportType) + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 500);
  toast(a.download, false, "CSV download started");
};
import { recipientNumber, chatLink } from "./sharing.js";
function shareReview(
  contact,
  documents,
  back,
  walkIn = false,
  contactChanged = false,
) {
  if (limited || !contact || !contact.name)
    return fail("Open a valid contact first.");
  const original = modal.cloneNode(true);
  const customerName = contact.name;
  const saved = contact.phone || "";
  show(
    "Review WhatsApp message",
    `<form id="reviewShare">
 <div class="wide recipient"><span>${icon("user-round", 20)}</span><div><b>${esc(customerName)}</b><small>${saved ? "Saved phone · " + esc(saved) : walkIn ? "Walk-in · one-time number" : "No saved phone. Edit this contact before sharing."}</small></div></div>
 ${
   documents.length > 1
     ? options(
         "documentKind",
         "Document",
         documents.map((doc, i) => [i, doc.title]),
       )
     : ""
 }
 ${field("destination", "WhatsApp number", saved, "tel", 'autocomplete="off"')}
 ${contactChanged ? '<p class="wide">The saved contact has changed since billing. Check the current recipient against the original PDF.</p>' : ""}
 <label class="wide">Message preview<textarea rows="8" readonly name="message"></textarea></label>
 <div class="wide shareGuide">${icon("paperclip", 18)}<p>WhatsApp opens a text draft. To include a file, save the PDF, attach it in WhatsApp and review before pressing Send. The app cannot check who owns the number.</p></div>
 <div class="wide tools">${btn("Print / Save PDF", "print", "printer")}${btn("Copy text", "copyMessage", "copy")}</div>
 <label class="check wide"><input type="checkbox" name="checkedRecipient">I checked this recipient, country code and message</label>
 <button class="primary" disabled>${icon("message-circle", 17)} Open WhatsApp draft</button>
 </form><template id="sharePaper"></template>`,
  );
  returnTo = back;
  const form = $("#reviewShare"),
    f = form.elements;
  form.querySelector("label:has([name=message])").before($("#error"));
  $("#error").classList.add("wide");
  const selected = () => documents[+(f.documentKind?.value || 0)];
  function validate() {
    const button = form.querySelector("button.primary");
    button.disabled = true;
    try {
      const digits = recipientNumber(saved, f.destination.value, walkIn);
      const link = chatLink(digits, selected().message);
      $("#error").textContent = "";
      button.disabled = !f.checkedRecipient.checked;
      return link;
    } catch (e) {
      $("#error").textContent = e.message;
    }
  }
  function refresh() {
    const doc = selected();
    f.message.value = doc.message;
    f.checkedRecipient.checked = false;
    const paper = $("#sharePaper").content;
    paper.replaceChildren();
    if (doc.print) {
      const section = document.createElement("section");
      section.innerHTML = doc.print;
      paper.append(section);
    } else
      for (const child of original.children)
        paper.append(child.cloneNode(true));
    validate();
  }
  refresh();
  f.documentKind?.addEventListener("change", refresh);
  f.destination.oninput = () => {
    f.checkedRecipient.checked = false;
    validate();
  };
  f.checkedRecipient.onchange = validate;
  form.onsubmit = (e) => {
    e.preventDefault();
    const link = validate();
    if (!link || !f.checkedRecipient.checked || limited || !e.submitter) return;
    f.checkedRecipient.checked = false;
    validate();
    window.open(link, "_blank", "noopener,noreferrer");
  };
}
actions.copyMessage = async () => {
  const box = $("#reviewShare [name=message]");
  if (!box || limited) return;
  try {
    await navigator.clipboard.writeText(box.value);
    toast("Review the recipient before sharing.", false, "Text copied");
  } catch {
    box.select();
    fail("Copy the selected message manually.");
  }
};
actions.shareOrder = (id) => {
  const o = find("orders", id),
    back = returnTo;
  if (!o || o.status === "Cancelled" || limited) return;
  const person = o.customer
    ? find("customers", o.customer)
    : { name: o.walkInName || "Walk-in" };
  if (!person) return fail("The linked customer is missing.");
  const short = o.lines
    .slice(0, 4)
    .map(
      (l) =>
        l.name +
        " × " +
        (l.durationMinutes != null
          ? durationText(l.durationMinutes)
          : l.qty + " " + l.unit),
    );
  if (o.lines.length > 4)
    short.push("+" + (o.lines.length - 4) + " more items");
  const invoice = [
    data.name,
    "Invoice #" + o.id + " · " + fmt(o.date),
    person.name,
    ...short,
    "Net " + money(total(o)),
    "Received " + money(paid(o)),
    "Outstanding " + money(due(o)),
  ].join("\n");
  const heading = "Order #" + o.id;
  const status =
    o.status +
    (o.kind === "Sale" ? " · Counter sale" : " · Pickup " + fmt(o.due));
  const message = [
    data.name,
    heading,
    person.name,
    status,
    ...short,
    "Total " + money(total(o)),
  ].join("\n");
  const orderPaper =
    head(heading) +
    "<p>" +
    esc(data.name) +
    " · " +
    esc(person.name) +
    "</p><p>" +
    esc(status) +
    "</p>" +
    lineTable(o) +
    head("Total " + money(total(o)));
  shareReview(
    person,
    [
      { title: "Invoice #" + id, message: invoice },
      { title: heading, message, print: orderPaper },
    ],
    () => actions.order(id, back),
    !o.customer,
    !!o.customer &&
      !!o.customerName &&
      (o.customerName !== person.name || o.customerPhone !== person.phone),
  );
};

import { downloadJson, periodExport } from "./backup.js";
const timestamp = (value) => new Date(value).toLocaleString("en-GB");
function compareCounts(local, other, label) {
  const keys = limited
    ? ["Orders", "Approvals", "Stock"]
    : [
        "Orders",
        "Approvals",
        "Quotes",
        "Customers",
        "Stock",
        "Expenses",
        "Purchases",
        "Staff",
        "Payroll",
        "Advances",
      ];
  return table(
    ["Records", "Current", label],
    keys.map((n) => [
      n,
      local[n.toLowerCase()]?.length || 0,
      other[n.toLowerCase()]?.length || 0,
    ]),
  );
}
function localCopy() {
  downloadJson(recoveryCopy(), "device");
}
actions.localCopy = localCopy;
actions.syncPanel = () => {
  const info = syncInfo();
  show(
    "Device sync",
    '<div class="backupBox" id="syncDetails">' +
      head(esc(info.status), badge(info.pending + " pending")) +
      "<p>" +
      esc(
        info.issue ||
          (info.pending
            ? "Keep this browser profile and reopen this address to sync."
            : info.status === "Offline"
              ? "Using the last copy on this device. Reconnect before your sign-in expires."
              : "No changes waiting on this device."),
      ) +
      "</p>" +
      (info.pending
        ? table(
            ["Waiting to sync", "Work date", "Base version"],
            info.queue.map((r) => [esc(r.action), fmt(r.date), r.rev]),
          )
        : "") +
      '<p>Keep the app open to sync automatically. Offline order numbers are provisional. Sign-in, access management and full backups need the local server. Keep local files private. Device copies are for manual recovery.</p><div class="tools">' +
      btn("Retry sync", "retrySync", "refresh-cw", "primary") +
      btn("Download device copy", "localCopy", "download") +
      (info.pending && info.status === "Conflict"
        ? btn("Compare records", "compareSync", "git-compare")
        : "") +
      '</div><div id="archivedChanges" hidden></div></div>',
  );
  const node = $("#archivedChanges");
  archivedCopies()
    .then((dates) => {
      if (!dates.length) return;
      node.hidden = false;
      node.innerHTML =
        "<details><summary>Previous conflicts · " +
        dates.length +
        '</summary><div class="tools">' +
        dates
          .map((date) =>
            btn(esc(timestamp(date)), "downloadArchive:" + date, "download"),
          )
          .join("") +
        "</div></details>";
      icons();
    })
    .catch(() => {
      node.textContent = "Unable to read previous device copies.";
      node.hidden = false;
    });
};
actions.downloadArchive = async (date) => {
  try {
    downloadJson(await readArchive(date), "conflict-" + date);
  } catch (e) {
    fail(e);
  }
};
actions.retrySync = async () => {
  if (busy) return;
  busy = true;
  try {
    const session = await flush(true);
    if (session) {
      adopt(session);
      render();
    }
    if (modal.open) actions.syncPanel();
    if (session && waitedForSync && !syncInfo().pending) {
      waitedForSync = false;
      toast(
        "Device changes are now on the workshop server.",
        false,
        "Sync complete",
      );
    }
    if (!session)
      fail(
        syncInfo().issue ||
          "Sync has not completed. Review the connection and retry.",
      );
  } catch (e) {
    fail(e);
  } finally {
    busy = false;
  }
};
function conflictDetails(local, remoteData) {
  const rows = [];
  const names = limited
    ? ["orders", "approvals"]
    : [
        "orders",
        "approvals",
        "quotes",
        "customers",
        "stock",
        "expenses",
        "staff",
        "purchases",
        "suppliers",
        "payroll",
        "advances",
      ];
  for (const group of names) {
    const left = new Map((local[group] || []).map((r) => [r.id, r]));
    const right = new Map((remoteData[group] || []).map((r) => [r.id, r]));
    for (const id of new Set([...left.keys(), ...right.keys()])) {
      const l = left.get(id),
        r = right.get(id);
      if (JSON.stringify(l) === JSON.stringify(r)) continue;
      const fields =
        l && r
          ? [...new Set([...Object.keys(l), ...Object.keys(r)])]
              .filter((k) => JSON.stringify(l[k]) !== JSON.stringify(r[k]))
              .join(", ")
          : l
            ? "Device only"
            : "Server only";
      if (fields)
        rows.push([
          esc(group + " #" + id),
          esc(
            l?.name ||
              l?.customerName ||
              l?.employeeName ||
              r?.name ||
              r?.customerName ||
              r?.employeeName ||
              "—",
          ),
          esc(fields),
        ]);
      if (rows.length === 30) break;
    }
    if (rows.length === 30) break;
  }
  return rows.length
    ? "<details open><summary>Differences by record ID · first 30</summary>" +
        table(["Record", "Name", "Difference"], rows) +
        "</details>"
    : "";
}
actions.compareSync = async () => {
  try {
    const fresh = await comparison();
    if (!modal.open || !syncInfo().pending) return;
    show(
      "Review unsynced changes",
      '<div class="backupBox"><p>Server version ' +
        fresh.rev +
        " · " +
        syncInfo().pending +
        " local changes waiting. Review both files for exact differences. Nothing will be merged automatically.</p>" +
        compareCounts(data, fresh.data, "Server") +
        conflictDetails(data, fresh.data) +
        '<div class="tools">' +
        btn("Download local changes", "localCopy", "download") +
        btn("Download server records", "serverCopy", "download") +
        '</div><label class="check"><input type="checkbox" id="acceptServer">I saved the local changes and will re-enter any missing records manually. Replace this device’s copy and clear its queue.</label>' +
        '<div class="tools">' +
        btn("Keep pending", "syncPanel") +
        btn("Use server records", "useServer", "database", "primary") +
        "</div></div>",
    );
    const confirm = $("#acceptServer"),
      apply = $('[data-action="useServer"]');
    confirm.disabled = apply.disabled = true;
    $('dialog [data-action="localCopy"]').onclick = () => {
      confirm.disabled = false;
    };
    $('dialog [data-action="serverCopy"]').onclick = () =>
      downloadJson(
        {
          format: "workshopFlow-comparison",
          rev: fresh.rev,
          data: limited
            ? {
                orders: fresh.data.orders,
                approvals: fresh.data.approvals || [],
              }
            : fresh.data,
        },
        "comparison",
      );
    confirm.onchange = () => {
      apply.disabled = !confirm.checked;
    };
    apply.onclick = async () => {
      if (!confirm.checked || busy) return;
      busy = true;
      try {
        adopt(await useServer(fresh.rev));
        modal.close();
        render();
        toast("Server records loaded. Review the downloaded changes.");
      } catch (e) {
        fail(e);
      } finally {
        busy = false;
      }
    };
  } catch (e) {
    fail(e);
  }
};
pages.Backups = [
  "database-backup",
  () => `
 <section class="card backupBox dailyPanel" id="dailyStatus" aria-live="polite">Checking daily backups…</section><div class="backupGrid">
 <section class="card backupBox">${head("Full backup", icon("database-backup", 22))}
 <p>Save all workshop records and download a signed JSON file. Restore on this installation with the same admin account. Logins and passwords are excluded.</p>
 <div class="tools">${btn("Create & download", "createBackup", "download", "primary")}${btn("Restore from file", "uploadBackup", "upload")}</div>
 <input hidden id="backupInput" type="file" accept=".json,application/json">
 <p>Connect to the workshop server and finish syncing first. Offline? Download a device copy for manual recovery.</p>
 <div class="tools">${btn("Download device copy", "localCopy", "hard-drive-download")}</div></section>
 <section class="card backupBox">${head("Date range", icon("calendar-days", 22))}
 <p>Export activity with linked items, invoices, receipts, expenses and payroll. Includes both dates. For review only.</p>
 <div class="tools">${btn("Last 7 days", "range:7")}${btn("Last 30 days", "range:30") + btn("Previous month", "range:month")}</div>
 <div class="tools">${date("exportStart", "From", day(-6))}${date("exportEnd", "Through")}</div>
 <div class="tools">${btn("Download JSON", "exportPeriod", "download")}</div></section>
 <section class="card backupBox">${head("Saved backups", btn("Refresh", "backupList", "refresh-cw"))}
 <p>Keep a private copy outside this device. Manual versions and safety copies stay in the main database until separately removed. Restoring creates a safety copy first.</p>
 <div id="backupList" aria-live="polite">Loading backups…</div></section></div>`,
];
actions.range = (n) => {
  if (n === "month") {
    const today = new Date();
    const first = new Date(today.getFullYear(), today.getMonth(), 1);
    $("[name=exportStart]").value = day(
      0,
      new Date(today.getFullYear(), today.getMonth() - 1, 1),
    );
    $("[name=exportEnd]").value = day(-1, first);
    return;
  }
  $("[name=exportStart]").value = day(1 - Number(n));
  $("[name=exportEnd]").value = day();
};
actions.exportPeriod = () => {
  try {
    const start = $("[name=exportStart]").value,
      end = $("[name=exportEnd]").value;
    downloadJson(
      { ...periodExport(data, start, end), pending: syncInfo().pending },
      start + "-to-" + end,
    );
  } catch (e) {
    fail(e);
  }
};
async function backupRequest(action, body = {}) {
  const info = syncInfo();
  check(
    !limited && !info.pending,
    "Finish syncing before managing full backups.",
  );
  try {
    return await remote("backup", {
      action,
      actor,
      rev,
      workspace: info.workspace,
      ...body,
    });
  } catch (e) {
    throw e.status
      ? e
      : Error(
          "Connect to the workshop server for full backups. Date exports and device copies work offline.",
        );
  }
}
async function dailyHistory() {
  const el = $("#dailyStatus");
  if (!el) return;
  try {
    const { destination, rows } = await backupRequest("daily");
    const last = rows[0];
    el.innerHTML =
      "<div>" +
      head(
        "Daily backups",
        badge(last?.localDay === day() ? "Saved today" : "Check backup"),
      ) +
      "<p>" +
      (last
        ? "Latest copy " +
          esc(timestamp(last.created)) +
          " · version " +
          last.revision
        : "No daily copies yet.") +
      "</p><p>First snapshot each local day while the server runs. The latest 30 days with backups are kept in <b>" +
      esc(destination) +
      "</b>. Keep a separate download for disk failure.</p></div>" +
      "<details><summary>Daily history (" +
      rows.length +
      ")</summary>" +
      table(
        ["Day", "Version", "Actions"],
        rows.map((r) => [
          fmt(r.localDay),
          r.revision,
          '<div class="tools">' +
            btn("Download", "readBackup:d" + r.localDay, "download") +
            btn("Preview restore", "previewBackup:d" + r.localDay, "history") +
            "</div>",
        ]),
      ) +
      "</details>";
    icons();
  } catch (e) {
    el.textContent = "Daily backup status unavailable. " + e.message;
  }
}
const backupSource = (id) =>
  String(id).startsWith("d") ? { daily: String(id).slice(1) } : { id: +id };
actions.backupList = async () => {
  dailyHistory();
  const node = $("#backupList");
  if (!node) return;
  try {
    const rows = await backupRequest("list");
    node.innerHTML = rows.length
      ? table(
          ["Saved", "Version", "Source", "Actions"],
          rows.map((r) => [
            esc(timestamp(r.created)),
            r.revision,
            esc(r.reason),
            '<div class="tools">' +
              btn("Download", "readBackup:" + r.id, "download") +
              btn("Preview restore", "previewBackup:" + r.id, "history") +
              "</div>",
          ]),
        )
      : "<p>No backups yet. Create a full backup to start.</p>";
    icons();
  } catch (e) {
    node.textContent = e.message;
  }
};
actions.createBackup = async () => {
  if (busy) return;
  busy = true;
  try {
    const file = await backupRequest("create");
    downloadJson(file, "full-v" + file.rev);
    await actions.backupList();
    toast("Full backup saved");
  } catch (e) {
    fail(e);
  } finally {
    busy = false;
  }
};
actions.readBackup = async (id) => {
  try {
    const file = await backupRequest("read", backupSource(id));
    downloadJson(file, "full-v" + file.rev);
  } catch (e) {
    fail(e);
  }
};
actions.uploadBackup = () => {
  const input = $("#backupInput");
  input.value = "";
  input.onchange = async () => {
    if (!input.files.length) return;
    try {
      const file = JSON.parse(await input.files[0].text());
      check(
        file?.format === "workshopFlow-full",
        "Choose a signed full backup. Period and device exports are for review only.",
      );
      await actions.previewBackup(null, file);
    } catch (e) {
      fail(
        e instanceof SyntaxError ? "Choose a valid JSON backup." : e.message,
      );
    }
  };
  input.click();
};
actions.previewBackup = async (id, file) => {
  try {
    const source = id ? backupSource(id) : { file };
    const expected = rev;
    const copy = await backupRequest("read", source);
    if (page !== "Backups" || rev !== expected || modal.open) return;
    show(
      "Restore full backup",
      '<div class="backupBox"><p>' +
        esc(copy.data.name) +
        " · " +
        esc(timestamp(copy.created)) +
        " · version " +
        copy.rev +
        "</p>" +
        compareCounts(data, copy.data, "Backup") +
        '<p>Finish syncing on all devices first. A safety copy of current records will be saved. Staff access is removed for missing or changed employees.</p><label class="check"><input id="restoreConfirm" type="checkbox">Replace all current workshop records with this backup</label><div class="tools">' +
        btn("Cancel", "close") +
        btn("Restore records", "confirmRestore", "history", "primary") +
        "</div></div>",
    );
    const confirm = $("#restoreConfirm"),
      apply = $('[data-action="confirmRestore"]');
    apply.disabled = true;
    confirm.onchange = () => {
      apply.disabled = !confirm.checked;
    };
    apply.onclick = () => {
      if (confirm.checked)
        post(
          "restore",
          { ...source, rev: expected, confirm: true, preview: copy.signature },
          null,
          "Restored. A safety copy was saved.",
        );
    };
  } catch (e) {
    fail(e);
  }
};
import { durationText } from "./model.js";
const serviceRecords = () =>
  data.stock.filter((s) => s.type === "Service" && !s.archived);
const orderModes = (m = "all") =>
  '<div class="sourceTabs" role="group" aria-label="Item group">' +
  [
    ["all", "All"],
    ["goods", "Products"],
    ["service", "Services"],
  ]
    .map(
      ([id, title]) =>
        '<button type="button" aria-pressed="' +
        (id === (m === "service" || m === "all" ? m : "goods")) +
        '" data-action="source:' +
        id +
        '">' +
        title +
        "</button>",
    )
    .join("") +
  "</div>";
actions.source = (mode) => {
  const control = $("[name=itemMode]");
  control.value = mode;
  control.dispatchEvent(new Event("change", { bubbles: true }));
};
actions.productSale = () => actions.newOrder("Sale", false, "goods");
actions.useGoods = (id) => {
  actions.newOrder("Order", false, "goods");
  actions.add(id);
};
actions.preset = (id) => {
  const source = id ? find("stock", id) : null;
  const preset = source
    ? { ...source, sku: "", name: "" }
    : { category: "Modification", unit: "hour", defaultMinutes: 60 };
  actions.item(null, null, "Service", false, preset);
};
actions.usePreset = (id) => {
  actions.cutting();
  actions.add(id);
};
pages.Services = [
  "wrench",
  () => {
    const rows = serviceRecords();
    const archived = data.stock.filter(
      (s) => s.type === "Service" && s.archived && !s.deletedOn,
    );
    return (
      '<div class="workIntro"><div><h2>Service presets</h2><p>' +
      (limited
        ? "Choose a saved rate to start a job."
        : "New services start with an hourly rate. Set the default minutes here and adjust the duration on each order.") +
      '</p></div><div class="tools">' +
      (limited
        ? ""
        : btn("New service", "newService", "plus") +
          btn("New preset", "preset", "timer", "primary")) +
      "</div></div>" +
      list(
        rows.length + " active services",
        "",
        ["Service / operation", "Default charge", "Instructions", ""],
        rows
          .filter((s) =>
            match(
              s.name,
              s.sku,
              s.category,
              s.subcategory,
              s.machine,
              s.serviceDetails,
            ),
          )
          .map((s) => [
            "<b>" +
              esc(s.name) +
              "</b><small>" +
              [s.category, s.subcategory, s.sku]
                .filter(Boolean)
                .map(esc)
                .join(" · ") +
              "</small>",
            "<b>" +
              money(s.rate) +
              " / " +
              esc(s.unit) +
              "</b><small>" +
              (s.unit === "hour"
                ? durationText(s.defaultMinutes || 60) +
                  " · " +
                  money(round((s.rate * (s.defaultMinutes || 60)) / 60))
                : esc(s.defaultQty || 1) + " " + esc(s.unit)) +
              "</small>",
            esc(s.serviceDetails || "—") +
              "<small>" +
              esc(s.machine) +
              "</small>",
            '<div class="tools">' +
              btn("Use", "usePreset:" + s.id, "plus", "link") +
              (limited
                ? ""
                : btn("Edit", "item:" + s.id, "", "link") +
                  btn("Copy", "preset:" + s.id, "", "link") +
                  btn("Archive", "archive:" + s.id, "", "link") +
                  deleteButton(s)) +
              "</div>",
          ]),
      ) +
      (!limited && archived.length
        ? '<details class="card dailyPanel"><summary>Archived services (' +
          archived.length +
          ")</summary>" +
          table(
            ["Service", ""],
            archived.map((s) => [esc(s.name), catalogActions(s)]),
          ) +
          "</details>"
        : "")
    );
  },
];
function staffNotes(id) {
  const employee = find("staff", id),
    rows = employee.recommendations || [];
  show(
    "Recommendations · " + employee.name,
    '<div class="backupBox"><p>Private admin notes. Salary changes are made separately in employee details.</p>' +
      head(
        "Follow-up",
        btn("Add recommendation", "recommend:" + id, "plus", "primary"),
      ) +
      (rows.length
        ? table(
            ["Date", "Recommendation", "Follow-up", ""],
            rows.map((r) => [
              fmt(r.date),
              '<div class="memo">' + esc(r.note) + "</div>",
              r.resolved
                ? fmt(r.resolved) +
                  '<small class="memo">' +
                  esc(r.outcome) +
                  "</small>"
                : badge("Open"),
              r.resolved
                ? "Completed"
                : btn("Complete", "recommend:" + id + ":" + r.id, "check"),
            ]),
          )
        : "<p>No recommendations yet.</p>") +
      "</div>",
  );
}
actions.staffNotes = staffNotes;
actions.recommend = (id, noteId) => {
  const back = () => staffNotes(id);
  const old = find("staff", id).recommendations?.find((r) => r.id === +noteId);
  edit(
    old ? "Complete recommendation" : "New recommendation",
    '<p class="wide">' +
      name("staff", id) +
      "</p>" +
      (old ? '<p class="wide memo">' + esc(old.note) + "</p>" : "") +
      '<label class="wide">' +
      (old ? "Outcome" : "Recommendation") +
      '<textarea name="memo" required rows="4" maxlength="600"></textarea></label>',
    (d, v) => {
      check(v.memo, "Enter a note before saving.");
      const employee = d.staff.find((s) => s.id === +id);
      const rows = (employee.recommendations ??= []);
      if (old) {
        const target = rows.find((r) => r.id === old.id);
        check(
          target && !target.resolved,
          "This note has already been completed.",
        );
        Object.assign(target, { outcome: v.memo, resolved: day() });
      } else rows.unshift({ id: next(rows), date: day(), note: v.memo });
      employee.updatedOn = day();
    },
    back,
    old ? "Save outcome" : "Save recommendation",
  );
  returnTo = back;
};
function teamHeader() {
  return (
    '<section class="card teamHeader"><div>' +
    icon("shield-check", 22) +
    "<div><b>Admin</b><p>" +
    esc(email) +
    " · Full workshop access</p></div></div><div>" +
    icon("contact", 22) +
    "<div><b>Staff access · " +
    access.length +
    " enabled</b><p>Staff can submit orders and counter sales for approval and check their own jobs, stock and rates. Use Enable login beside an employee.</p></div></div></section>"
  );
}
function employeeBasics(s) {
  return (
    "<p>" +
    esc(s.phone || "No phone") +
    (s.joined ? " · Joined " + fmt(s.joined) : "") +
    " · Monthly salary " +
    money(s.salary) +
    "</p>" +
    (s.salaryHistory?.length
      ? "<details><summary>Base salary changes</summary>" +
        table(
          ["Changed", "Before", "After"],
          s.salaryHistory.map((h) => [
            fmt(h.date),
            money(h.before),
            money(h.after),
          ]),
        ) +
        "</details>"
      : "")
  );
}
function totalsStrip(items) {
  return (
    '<div class="totalsStrip">' +
    items
      .map(
        ([name, value]) =>
          "<div><small>" +
          esc(name) +
          "</small><b>" +
          esc(value) +
          "</b></div>",
      )
      .join("") +
    "</div>"
  );
}
function payrollStrip() {
  const month = day().slice(0, 7),
    current = data.payroll.filter((p) => p.month === month);
  return totalsStrip([
    ["Net payable · " + month, money(sum(current, net))],
    ["Deductions · " + month, money(sum(current, (p) => p.deduction))],
    ["Unpaid salaries · all months", money(sum(data.payroll, salaryDue))],
    [
      "Unrecovered advances",
      money(sum(data.staff, (s) => advancesFor(data, s.id).balance)),
    ],
  ]);
}
import { correctStock, movements, ledgerRows } from "./operations.js";
let stockFilter = "active";
function stockHeader() {
  const stock = data.stock.filter((s) => s.type !== "Service" && !s.archived);
  const low = stock.filter((s) => available(data, s) <= s.min);
  const value = sum(stock, (s) => available(data, s) * s.cost);
  return (
    totalsStrip([
      ["Active items", stock.length],
      ["Low stock", low.length],
      ["Out of stock", stock.filter((s) => available(data, s) <= 0).length],
      ["Available stock cost", money(value)],
    ]) +
    '<div class="workIntro"><div class="tabs">' +
    [
      ["active", "Active"],
      ["low", "Low stock"],
      ["archived", "Archived"],
    ]
      .map(([k, title]) =>
        btn(title, "stockFilter:" + k, "", k === stockFilter ? "on" : ""),
      )
      .join("") +
    '</div><div class="tools">' +
    btn("New sheet", "newSheet", "layers") +
    btn("New product", "newProduct", "package") +
    btn("Sell products", "productSale", "shopping-cart", "primary") +
    "</div></div>"
  );
}
actions.stockFilter = (value) => {
  stockFilter = value;
  search = "";
  render();
};
function stockVisible(s) {
  if (s.deletedOn || s.type === "Service") return false;
  if (stockFilter === "archived") return !!s.archived;
  return !s.archived && (stockFilter !== "low" || available(data, s) <= s.min);
}
actions.stockCard = (id) => {
  const item = find("stock", id);
  const history = movements(data, item).reverse();
  show(
    item.name,
    '<div class="backupBox moveTable">' +
      head(
        "Stock movements",
        badge(available(data, item) + " " + item.unit + " available"),
      ) +
      "<p>" +
      esc(
        [item.sku, item.category, item.subcategory, item.productType]
          .filter(Boolean)
          .join(" · "),
      ) +
      " · Low at " +
      item.min +
      " " +
      esc(item.unit) +
      ". Orders commit stock immediately. Earlier balances use recorded dates.</p>" +
      '<div class="tools">' +
      (item.archived
        ? btn("Restore", "archive:" + id) +
          btn("Edit item", "editStock:" + id, "pencil")
        : btn("Restock", "receive:" + id, "package-plus", "primary") +
          btn("Adjust count", "adjust:" + id, "clipboard-check") +
          btn("Edit item", "editStock:" + id, "pencil") +
          btn("Archive", "archive:" + id)) +
      deleteButton(item) +
      "</div>" +
      table(
        ["Date", "Movement", "Detail", "Change", "Balance"],
        history.map((r) => [
          fmt(r.date),
          r.order
            ? btn(esc(r.source), "stockOrder:" + id + ":" + r.order, "", "link")
            : esc(r.source),
          esc(r.detail),
          r.quantity > 0 ? "+" + r.quantity : r.quantity,
          r.balance,
        ]),
      ) +
      "</div>",
  );
};
actions.editStock = (id) => {
  const back = () => actions.stockCard(id);
  actions.item(id, back);
  returnTo = back;
};
actions.stockOrder = (id, order) =>
  actions.order(order, () => actions.stockCard(id));
actions.adjust = (id) => {
  const item = find("stock", id);
  const back = () => actions.stockCard(id);
  edit(
    "Adjust available stock",
    '<p class="wide">' +
      esc(item.name) +
      " · " +
      available(data, item) +
      " " +
      esc(item.unit) +
      " currently available after orders</p>" +
      num(
        "count",
        "Counted available (" + esc(item.unit) + ")",
        available(data, item),
      ).replace('step=".01"', 'step=".0001"') +
      field("reason", "Reason"),
    (d, v) =>
      correctStock(
        d,
        d.stock.find((s) => s.id === +id),
        v.count,
        v.reason,
        rev + 1,
      ),
    back,
    "Post adjustment",
  );
  returnTo = back;
};
let ledgerAccount = "all",
  ledgerMode = "customer",
  ledgerStart = "",
  ledgerEnd = "";
actions.ledgerMode = (mode) => {
  ledgerMode = mode;
  render();
};
actions.ledgerAccount = (id) => {
  ledgerAccount = String(id);
  ledgerMode = "customer";
  modal.close();
  actions.page("Ledger");
};
actions.resetLedger = () => {
  ledgerAccount = "all";
  ledgerStart = ledgerEnd = "";
  render();
};
function ledgerPanel() {
  const cash = ledgerMode === "cash";
  const start = ledgerStart || day(-29),
    end = ledgerEnd || day();
  if (
    !["0", "all"].includes(ledgerAccount) &&
    !find("customers", ledgerAccount)
  )
    ledgerAccount = "all";
  const customerId = !cash && +ledgerAccount > 0 ? +ledgerAccount : 0;
  const row = ledgerRows(data, {
    mode: ledgerMode,
    account: ledgerAccount,
    from: start,
    to: end,
  });
  const selected = customerId ? find("customers", customerId) : null;
  return (
    '<section class="card ledgerPanel"><div class="workIntro"><div class="tabs">' +
    btn("Customer ledger", "ledgerMode:customer", "", cash ? "" : "on") +
    btn("Money in & out", "ledgerMode:cash", "", cash ? "on" : "") +
    '</div><div class="tools">' +
    btn("Download CSV", "download", "download") +
    btn("Print / PDF", "print", "printer") +
    "</div></div>" +
    '<div class="tools ledgerFilters">' +
    (cash
      ? ""
      : options(
          "ledgerAccount",
          "Customer",
          [
            ["all", "All customers"],
            ["0", "Walk-ins"],
            ...data.customers.map((c) => [c.id, c.name + " · #" + c.id]),
          ],
          ledgerAccount,
        )) +
    date("ledgerStart", "From", start) +
    date("ledgerEnd", "Through", end) +
    btn("Reset", "resetLedger", "rotate-ccw", "link") +
    "</div>" +
    "<p>" +
    (cash
      ? "Confirmed customer receipts less recorded expenses, staff advances and salary payments. Purchases have no confirmed payment field and are excluded."
      : "Invoices increase receivables. Confirmed payments reduce them. Opening includes previous activity and undated opening balances.") +
    "</p>" +
    (selected
      ? '<div class="workIntro">' +
        head(esc(selected.name)) +
        '<div class="tools">' +
        btn("Statement", "account:" + selected.id, "user") +
        (balance(selected) > 0
          ? btn("Receive payment", "recover:" + selected.id, "plus", "primary")
          : "") +
        "</div></div>"
      : "") +
    totalsStrip([
      [cash ? "Prior net flow" : "Opening", money(row.opening)],
      [cash ? "Money in" : "Invoiced / debits", money(row.plus)],
      [cash ? "Money out" : "Received", money(row.minus)],
      [cash ? "Cumulative net" : "Outstanding", money(row.balance)],
    ]) +
    table(
      [
        "Date",
        "Record",
        cash ? "Party / category" : "Customer",
        "Method",
        cash ? "In" : "Debit",
        cash ? "Out" : "Credit",
        cash ? "Net" : "Balance",
      ],
      row.rows.map((r) => [
        fmt(r.date),
        r.order
          ? btn(esc(r.source), "order:" + r.order, "", "link")
          : r.employee
            ? btn(esc(r.source), "employeeLedger:" + r.employee, "", "link")
            : esc(r.source),
        r.account
          ? btn(esc(r.party), "account:" + r.account, "", "link")
          : esc(r.party),
        esc(r.method || "—"),
        r.amount > 0 ? money(r.amount) : "—",
        r.amount < 0 ? money(-r.amount) : "—",
        money(r.balance),
      ]),
    ) +
    "</section>"
  );
}
pages.Ledger = ["book-open-text", ledgerPanel];
document.addEventListener("change", (e) => {
  if (page !== "Ledger" || !e.target.closest(".ledgerFilters")) return;
  const from = $("[name=ledgerStart]").value,
    to = $("[name=ledgerEnd]").value;
  if (!from || !to || from > to) {
    render();
    fail("Choose valid start and end dates.");
    return;
  }
  ledgerStart = from;
  ledgerEnd = to;
  if ($("[name=ledgerAccount]"))
    ledgerAccount = $("[name=ledgerAccount]").value;
  render();
});

function quickDesk(low) {
  const stock = data.stock.filter((s) => s.type !== "Service" && !s.archived);
  const services = serviceRecords();
  const openPay = data.payroll.filter((p) => salaryDue(p) > 0).length;
  const buttons = [
    ["productSale", "package", "Sell products", stock.length + " stock items"],
    [
      "page:Services",
      "timer",
      "Service presets",
      services.filter((s) => s.unit === "hour").length + " hourly rates",
    ],
    [
      "page:Inventory",
      "warehouse",
      "Inventory",
      low.length ? low.length + " low stock" : "View stock",
    ],
    ["page:Ledger", "book-open-text", "Ledger", "Receipts & dues"],
    [
      "page:Payroll",
      "wallet",
      "Payroll",
      openPay ? openPay + " unpaid" : "Salaries & advances",
    ],
    ["manage", "plus", "Add & manage", "Workshop records"],
  ];
  return (
    '<section class="quickDesk" aria-label="Workshop shortcuts">' +
    buttons
      .map(([action, i, title, sub]) =>
        btn(
          "<span>" + title + "<small>" + sub + "</small></span>",
          action,
          i,
          "deskLink",
        ),
      )
      .join("") +
    "</section>"
  );
}
actions.manage = () => {
  if (limited) return;
  show(
    "Add & manage",
    '<div class="deskMenu">' +
      [
        [
          "Stock & products",
          [
            ["New product", "newProduct", "package"],
            ["New sheet", "newSheet", "layers"],
            ["New hardware", "newHardware", "wrench"],
            ["New material", "newMaterial", "boxes"],
            ["Restock", "receive", "package-plus"],
            ["Add supplier", "supplier", "truck"],
          ],
        ],
        [
          "Categories & types",
          [
            ["Category", "catalogSetup:category", "folder-plus"],
            ["Subcategory", "catalogSetup:subcategory", "folder-tree"],
            ["Product type", "catalogSetup:productType", "tags"],
            ["Service type", "catalogSetup:operation", "wrench"],
          ],
        ],
        [
          "Sales & services",
          [
            ["Hourly preset", "preset", "timer"],
            ["New service", "newService", "clock"],
            ["New customer", "person", "user-plus"],
            ["New quotation", "newOrder:Quotation", "file-text"],
          ],
        ],
        [
          "Team & records",
          [
            ["Add employee", "employee", "user-plus"],
            ["Manage access", "page:Team", "shield-check"],
            ["Salary", "salary", "wallet"],
            ["Advance", "advance", "banknote"],
            ["Expense", "expense", "receipt"],
            ["Backups", "page:Backups", "database-backup"],
          ],
        ],
      ]
        .map(
          ([heading, items]) =>
            "<section><h3>" +
            heading +
            "</h3><div>" +
            items
              .map(([title, action, i]) => btn(title, "goTo:" + action, i))
              .join("") +
            "</div></section>",
        )
        .join("") +
      "</div>",
  );
};
actions.goTo = (action, ...args) => {
  modal.close();
  actions[action](...args);
};
