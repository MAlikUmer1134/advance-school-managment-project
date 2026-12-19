const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const express = require("express");
const Event = require("../models/Event");
const Student = require("../models/Student");
const User = require("../models/User");
const { photoStore, decode } = require("../utils/eventPhotos");
const { canView } = require("../utils/eventAccess");
const router = require("../router/eventRoutes");

const id = "000000000000000000000001";
const image = {
  type: "image/png",
  data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
};
const details = { title: "Meeting", description: "Details", venue: "Hall", eventDate: "2026-04-01" };

async function setup(t) {
  const app = express();
  const calls = [];
  const blob = {
    async put(key, bytes, options) { calls.push({ op: "put", key, bytes, options }); },
    async get(key, options) {
      calls.push({ op: "get", key, options });
      return { stream: new Response(Buffer.from(image.data, "base64")).body };
    },
    async del(key) {
      calls.push({ op: "del", key });
      if (key === calls.failOnce) { delete calls.failOnce; throw new Error("offline"); }
    }
  };
  app.locals.photoStore = photoStore({ enabled: true, blob });
  app.use(express.json(), router);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  t.mock.method(require("../models/Student"), "exists", async () => true);
  t.mock.method(require("jsonwebtoken"), "verify", role => ({ id: role, sv: 0 }));
  t.mock.method(User, "findById", role => ({
    select: async () => ({ _id: id, role, sessionVersion: 0, isActive: true, linkedStudentId: id })
  }));
  t.mock.method(Student, "find", () => ({ select: async () => [{ className: "1-A" }] }));
  const request = (path, role, method = "GET", body) => fetch(
    "http://127.0.0.1:" + server.address().port + path, {
      method,
      headers: { "Content-Type": "application/json", ...(role ? { Authorization: "Bearer " + role } : {}) },
      body: JSON.stringify(body)
    });
  return { request, calls };
}

test("public feed excludes parent, student, teacher, class-specific and draft events", async t => {
  const { request } = await setup(t);
  const base = { ...details, audience: "All", status: "Published", className: "All Classes" };
  const events = [{}, { audience: "Parents" }, { audience: "Students" }, { audience: "Teachers" },
    { className: "1" }, { status: "Draft" }].map(change => new Event({ ...base, ...change }));
  t.mock.method(Event, "find", filter => {
    assert.deepEqual(filter, { audience: "All", status: "Published", className: "All Classes" });
    return { select: () => ({ sort: () => events.filter(e =>
      Object.entries(filter).every(([k, v]) => e[k] === v)) }) };
  });
  const response = await request("/public");
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).events.map(e => e._id), [String(events[0]._id)]);
});

test("photo URL respects audience changes, linked class and drafts before reading private Blob", async t => {
  const { request, calls } = await setup(t);
  const event = new Event({ ...details, _id: id, status: "Published", audience: "All", className: "All Classes",
    photos: [{ storage: "blob", filename: "example.png", url: "/uploads/events/legacy.png" }] });
  t.mock.method(Event, "findById", async () => event);
  const path = "/" + id + "/photos/example.png";
  assert.deepEqual(event.toJSON().photos, [{ filename: "example.png", url: "/api/events" + path }]);
  const response = await request(path);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control"), /no-store/);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), Buffer.from(image.data, "base64"));
  assert.equal(calls[0].options.access, "private");
  event.audience = "Parents";
  assert.equal((await request(path)).status, 401);
  for (const role of ["teacher", "student"]) assert.equal((await request(path, role)).status, 403);
  event.className = "2";
  assert.equal((await request(path, "parent")).status, 403);
  assert.equal(calls.length, 1);
  event.className = "1";
  assert.equal((await request(path, "parent")).status, 200);
  assert.equal(await canView(event, { role: "parent" }), false);
  event.status = "Draft";
  assert.equal((await request(path, "parent")).status, 403);
  assert.equal((await request(path, "admin")).status, 200);
  assert.equal((await request("/" + id + "/photos/other.png", "admin")).status, 404);
  assert.equal(calls.length, 3);
});

