
const express = require("express");
const router = express.Router();

const Exam = require("../models/Exam");
const Timetable = require("../models/Timetable");
const Teacher = require("../models/Teacher");
const Student = require("../models/Student");
const { notifyUsers, usersForStudents } = require("../utils/notifications");


async function notifyExam(exam, title = "New exam scheduled") {
  const students = await Student.find({ className: `${exam.className}-${exam.section}` }).select("_id");
  const linked = await usersForStudents(students.map(student => student._id));
  await notifyUsers(linked.map(user => user._id), { title, message: `${exam.examName} (${exam.subject}) is scheduled for ${new Date(exam.examDate).toLocaleDateString()}.`, section: "results", relatedType: "exam", relatedId: exam._id, actionUrl: "/results" });
}

async function findAssignedTeacherIds(className, section, subject) {
  const periods = await Timetable.find({ className, section }).select("teacher subject");
  const names = [...new Set(periods.filter(item => (item.subject || "").toLowerCase() === String(subject).toLowerCase()).map(item => item.teacher).filter(Boolean))];
  if (!names.length) return [];
  const teachers = await Teacher.find({ name: { $in: names } }).select("_id");
  return teachers.map(item => item._id);
}

// ADD NEW EXAM
router.post("/", async (req, res) => {
  try {
    const {
      examName,
      subject,
      className,
      section,
      examDate,
      totalMarks
    } = req.body;

    if (
      !examName ||
      !subject ||
      !className ||
      !section ||
      !examDate ||
      totalMarks === undefined
    ) {
      return res.status(400).json({
        message: "Please provide all required fields"
      });
    }

    const marks = Number(totalMarks);

    if (!Number.isFinite(marks) || marks <= 0) {
      return res.status(400).json({
        message: "Total marks must be greater than zero"
      });
    }

    const teacherIds = await findAssignedTeacherIds(className, section, subject);
    const newExam = await Exam.create({ examName, subject, className, section, examDate, totalMarks: marks, teacherIds });
    await notifyExam(newExam);

    res.status(201).json({
      message: "Exam added successfully",
      exam: newExam
    });

  } catch (error) {
    res.status(400).json({
      message: error.message
    });
  }
});

// GET ALL EXAMS
router.get("/", async (req, res) => {
  try {
    const exams = await Exam.find().sort({
      examDate: -1
    });

    res.status(200).json(exams);

  } catch (error) {
    res.status(500).json({
      message: error.message
    });
  }
});

// GET SINGLE EXAM
router.get("/:id", async (req, res) => {
  try {
    const exam = await Exam.findById(req.params.id);

    if (!exam) {
      return res.status(404).json({
        message: "Exam not found"
      });
    }

    res.status(200).json(exam);

  } catch (error) {
    res.status(400).json({
      message: error.message
    });
  }
});

// UPDATE EXAM
router.put("/:id", async (req, res) => {
  try {
    const existing = await Exam.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: "Exam not found" });
    const update = { ...req.body };
    const className = update.className || existing.className;
    const section = update.section || existing.section;
    const subject = update.subject || existing.subject;
    update.teacherIds = await findAssignedTeacherIds(className, section, subject);
    const updatedExam = await Exam.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });

    if (!updatedExam) {
      return res.status(404).json({
        message: "Exam not found"
      });
    }

    await notifyExam(updatedExam, "Exam schedule updated");
    res.status(200).json({
      message: "Exam updated successfully",
      exam: updatedExam
    });

  } catch (error) {
    res.status(400).json({
      message: error.message
    });
  }
});

// DELETE EXAM
router.delete("/:id", async (req, res) => {
  try {
    const deletedExam = await Exam.findByIdAndDelete(
      req.params.id
    );

    if (!deletedExam) {
      return res.status(404).json({
        message: "Exam not found"
      });
    }

    res.status(200).json({
      message: "Exam deleted successfully"
    });

  } catch (error) {
    res.status(400).json({
      message: error.message
    });
  }
});

module.exports = router;
