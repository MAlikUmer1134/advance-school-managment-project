const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  teacherId: { type: mongoose.Schema.Types.ObjectId, ref: "Teacher", required: true, index: true },
  teacherName: { type: String, required: true }, email: String,
  month: { type: String, required: true }, basicSalary: { type: Number, required: true, min: 0 },
  bonus: { type: Number, default: 0, min: 0 }, deductions: { type: Number, default: 0, min: 0 },
  unpaidDays: { type: Number, default: 0, min: 0 }, unpaidDeduction: { type: Number, default: 0, min: 0 },
  advanceRecovery: { type: Number, default: 0, min: 0 }, advanceGiven: { type: Number, default: 0, min: 0 },
  grossSalary: Number, netSalary: Number, paidAmount: { type: Number, default: 0, min: 0 },
  status: { type: String, enum: ["Pending", "Partial", "Paid"], default: "Pending" },
  notes: String, payments: [{ amount: Number, date: String, note: String }]
}, { timestamps: true });
schema.index({ teacherId: 1, month: 1 }, { unique: true });
module.exports = mongoose.model("TeacherSalary", schema);
