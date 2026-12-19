const express = require("express");
const mongoose = require("mongoose");
const requireAuth = require("../middleware/requireAuth");
const Application = require("../models/Application");
const Student = require("../models/Student");
const Teacher = require("../models/Teacher");
const Timetable = require("../models/Timetable");
const User = require("../models/User");
const Notification = require("../models/Notification");
const { notifyUsers, usersForStudents } = require("../utils/notifications");
const notify = async (userIds, title, message, applicationId) => notifyUsers(userIds, { title, message, applicationId, section: "applications", relatedType: "application", relatedId: applicationId, actionUrl: "/applications" });
const router = express.Router();
router.use(requireAuth);

const classParts = value => { const p = String(value || "").split("-"); return { className: p.slice(0, -1).join("-") || value, section: p.length > 1 ? p[p.length - 1] : "" }; };
const addHistory = (app, action, note, user) => app.history.push({ action, note: note || "", byUserId: user._id, byName: user.name, byRole: user.role });

router.get("/options", async (req, res) => {
  try {
    if (!["student", "parent"].includes(req.user.role)) return res.json({ teachers: [] });
    let student;
    if (req.user.role === "student") student = req.user.linkedStudentId ? await Student.findById(req.user.linkedStudentId) : null;
    else {
      const ids = [...(req.user.linkedStudentIds || []).map(String), ...(req.user.linkedStudentId ? [String(req.user.linkedStudentId)] : [])];
      const requested = req.query.studentId || ids[0];
      if (!ids.includes(String(requested))) return res.status(403).json({ message: "You cannot select this student." });
      student = await Student.findById(requested);
    }
    if (!student) return res.status(409).json({ message: "Student profile is not linked to this account." });
    const { className, section } = classParts(student.className);
    const periods = await Timetable.find({ className, section });
    const names = [...new Set(periods.map(x => x.teacher).filter(Boolean))];
    const teachers = await Teacher.find({ name: { $in: names } }).select("_id name email").sort({ name: 1 });
    res.json({ teachers, student: { _id: student._id, name: student.name, className: student.className } });
  } catch (e) { res.status(500).json({ message: "Unable to load application recipients." }); }
});

router.post("/", async (req, res) => {
  try {
    const { category = "Other", subject, message, attachmentUrl = "", studentId, receiverTeacherId } = req.body;
    if (!subject?.trim() || !message?.trim()) return res.status(400).json({ message: "Subject and application details are required." });
    if (attachmentUrl) { let u; try { u = new URL(attachmentUrl); } catch { return res.status(400).json({ message: "Attachment must be a valid web link." }); } if (!["http:", "https:"].includes(u.protocol)) return res.status(400).json({ message: "Only HTTP/HTTPS attachment links are allowed." }); }
    if (!["Leave", "Fee Concession", "Complaint", "Request", "Other"].includes(category)) return res.status(400).json({ message: "Invalid application category." });
    let student = null, receiverTeacher = null, receiverRole = "admin", receiverName = "School Admin";
    if (req.user.role === "teacher") {
      const teacher = req.user.linkedTeacherId ? await Teacher.findById(req.user.linkedTeacherId) : await Teacher.findOne({ email: req.user.email.toLowerCase() });
      if (!teacher) return res.status(404).json({ message: "Teacher profile not found." });
      receiverRole = "admin";
      const admin = await User.findOne({ role: "admin", isActive: true }).select("name").sort({ createdAt: 1 });
      receiverName = admin?.name || "School Admin";
    } else if (["student", "parent"].includes(req.user.role)) {
      if (req.user.role === "student") {
        if (!req.user.linkedStudentId || String(req.user.linkedStudentId) !== String(studentId || req.user.linkedStudentId)) return res.status(403).json({ message: "Invalid student selection." });
        student = await Student.findById(req.user.linkedStudentId);
      } else {
        const ids = [...(req.user.linkedStudentIds || []).map(String), ...(req.user.linkedStudentId ? [String(req.user.linkedStudentId)] : [])];
        if (!studentId || !ids.includes(String(studentId))) return res.status(403).json({ message: "You can submit applications only for your linked children." });
        student = await Student.findById(studentId);
      }
      if (!student) return res.status(404).json({ message: "Student record not found." });
      if (!mongoose.Types.ObjectId.isValid(receiverTeacherId)) return res.status(400).json({ message: "Please select a teacher." });
      const { className, section } = classParts(student.className);
      const teacher = await Teacher.findById(receiverTeacherId);
      if (!teacher) return res.status(404).json({ message: "Selected teacher was not found." });
      const assigned = await Timetable.exists({ className, section, teacher: teacher.name });
      if (!assigned) return res.status(403).json({ message: "You can send applications only to a teacher assigned to your class." });
      receiverTeacher = teacher; receiverRole = "teacher"; receiverName = teacher.name;
    } else return res.status(403).json({ message: "This account cannot submit applications." });

    const app = await Application.create({ applicantUserId: req.user._id, applicantName: req.user.name, applicantRole: req.user.role, studentId: student?._id || null, studentName: student?.name || "", category, subject: subject.trim(), message: message.trim(), attachmentUrl, receiverRole, receiverTeacherId: receiverTeacher?._id || null, receiverName, status: "Pending", history: [{ action: "Submitted", note: "Application submitted successfully.", byUserId: req.user._id, byName: req.user.name, byRole: req.user.role }] });
    let recipientUsers = [];
    if (receiverRole === "teacher") recipientUsers = await User.find({ role: "teacher", isActive: true, $or: [{ linkedTeacherId: receiverTeacher._id }, { email: String(receiverTeacher.email || "").toLowerCase() }] }).select("_id");
    else recipientUsers = await User.find({ role: "admin", isActive: true }).select("_id");
    await notify(recipientUsers.map(x => x._id), "New application received", `${req.user.name} submitted: ${app.subject}`, app._id);
    res.status(201).json({ message: "Application submitted successfully.", application: app });
  } catch (e) { console.error("APPLICATION SUBMIT ERROR", e); res.status(500).json({ message: "Unable to submit application." }); }
});

