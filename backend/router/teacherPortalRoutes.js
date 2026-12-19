const express = require("express");
const mongoose = require("mongoose");
const requireAuth = require("../middleware/requireAuth");
const Teacher = require("../models/Teacher");
const Student = require("../models/Student");
const Timetable = require("../models/Timetable");
const Attendance = require("../models/Attendance");
const Exam = require("../models/Exam");
const Result = require("../models/Result");
const Event = require("../models/Event");
const LearningResource = require("../models/LearningResource");
const { notifyUsers, usersForStudents } = require("../utils/notifications");

const router = express.Router();
router.use(requireAuth);
router.use((req, res, next) => {
  if (req.user.role !== "teacher") return res.status(403).json({ message: "Teacher access only." });
  next();
});

const splitStudentClass = (value = "") => {
  const index = value.lastIndexOf("-");
  return index < 0 ? { className: value.trim(), section: "" } : {
    className: value.slice(0, index).trim(), section: value.slice(index + 1).trim()
  };
};

async function getTeacherContext(user) {
  const teacher = user.linkedTeacherId ? await Teacher.findById(user.linkedTeacherId).select("name subject phone qualification address") : null;
  if (!teacher) return { teacher: null, timetable: [], classes: [], students: [] };
  const timetable = await Timetable.find({ teacherId: teacher._id }).sort({ day: 1, startTime: 1 });
  const classMap = new Map();
  timetable.forEach((entry) => classMap.set(`${entry.className}|||${entry.section}`, { className: entry.className, section: entry.section }));
  const classes = [...classMap.values()];
  const keys = classes.map(item => item.className + "-" + item.section);
  const students = keys.length ? await Student.find({ className: { $in: keys } })
    .select("_id name rollNumber className").sort({ name: 1 }) : [];
  return { teacher, timetable, classes, students };
}

router.get("/me", async (req, res) => {
  try {
    const context = await getTeacherContext(req.user);
    if (!context.teacher) return res.status(404).json({ message: "No linked teacher profile. Please contact the administrator." });
    const assignments = context.timetable.map(({ className, section, subject }) => ({ className, section, subject }));
    const exams = assignments.length ? await Exam.find({ $or: assignments }).sort({ examDate: -1 }) : [];
    const resources = context.classes.length ? await LearningResource.find({ teacherId: context.teacher._id, $or: assignments }).sort({ createdAt: -1 }) : [];
    const studentIds = context.students.map((student) => student._id);
    const today = new Date().toISOString().slice(0, 10);
    const [attendance, results, events, todayAttendance] = await Promise.all([
      studentIds.length ? Attendance.find({ studentId: { $in: studentIds }, $or: context.classes }).sort({ date: -1 }).limit(12) : [],
      studentIds.length ? Result.find({ studentId: { $in: studentIds }, $or: context.timetable.map((period) => ({ className: period.className, section: period.section, subject: period.subject })) }).sort({ createdAt: -1 }) : [],
      Event.find({
        status: "Published", audience: { $in: ["All", "Teachers"] },
        className: { $in: ["All Classes", ...context.classes.map(item => item.className)] }
      }).sort({ eventDate: 1 }).limit(12),
      studentIds.length ? Attendance.countDocuments({ studentId: { $in: studentIds }, $or: context.classes, date: today }) : 0
    ]);
    res.json({
      teacher: context.teacher,
      timetable: context.timetable,
      classes: context.classes,
      students: context.students,
      exams,
      resources,
      attendance,
      results,
      events,
      stats: {
        assignedClasses: context.classes.length,
        totalStudents: context.students.length,
        todayClasses: context.timetable.filter((item) => item.day === new Date().toLocaleDateString("en-US", { weekday: "long" })).length,
        todayAttendance
      }
    });
  } catch (error) {
    console.error("TEACHER PORTAL LOAD ERROR:", error);
    res.status(500).json({ message: "Unable to load teacher dashboard." });
  }
});

router.get("/attendance/records", async (req, res) => {
  try {
    const context = await getTeacherContext(req.user);
    if (!context.teacher) return res.status(404).json({ message: "Teacher profile not found." });
    const studentIds = context.students.map(student => student._id);
    const records = studentIds.length
      ? await Attendance.find({ studentId: { $in: studentIds }, $or: context.classes }).sort({ date: -1, createdAt: -1 }).limit(500)
      : [];
    res.json(records);
  } catch (error) {
    console.error("TEACHER ATTENDANCE HISTORY ERROR:", error);
    res.status(500).json({ message: "Unable to load attendance history." });
  }
});

router.get("/attendance", async (req, res) => {
  try {
    const { className, section, date } = req.query;
    const context = await getTeacherContext(req.user);
    if (!context.teacher) return res.status(404).json({ message: "Teacher profile not found." });
    const assigned = context.timetable.some((item) => item.className === className && item.section === section);
    if (!assigned) return res.status(403).json({ message: "You are not assigned to this class." });
    const classStudents = context.students.filter((student) => {
      const parsed = splitStudentClass(student.className);
      return parsed.className === className && parsed.section === section;
    });
    const records = await Attendance.find({ studentId: { $in: classStudents.map((student) => student._id) }, className, section, date });
    res.json(records);
  } catch {
    res.status(500).json({ message: "Unable to load attendance." });
  }
});

