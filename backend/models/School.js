
const mongoose = require("mongoose");

const schoolSchema = new mongoose.Schema(
  {
    schoolName: {
      type: String,
      required: true,
      trim: true
    },
    address: {
      type: String,
      default: ""
    },
    phone: {
      type: String,
      default: ""
    },
    email: {
      type: String,
      default: "",
      lowercase: true
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("School", schoolSchema);