router.get("/mine", async (req, res) => {
  try {
    const query = { applicantUserId: req.user._id };
    const apps = await Application.find(query).sort({ createdAt: -1 }).limit(200);
    res.json(apps);
  } catch (e) { res.status(500).json({ message: "Unable to load your applications." }); }
});

router.get("/inbox", async (req, res) => {
  try {
    let query;
    if (req.user.role === "admin") query = { receiverRole: "admin" };
    else if (req.user.role === "teacher") {
      const teacher = req.user.linkedTeacherId ? await Teacher.findById(req.user.linkedTeacherId) : await Teacher.findOne({ email: req.user.email.toLowerCase() });
      if (!teacher) return res.status(404).json({ message: "Teacher profile not found." });
      query = { receiverRole: "teacher", receiverTeacherId: teacher._id };
    } else return res.status(403).json({ message: "Only teachers and admins can access the application inbox." });
    res.json(await Application.find(query).sort({ createdAt: -1 }).limit(500));
  } catch (e) { res.status(500).json({ message: "Unable to load application inbox." }); }
});

router.get("/pending-count", async (req, res) => {
  try {
    let query;
    if (req.user.role === "admin") query = { receiverRole: "admin", status: { $in: ["Pending", "Forwarded"] } };
    else if (req.user.role === "teacher") {
      const teacher = req.user.linkedTeacherId ? await Teacher.findById(req.user.linkedTeacherId) : await Teacher.findOne({ email: req.user.email.toLowerCase() });
      if (!teacher) return res.status(404).json({ message: "Teacher profile not found." });
      query = { receiverRole: "teacher", receiverTeacherId: teacher._id, status: "Pending" };
    } else return res.json({ count: 0 });
    res.json({ count: await Application.countDocuments(query) });
  } catch (error) { res.status(500).json({ message: "Unable to load pending application count." }); }
});

router.patch("/:id/respond", async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: "Invalid application." });
    const { action, note = "" } = req.body;
    const allowed = ["Under Review", "Approved", "Rejected", "Changes Requested", "Forwarded"];
    if (!allowed.includes(action)) return res.status(400).json({ message: "Invalid response action." });
    const app = await Application.findById(req.params.id);
    if (!app) return res.status(404).json({ message: "Application not found." });
    if (req.user.role === "teacher") {
      const teacher = req.user.linkedTeacherId ? await Teacher.findById(req.user.linkedTeacherId) : await Teacher.findOne({ email: req.user.email.toLowerCase() });
      if (!teacher || app.receiverRole !== "teacher" || String(app.receiverTeacherId) !== String(teacher._id)) return res.status(403).json({ message: "This application is not assigned to you." });
    } else if (req.user.role === "admin") {
      if (app.receiverRole !== "admin") return res.status(403).json({ message: "This application is not in the admin inbox." });
    } else return res.status(403).json({ message: "You cannot respond to applications." });
    if (["Approved", "Rejected"].includes(app.status)) return res.status(400).json({ message: "This application is already closed." });
    if (["Rejected", "Changes Requested"].includes(action) && !note.trim()) return res.status(400).json({ message: "Please add a reason or response note." });
    if (action === "Forwarded" && req.user.role !== "teacher") return res.status(400).json({ message: "Only teachers can forward applications to admin." });
    app.status = action; app.response = note.trim();
    if (action === "Forwarded") { app.receiverRole = "admin"; app.receiverTeacherId = null; app.receiverName = "School Admin"; }
    addHistory(app, action, note.trim(), req.user);
    await app.save();
    const applicantRecipients = [app.applicantUserId];
    if (app.studentId) {
      const linkedStudentUsers = await usersForStudents([app.studentId]);
      applicantRecipients.push(...linkedStudentUsers.map(user => user._id));
    }
    await notify(applicantRecipients, "Application status updated", `${app.applicationNumber}: ${action}${note.trim() ? ` — ${note.trim()}` : ""}`, app._id);
    if (action === "Forwarded") { const admins = await User.find({ role: "admin", isActive: true }).select("_id"); await notify(admins.map(x => x._id), "Application forwarded to Admin", `${app.applicationNumber} needs admin review.`, app._id); }
    res.json({ message: `Application ${action.toLowerCase()} successfully.`, application: app });
  } catch (e) { console.error("APPLICATION RESPONSE ERROR", e); res.status(500).json({ message: "Unable to update application." }); }
});

