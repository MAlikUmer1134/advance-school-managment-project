
const mongoose = require("mongoose");

const feeSchema = new mongoose.Schema(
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
      required: true
    },

    section: {
      type: String,
      required: true
    },

    month: {
      type: String,
      required: true
    },

    year: {
      type: Number,
      required: true
    },

    totalFee: {
      type: Number,
      required: true,
      min: 0
    },

    paidAmount: {
      type: Number,
      default: 0,
      min: 0
    },

    remainingAmount: {
      type: Number,
      required: true,
      min: 0
    },

    status: {
      type: String,
      enum: ["Paid", "Pending", "Partial"],
      default: "Pending"
    },

    paymentDate: {
      type: Date,
      default: null
    },

    dueDate: {
      type: Date,
      default: null
    },

    paymentMethod: {
      type: String,
      enum: ["Cash", "Bank Transfer", "Online", "Other"],
      default: "Cash"
    }
  },
  { timestamps: true }
);

// One fee record per student per month
feeSchema.index(
  { studentId: 1, month: 1, year: 1 },
  { unique: true }
);

module.exports = mongoose.model("Fee", feeSchema);