router.post("/attendance", async (req, res) => {
  try {
    const { className, section, date, records } = req.body;
    if (!className || !section || !/^\d{4}-\d{2}-\d{2}$/.test(date || "") || !Array.isArray(records) || !records.length) {
      return res.status(400).json({ message: "Select a class, date and attendance records." });
    }
    const { teacher, timetable, students } = await getTeacherContext(req.user);
    if (!teacher) return res.status(404).json({ message: "Teacher profile not found." });
    const assigned = timetable.some((item) => item.className === className && item.section === section);
    if (!assigned) return res.status(403).json({ message: "You are not assigned to this class." });
    const allowedStudents = new Map(students.filter((student) => {
      const parsed = splitStudentClass(student.className);
      return parsed.className === className && parsed.section === section;
    }).map((student) => [String(student._id), student]));
    if (records.some(record => !record || !allowedStudents.has(String(record.studentId)))) {
      return res.status(403).json({ message: "All students must belong to the assigned section." });
    }
    if (records.some(record => !["Present", "Absent", "Late"].includes(record.status))) {
      return res.status(400).json({ message: "Invalid attendance status." });
    }
    for (const record of records) {
      const student = allowedStudents.get(String(record.studentId));
      const previous = await Attendance.findOne({ studentId: student._id, className, section, date }).select("status");
      const savedAttendance = await Attendance.findOneAndUpdate(
        { studentId: student._id, className, section, date },
        { $set: { studentId: student._id, studentName: student.name, rollNumber: student.rollNumber, className, section, date, status: record.status } },
        { upsert: true, returnDocument: "after", runValidators: true, setDefaultsOnInsert: true }
      );
      if (["Absent", "Late"].includes(record.status) && previous?.status !== record.status) {
        const recipients = await usersForStudents([student._id]);
        await notifyUsers(recipients.map(user => user._id), {
          title: record.status === "Absent" ? "Student marked absent" : "Student marked late",
          message: `${student.name} was marked ${record.status.toLowerCase()} on ${date}.`,
          section: "attendance", relatedType: "attendance", relatedId: savedAttendance._id, actionUrl: "/attendance"
        });
      }
    }
    res.json({ message: "Attendance saved successfully." });
  } catch (error) {
    console.error("TEACHER ATTENDANCE ERROR:", error);
    res.status(400).json({ message: error.code === 11000 ? "Attendance already exists. Please refresh and try again." : error.message });
  }
});

// Teachers can schedule quizzes for classes and subjects assigned in their timetable.
router.post("/quizzes", async (req, res) => {
  try {
    const { examName, className, section, subject, examDate, quizTime, totalMarks, description } = req.body;
    const marks = Number(totalMarks);
    if (!examName?.trim() || !className || !section || !subject || !examDate || !Number.isFinite(marks) || marks <= 0) {
      return res.status(400).json({ message: "Quiz title, assigned class, subject, date and valid total marks are required." });
    }
    const scheduledDate = new Date(`${examDate}T00:00:00`);
    if (Number.isNaN(scheduledDate.getTime())) return res.status(400).json({ message: "Please select a valid quiz date." });

    const context = await getTeacherContext(req.user);
    if (!context.teacher) return res.status(404).json({ message: "Teacher profile not found." });
    const assigned = context.timetable.some(item => item.className === className && item.section === section && (item.subject || "").toLowerCase() === subject.toLowerCase());
    if (!assigned) return res.status(403).json({ message: "You can schedule quizzes only for your assigned class and subject." });

    const quiz = await Exam.create({
      examName: examName.trim(), subject, className, section, examDate: scheduledDate,
      totalMarks: marks, examType: "Quiz", quizTime: quizTime || "", description: description || "",
      teacherIds: [context.teacher._id], createdByTeacherId: context.teacher._id
    });
    const classStudents = context.students.filter(student => { const parsed = splitStudentClass(student.className); return parsed.className === className && parsed.section === section; });
    const recipients = await usersForStudents(classStudents.map(student => student._id));
    await notifyUsers(recipients.map(user => user._id), { title: "New quiz scheduled", message: `${quiz.examName} (${subject}) has been scheduled for ${className}-${section} on ${scheduledDate.toLocaleDateString()}.`, section: "results", relatedType: "exam", relatedId: quiz._id, actionUrl: "/results" });
    res.status(201).json({ message: "Quiz scheduled successfully. It is now visible in the selected students' and parents' portals.", quiz });
  } catch (error) {
    console.error("TEACHER QUIZ SCHEDULE ERROR:", error);
    res.status(400).json({ message: error.message || "Unable to schedule quiz." });
  }
});

