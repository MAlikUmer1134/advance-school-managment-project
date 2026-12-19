const express = require("express");
const bcrypt = require("bcryptjs");
const Teacher = require("../models/Teacher");
const User = require("../models/User");
const requireAdmin = require("../middleware/requireAdmin");
const router = express.Router();
router.use(requireAdmin);

const fields = ["name", "email", "phone", "subject", "qualification", "address", "monthlySalary", "employmentType", "joiningDate", "salaryNotes"];
function profileFields(body) {
  const data = Object.fromEntries(fields.filter(key => Object.hasOwn(body, key)).map(key => [key, body[key]]));
  if (data.joiningDate === "") data.joiningDate = null;
  if (data.monthlySalary === "") data.monthlySalary = 0;
  return data;
}
function fail(message, status = 400) { throw Object.assign(new Error(message), { status }); }
function respondError(res, error) {
  res.status(error.status || (error.code === 11000 ? 409 : 400)).json({ message: error.code === 11000 ? "This email is already in use." : error.message });
}
async function saveTeacher(req, res, existing) {
  const teacher = existing || new Teacher();
  const previous = existing ? Object.fromEntries(fields.map(k => [k, existing[k]])) : null;
  teacher.set(profileFields(req.body));
  await teacher.validate();
  const linked = existing ? await User.findOne({ role: "teacher", linkedTeacherId: teacher._id }) : null;
  const create = req.body.createLoginAccount === true;
  if (create && linked) fail("This teacher already has a login account.", 409);
  if (create && (typeof req.body.password !== "string" || req.body.password.length < 8 || Buffer.byteLength(req.body.password) > 72)) fail("Password must be at least 8 characters and at most 72 bytes.");
  if (create || linked) {
    const conflict = await User.findOne({ email: teacher.email, ...(linked ? { _id: { $ne: linked._id } } : {}) });
    if (conflict) fail("This email already has a login account. Use User Management to link an existing teacher account.", 409);
  }
  const password = create ? await bcrypt.hash(req.body.password, 10) : null;
  await teacher.save();
  try {
    if (create) await User.create({ name: teacher.name, email: teacher.email, password, role: "teacher", linkedTeacherId: teacher._id });
    else if (linked) await User.updateOne({ _id: linked._id }, { $set: { name: teacher.name, email: teacher.email } }, { runValidators: true });
  } catch (error) {
    if (previous) { teacher.set(previous); await teacher.save(); }
    else await Teacher.deleteOne({ _id: teacher._id });
    throw error;
  }
  res.status(existing ? 200 : 201).json({ message: existing ? "Teacher updated successfully" : "Teacher added successfully", teacher });
}
router.post("/", async (req, res) => {
  try { await saveTeacher(req, res, null); } catch (error) { respondError(res, error); }
});
router.get("/", async (req, res) => {
  try {
    const teachers = await Teacher.find().lean();
    const accounts = await User.find({ role: "teacher", linkedTeacherId: { $in: teachers.map(t => t._id) } }).select("linkedTeacherId isActive").lean();
    const status = new Map(accounts.map(a => [String(a.linkedTeacherId), a.isActive ? "Active" : "Inactive"]));
    res.json({ message: "Teachers fetched successfully", teachers: teachers.map(t => ({ ...t, loginStatus: status.get(String(t._id)) || "No account" })) });
  } catch { res.status(500).json({ message: "Failed to fetch teachers" }); }
});
router.put("/:id", async (req, res) => {
  try {
    const teacher = await Teacher.findById(req.params.id);
    if (!teacher) fail("Teacher not found", 404);
    await saveTeacher(req, res, teacher);
  } catch (error) { respondError(res, error); }
});
router.delete("/:id", async (req, res) => {
  try {
    const teacher = await Teacher.findById(req.params.id);
    if (!teacher) fail("Teacher not found", 404);
    await User.updateMany({ role: "teacher", linkedTeacherId: teacher._id }, { $set: { isActive: false, linkedTeacherId: null }, $inc: { sessionVersion: 1 } });
    await teacher.deleteOne();
    res.json({ message: "Teacher deleted successfully" });
  } catch (error) { respondError(res, error); }
});
module.exports = router;
