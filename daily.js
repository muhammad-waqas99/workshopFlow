import { DatabaseSync } from "node:sqlite";
import { day } from "./model.js";

// Independent from the primary database. A failed backup must never fail an order.
export function dailyArchive(path) {
  const destination = path === ":memory:" ? path : path + ".daily.db";
  let target;
  function database() {
    if (target) return target;
    const db = new DatabaseSync(destination);
    try {
      db.exec(
        "CREATE TABLE IF NOT EXISTS dailyCopies(workspace TEXT NOT NULL, localDay TEXT NOT NULL, created TEXT NOT NULL, revision INTEGER NOT NULL, document TEXT NOT NULL, PRIMARY KEY(workspace,localDay))",
      );
      target = db;
      return db;
    } catch (e) {
      db.close();
      throw e;
    }
  }
  function capture(workspace, create, now = new Date()) {
    const db = database();
    const date = day(0, now);
    if (
      db
        .prepare("SELECT 1 FROM dailyCopies WHERE workspace=? AND localDay=?")
        .get(workspace, date)
    )
      return false;
    const file = create(now.toISOString());
    if (!file.signature || file.workspace !== workspace)
      throw Error("Invalid daily backup source.");
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = db
        .prepare("INSERT OR IGNORE INTO dailyCopies VALUES (?,?,?,?,?)")
        .run(workspace, date, file.created, file.rev, JSON.stringify(file));
      db.prepare(
        "DELETE FROM dailyCopies WHERE workspace=? AND localDay IN (SELECT localDay FROM dailyCopies WHERE workspace=? ORDER BY localDay DESC LIMIT -1 OFFSET 30)",
      ).run(workspace, workspace);
      db.exec("COMMIT");
      return !!result.changes;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  function list(workspace) {
    return database()
      .prepare(
        "SELECT localDay,created,revision FROM dailyCopies WHERE workspace=? ORDER BY localDay DESC",
      )
      .all(workspace);
  }
  function read(workspace, date) {
    const row = database()
      .prepare(
        "SELECT document FROM dailyCopies WHERE workspace=? AND localDay=?",
      )
      .get(workspace, date);
    if (!row) throw Error("Daily copy unavailable. Refresh backups.");
    return JSON.parse(row.document);
  }
  return {
    destination,
    capture,
    list,
    read,
    close() {
      target?.close();
      target = null;
    },
  };
}
