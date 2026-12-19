const test = require("node:test");
const assert = require("node:assert/strict");
const sharp = require("sharp");
const Application = require("../models/Application");
const User = require("../models/User");
const Timetable = require("../models/Timetable");
const Event = require("../models/Event");
const { attempts, loginLimit } = require("../middleware/loginLimit");
const { decode, photoStore } = require("../utils/eventPhotos");

const id = "000000000000000000000001";

// Mock collection operations so casting, validation and save hooks actually run.
test("application numbering and teacher ID validation work with the installed ODM", async t => {
  const insert = t.mock.method(Application.collection, "insertOne", async doc => ({
    acknowledged: true, insertedId: doc._id
  }));
  await Application.create({
    applicantUserId: id, applicantName: "Synthetic", applicantRole: "student",
    subject: "Offline test", message: "Example", receiverRole: "teacher", receiverTeacherId: id
  });
  const record = insert.mock.calls[0].arguments[0];
  assert.match(record.applicationNumber, /^APP-/);
  assert.ok(record.receiverTeacherId.equals(id));
  const period = new Timetable({
    className: "5", section: "A", subject: "Art", teacher: "Synthetic",
    day: "Tuesday", startTime: "08:00", endTime: "09:00"
  });
  await assert.rejects(period.validate(), /teacherId/);
  period.teacherId = id;
  await period.validate();
  assert.ok(period.teacherId.equals(id));
});

test("legacy accounts acquire an atomic session version increment", async t => {
  const update = t.mock.method(User.collection, "updateOne", async () => ({ matchedCount: 1, modifiedCount: 1 }));
  const user = User.hydrate({ _id: id, role: "teacher", linkedTeacherId: id },
    { sessionVersion: 1, role: 1, linkedTeacherId: 1 });
  assert.equal(user.sessionVersion, 0);
  user.$inc("sessionVersion", 1);
  await user.save();
  assert.equal(update.mock.calls[0].arguments[1].$inc.sessionVersion, 1);
});

test("event cleanup uses a single versioned write and detects conflicting saves", async t => {
  const update = t.mock.method(Event.collection, "updateOne", async () => ({ matchedCount: 1, modifiedCount: 1 }));
  const event = Event.hydrate({
    _id: id, __v: 3, title: "Test", description: "Mock", venue: "Mock", eventDate: new Date(),
    status: "Published", className: "All Classes", audience: "All",
    photos: [{ filename: "example.webp", storage: "blob" }]
  });
  event.pendingDeletes.push({ filename: event.photos[0].filename, storage: "blob" });
  event.photos = [];
  await event.save();
  assert.equal(update.mock.callCount(), 1);
  const [filter, changes] = update.mock.calls[0].arguments;
  assert.equal(filter.__v, 3);
  assert.equal(changes.$inc.__v, 1);
  assert.equal(changes.$set.photos.length, 0);
  assert.ok(changes.$push?.pendingDeletes || changes.$set.pendingDeletes);
  assert.doesNotMatch(JSON.stringify(event), /example\.webp/);
  update.mock.mockImplementation(async () => ({ matchedCount: 0, modifiedCount: 0 }));
  event.pendingDeletes = [];
  await assert.rejects(event.save(), { name: "VersionError" });
});

test("login throttle uses the post-update count and rejects request eleven", async t => {
  const buckets = new Map();
  t.mock.method(Date, "now", () => 1800000000000);
  t.mock.method(attempts.collection, "findOneAndUpdate", async (filter, update, options) => {
    assert.equal(options.returnDocument, "after");
    assert.equal(options.upsert, true);
    assert.equal(update.$inc.count, 1);
    const count = (buckets.get(filter._id) || 0) + 1;
    buckets.set(filter._id, count);
    return { _id: filter._id, count };
  });
  for (let index = 1; index <= 11; index++) {
    let status;
    const req = { ip: "192.0.2.1", get: () => undefined,
      body: { email: "sample@example.invalid", password: "mock" } };
    const res = { locals: {}, set() {}, status(code) { status = code; return this; }, json() {} };
    await loginLimit(req, res, () => { status = 200; });
    assert.equal(status, index > 10 ? 429 : 200);
  }
  assert.equal(buckets.size, 2);
});

for (const format of ["jpeg", "png", "webp", "gif"]) {
  test("Sharp sanitizes " + format + " through a private in-memory Blob round trip", async () => {
    const files = new Map();
    const store = photoStore({ enabled: true, blob: {
      async put(key, bytes, options) {
        assert.equal(options.access, "private");
        assert.equal(options.contentType, "image/webp");
        files.set(key, bytes);
      },
      async get(key, options) {
        assert.equal(options.access, "private");
        return { stream: new Response(files.get(key)).body };
      },
      async del(key) { files.delete(key); }
    } });
    const input = await sharp({ create: { width: 2800, height: 180, channels: 3, background: "#336699" } })
      .withMetadata().toFormat(format).toBuffer();
    const type = "image/" + format;
    const sanitized = await decode({ type, data: "data:" + type + ";base64," + input.toString("base64") });
    const photo = await store.save(sanitized);
    assert.equal(files.size, 1);
    const read = await store.read(photo);
    const info = await sharp(read.bytes).metadata();
    assert.equal(info.format, "webp");
    assert.equal(info.width, 2560);
    assert.ok(!info.exif && !info.xmp && !info.icc);
    await store.remove(photo);
    assert.equal(files.size, 0);
  });
}
