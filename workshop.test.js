import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { empty, available, due, net } from "./model.js";
test("discounts and split payments reduce the balance, cancellations and customer materials release stock", () => {
  const d = empty("Workshop");
  const order = {
    status: "Queued",
    lines: [
      { item: 1, qty: 2, rate: 150 },
      { item: 1, qty: 1, rate: 0, external: true },
    ],
    discount: 20,
    payments: [{ amount: 100 }, { amount: 80 }],
  };
  d.orders.push(order);
  const item = { id: 1, qty: 3 };
  assert.equal(due(order), 100);
  assert.equal(available(d, item), 1);
  order.status = "Cancelled";
  assert.equal(available(d, item), 3);
  assert.equal(
    net({ salary: 40000, bonus: 2000, deduction: 0, advance: 5000 }),
    37000,
  );
});
test("owner sessions are isolated and stale submissions cannot overwrite data", async (t) => {
  const port = 33000 + Math.floor(Math.random() * 5000);
  const origin = "http://127.0.0.1:" + port;
  const server = spawn(process.execPath, ["server.js"], {
    env: { ...process.env, DB_FILE: ":memory:", PORT: String(port) },
  });
  t.after(() => server.kill());
  await new Promise((resolve, reject) => {
    server.stdout.once("data", resolve);
    server.once("exit", () => reject(Error("Cannot start test server")));
  });
  const request = (path, cookie = "", body) =>
    fetch(origin + "/api/" + path, {
      headers: { origin, cookie, "Content-Type": "application/json" },
      method: body ? "POST" : "GET",
      body: body && JSON.stringify(body),
    });
  const register = async (name) => {
    const response = await request("register", "", {
      email: name + "@example.org",
      password: "testPassword",
      name,
    });
    assert.equal(response.status, 200);
    return response.headers.get("set-cookie").split(";")[0];
  };
  const a = await register("Alpha"),
    b = await register("Beta");
  const payload = await (await request("session", a)).json();
  payload.data.customers.push({ id: 1, name: "Private" });
  assert.equal((await request("save", a, payload)).status, 200);
  assert.equal((await request("save", a, payload)).status, 409);
  assert.equal((await request("save", "", payload)).status, 401);
  const other = await (await request("session?id=1", b)).json();
  assert.equal(other.data.name, "Beta");
  assert.equal(other.data.customers.length, 0);
  await request("logout", a, {});
  assert.equal(await (await request("session", a)).json(), null);
});