router.post("/results", async (req, res) => {
  try {
    const { studentId, examId, obtainedMarks, remarks } = req.body;
    if (!mongoose.Types.ObjectId.isValid(studentId) || !mongoose.Types.ObjectId.isValid(examId) || obtainedMarks === undefined) {
      return res.status(400).json({ message: "Select a student and exam, then enter marks." });
    }
    const context = await getTeacherContext(req.user);
    if (!context.teacher) return res.status(404).json({ message: "Teacher profile not found." });
    const student = context.students.find((item) => String(item._id) === String(studentId));
    const exam = await Exam.findById(examId);
    if (!student || !exam) return res.status(404).json({ message: "Student or exam not found in your assigned classes." });
    const parsed = splitStudentClass(student.className);
    const assignedSubject = context.timetable.some((period) => period.className === exam.className && period.section === exam.section && period.subject.toLowerCase() === exam.subject.toLowerCase());
    if (parsed.className !== exam.className || parsed.section !== exam.section || !assignedSubject) {
      return res.status(403).json({ message: "You can enter marks only for your assigned subject and class." });
    }
    const marks = Number(obtainedMarks);
    if (!Number.isFinite(marks) || marks < 0 || marks > exam.totalMarks) return res.status(400).json({ message: `Marks must be between 0 and ${exam.totalMarks}.` });
    const percentage = Number(((marks / exam.totalMarks) * 100).toFixed(2));
    const grade = percentage >= 90 ? "A+" : percentage >= 80 ? "A" : percentage >= 70 ? "B" : percentage >= 60 ? "C" : percentage >= 50 ? "D" : "F";
    const result = await Result.findOneAndUpdate(
      { studentId: student._id, examId: exam._id },
      { $set: { studentId: student._id, examId: exam._id, studentName: student.name, rollNumber: student.rollNumber, examName: exam.examName, subject: exam.subject, className: exam.className, section: exam.section, totalMarks: exam.totalMarks, obtainedMarks: marks, percentage, grade, remarks: remarks || "" } },
      { upsert: true, returnDocument: "after", runValidators: true, setDefaultsOnInsert: true }
    );
    const recipients = await usersForStudents([student._id]);
    await notifyUsers(recipients.map(user => user._id), { title: "Exam result updated", message: `${exam.examName} result for ${student.name} is available: ${marks}/${exam.totalMarks} (${grade}).`, section: "results", relatedType: "result", relatedId: result._id, actionUrl: "/results" });
    res.json({ message: "Student result saved successfully.", result });
  } catch (error) {
    console.error("TEACHER RESULT ERROR:", error);
    res.status(400).json({ message: error.code === 11000 ? "Result already exists. Refresh and update the marks." : error.message });
  }
});

// Teachers can publish learning material only for classes/subjects assigned in their timetable.
router.post("/resources", async (req, res) => {
  try {
    const { title, type, description, className, section, subject, resourceUrl } = req.body;
    if (!title || !type || !className || !section || !subject || !resourceUrl) {
      return res.status(400).json({ message: "Title, type, assigned class, subject and resource link are required." });
    }
    let parsedUrl;
    try { parsedUrl = new URL(resourceUrl); } catch { return res.status(400).json({ message: "Enter a valid resource URL (https://...)." }); }
    if (!["https:", "http:"].includes(parsedUrl.protocol)) return res.status(400).json({ message: "Only web links are allowed." });
    const context = await getTeacherContext(req.user);
    if (!context.teacher) return res.status(404).json({ message: "Teacher profile not found." });
    const assigned = context.timetable.some(item => item.className === className && item.section === section && item.subject.toLowerCase() === subject.toLowerCase());
    if (!assigned) return res.status(403).json({ message: "You can publish material only for your assigned class and subject." });
    const resource = await LearningResource.create({ title, type, description: description || "", className, section, subject, resourceUrl: parsedUrl.toString(), teacherId: context.teacher._id, teacherName: context.teacher.name, isPublished: true });
    const classStudents = context.students.filter(student => { const parsed = splitStudentClass(student.className); return parsed.className === className && parsed.section === section; });
    const recipients = await usersForStudents(classStudents.map(student => student._id));
    await notifyUsers(recipients.map(user => user._id), { title: "New learning material", message: `${context.teacher.name} shared "${title}" for ${className}-${section} (${subject}).`, section: "resources", relatedType: "learningResource", relatedId: resource._id, actionUrl: "/resources" });
    res.status(201).json({ message: "Learning material published successfully for students and parents.", resource });
  } catch (error) {
    console.error("TEACHER RESOURCE CREATE ERROR:", error);
    res.status(400).json({ message: error.message || "Unable to publish learning material." });
  }
});

router.delete("/resources/:id", async (req, res) => {
  try {
    const context = await getTeacherContext(req.user);
    if (!context.teacher) return res.status(404).json({ message: "Teacher profile not found." });
    if (!context.timetable.length) return res.status(403).json({ message: "No assigned classes." });
    const resource = await LearningResource.findOneAndDelete({
      _id: req.params.id, teacherId: context.teacher._id,
      $or: context.timetable.map(({ className, section, subject }) => ({ className, section, subject }))
    });
    if (!resource) return res.status(404).json({ message: "Learning material not found or not owned by you." });
    res.json({ message: "Learning material removed successfully." });
  } catch { res.status(400).json({ message: "Unable to remove learning material." }); }
});

module.exports = router;