test("only admins can add or remove photos, and database failures clean up new private objects", async t => {
  const { request, calls } = await setup(t);
  let saved;
  t.mock.method(Event.prototype, "save", async function () { saved = this; });
  t.mock.method(Event, "findById", async () => saved);
  const body = { ...details, audience: "Parents", images: [image] };
  assert.equal((await request("/", "parent", "POST", body)).status, 403);
  assert.equal((await request("/", "admin", "POST", { ...details, images: [image, image] })).status, 400);
  assert.equal(calls.length, 0);
  const response = await request("/", "admin", "POST", body);
  assert.equal(response.status, 201);
  const photo = (await response.json()).event.photos[0];
  assert.equal(calls[0].options.access, "private");
  assert.equal(calls[0].key, "events/" + photo.filename);
  assert.equal(saved.photos[0].storage, "blob");
  const path = photo.url.slice("/api/events".length);
  assert.equal((await request(path, "student", "DELETE")).status, 403);
  assert.equal(calls.length, 1);
  assert.equal((await request(path, "admin", "DELETE")).status, 200);
  assert.deepEqual(calls[1], { op: "del", key: calls[0].key });
  assert.equal(saved.photos.length, 0);
  t.mock.method(Event, "exists", async () => null);
  Event.prototype.save.mock.mockImplementation(async () => { throw new Error("offline"); });
  assert.equal((await request("/", "admin", "POST", body)).status, 500);
  assert.deepEqual(calls[3], { op: "del", key: calls[2].key });
});

test("reject mismatched, oversized and unsafe media", async () => {
  await assert.rejects(decode({ ...image, type: "image/jpeg" }));
  await assert.rejects(decode({ ...image, data: "invalid" }));
  const bytes = Buffer.alloc(2 * 1024 * 1024 + 1);
  Buffer.from(image.data, "base64").copy(bytes);
  await assert.rejects(decode({ ...image, data: bytes.toString("base64") }));
  const local = photoStore({ local: true, enabled: false });
  assert.equal(local.available({ filename: "../file.png" }), false);
  assert.equal(local.available({ filename: "photo.png", storage: "blob" }), false);
});

test("class photos require an active link to the matching class or teacher assignment", async t => {
  const event = { status: "Published", className: "1", audience: "All" };
  t.mock.method(Student, "find", query => ({
    select: async () => query._id.$in.includes(id) ? [{ className: "1-B" }] : []
  }));
  t.mock.method(require("../models/Teacher"), "findById", async () => ({ _id: id, name: "Test" }));
  t.mock.method(require("../models/Timetable"), "exists", async query => query.className === "1" && query.teacherId === id && !query.teacher);
  assert.equal(await canView(event, null), false);
  assert.equal(await canView(event, { role: "student", linkedStudentId: id }), true);
  assert.equal(await canView(event, { role: "parent", linkedStudentIds: ["other", id] }), true);
  assert.equal(await canView(event, { role: "teacher", email: "unlinked" }), false);
  const teacher = { role: "teacher", linkedTeacherId: id };
  assert.equal(await canView(event, teacher), true);
  assert.equal(await canView({ ...event, className: "2" }, teacher), false);
  assert.equal(await canView({ ...event, audience: "Parents" }, teacher), false);
});

test("whole event deletion is admin-only and refuses unavailable legacy media", async t => {
  const { request, calls } = await setup(t);
  const event = new Event({ ...details, _id: id, photos: [
    { storage: "blob", filename: "private.png" }, { filename: "legacy.jpg" }
  ] });
  t.mock.method(Event, "findById", async () => event);
  t.mock.method(Event.prototype, "save", async function () { return this; });
  const remove = t.mock.method(Event, "deleteOne", async () => ({ deletedCount: 1 }));
  assert.equal((await request("/" + id, "parent", "DELETE")).status, 403);
  assert.equal((await request("/" + id, "admin", "DELETE")).status, 503);
  assert.equal(remove.mock.callCount(), 0);
  assert.equal(calls.length, 0);
  event.photos.pop();
  assert.equal((await request("/" + id, "admin", "DELETE")).status, 200);
  assert.equal(remove.mock.callCount(), 1);
  assert.deepEqual(calls, [{ op: "del", key: "events/private.png" }]);
});

