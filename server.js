import { applyChanges, validateEdit } from "./journal.js";
import { createServer } from "node:http";
import {
  createHash,
  createHmac,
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
  nextId,
  day,
  available,
  validDay,
} from "./model.js";

import { dailyArchive } from "./daily.js";
const dbPath = process.env.DB_FILE || "workshopFlow.db";
const db = new DatabaseSync(dbPath);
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
const scope = (user) =>
  createHash("sha256")
    .update("workshop/" + user.salt + "/" + user.id)
    .digest("hex");
const identity = (user) => user.id + "/" + (user.staffId || "admin");
function staffView(d, id) {
  const ownRecords = (rows) =>
    rows
      .filter((o) => o.createdBy === id)
      .map((o) => ({
        ...o,
        lines: o.lines.map(({ cost, jobCost, ...line }) => line),
      }));
  return {
    ...empty(d.name),
    catalogLabels: d.catalogLabels || [],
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
        defaultMinutes,
        defaultQty,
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
        defaultMinutes,
        defaultQty,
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
    orders: ownRecords(d.orders),
    approvals: ownRecords(d.approvals || []),
  };
}
// Backups contain business records only. Identity and sessions never leave the database.
db.exec(
  "CREATE TABLE IF NOT EXISTS backups(id INTEGER PRIMARY KEY,ownerId INTEGER,created TEXT,revision INTEGER,reason TEXT,data TEXT);CREATE TABLE IF NOT EXISTS backupKeys(ownerId INTEGER PRIMARY KEY,secret TEXT)",
);
function documentFor(user, row) {
  const file = {
    format: "workshopFlow-full",
    version: 1,
    workspace: scope(user),
    created: row.created,
    rev: row.revision,
    data: JSON.parse(row.data),
  };
  db.prepare("INSERT OR IGNORE INTO backupKeys VALUES (?,?)").run(
    user.id,
    key(),
  );
  const signingKey = db
    .prepare("SELECT secret FROM backupKeys WHERE ownerId=?")
    .get(user.id);
  const signature = createHmac("sha256", signingKey.secret)
    .update(JSON.stringify(file))
    .digest("hex");
  return { ...file, signature };
}
function snapshot(user, reason) {
  const created = new Date().toISOString();
  const result = db
    .prepare(
      "INSERT INTO backups(ownerId,created,revision,reason,data) VALUES(?,?,?,?,?)",
    )
    .run(user.id, created, user.rev, reason, user.data);
  return result.lastInsertRowid;
}
function loadCopy(user, body) {
  if (body.daily) body = { file: archive.read(scope(user), body.daily) };
  if (body.file) {
    const file = body.file;
    if (
      file.format !== "workshopFlow-full" ||
      file.version !== 1 ||
      file.workspace !== scope(user)
    )
      throw Error(
        "Select a full backup from this workshop. Period exports cannot be restored.",
      );
    const checked = documentFor(user, {
      data: JSON.stringify(file.data),
      created: file.created,
      revision: file.rev,
    });
    if (checked.signature !== file.signature)
      throw Error("The backup is altered or belongs to another installation.");
    return checked;
  }
  const row = db
    .prepare("SELECT * FROM backups WHERE ownerId=? AND id=?")
    .get(user.id, body.id);
  if (!row) throw Error("Backup not found.");
  return documentFor(user, row);
}
function restoreCopy(user, body) {
  const copy = loadCopy(user, body);
  if (body.confirm !== true || body.preview !== copy.signature)
    throw Error("Review and confirm this exact backup before restoring.");
  db.exec("BEGIN IMMEDIATE");
  try {
    snapshot(user, "Before restore");
    const changed = db
      .prepare("UPDATE owners SET data=?,rev=rev+1 WHERE id=? AND rev=?")
      .run(JSON.stringify(copy.data), user.id, body.rev);
    if (!changed.changes)
      throw Error("Records changed. Review the current version first.");
    db.prepare("DELETE FROM lastWrite WHERE ownerId=?").run(user.id);
    // Old login mappings must not point to a removed or different employee.
    const current = JSON.parse(user.data);
    for (const { staffId } of db
      .prepare("SELECT staffId FROM staffAccess WHERE ownerId=?")
      .all(user.id)) {
      const before = current.staff.find((s) => s.id === staffId),
        after = copy.data.staff.find((s) => s.id === staffId);
      if (
        !before ||
        !after ||
        before.name !== after.name ||
        before.phone !== after.phone
      ) {
        db.prepare("DELETE FROM staffAccess WHERE ownerId=? AND staffId=?").run(
          user.id,
          staffId,
        );
        db.prepare(
          "DELETE FROM sessions WHERE ownerId=? AND token IN (SELECT token FROM limitedSessions WHERE staffId=?)",
        ).run(user.id, staffId);
      }
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

const files = {
  "/gsap.js": "node_modules/gsap/dist/gsap.min.js",
  "/": "index.html",
  "/app.js": "app.js",
  "/model.js": "model.js",
  "/worker.js": "worker.js",
  "/offline.js": "offline.js",
  "/journal.js": "journal.js",
  "/backup.js": "backup.js",
  "/operations.js": "operations.js",
  "/sharing.js": "sharing.js",
  "/style.css": "style.css",
  "/icons.js": "node_modules/lucide/dist/umd/lucide.min.js",
  "/font.woff2":
    "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
};
const port = Number(process.env.PORT || 3000);
const key = () => randomBytes(32).toString("hex");
const archive = dailyArchive(dbPath);
function captureDay(owner) {
  const workspace = scope(owner);
  archive.capture(workspace, (created) => {
    const current = db
      .prepare("SELECT id,salt,rev,data FROM owners WHERE id=?")
      .get(owner.id);
    return documentFor(current, {
      created,
      revision: current.rev,
      data: current.data,
    });
  });
}
function dailySweep() {
  try {
    for (const owner of db.prepare("SELECT id,salt FROM owners").all()) {
      try {
        captureDay(owner);
      } catch (error) {
        console.error(
          "Daily backup failed for workspace",
          owner.id,
          error.message,
        );
      }
    }
  } catch (error) {
    console.error("Daily backup check failed", error.message);
  }
}
dailySweep();
setInterval(dailySweep, 60000).unref();
createServer(async (req, res) => {
  const reply = (code, value) => {
    res.writeHead(code, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(value));
  };
  const invalid = (error) => {
    if (
      error instanceof TypeError ||
      error instanceof RangeError ||
      error instanceof SyntaxError
    )
      return reply(
        400,
        "Incomplete or invalid records. Review the form and try again.",
      );
    if (error.code?.startsWith("ERR_SQLITE"))
      return reply(
        500,
        "Workshop storage is unavailable. Check disk space and your records before trying again.",
      );
    return reply(400, error.message);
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
          "SELECT owners.id, owners.email, owners.salt, data,rev,expires,limitedSessions.staffId FROM owners JOIN sessions ON id=sessions.ownerId LEFT JOIN limitedSessions USING(token) WHERE token=? AND expires>?",
        )
        .get(token, Date.now());
    let user = current();
    if (req.method === "GET" && path === "/api/revision")
      return reply(
        200,
        user
          ? {
              actor: identity(user),
              rev: user.rev,
              pending: user.staffId
                ? undefined
                : (JSON.parse(user.data).approvals || []).filter(
                    (r) => r.status === "Pending",
                  ).length,
            }
          : null,
      );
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
        if (raw.length > 16000000)
          return reply(413, "Local workspace limit reached");
      }
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        return reply(
          400,
          "Invalid request data. Check the form and try again.",
        );
      }
      if (!body || typeof body !== "object" || Array.isArray(body))
        return reply(400, "Expected a workshop request.");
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
      if (user && body.workspace && body.workspace !== scope(user))
        return reply(
          409,
          "Different workshop. Sign in to the original workshop.",
        );
      if (["/api/backup", "/api/restore"].includes(path) && user) {
        if (user.staffId) return reply(403, "Only admins can manage backups.");
        if (
          body.actor !== identity(user) ||
          body.workspace !== scope(user) ||
          user.rev !== body.rev
        )
          return reply(
            409,
            "Account or records changed. Reload and review first.",
          );
        try {
          if (path === "/api/backup") {
            if (body.action === "daily") {
              try {
                captureDay(user);
                return reply(200, {
                  destination: archive.destination,
                  rows: archive.list(scope(user)),
                });
              } catch {
                return reply(
                  503,
                  "Check write permissions and available disk space on the workshop server.",
                );
              }
            }
            if (body.action === "list")
              return reply(
                200,
                db
                  .prepare(
                    "SELECT id,created,revision,reason FROM backups WHERE ownerId=? ORDER BY id DESC",
                  )
                  .all(user.id),
              );
            if (body.action === "create") body.id = snapshot(user, "Manual");
            return reply(200, loadCopy(user, body));
          }
          restoreCopy(user, body);
        } catch (e) {
          return invalid(e);
        }
      } else if (path === "/api/logout") {
        db.prepare("DELETE FROM sessions WHERE token=?").run(token);
        res.setHeader(
          "Set-Cookie",
          "workshopSession=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0",
        );
        return reply(200, null);
      } else if (["/api/register", "/api/login", "/api/demo"].includes(path)) {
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
        if (body.rev != null && body.rev !== user.rev)
          return reply(
            409,
            "Staff records changed. Reload and select the employee again.",
          );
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
          const workDay = body.workDay ?? day();
          if (!validDay(workDay) || workDay > day())
            return reply(400, "Check the transaction date.");
          let d;
          if (path === "/api/ticket" && !body.ticket?.kind)
            return reply(400, "Choose a valid order or approval.");
          if (path === "/api/payroll" && !body.entry?.action)
            return reply(400, "Choose a valid payroll action.");
          if (path === "/api/payroll") {
            d = old;
            try {
              postPayroll(d, body.entry, workDay);
            } catch (e) {
              return invalid(e);
            }
          } else if (path === "/api/ticket") {
            d = old;
            try {
              createTicket(d, body.ticket, user.staffId, workDay, body.rev + 1);
            } catch (e) {
              return invalid(e);
            }
          } else {
            try {
              d = body.delta ? applyChanges(old, body.delta) : body.data;
              validateEdit(old, d);
            } catch (e) {
              return invalid(e);
            }
          }
          if (
            !d?.name?.trim() ||
            !Object.keys(empty("")).every(
              (k) => k === "name" || Array.isArray(d[k]),
            )
          )
            return reply(400, "Invalid workshop data.");
          if (JSON.stringify(d).length > 15000000)
            return reply(413, "Workspace limit reached. Export a backup.");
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
            workspace: scope(user),
            expires: user.expires,
            staffId: user.staffId,
            nextApproval: user.staffId
              ? nextId(JSON.parse(user.data).approvals || [])
              : undefined,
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
    if (!res.headersSent)
      reply(
        500,
        "The workshop server could not finish this request. Check your records before retrying.",
      );
  }
}).listen(port, "127.0.0.1", () =>
  console.log("WorkshopFlow http://127.0.0.1:" + port),
);
