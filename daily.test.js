import { test } from "node:test";
import assert from "node:assert/strict";
import { dailyArchive } from "./daily.js";
import { day } from "./model.js";
test("daily backups keep one immutable local-day copy and the latest 30 independently per owner", (t) => {
  const archive = dailyArchive(":memory:");
  t.after(() => archive.close());
  const make = (workspace) => (created) => ({
    workspace,
    created,
    rev: 1,
    signature: "test",
  });
  const first = new Date(2026, 0, 1, 12);
  archive.capture("B", make("B"), first);
  assert.throws(() => archive.capture("B", make("A"), new Date(2026, 0, 2)));
  for (let i = 0; i < 35; i++) {
    const date = new Date(2026, 0, 1 + i, 12);
    assert.equal(archive.capture("A", make("A"), date), true);
    assert.equal(
      archive.capture(
        "A",
        () => {
          throw Error("duplicate");
        },
        date,
      ),
      false,
    );
  }
  assert.equal(archive.list("A").length, 30);
  assert.equal(archive.list("A").at(-1).localDay, day(5, first));
  assert.throws(() => archive.read("A", day(0, first)));
  assert.equal(archive.read("B", day(0, first)).workspace, "B");
  assert.equal(archive.list("B").length, 1);
});
