const mongoose = require("mongoose");

const learningResourceSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 140 },
  type: { type: String, enum: ["Quiz", "Presentation", "Assignment", "Study Material", "Video"], required: true },
  description: { type: String, default: "", trim: true, maxlength: 2000 },
  className: { type: String, required: true, trim: true },
  section: { type: String, required: true, trim: true },
  subject: { type: String, required: true, trim: true },
  resourceUrl: { type: String, required: true, trim: true },
  teacherId: { type: mongoose.Schema.Types.ObjectId, ref: "Teacher", required: true },
  teacherName: { type: String, required: true, trim: true },
  isPublished: { type: Boolean, default: true }
}, { timestamps: true });

learningResourceSchema.index({ className: 1, section: 1, isPublished: 1, createdAt: -1 });
module.exports = mongoose.model("LearningResource", learningResourceSchema);
