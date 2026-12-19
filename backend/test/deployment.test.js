const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const database = require("../database");

test("SPA fallback excludes API, uploaded media and built assets", () => {
  const [api, spa] = require("../../vercel.json").rewrites;
  assert.equal(api.source, "/api/:path*");
  assert.equal(api.destination, "/api/index");
  assert.equal(spa.destination, "/index.html");
  const fallback = new RegExp("^" + spa.source + "$");
  for (const path of ["/", "/events", "/admin-dashboard/results", "/parent-dashboard"]) {
    assert.match(path, fallback);
  }
  for (const path of ["/api", "/api/health", "/api/events/public", "/uploads/events/a.jpg", "/assets/app.js"]) {
    assert.doesNotMatch(path, fallback);
  }
});

test("database calls share an attempt, retry failures and reuse a healthy pool", async () => {
  let attempts = 0;
  const driver = {
    connection: { readyState: 0 },
    async connect() {
      if (++attempts === 1) throw new Error("offline");
      this.connection.readyState = 1;
      return this;
    }
  };
  const connect = database.createConnector(driver);
  const failed = await Promise.allSettled([connect(), connect()]);
  assert.deepEqual(failed.map(r => r.status), ["rejected", "rejected"]);
  assert.equal(attempts, 1);
  await Promise.all([connect(), connect()]);
  assert.equal(await connect(), driver);
  assert.equal(attempts, 2);
  driver.connection.readyState = 0;
  await connect();
  assert.equal(attempts, 3);
});

test("serverless entry serves API paths without real database or storage", async t => {
  let offline = true;
  const command = t.mock.fn(async () => ({ ok: 1 }));
  t.mock.method(database, "connectDatabase", async () => {
    if (offline) throw new Error("simulated internal failure");
    return { connection: { db: { command } } };
  });
  const { default: app } = await import("../../api/index.js");
  app.locals.photoStore = require("../utils/eventPhotos").photoStore({ enabled: false });
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const request = (path, options) => fetch("http://127.0.0.1:" + server.address().port + path, options);
  assert.equal((await request("/api/health")).status, 200);
  const unavailable = await request("/api/students");
  assert.equal(unavailable.status, 503);
  assert.doesNotMatch(await unavailable.text(), /simulated/);
  assert.equal((await request("/api/ready")).status, 503);
  assert.equal(command.mock.callCount(), 0);
  offline = false;
  const ready = await request("/api/ready");
  assert.equal(ready.status, 200);
  assert.deepEqual(await ready.json(), { status: "ready" });
  assert.deepEqual(command.mock.calls[0].arguments, [{ ping: 1 }]);
  command.mock.mockImplementation(async () => { throw new Error("private driver detail"); });
  const failedPing = await request("/api/ready");
  assert.equal(failedPing.status, 503);
  assert.deepEqual(await failedPing.json(), { status: "unavailable" });
  assert.match(failedPing.headers.get("cache-control"), /no-store/);
  assert.equal((await request("/api/health")).status, 200);
  for (const path of ["students", "teachers", "users", "reports?month=2026-05", "events", "student-portal/me", "classes", "school", "timetable", "teacher-portal/me", "applications/inbox"]) {
    assert.equal((await request("/api/" + path)).status, 401, path);
  }
  assert.equal((await request("/api/auth/register", { method: "POST" })).status, 403);
  const postJSON = body => ({ method: "POST", headers: { "Content-Type": "application/json" }, body });
  assert.equal((await request("/api/auth/login", postJSON("{"))).status, 400);
  const oversized = JSON.stringify({ images: ["A".repeat(3 * 1024 * 1024)] });
  assert.equal((await request("/api/events", postJSON(oversized))).status, 413);
  const missing = await request("/api/missing");
  assert.equal(missing.status, 404);
  assert.match(missing.headers.get("content-type"), /json/);
  assert.equal((await request("/uploads/events/missing.jpg")).status, 404);

  // Isolate role checks and photo handling from token signing and database access.
  let role = "student";
  t.mock.method(require("../models/Student"), "exists", async () => true);
  t.mock.method(require("jsonwebtoken"), "verify", () => ({ id: "mock", sv: 0 }));
  t.mock.method(require("../models/User"), "findById", () => ({
    select: async () => ({ role, linkedStudentId: "000000000000000000000002", sessionVersion: 0, _id: "000000000000000000000001", isActive: true })
  }));
  const options = {
    method: "POST",
    headers: { Authorization: "Bearer mock", "Content-Type": "application/json" },
    body: JSON.stringify({ images: [{}] })
  };
  assert.equal((await request("/api/events", options)).status, 403);
  for (const path of ["school", "classes", "timetable", "reports"]) {
    assert.equal((await request("/api/" + path, { headers: { Authorization: "Bearer mock" } })).status, 403);
  }
  role = "admin";
  assert.equal((await request("/api/events", options)).status, 503);
  assert.equal((await request("/api/events/1", { ...options, method: "PUT" })).status, 503);
  const Event = require("../models/Event");
  t.mock.method(Event.prototype, "save", async function () { return this; });
  const created = await request("/api/events", {
    ...options,
    body: JSON.stringify({ title: "Test", description: "Draft", eventDate: "2026-05-01", venue: "Hall" })
  });
  assert.equal(created.status, 201);
  assert.deepEqual((await created.json()).event.photos, []);
});
