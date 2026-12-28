import { day } from "./model.js";
import { simulate, changes } from "./journal.js";

const activeKey = "workshopFlow.active";
const key = (s) => s.workspace + "/" + s.actor;
let database,
  current,
  status = "Connecting",
  issue = "",
  lastTry = 0;
let retry;
const writes = ["save", "payroll", "ticket"];
const exclusive = async (fn) => {
  if (!navigator.locks)
    throw Error(
      "Open WorkshopFlow on localhost in a browser with storage and tab locking enabled.",
    );
  return navigator.locks.request("workshopFlow-journal", fn);
};
async function openDb() {
  if (!database)
    database = new Promise((resolve, reject) => {
      const req = indexedDB.open("workshopFlowLocal", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("workspaces");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        database = null;
        reject(
          Error(
            "Device storage is unavailable. Allow site storage and try again.",
          ),
        );
      };
    });
  return database;
}
async function store(id, record) {
  if (!id) return;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(
      "workspaces",
      record === undefined ? "readonly" : "readwrite",
    );
    const table = tx.objectStore("workspaces");
    const req =
      record === undefined
        ? table.get(id)
        : record === null
          ? table.delete(id)
          : table.put(record, id);
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () =>
      reject(
        Error(
          "Local storage failed. Export a copy and check available disk space.",
        ),
      );
  });
}
const count = () => current?.queue.length || 0;
function setState(name, reason = "") {
  if (status === name && issue === reason) return;
  status = name;
  issue = reason;
  window.dispatchEvent(new Event("syncStatus"));
}
export function syncInfo() {
  return {
    status,
    issue,
    pending: count(),
    workspace: current?.session.workspace,
    queue:
      current?.queue.map(({ path, body }) => ({
        action:
          path === "ticket"
            ? body.ticket.kind
            : path === "payroll"
              ? body.entry.action
              : Object.keys(body.delta || {}).join(", ") || "Records",
        date: body.workDay,
        rev: body.rev,
      })) || [],
  };
}
export function recoveryCopy(record = current) {
  const { session, queue } = record;
  const data =
    session.role === "staff"
      ? { orders: session.data.orders, approvals: session.data.approvals || [] }
      : session.data;
  return {
    format: "workshopFlow-recovery",
    saved: new Date().toISOString(),
    data,
    queue,
  };
}
export async function archivedCopies() {
  const id = key(current.session) + "/recovery/";
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db
      .transaction("workspaces")
      .objectStore("workspaces")
      .getAllKeys(IDBKeyRange.bound(id, id + "\uffff"));
    request.onsuccess = () =>
      resolve(request.result.map((k) => Number(k.slice(id.length))).reverse());
    request.onerror = () => reject(request.error);
  });
}
export async function readArchive(timestamp) {
  const id = key(current.session);
  const record = await store(id + "/recovery/" + Number(timestamp));
  if (
    !record ||
    key(record.session) !== id ||
    localStorage.getItem(activeKey) !== id
  )
    throw Error("Reopen this account first.");
  return {
    ...recoveryCopy(record),
    saved: new Date(Number(timestamp)).toISOString(),
  };
}
export async function remote(path, body) {
  const response = await fetch("/api/" + path, {
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const invalid = () =>
    Object.assign(
      Error(
        response.status >= 500
          ? "The workshop server is unavailable. Check your records before retrying."
          : "Unexpected server response. Check the connection and your records before retrying.",
      ),
      { status: response.ok ? 502 : response.status },
    );
  let result;
  try {
    result = await response.json();
  } catch {
    throw invalid();
  }
  if (!response.ok) {
    if (typeof result !== "string" || !result.trim()) throw invalid();
    throw Object.assign(Error(result), { status: response.status });
  }
  if (
    writes.includes(path) ||
    ["login", "demo", "register", "restore", "access"].includes(path) ||
    (path === "session" && result !== null)
  ) {
    if (
      !result?.actor ||
      !result.workspace ||
      !Number.isSafeInteger(result.rev) ||
      !Array.isArray(result.data?.orders) ||
      !Array.isArray(result.data?.stock)
    )
      throw invalid();
  }
  return result;
}
async function commit(record) {
  const id = key(record.session);
  await store(id, record);
  localStorage.setItem(activeKey, id);
  current = record;
}
async function connect(session) {
  if (!session) {
    localStorage.removeItem(activeKey);
    current = null;
    return null;
  }
  const id = key(session);
  const old = await store(id);
  if (old?.queue.length) {
    old.session.expires = session.expires;
    await commit(old);
    setState("Pending");
    return old.session;
  }
  await commit({ session, queue: [] });
  setState("Synced");
  return session;
}
async function guarded(actor, rev) {
  if (
    !current ||
    !actor ||
    actor !== current.session.actor ||
    key(current.session) !== localStorage.getItem(activeKey)
  )
    throw Error("Sign-in changed. Reload the page.");
  const saved = await store(key(current.session));
  if (
    !saved ||
    current.session.rev !== rev ||
    saved.session.rev !== rev ||
    saved.queue.at(-1)?.body.requestId !== current.queue.at(-1)?.body.requestId
  )
    throw Error(
      "Another tab saved changes. Reload and review before continuing.",
    );
  if (current.session.expires <= Date.now())
    throw Error("Session expired. Reconnect and sign in again to sync.");
}
export async function request(path, body, actor, rev) {
  return exclusive(async () => {
    if (path === "session") {
      try {
        return await connect(await remote("session"));
      } catch (error) {
        if (error.status && error.status < 500) throw error;
        const cached = await store(localStorage.getItem(activeKey));
        if (!cached || cached.session.expires <= Date.now())
          throw Error("Sign in while connected to enable offline use.");
        current = cached;
        setState("Offline");
        return current.session;
      }
    }
    if (["login", "register", "demo"].includes(path))
      return connect(await remote(path, body));
    if (path === "logout") {
      if (!current || key(current.session) !== localStorage.getItem(activeKey))
        throw Error("Account changed. Reload before signing out.");
      const saved = await store(key(current.session));
      if (count() || saved?.queue.length)
        throw Error("Sync pending changes before signing out.");
      await remote(path, { actor });
      if (current) await store(key(current.session), null);
      return connect(null);
    }
    await guarded(actor, rev);
    const workspace = current.session.workspace;
    if (!writes.includes(path)) {
      if (count()) throw Error("Sync changes before this action.");
      return connect(await remote(path, { rev, ...body, actor, workspace }));
    }
    if (status === "Conflict")
      throw Error(issue || "Review the sync conflict before saving.");
    const workDay = day();
    let input = JSON.parse(
      JSON.stringify({ ...body, workspace, actor, workDay }),
    );
    const payload = JSON.stringify(input);
    if (retry?.payload !== payload)
      retry = { payload, id: crypto.randomUUID() };
    input.requestId = retry.id;
    let sent = false;
    if (!count() && status !== "Offline" && navigator.onLine) {
      try {
        sent = true;
        const response = await remote(path, input);
        if (key(response) !== key(current.session) || response.rev !== rev + 1)
          throw Object.assign(
            Error(
              "Records changed. Review your workshop before submitting again.",
            ),
            { status: 409 },
          );
        retry = null;
        try {
          await commit({ session: response, queue: [] });
        } catch {
          setState(
            "Conflict",
            "The server saved this change but the device copy failed.",
          );
          throw Error(
            "Saved on the server. Do not submit again. Check device storage and reload to refresh this copy.",
          );
        }
        setState("Synced");
        return response;
      } catch (error) {
        if (error.status || !retry) throw error;
        // If the connection has already returned, let the user retry the exact write.
        const connected = await remote("session").then(
          () => true,
          () => false,
        );
        if (connected)
          throw Error(
            "Connection lost. Retry the same form to check your save.",
          );
      }
    }
    if (path === "save" && !sent) {
      input.delta = changes(current.session.data, input.data);
      delete input.data;
    }
    const session = simulate(current.session, path, input);
    const record = {
      session,
      queue: [...current.queue, { path, body: input }],
    };
    await commit(record);
    retry = null;
    setState("Offline");
    return session;
  });
}

export function flush(manual = false) {
  return exclusive(async () => {
    if (!current || (!manual && !count() && status !== "Offline")) return;
    if (!manual && (status === "Conflict" || Date.now() - lastTry < 3000))
      return;
    lastTry = Date.now();
    try {
      await guarded(current.session.actor, current.session.rev);
      if (manual || status !== "Offline") setState("Syncing");
      if (!count()) {
        const fresh = await remote("session");
        if (!fresh || key(fresh) !== key(current.session))
          throw Object.assign(Error("Sign in again to refresh."), {
            status: 401,
          });
        await commit({ session: fresh, queue: [] });
      }
      while (count()) {
        const [first, ...remaining] = current.queue;
        const response = await remote(first.path, first.body);
        if (
          !response ||
          key(response) !== key(current.session) ||
          response.rev !== first.body.rev + 1
        )
          throw Object.assign(
            Error("Unexpected revision. Review both copies."),
            { status: 409 },
          );
        await commit({
          session: remaining.length ? current.session : response,
          queue: remaining,
        });
      }
      setState("Synced");
      return current.session;
    } catch (error) {
      const network =
        error.status >= 500 ||
        (!error.status &&
          (error.name === "TypeError" ||
            error.name === "TimeoutError" ||
            !navigator.onLine));
      setState(
        network ? "Offline" : "Conflict",
        network ? "Waiting for the local server." : error.message,
      );
    }
  });
}
export async function comparison() {
  const fresh = await remote("session");
  if (
    !fresh ||
    !current ||
    key(fresh) !== key(current.session) ||
    key(fresh) !== localStorage.getItem(activeKey)
  )
    throw Error("Reconnect to this account first.");
  return fresh;
}
export function useServer(expectedRev) {
  return exclusive(async () => {
    const fresh = await comparison();
    const id = key(fresh);
    const saved = await store(id);
    if (
      fresh.rev !== expectedRev ||
      !saved ||
      saved.session.rev !== current.session.rev ||
      saved.queue.at(-1)?.body.requestId !==
        current.queue.at(-1)?.body.requestId
    )
      throw Error("Records changed. Compare again.");
    if (saved.queue.length) await store(id + "/recovery/" + Date.now(), saved);
    await commit({ session: fresh, queue: [] });
    setState("Synced");
    return fresh;
  });
}
export function monitor(onResult) {
  window.addEventListener("storage", (event) => {
    if (
      current &&
      (!event.key || event.key === activeKey) &&
      key(current.session) !== localStorage.getItem(activeKey)
    )
      location.reload();
  });
  const check = async (manual) => {
    if (!current) return;
    try {
      const session = await flush(manual);
      if (session) onResult(session);
    } catch (error) {
      setState(
        "Conflict",
        error.message || "Sync paused. Check your connection and retry.",
      );
    }
  };
  window.addEventListener("online", () => check(true));
  window.addEventListener("offline", () => {
    if (current && status !== "Conflict") setState("Offline");
  });
  window.addEventListener("focus", () => check(false));
  setInterval(() => check(false), 5000);
}
