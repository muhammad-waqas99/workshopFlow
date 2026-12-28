import { createServer } from "node:http";
import {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import {
  empty,
  demo,
  createTicket,
  postPayroll,
  validateCatalog,
  day,
  due,
  paid,
  sum,
  confirmed,
  methods,
  available,
} from "./model.js";

const db = new DatabaseSync(process.env.DB_FILE || "workshopFlow.db");
db.exec(`CREATE TABLE IF NOT EXISTS owners(id INTEGER PRIMARY KEY,email TEXT UNIQUE,salt TEXT,hash TEXT,data TEXT,rev INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,ownerId INTEGER,expires INTEGER);`);
db.exec(
  "CREATE TABLE IF NOT EXISTS staffAccess(ownerId INTEGER,staffId INTEGER,email TEXT UNIQUE,salt TEXT,hash TEXT,PRIMARY KEY(ownerId,staffId)); CREATE TABLE IF NOT EXISTS limitedSessions(token TEXT PRIMARY KEY,staffId INTEGER)",
);
// Receipt holds only a fingerprint for the latest successful workspace revision.
db.exec(
  "CREATE TABLE IF NOT EXISTS lastWrite(ownerId INTEGER PRIMARY KEY, revision INTEGER, fingerprint TEXT)",
);
function saveRevision(user, prevRev, d, fingerprint) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const updated = db
      .prepare("UPDATE owners SET data=?,rev=rev+1 WHERE id=? AND rev=?")
      .run(JSON.stringify(d), user.id, prevRev);
    if (updated.changes)
      db.prepare("INSERT OR REPLACE INTO lastWrite VALUES(?,?,?)").run(
        user.id,
        prevRev + 1,
        fingerprint,
      );
    db.exec("COMMIT");
    return updated.changes;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
const identity = (user) => user.id + "/" + (user.staffId || "admin");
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
function staffView(d, id) {
  return {
    ...empty(d.name),
    stock: d.stock.map(
      ({
        id,
        name,
        unit,
        type,
        rate,
        areaRate,
        width,
        length,
        category,
        subcategory,
        thickness,
        archived,
        productType,
        grade,
        colour,
        finish,
        serviceDetails,
        machine,
        sku,
      }) => ({
        id,
        name,
        unit,
        type,
        rate,
        areaRate,
        width,
        length,
        category,
        subcategory,
        thickness,
        archived,
        productType,
        grade,
        colour,
        finish,
        serviceDetails,
        machine,
        sku,
        available:
          type === "Service"
            ? undefined
            : available(
                d,
                d.stock.find((s) => s.id === id),
              ),
      }),
    ),
    customers: d.customers.map(({ id, name, phone }) => ({ id, name, phone })),
    orders: d.orders
      .filter((o) => o.createdBy === id)
      .map((o) => ({
        ...o,
        lines: o.lines.map(({ cost, jobCost, ...line }) => line),
      })),
  };
}
const files = {
  "/gsap.js": "node_modules/gsap/dist/gsap.min.js",
  "/": "index.html",
  "/app.js": "app.js",
  "/model.js": "model.js",
  "/sharing.js": "sharing.js",
  "/style.css": "style.css",
  "/icons.js": "node_modules/lucide/dist/umd/lucide.min.js",
  "/font.woff2":
    "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
};
const port = Number(process.env.PORT || 3000);
const key = () => randomBytes(32).toString("hex");
createServer(async (req, res) => {
  const reply = (code, value) => {
    res.writeHead(code, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(value));
  };
  try {
    const host = req.headers.host;
    if (!["localhost:" + port, "127.0.0.1:" + port].includes(host))
      return reply(403, "Invalid host");
    const path = req.url.split("?")[0];
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
    );
    if (path === "/favicon.ico") return res.writeHead(204).end();
    if (Object.hasOwn(files, path)) {
      res.setHeader(
        "Content-Type",
        {
          "/": "text/html; charset=utf-8",
          "/font.woff2": "font/woff2",
          "/style.css": "text/css",
        }[path] || "text/javascript",
      );
      return res.end(readFileSync(files[path]));
    }
    if (!path.startsWith("/api/")) return reply(404, "Missing");
    let token =
      req.headers.cookie?.match(/(?:^|; )workshopSession=([a-f0-9]+)/)?.[1] ||
      "";
    const current = () =>
      db
        .prepare(
          "SELECT owners.id, owners.email,data,rev,limitedSessions.staffId FROM owners JOIN sessions ON id=sessions.ownerId LEFT JOIN limitedSessions USING(token) WHERE token=? AND expires>?",
        )
        .get(token, Date.now());
    let user = current();
    if (req.method === "POST") {
      if (
        req.headers.origin !== "http://" + host ||
        req.headers["content-type"] !== "application/json"
      )
        return reply(403, "Invalid request");
      let raw = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 8000000)
          return reply(413, "Local workspace limit reached");
      }
      const body = JSON.parse(raw);
      user = current();
      if (
        user &&
        body.actor &&
        identity(user) !== body.actor &&
        [
          "/api/save",
          "/api/payroll",
          "/api/access",
          "/api/ticket",
          "/api/logout",
        ].includes(path)
      )
        return reply(409, "The signed-in account changed. Reload the page.");
      if (path === "/api/logout") {
        db.prepare("DELETE FROM sessions WHERE token=?").run(token);
        res.setHeader(
          "Set-Cookie",
          "workshopSession=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0",
        );
        return reply(200, null);
      }
      if (["/api/register", "/api/login", "/api/demo"].includes(path)) {
        const sample = path === "/api/demo";
        let email = sample
          ? "demo-" + key()
          : String(body.email || "")
              .trim()
              .toLowerCase();
        let password = sample ? key() : String(body.password || "");
        if (!sample && (!/^\S+@\S+\.\S+$/.test(email) || password.length < 8))
          return reply(
            400,
            "Enter a valid email and at least 8 password characters.",
          );
        let id, staffId;
        if (path === "/api/login") {
          const row = db
            .prepare(
              "SELECT id,salt,hash,NULL AS staffId FROM owners WHERE email=? UNION ALL SELECT ownerId AS id,salt,hash,staffId FROM staffAccess WHERE email=?",
            )
            .get(email, email);
          if (
            !row ||
            !timingSafeEqual(
              scryptSync(password, row.salt, 64),
              Buffer.from(row.hash, "hex"),
            )
          )
            return reply(401, "Email or password is incorrect.");
          id = row.id;
          staffId = row.staffId;
        } else {
          if (!sample && !body.name?.trim())
            return reply(400, "Enter a business name.");
          if (db.prepare("SELECT 1 FROM staffAccess WHERE email=?").get(email))
            return reply(409, "This email is registered.");
          const salt = key();
          const result = db
            .prepare(
              "INSERT OR IGNORE INTO owners(email,salt,hash,data) VALUES (?,?,?,?)",
            )
            .run(
              email,
              salt,
              scryptSync(password, salt, 64).toString("hex"),
              JSON.stringify(sample ? demo() : empty(body.name.trim())),
            );
          if (!result.changes)
            return reply(409, "This email is registered. Sign in instead.");
          id = result.lastInsertRowid;
        }
        token = key();
        if (staffId)
          db.prepare("INSERT INTO limitedSessions VALUES (?,?)").run(
            token,
            staffId,
          );
        db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(
          token,
          id,
          Date.now() + 86400000,
        );
        res.setHeader(
          "Set-Cookie",
          "workshopSession=" +
            token +
            "; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400",
        );
      } else if (path === "/api/access" && user?.staffId) {
        return reply(403, "Only admins can manage access.");
      } else if (path === "/api/access" && user && !user.staffId) {
        const staffId = +body.staffId;
        if (!JSON.parse(user.data).staff.some((s) => s.id === staffId))
          return reply(400, "Select an employee.");
        const email = String(body.email || "")
          .trim()
          .toLowerCase();
        if (
          !body.revoke &&
          (!/^\S+@\S+\.\S+$/.test(email) ||
            typeof body.password !== "string" ||
            body.password.length < 8)
        )
          return reply(
            400,
            "Enter an email and at least 8 password characters.",
          );
        if (
          !body.revoke &&
          (db.prepare("SELECT 1 FROM owners WHERE email=?").get(email) ||
            db
              .prepare(
                "SELECT 1 FROM staffAccess WHERE email=? AND NOT(ownerId=? AND staffId=?)",
              )
              .get(email, user.id, staffId))
        )
          return reply(409, "Choose another email.");
        db.prepare(
          "DELETE FROM sessions WHERE ownerId=? AND token IN (SELECT token FROM limitedSessions WHERE staffId=?)",
        ).run(user.id, staffId);
        if (body.revoke)
          db.prepare(
            "DELETE FROM staffAccess WHERE ownerId=? AND staffId=?",
          ).run(user.id, staffId);
        else {
          const salt = key();
          db.prepare(
            "INSERT OR REPLACE INTO staffAccess VALUES (?,?,?,?,?)",
          ).run(
            user.id,
            staffId,
            email,
            salt,
            scryptSync(body.password, salt, 64).toString("hex"),
          );
        }
      } else if (
        ["/api/ticket", "/api/save", "/api/payroll"].includes(path) &&
        user
      ) {
        if (user.staffId && path !== "/api/ticket")
          return reply(403, "Only admins can change workshop records.");
        const fingerprint =
          typeof body.requestId === "string" && body.requestId.length >= 16
            ? createHash("sha256")
                .update(JSON.stringify([identity(user), path, body]))
                .digest("hex")
            : null;
        if (body.rev !== user.rev) {
          const last = db
            .prepare(
              "SELECT fingerprint FROM lastWrite WHERE ownerId=? AND revision=?",
            )
            .get(user.id, user.rev);
          if (!fingerprint || last?.fingerprint !== fingerprint)
            return reply(
              409,
              "Workshop records changed. Reload and review before saving again.",
            );
          // A lost response can be retried without posting twice.
        } else {
          const old = JSON.parse(user.data);
          let d = body.data;
          if (path === "/api/payroll") {
            d = old;
            try {
              postPayroll(d, body.entry);
            } catch (e) {
              return reply(400, e.message);
            }
          } else if (path === "/api/ticket") {
            d = old;
            try {
              createTicket(d, body.ticket, user.staffId);
            } catch (e) {
              return reply(400, e.message);
            }
          } else {
            if (
              JSON.stringify(d?.payroll) !== JSON.stringify(old.payroll) ||
              JSON.stringify(d?.advances) !== JSON.stringify(old.advances)
            )
              return reply(400, "Record salary and advances through Payroll.");
            try {
              validateCatalog(old, d);
            } catch (e) {
              return reply(400, e.message);
            }
            const originals = new Map(old.orders.map((o) => [o.id, o]));
            if (
              !Array.isArray(d?.orders) ||
              d.orders.length !== old.orders.length ||
              new Set(d.orders.map((o) => o.id)).size !== old.orders.length ||
              JSON.stringify(d.quotes) !== JSON.stringify(old.quotes)
            )
              return reply(
                400,
                "Create orders and quotations through checkout.",
              );
            for (const o of d.orders) {
              const prev = originals.get(o.id);
              if (
                !prev ||
                !sameInvoiceLines(o.lines, prev.lines) ||
                o.discount !== prev.discount ||
                o.date !== prev.date ||
                o.createdBy !== prev.createdBy ||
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
                return reply(
                  400,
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
                return reply(400, "Confirm the receipt first.");
            }
          }
          if (
            !d?.name?.trim() ||
            !Object.keys(empty("")).every(
              (k) => k === "name" || Array.isArray(d[k]),
            )
          )
            return reply(400, "Invalid workshop data.");
          if (!saveRevision(user, body.rev, d, fingerprint))
            return reply(
              409,
              "Data changed in another tab. Reload before saving.",
            );
        }
      } else return reply(401, "Sign in again to continue.");
      user = current();
    }
    reply(
      200,
      user
        ? {
            actor: identity(user),
            role: user.staffId ? "staff" : "admin",
            access: user.staffId
              ? []
              : db
                  .prepare(
                    "SELECT staffId,email FROM staffAccess WHERE ownerId=?",
                  )
                  .all(user.id),
            data: user.staffId
              ? staffView(JSON.parse(user.data), user.staffId)
              : JSON.parse(user.data),
            rev: user.rev,
            email: user.staffId
              ? "Order desk"
              : user.email.startsWith("demo-") && !user.email.includes("@")
                ? "Demo owner"
                : user.email,
          }
        : null,
    );
  } catch (err) {
    console.error(err.message);
    reply(400, "Could not complete request");
  }
}).listen(port, "127.0.0.1", () =>
  console.log("WorkshopFlow http://127.0.0.1:" + port),
);
