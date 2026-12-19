
const mongoose = require("mongoose");

const studentSchema = new mongoose.Schema(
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
    rollNumber: {
      type: String,
      required: true,
      unique: true
    },
    className: {
      type: String,
      required: true
    },
    monthlyFee: {
      type: Number,
      default: 0,
      min: 0
    },
    phone: {
      type: String
    },
    address: {
      type: String
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Student", studentSchema);