test("storage remains untouched if a version conflict prevents reference removal", async t => {
  const { request, calls } = await setup(t);
  const event = new Event({ ...details, _id: id, photos: [{ storage: "blob", filename: "protected.png" }] });
  t.mock.method(Event, "findById", async () => event);
  t.mock.method(Event.prototype, "save", async () => { throw Object.assign(new Error(), { name: "VersionError" }); });
  assert.equal((await request("/" + id + "/photos/protected.png", "admin", "DELETE")).status, 409);
  assert.equal(calls.length, 0);
});

test("partial deletion leaves a private, retryable tombstone", async t => {
  const { request, calls } = await setup(t);
  const event = new Event({ ...details, _id: id, status: "Published",
    photos: ["first.png", "second.png"].map(filename => ({ storage: "blob", filename })) });
  t.mock.method(Event, "findById", async () => event);
  const saved = t.mock.method(Event.prototype, "save", async function () { return this; });
  const deleted = t.mock.method(Event, "deleteOne", async () => ({ deletedCount: 1 }));
  calls.failOnce = "events/second.png";
  assert.equal((await request("/" + id, "admin", "DELETE")).status, 202);
  assert.equal(saved.mock.callCount(), 1);
  assert.equal(event.status, "Draft");
  assert.equal(event.photos.length, 0);
  assert.equal(event.pendingDeletes.length, 2);
  assert.equal(event.toJSON().pendingDeletes, undefined);
  assert.equal(deleted.mock.callCount(), 0);
  assert.equal((await request("/" + id + "/cleanup", "student", "POST")).status, 403);
  assert.equal((await request("/" + id + "/cleanup", "admin", "POST")).status, 200);
  assert.equal(deleted.mock.callCount(), 1);
});

test("raster decoding strips metadata and rejects forged headers and excessive dimensions", async () => {
  const sharp = require("sharp");
  const input = await sharp(Buffer.from(image.data, "base64")).withMetadata().png().toBuffer();
  assert.ok((await sharp(input).metadata()).exif);
  const result = await decode({ type: "image/png", data: input.toString("base64") });
  const info = await sharp(result.bytes).metadata();
  assert.equal(info.format, "webp");
  assert.equal(info.exif, undefined);
  assert.equal(info.xmp, undefined);
  await assert.rejects(decode({ ...image, data: image.data.slice(0, 20) }));
  const wide = await sharp({ create: { width: 8193, height: 1, channels: 3, background: "white" } }).png().toBuffer();
  await assert.rejects(decode({ ...image, data: wide.toString("base64") }));
});

test("incomplete historical events do not inherit public photo access from schema defaults", async t => {
  const { request, calls } = await setup(t);
  const event = Event.hydrate({ ...details, _id: id, status: "Published",
    photos: [{ storage: "blob", filename: "legacy.png" }] });
  t.mock.method(Event, "findById", async () => event);
  assert.equal((await request("/" + id + "/photos/legacy.png")).status, 401);
  assert.equal(calls.length, 0);
});

test("an ambiguous save acknowledgement never deletes a referenced Blob", async t => {
  const { request, calls } = await setup(t);
  t.mock.method(Event.prototype, "save", async () => { throw new Error("unknown commit outcome"); });
  t.mock.method(Event, "exists", async () => ({ _id: id }));
  const response = await request("/", "admin", "POST", { ...details, images: [image] });
  assert.equal(response.status, 500);
  assert.deepEqual(calls.map(item => item.op), ["put"]);
});
