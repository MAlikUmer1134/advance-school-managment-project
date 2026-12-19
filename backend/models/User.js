const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    role: { type: String, enum: ["admin", "teacher", "student", "parent"], default: "student" },
    notificationsAfter: Date,
    sessionVersion: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
    // Student accounts use linkedStudentId. Parent accounts may have multiple linked children.
    linkedStudentId: { type: mongoose.Schema.Types.ObjectId, ref: "Student", default: null },
    linkedStudentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Student" }],
    linkedTeacherId: { type: mongoose.Schema.Types.ObjectId, ref: "Teacher", default: null }
  },
  { timestamps: true }
);

module.exports = mongoose.model("User", userSchema);
