
const express = require("express");
const router = express.Router();
const Fee = require("../models/Fee");
const Student = require("../models/Student");
const User = require("../models/User");
const Notification = require("../models/Notification");
const { notifyUsers, usersForStudents } = require("../utils/notifications");
const requireAuth = require("../middleware/requireAuth");

const requireAdmin = (req, res, next) => {
  if (req.user?.role !== "admin") return res.status(403).json({ message: "Admin access required." });
  next();
};
const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// Automatically create this month's fee record for every student with a configured monthly fee.
router.post("/generate-month", requireAuth, requireAdmin, async (req, res) => {
  try {
    const now = new Date();
    const month = String(req.body.month || months[now.getMonth()]);
    const year = Number(req.body.year || now.getFullYear());
    const monthIndex = months.indexOf(month);
    const dueDay = Math.min(28, Math.max(1, Number(req.body.dueDay) || 10));
    if (monthIndex < 0 || !Number.isInteger(year) || year < 2000 || year > 2100) {
      return res.status(400).json({ message: "Invalid month or year." });
    }

    const students = await Student.find({ monthlyFee: { $gt: 0 } });
    let created = 0;
    let existing = 0;
    for (const student of students) {
      const found = await Fee.findOne({ studentId: student._id, month, year });
      if (found) {
        if (Number(found.remainingAmount) > 0) {
          found.dueDate = new Date(year, monthIndex, dueDay, 23, 59, 59, 999);
          await found.save();
        }
        existing += 1;
        continue;
      }
      const parts = String(student.className || "").split("-");
      const section = parts.length > 1 ? parts.pop().trim() : "";
      const className = parts.join("-").trim() || student.className;
      if (!section) continue;
      const newFee = await Fee.create({
        studentId: student._id, studentName: student.name, rollNumber: student.rollNumber,
        className, section, month, year, totalFee: Number(student.monthlyFee),
        paidAmount: 0, remainingAmount: Number(student.monthlyFee), status: "Pending",
        dueDate: new Date(year, monthIndex, dueDay, 23, 59, 59, 999), paymentMethod: "Cash"
      });
      const feeUsers = await usersForStudents([student._id]);
      await notifyUsers(feeUsers.map(user => user._id), {
        title: "Monthly fee generated",
        message: `${month} ${year} fee for ${student.name} is Rs. ${Number(student.monthlyFee).toLocaleString("en-PK")}. Due date: ${new Date(year, monthIndex, dueDay).toLocaleDateString("en-PK")} .`,
        section: "fees", relatedType: "fee", relatedId: newFee._id, actionUrl: "/fees"
      });
      created += 1;
    }
    res.json({ message: `Created ${created} monthly fee records.`, created, existing, studentsWithoutMonthlyFee: await Student.countDocuments({ $or: [{ monthlyFee: { $exists: false } }, { monthlyFee: { $lte: 0 } }] }) });
  } catch (error) {
    console.error("MONTHLY FEE GENERATION ERROR", error);
    res.status(500).json({ message: error.message || "Unable to generate monthly fees." });
  }
});

// Notify students and their linked parents when a fee is overdue. A reminder is sent once per fee/account.
router.post("/send-reminders", requireAuth, requireAdmin, async (req, res) => {
  try {
    const now = new Date();
    const dueDay = Math.min(28, Math.max(1, Number(req.body.dueDay) || 10));
    const outstanding = await Fee.find({ remainingAmount: { $gt: 0 }, status: { $in: ["Pending", "Partial"] } });
    const studentIds = [...new Set(outstanding.map(f => String(f.studentId)))];
    const users = await User.find({ isActive: true, $or: [
      { role: "student", linkedStudentId: { $in: studentIds } },
      { role: "parent", linkedStudentId: { $in: studentIds } },
      { role: "parent", linkedStudentIds: { $in: studentIds } }
    ] }).select("_id role linkedStudentId linkedStudentIds");
    let sent = 0;
    for (const fee of outstanding) {
      const monthIndex = months.indexOf(fee.month);
      const dueDate = fee.dueDate || new Date(Number(fee.year), Math.max(0, monthIndex), dueDay, 23, 59, 59, 999);
      if (dueDate >= now) continue;
      const recipients = users.filter(user =>
        (user.linkedStudentId && String(user.linkedStudentId) === String(fee.studentId)) ||
        (user.linkedStudentIds || []).some(id => String(id) === String(fee.studentId))
      );
      const title = "Monthly fee payment reminder";
      const message = `Fee for ${fee.studentName} (${fee.month} ${fee.year}) is not fully paid. Outstanding amount: Rs. ${Number(fee.remainingAmount).toLocaleString("en-PK")}. Kindly submit the fee as soon as possible.`;
      for (const user of recipients) {
        const alreadySent = await Notification.exists({ userId: user._id, title, relatedType: "fee", relatedId: fee._id });
        if (!alreadySent) {
          await notifyUsers([user._id], { title, message, section: "fees", relatedType: "fee", relatedId: fee._id, actionUrl: "/fees" });
          sent += 1;
        }
      }
    }
    res.json({ message: `Sent ${sent} fee reminders.`, sent });
  } catch (error) {
    console.error("FEE REMINDER ERROR", error);
    res.status(500).json({ message: error.message || "Unable to send fee reminders." });
  }
});

