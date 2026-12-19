const mongoose = require("mongoose");
const schema = new mongoose.Schema({
 teacherId: { type: mongoose.Schema.Types.ObjectId, ref: "Teacher", required: true, index: true },
 teacherName: String, title: { type: String, required: true }, amount: { type: Number, required: true, min: 0 },
 paidAmount: { type: Number, default: 0, min: 0 }, dueDate: String, notes: String,
 status: { type: String, enum: ["Pending", "Partial", "Paid"], default: "Pending" }
}, { timestamps: true });
module.exports = mongoose.model("TeacherPayable", schema);
