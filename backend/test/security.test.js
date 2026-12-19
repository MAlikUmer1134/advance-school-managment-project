const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const express = require("express");
const User = require("../models/User");
const Student = require("../models/Student");
const Teacher = require("../models/Teacher");
const Timetable = require("../models/Timetable");
const { attempts } = require("../middleware/loginLimit");
const { connectDatabase } = require("../database");
const id = "000000000000000000000007";

async function fixture(t) {
  const app = express();
  app.use(express.json());
  app.use("/teachers", require("../router/teacherPortalRoutes"));
  app.use("/applications", require("../router/applicationRoutes"));
  app.use("/timetable", require("../middleware/requireAdmin"), require("../router/timetableRoutes"));
  app.use("/profile", require("../router/profileRoutes"));
  app.use("/auth", require("../router/authRoutes"));
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const user = { _id: id, sessionVersion: 1, role: "teacher", isActive: true, linkedTeacherId: id };
  const claims = { id, sv: 1 };
  t.mock.method(require("../models/Student"), "exists", async () => true);
  t.mock.method(require("jsonwebtoken"), "verify", () => claims);
  t.mock.method(User, "findById", () => ({ select: async () => user }));
  t.mock.method(User, "exists", async () => false);
  t.mock.method(Teacher, "exists", async () => true);
  const request = (path, body, method = body ? "POST" : "GET") => fetch("http://127.0.0.1:" + server.address().port + path, {
    headers: { Authorization: "Bearer mock", "Content-Type": "application/json" },
    method, body: JSON.stringify(body)
  });
  return { request, user, claims };
}

test("missing, duplicate, stale or disabled teacher links cannot use the portal or inbox", async t => {
  const { request, user, claims } = await fixture(t);
  const fallback = t.mock.method(Teacher, "findOne", async () => ({ _id: id }));
  user.linkedTeacherId = null;
  for (const path of ["/teachers/me", "/applications/inbox"]) assert.equal((await request(path)).status, 403);
  assert.equal(fallback.mock.callCount(), 0);
  user.linkedTeacherId = id;
  User.exists.mock.mockImplementation(async () => true);
  assert.equal((await request("/applications/inbox")).status, 403);
  User.exists.mock.mockImplementation(async () => false);
  Teacher.exists.mock.mockImplementation(async () => false);
  assert.equal((await request("/teachers/me")).status, 403);
  user.isActive = false;
  assert.equal((await request("/teachers/me")).status, 401);
  user.isActive = true;
  user.sessionVersion++;
  assert.equal((await request("/teachers/me")).status, 401);
  delete claims.sv;
  assert.equal((await request("/teachers/me")).status, 401);
});

test("teacher permissions follow ID and assigned section, never display name or historical exams", async t => {
  const { request } = await fixture(t);
  t.mock.method(Teacher, "findById", () => ({ select: async () => ({ _id: id, name: "Changed" }) }));
  const period = { teacherId: id, teacher: "Original", className: "6", section: "A", subject: "Art" };
  const periods = t.mock.method(Timetable, "find", () => ({ sort: async () => [period] }));
  let projection;
  const roster = t.mock.method(Student, "find", () => ({
    select(fields) { projection = fields; return { sort: async () => [] }; }
  }));
  const exam = t.mock.method(require("../models/Exam"), "find", () => ({ sort: async () => [] }));
  t.mock.method(require("../models/LearningResource"), "find", () => ({ sort: async () => [] }));
  t.mock.method(require("../models/Event"), "find", () => ({ sort: () => ({ limit: async () => [] }) }));
  assert.equal((await request("/teachers/me")).status, 200);
  assert.deepEqual(periods.mock.calls[0].arguments[0], { teacherId: id });
  assert.deepEqual(roster.mock.calls[0].arguments[0], { className: { $in: ["6-A"] } });
  assert.equal(projection, "_id name rollNumber className");
  assert.deepEqual(exam.mock.calls[0].arguments[0], { $or: [{ className: "6", section: "A", subject: "Art" }] });
  assert.equal((await request("/teachers/attendance?className=6&section=B")).status, 403);
  assert.equal((await request("/teachers/attendance", {
    className: "6", section: "A", date: "2026-04-01", records: [{ studentId: "other", status: "Present" }]
  })).status, 403);
  periods.mock.mockImplementation(() => ({ sort: async () => [] }));
  assert.equal((await request("/teachers/attendance?className=6&section=A")).status, 403);
  assert.equal(roster.mock.callCount(), 3);
});

