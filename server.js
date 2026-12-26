import { createServer } from "node:http";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { empty, demo } from "./model.js";

const db = new DatabaseSync(process.env.DB_FILE || "workshopFlow.db");
db.exec(`CREATE TABLE IF NOT EXISTS owners(id INTEGER PRIMARY KEY,email TEXT UNIQUE,salt TEXT,hash TEXT,data TEXT,rev INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,ownerId INTEGER,expires INTEGER);`);
const files = {
  "/": "index.html",
  "/app.js": "app.js",
  "/model.js": "model.js",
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
          "SELECT id,email,data,rev FROM owners JOIN sessions ON id=ownerId WHERE token=? AND expires>?",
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
        let id;
        if (path === "/api/login") {
          const row = db
            .prepare("SELECT * FROM owners WHERE email=?")
            .get(email);
          if (
            !row ||
            !timingSafeEqual(
              scryptSync(password, row.salt, 64),
              Buffer.from(row.hash, "hex"),
            )
          )
            return reply(401, "Email or password is incorrect.");
          id = row.id;
        } else {
          if (!sample && !body.name?.trim())
            return reply(400, "Enter a business name.");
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
      } else if (path === "/api/save" && user) {
        const d = body.data;
        if (
          !d?.name?.trim() ||
          !Object.keys(empty("")).every(
            (k) => k === "name" || Array.isArray(d[k]),
          )
        )
          return reply(400, "Invalid workshop data.");
        if (
          !db
            .prepare("UPDATE owners SET data=?,rev=rev+1 WHERE id=? AND rev=?")
            .run(JSON.stringify(d), user.id, body.rev).changes
        )
          return reply(
            409,
            "Data changed in another tab. Reload before saving.",
          );
      } else return reply(401, "Sign in again to continue.");
      user = current();
    }
    reply(
      200,
      user
        ? {
            data: JSON.parse(user.data),
            rev: user.rev,
            email:
              user.email.startsWith("demo-") && !user.email.includes("@")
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

