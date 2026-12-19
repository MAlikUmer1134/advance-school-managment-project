const express = require("express");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Student = require("../models/Student");
const Teacher = require("../models/Teacher");
const requireAdmin = require("../middleware/requireAdmin");

const router = express.Router();
router.use(requireAdmin);

// List accounts without exposing password hashes.
router.get("/", async (_req, res) => {
  try {
    const users = await User.find().select("-password").populate("linkedStudentId", "name rollNumber className").populate("linkedStudentIds", "name rollNumber className").populate("linkedTeacherId", "name email subject").sort({ createdAt: -1 });
    res.json(users);
  } catch {
    res.status(500).json({ message: "Unable to load user accounts." });
  }
});

// Create teacher, student or parent accounts. Admin accounts cannot be created here.
router.post("/", async (req, res) => {
  try {
    const { name, email, password, role, linkedStudentId, linkedTeacherId } = req.body;
    const requestedStudentIds = Array.isArray(req.body.linkedStudentIds) ? req.body.linkedStudentIds : (linkedStudentId ? [linkedStudentId] : []);
    if (!name?.trim() || !email?.trim() || !password || !role) {
      return res.status(400).json({ message: "Name, email, password and role are required." });
    }
    if (!["teacher", "student", "parent"].includes(role)) {
      return res.status(400).json({ message: "Select a valid account role." });
    }
    if (typeof password !== "string" || password.length < 8 || Buffer.byteLength(password) > 72) return res.status(400).json({ message: "Password must be at least 8 characters and at most 72 bytes." });
    const normalizedEmail = email.toLowerCase().trim();
    if (await User.findOne({ email: normalizedEmail })) return res.status(409).json({ message: "This email already has an account." });

    let teacherId = null;
    if (role === "teacher") {
      if (!linkedTeacherId) return res.status(400).json({ message: "Select the Teacher Management profile to link with this login account." });
      const teacherProfile = await Teacher.findById(linkedTeacherId);
      if (!teacherProfile) return res.status(404).json({ message: "Selected Teacher Management profile was not found." });
      if (teacherProfile.email.toLowerCase().trim() !== normalizedEmail) return res.status(400).json({ message: "Teacher login email must match the email saved in Teacher Management." });
      if (teacherProfile.name.trim().toLowerCase() !== name.trim().toLowerCase()) return res.status(400).json({ message: "Teacher account name must match the selected Teacher Management profile." });
      if (await User.exists({ linkedTeacherId: teacherProfile._id })) {
        return res.status(409).json({ message: "That teacher already has a linked account." });
      }
      teacherId = teacherProfile._id;
    }

    let studentId = null;
    if (role === "student") {
      if (!req.body.linkedStudentId) {
        return res.status(400).json({ message: "Select an existing Student Management record for this student account." });
      }
      const studentProfile = await Student.findById(req.body.linkedStudentId);
      if (!studentProfile) return res.status(404).json({ message: "Selected Student Management record was not found." });
      if (studentProfile.email.toLowerCase().trim() !== normalizedEmail) {
        return res.status(400).json({ message: "Student login email must match the email saved in Student Management." });
      }
      if (studentProfile.name.trim().toLowerCase() !== name.trim().toLowerCase()) {
        return res.status(400).json({ message: "Student account name must match the selected Student Management record." });
      }
      const existingStudentAccount = await User.findOne({ role: "student", linkedStudentId: studentProfile._id });
      if (existingStudentAccount) return res.status(409).json({ message: "This student already has a login account." });
      studentId = studentProfile._id;
    }

    if (role === "parent") {
      if (!requestedStudentIds.length) return res.status(400).json({ message: "Select at least one child/student for this parent account." });
      const uniqueIds = [...new Set(requestedStudentIds.map(String))];
      const linkedStudents = await Student.find({ _id: { $in: uniqueIds } });
      if (linkedStudents.length !== uniqueIds.length) return res.status(404).json({ message: "One or more selected student records were not found." });
    }

    const user = await User.create({
      name: name.trim(), email: normalizedEmail,
      password: await bcrypt.hash(password, 10), role,
      linkedStudentId: role === "student" ? studentId : null,
      linkedStudentIds: role === "parent" ? [...new Set(requestedStudentIds.map(String))] : [],
      linkedTeacherId: role === "teacher" ? teacherId : null
    });
    const safeUser = await User.findById(user._id).select("-password").populate("linkedStudentId", "name rollNumber className").populate("linkedStudentIds", "name rollNumber className").populate("linkedTeacherId", "name email subject");
    res.status(201).json({ message: "Account created successfully.", user: safeUser });
  } catch (error) {
    console.error("CREATE USER ERROR:", error);
    res.status(500).json({ message: error.code === 11000 ? "This email already has an account. Please check the details." : "Unable to create account." });
  }
});


