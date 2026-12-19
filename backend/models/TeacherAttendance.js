const mongoose = require("mongoose");
const schema = new mongoose.Schema({
 teacherId: { type: mongoose.Schema.Types.ObjectId, ref: "Teacher", required: true, index: true },
 teacherName: String, date: { type: String, required: true },
 status: { type: String, enum: ["Present", "Absent", "Leave", "Unpaid Leave"], required: true }, note: String
}, { timestamps: true });
schema.index({ teacherId: 1, date: 1 }, { unique: true });
module.exports = mongoose.model("TeacherAttendance", schema);