test("period writes reject name-only input and derive display name from ID", async t => {
  const { request, user } = await fixture(t);
  const data = { teacher: "Wrong", className: "6", section: "B", subject: "Art",
    day: "Tuesday", startTime: "09:00", endTime: "09:30" };
  assert.equal((await request("/timetable", data)).status, 403);
  user.role = "admin";
  assert.equal((await request("/timetable", data)).status, 400);
  t.mock.method(Teacher, "findById", () => ({ select: async () => ({ _id: id, name: "Correct" }) }));
  t.mock.method(Timetable, "exists", async () => false);
  const created = t.mock.method(Timetable, "create", async input => input);
  for (const model of [Student, User]) t.mock.method(model, "find", () => ({ select: async () => [] }));
  assert.equal((await request("/timetable", { ...data, teacherId: id })).status, 201);
  assert.equal(created.mock.calls[0].arguments[0].teacher, "Correct");
  assert.equal(created.mock.calls[0].arguments[0].teacherId, id);
});

test("login throttle stops an over-budget request before password lookup", async t => {
  const { request } = await fixture(t);
  const lookup = t.mock.method(User, "findOne", async () => null);
  let calls = 0;
  t.mock.method(attempts, "findOneAndUpdate", async () => ({ count: ++calls === 2 ? 11 : 1 }));
  const res = await request("/auth/login", { email: "test@example.invalid", password: "mock" });
  assert.equal(res.status, 429);
  assert.ok(Number(res.headers.get("retry-after")) > 0);
  assert.equal(lookup.mock.callCount(), 0);
});

test("reject placeholder configuration before any Mongo connection", async t => {
  const connect = t.mock.method(require("mongoose"), "connect", async () => {});
  const saved = { ...process.env };
  try {
    process.env.MONGODB_URI = "mongodb://example.invalid/mock";
    process.env.JWT_SECRET = "replace_" + "placeholder".repeat(4);
    await assert.rejects(connectDatabase());
    assert.equal(connect.mock.callCount(), 0);
  } finally {
    for (const key of ["MONGODB_URI", "JWT_SECRET"]) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
});

test("a password change advances the session version and invalidates the old bearer", async t => {
  const { request, user } = await fixture(t);
  user.role = "student";
  user.linkedStudentId = id;
  const account = { password: "synthetic", $inc(key, amount) { user[key] += amount; }, async save() {} };
  User.findById.mock.mockImplementation(() => ({ ...account, select: async () => user }));
  const bcrypt = require("bcryptjs");
  t.mock.method(bcrypt, "compare", async value => value === "before");
  t.mock.method(bcrypt, "hash", async () => "synthetic");
  const updated = await request("/profile/change-password", {
    currentPassword: "before", newPassword: "after-change", confirmPassword: "after-change"
  }, "PUT");
  assert.equal(updated.status, 200);
  assert.equal(user.sessionVersion, 2);
  assert.equal((await request("/profile/me")).status, 401);
});

test("login denies duplicate teacher assignments before issuing a token", async t => {
  const { request, user } = await fixture(t);
  t.mock.method(attempts, "findOneAndUpdate", async () => ({ count: 1 }));
  t.mock.method(User, "findOne", async () => user);
  t.mock.method(require("bcryptjs"), "compare", async () => true);
  const sign = t.mock.method(require("jsonwebtoken"), "sign", () => "mock");
  User.exists.mock.mockImplementation(async () => true);
  const response = await request("/auth/login", { email: "teacher@example.invalid", password: "mock" });
  assert.equal(response.status, 403);
  assert.equal(sign.mock.callCount(), 0);
});

test("unlinked students and parents cannot retain inbox access", async t => {
  const { request, user } = await fixture(t);
  for (const role of ["student", "parent"]) {
    user.role = role;
    assert.equal((await request("/applications/notifications")).status, 403);
  }
  user.linkedStudentIds = [id];
  user.notificationsAfter = new Date();
  const find = t.mock.method(require("../models/Notification"), "find", () => ({
    sort: () => ({ limit: async () => [] })
  }));
  assert.equal((await request("/applications/notifications")).status, 200);
  assert.deepEqual(find.mock.calls[0].arguments[0].createdAt, { $gt: user.notificationsAfter });
});
