
const mongoose = require("mongoose");

const attendanceSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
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

    date: {
      type: String,
      required: true
    },

    status: {
      type: String,
      enum: ["Present", "Absent", "Late"],
      required: true
    }
  },
  { timestamps: true }
);

// One attendance record per student per date
attendanceSchema.index(
  { studentId: 1, date: 1 },
  { unique: true }
);

module.exports = mongoose.model("Attendance", attendanceSchema);
