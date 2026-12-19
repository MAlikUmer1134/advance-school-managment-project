const mongoose = require("mongoose");

const historySchema = new mongoose.Schema({
  action: { type: String, required: true },
  note: { type: String, default: "" },
  byUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  byName: { type: String, default: "" },
  byRole: { type: String, default: "" },
  at: { type: Date, default: Date.now }
}, { _id: false });

const applicationSchema = new mongoose.Schema({
  applicationNumber: { type: String, unique: true, index: true },
  applicantUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  applicantName: { type: String, required: true },
  applicantRole: { type: String, enum: ["student", "parent", "teacher"], required: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: "Student", default: null, index: true },
  studentName: { type: String, default: "" },
  category: { type: String, enum: ["Leave", "Fee Concession", "Complaint", "Request", "Other"], default: "Other" },
  subject: { type: String, required: true, trim: true },
  message: { type: String, required: true, trim: true },
  attachmentUrl: { type: String, default: "" },
  receiverRole: { type: String, enum: ["teacher", "admin"], required: true, index: true },
  receiverTeacherId: { type: mongoose.Schema.Types.ObjectId, ref: "Teacher", default: null, index: true },
  receiverName: { type: String, default: "" },
  status: { type: String, enum: ["Pending", "Under Review", "Approved", "Rejected", "Changes Requested", "Forwarded"], default: "Pending", index: true },
  response: { type: String, default: "" },
  history: { type: [historySchema], default: [] },
  appealedAt: { type: Date, default: null }
}, { timestamps: true });

// Mongoose 9 middleware uses Promise/async flow; callback-style next() is not supported.
applicationSchema.pre("save", function() {
  if (!this.applicationNumber) this.applicationNumber = `APP-${Date.now().toString().slice(-8)}-${Math.floor(Math.random() * 90 + 10)}`;
});

module.exports = mongoose.model("Application", applicationSchema);