// Add New Fee
router.post("/", async (req, res) => {
  try {
    const {
      studentId,
      studentName,
      rollNumber,
      className,
      section,
      month,
      year,
      totalFee,
      paidAmount = 0,
      paymentMethod = "Cash"
    } = req.body;

    if (
      !studentId ||
      !studentName ||
      !rollNumber ||
      !className ||
      !section ||
      !month ||
      !year ||
      totalFee === undefined
    ) {
      return res.status(400).json({
        message: "Please provide all required fields"
      });
    }

    if (
      !Number.isFinite(Number(totalFee)) ||
      !Number.isFinite(Number(paidAmount)) ||
      Number(totalFee) <= 0 ||
      Number(paidAmount) < 0 ||
      Number(paidAmount) > Number(totalFee)
    ) {
      return res.status(400).json({
        message: "Invalid fee or payment amount"
      });
    }

    const paid = Number(paidAmount);
    const total = Number(totalFee);

    const status =
      paid === total ? "Paid" : paid > 0 ? "Partial" : "Pending";

    const newFee = await Fee.create({
      studentId,
      studentName,
      rollNumber,
      className,
      section,
      month,
      year: Number(year),
      totalFee: total,
      paidAmount: paid,
      remainingAmount: total - paid,
      status,
      paymentDate: paid > 0 ? new Date() : null,
      dueDate: req.body.dueDate ? new Date(req.body.dueDate) : new Date(Number(year), months.indexOf(month), 10, 23, 59, 59, 999),
      paymentMethod
    });
    const linkedUsers = await usersForStudents([studentId]);
    await notifyUsers(linkedUsers.map(user => user._id), {
      title: paid > 0 ? "Fee payment recorded" : "New fee record",
      message: paid > 0 ? `A payment of Rs. ${paid.toLocaleString("en-PK")} has been recorded for ${studentName} (${month} ${year}). Remaining: Rs. ${(total - paid).toLocaleString("en-PK")}.` : `${month} ${year} fee for ${studentName} is Rs. ${total.toLocaleString("en-PK")}.`,
      section: "fees", relatedType: "fee", relatedId: newFee._id, actionUrl: "/fees"
    });

    res.status(201).json({
      message: "Fee record added successfully",
      fee: newFee
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Get All Fees
router.get("/", async (req, res) => {
  try {
    const fees = await Fee.find().sort({ createdAt: -1 });

    res.status(200).json(fees);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Get Fees by Student
router.get("/student/:studentId", async (req, res) => {
  try {
    const fees = await Fee.find({
      studentId: req.params.studentId
    }).sort({ year: -1, createdAt: -1 });

    res.status(200).json(fees);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Update Fee / Record Payment
router.put("/:id", async (req, res) => {
  try {
    const fee = await Fee.findById(req.params.id);

    if (!fee) {
      return res.status(404).json({
        message: "Fee record not found"
      });
    }

    const {
      paidAmount,
      paymentMethod,
      totalFee
    } = req.body;

    const newTotal =
      totalFee !== undefined ? Number(totalFee) : fee.totalFee;

    const newPaid =
      paidAmount !== undefined ? Number(paidAmount) : fee.paidAmount;

    if (
      !Number.isFinite(newTotal) ||
      !Number.isFinite(newPaid) ||
      newTotal <= 0 ||
      newPaid < 0 ||
      newPaid > newTotal
    ) {
      return res.status(400).json({
        message: "Invalid fee or payment amount"
      });
    }

    fee.totalFee = newTotal;
    fee.paidAmount = newPaid;
    fee.remainingAmount = newTotal - newPaid;

    fee.status =
      newPaid === newTotal
        ? "Paid"
        : newPaid > 0
        ? "Partial"
        : "Pending";

    if (paymentMethod) {
      fee.paymentMethod = paymentMethod;
    }

    fee.paymentDate = newPaid > 0 ? new Date() : null;

    await fee.save();
    const linkedUsers = await usersForStudents([fee.studentId]);
    await notifyUsers(linkedUsers.map(user => user._id), {
      title: fee.status === "Paid" ? "Fee fully paid" : "Fee payment received",
      message: `${fee.studentName}'s ${fee.month} ${fee.year} fee payment is updated. Paid: Rs. ${Number(fee.paidAmount).toLocaleString("en-PK")}; remaining: Rs. ${Number(fee.remainingAmount).toLocaleString("en-PK")}.`,
      section: "fees", relatedType: "fee", relatedId: fee._id, actionUrl: "/fees"
    });

    res.status(200).json({
      message: "Fee payment updated successfully",
      fee
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Delete Fee
router.delete("/:id", async (req, res) => {
  try {
    const deletedFee = await Fee.findByIdAndDelete(req.params.id);

    if (!deletedFee) {
      return res.status(404).json({
        message: "Fee record not found"
      });
    }

    res.status(200).json({
      message: "Fee record deleted successfully"
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

module.exports = router;