router.post("/:id/appeal", async (req, res) => {
  try {
    const app = await Application.findById(req.params.id);
    if (!app) return res.status(404).json({ message: "Application not found." });
    if (String(app.applicantUserId) !== String(req.user._id)) return res.status(403).json({ message: "You can appeal only your own application." });
    if (app.status !== "Rejected") return res.status(400).json({ message: "Only rejected applications can be appealed." });
    if (app.receiverRole === "admin" || app.appealedAt) return res.status(400).json({ message: "This application has already reached admin or has been appealed." });
    const note = String(req.body.note || "").trim();
    if (!note) return res.status(400).json({ message: "Please explain why you are appealing." });
    app.receiverRole = "admin"; app.receiverTeacherId = null; app.receiverName = "School Admin"; app.status = "Pending"; app.appealedAt = new Date(); app.response = "Appealed to Admin";
    addHistory(app, "Appealed to Admin", note, req.user);
    await app.save();
    const admins = await User.find({ role: "admin", isActive: true }).select("_id");
    await notify(admins.map(x => x._id), "Application appeal received", `${app.applicationNumber} has been appealed for admin review.`, app._id);
    res.json({ message: "Your appeal has been sent to the Admin.", application: app });
  } catch (e) { res.status(500).json({ message: "Unable to submit appeal." }); }
});

router.get("/notifications", async (req, res) => {
  try { const items = await Notification.find({ userId: req.user._id, $or: [{ section: "applications" }, { applicationId: { $ne: null } }] }).sort({ createdAt: -1 }).limit(30); res.json(items); }
  catch (e) { res.status(500).json({ message: "Unable to load notifications." }); }
});

router.patch("/notifications/:id/read", async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: "Invalid notification." });
    const item = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { $set: { isRead: true } },
      { new: true }
    );
    if (!item) return res.status(404).json({ message: "Notification not found." });
    res.json(item);
  } catch (e) {
    console.error("APPLICATION NOTIFICATION READ ERROR", e);
    res.status(500).json({ message: "Unable to update notification." });
  }
});

router.patch("/:id/update", async (req, res) => {
  try {
    const app = await Application.findById(req.params.id);
    if (!app) return res.status(404).json({ message: "Application not found." });
    if (String(app.applicantUserId) !== String(req.user._id)) return res.status(403).json({ message: "You can update only your own application." });
    if (app.status !== "Changes Requested") return res.status(400).json({ message: "This application is not awaiting changes." });
    const { subject, message, attachmentUrl = "" } = req.body;
    if (!subject?.trim() || !message?.trim()) return res.status(400).json({ message: "Subject and details are required." });
    if (attachmentUrl) { let u; try { u = new URL(attachmentUrl); } catch { return res.status(400).json({ message: "Attachment must be a valid web link." }); } if (!["http:", "https:"].includes(u.protocol)) return res.status(400).json({ message: "Only HTTP/HTTPS links are allowed." }); }
    app.subject = subject.trim(); app.message = message.trim(); app.attachmentUrl = attachmentUrl; app.status = "Pending"; app.response = "Applicant updated the application.";
    addHistory(app, "Updated & Resubmitted", "Applicant updated the requested information.", req.user); await app.save();
    let recipients = []; if (app.receiverRole === "teacher") recipients = await User.find({ role: "teacher", isActive: true, $or: [{ linkedTeacherId: app.receiverTeacherId }, { email: String((await Teacher.findById(app.receiverTeacherId))?.email || "").toLowerCase() }] }).select("_id"); else recipients = await User.find({ role: "admin", isActive: true }).select("_id");
    await notify(recipients.map(x => x._id), "Application updated", `${app.applicationNumber} has been updated and resubmitted.`, app._id);
    res.json({ message: "Application updated and resubmitted successfully.", application: app });
  } catch (e) { res.status(500).json({ message: "Unable to update application." }); }
});

module.exports = router;
