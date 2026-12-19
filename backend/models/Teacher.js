
const mongoose = require("mongoose");

const teacherSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    phone: {
      type: String,
      required: true
    },
    subject: {
      type: String,
      required: true
    },
    qualification: {
      type: String,
      required: true
    },
    monthlySalary: { type: Number, min: 0, default: 0 },
    employmentType: { type: String, enum: ["Full-time", "Part-time", "Contract", "Visiting", "Unspecified"], default: "Unspecified" },
    joiningDate: { type: Date, default: null },
    salaryNotes: { type: String, trim: true, default: "" },
    address: {
      type: String
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Teacher", teacherSchema);
