
const mongoose = require("mongoose");

const resultSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true
    },

    examId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Exam",
      required: true
    },

    studentName: {
      type: String,
      required: true,
      trim: true
    },

    rollNumber: {
      type: String,
      required: true,
      trim: true
    },

    examName: {
      type: String,
      required: true
    },

    subject: {
      type: String,
      required: true
    },

    className: {
      type: String,
      required: true
    },

    section: {
      type: String,
      required: true
    },

    totalMarks: {
      type: Number,
      required: true,
      min: 1
    },

    obtainedMarks: {
      type: Number,
      required: true,
      min: 0
    },

    percentage: {
      type: Number,
      required: true
    },

    grade: {
      type: String,
      required: true
    },

    remarks: {
      type: String,
      default: ""
    }
  },
  { timestamps: true }
);

// One result per student for each exam
resultSchema.index(
  { studentId: 1, examId: 1 },
  { unique: true }
);

module.exports = mongoose.model("Result", resultSchema);
