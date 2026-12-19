
const mongoose = require("mongoose");

const examSchema = new mongoose.Schema(
  {
    examName: {
      type: String,
      required: true,
      trim: true
    },

    subject: {
      type: String,
      required: true,
      trim: true
    },

    className: {
      type: String,
      required: true,
      trim: true
    },

    section: {
      type: String,
      required: true,
      trim: true
    },

    examDate: {
      type: Date,
      required: true
    },

    teacherIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Teacher" }],

    examType: { type: String, enum: ["Exam", "Quiz"], default: "Exam" },
    quizTime: { type: String, default: "" },
    description: { type: String, default: "" },
    createdByTeacherId: { type: mongoose.Schema.Types.ObjectId, ref: "Teacher", default: null },

    totalMarks: {
      type: Number,
      required: true,
      min: 1
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Exam", examSchema);