// Remove one child link from a parent account. This does NOT delete the Student record.
router.delete("/:id/linked-students/:studentId", async (req, res) => {
  try {
    const { id, studentId } = req.params;
    const user = await User.findById(id);
    if (!user) return res.status(404).json({ message: "Account not found." });
    if (user.role !== "parent") return res.status(400).json({ message: "Only parent accounts can have child links removed here." });

    const currentIds = [...new Set([
      ...(user.linkedStudentIds || []).map(value => String(value)),
      ...(user.linkedStudentId ? [String(user.linkedStudentId)] : [])
    ])];
    if (!currentIds.includes(String(studentId))) {
      return res.status(404).json({ message: "This student is not linked to the selected parent account." });
    }

    const remainingIds = currentIds.filter(value => value !== String(studentId));
    user.notificationsAfter = new Date();
    user.$inc("sessionVersion", 1);
    user.linkedStudentIds = remainingIds;
    user.linkedStudentId = remainingIds[0] || null; // keep legacy single-link compatibility
    await user.save();

    const safeUser = await User.findById(user._id).select("-password")
      .populate("linkedStudentId", "name rollNumber className")
      .populate("linkedStudentIds", "name rollNumber className").populate("linkedTeacherId", "name email subject");
    res.json({ message: "Child access removed from this parent account. The student record was not deleted.", user: safeUser });
  } catch (error) {
    console.error("UNLINK PARENT CHILD ERROR:", error);
    res.status(500).json({ message: "Unable to remove child access." });
  }
});

// Link an existing student or parent account to a Student Management record.
router.patch("/:id/link-student", async (req, res) => {
  try {
    const { linkedStudentId } = req.body;
    if (!linkedStudentId) return res.status(400).json({ message: "Select a student record." });
    const [user, student] = await Promise.all([User.findById(req.params.id), Student.findById(linkedStudentId)]);
    if (!user) return res.status(404).json({ message: "Account not found." });
    if (!student) return res.status(404).json({ message: "Student record not found." });
    if (!["student", "parent"].includes(user.role)) return res.status(400).json({ message: "Only student and parent accounts can be linked." });
    if (user.role === "student" && student.email.toLowerCase() !== user.email.toLowerCase()) {
      return res.status(400).json({ message: "Student login email must match the Student Management email." });
    }
    if (user.role === "parent") {
      const currentIds = (user.linkedStudentIds || []).map(id => String(id));
      if (user.linkedStudentId) currentIds.push(String(user.linkedStudentId));
      user.linkedStudentIds = [...new Set([...currentIds, String(student._id)])];
      if (!user.linkedStudentId) user.linkedStudentId = student._id; // supports older parent records
    } else {
      if (user.linkedStudentId && !user.linkedStudentId.equals(student._id)) {
        return res.status(409).json({ message: "Existing student links cannot be reassigned." });
      }
      user.linkedStudentId = student._id;
    }
    user.$inc("sessionVersion", 1);
    await user.save();
    const safeUser = await User.findById(user._id).select("-password").populate("linkedStudentId", "name rollNumber className").populate("linkedStudentIds", "name rollNumber className").populate("linkedTeacherId", "name email subject");
    res.json({ message: "Student record linked successfully.", user: safeUser });
  } catch {
    res.status(500).json({ message: "Unable to link student record." });
  }
});

// Link an existing teacher login to a Teacher Management profile.
router.patch("/:id/link-teacher", async (req, res) => {
  try {
    const [user, teacher] = await Promise.all([User.findById(req.params.id), Teacher.findById(req.body.linkedTeacherId)]);
    if (!user) return res.status(404).json({ message: "Account not found." });
    if (user.role !== "teacher") return res.status(400).json({ message: "Only teacher accounts can be linked to a teacher profile." });
    if (!teacher) return res.status(404).json({ message: "Teacher Management profile not found." });
    if (teacher.email.toLowerCase().trim() !== user.email.toLowerCase().trim()) return res.status(400).json({ message: "Teacher login email must match the Teacher Management email." });
    if (teacher.name.trim().toLowerCase() !== user.name.trim().toLowerCase()) return res.status(400).json({ message: "Teacher login name must match the Teacher Management name." });
    if (user.linkedTeacherId && !user.linkedTeacherId.equals(teacher._id)) {
      return res.status(409).json({ message: "Existing teacher links cannot be reassigned." });
    }
    if (await User.exists({ linkedTeacherId: teacher._id, _id: { $ne: user._id } })) {
      return res.status(409).json({ message: "That teacher already has a linked account." });
    }
    if (!user.linkedTeacherId) {
      const linked = await User.updateOne(
        { _id: user._id, role: "teacher", linkedTeacherId: null },
        { $set: { linkedTeacherId: teacher._id }, $inc: { sessionVersion: 1 } }
      );
      if (!linked.matchedCount) return res.status(409).json({ message: "Account changed. Refresh and retry." });
    }
    const safeUser = await User.findById(user._id).select("-password").populate("linkedTeacherId", "name email subject");
    res.json({ message: "Teacher profile linked successfully.", user: safeUser });
  } catch (error) {
    console.error("LINK TEACHER ERROR:", error);
    res.status(500).json({ message: "Unable to link teacher profile." });
  }
});

router.patch("/:id/status", async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: "Account not found." });
    if (user.role === "admin") return res.status(400).json({ message: "Admin account status cannot be changed here." });
    if (typeof req.body.isActive !== "boolean") return res.status(400).json({ message: "Invalid status." });
    user.$inc("sessionVersion", 1);
    user.isActive = req.body.isActive;
    await user.save();
    res.json({ message: "Account status updated.", isActive: user.isActive });
  } catch {
    res.status(500).json({ message: "Unable to update account status." });
  }
});

module.exports = router;
