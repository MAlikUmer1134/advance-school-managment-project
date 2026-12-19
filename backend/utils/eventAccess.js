const Student = require("../models/Student");
const Teacher = require("../models/Teacher");
const Timetable = require("../models/Timetable");

const publicFilter = { status: "Published", audience: "All", className: "All Classes" };

function isPublic(event) {
  return Object.entries(publicFilter).every(([key, value]) => event[key] === value);
}

async function canView(event, user) {
  if (isPublic(event) || user?.role === "admin") return true;
  if (!user || event.status !== "Published") return false;
  const audience = { teacher: "Teachers", student: "Students", parent: "Parents" }[user.role];
  if (!audience || !["All", audience].includes(event.audience)) return false;
  if (user.role === "teacher") {
    // Profile email is editable and cannot establish a teacher assignment.
    if (!user.linkedTeacherId) return false;
    const teacher = await Teacher.findById(user.linkedTeacherId);
    if (!teacher) return false;
    return event.className === "All Classes" ||
      !!await Timetable.exists({ teacherId: teacher._id, className: event.className });
  }

  const ids = [user.linkedStudentId];
  if (user.role === "parent") ids.push(...(user.linkedStudentIds || []));
  const linked = ids.filter(Boolean);
  if (!linked.length) return false;
  const children = await Student.find({ _id: { $in: linked } }).select("className");
  return children.some(child => {
    const parts = child.className.split("-");
    const grade = parts.length > 1 ? parts.slice(0, -1).join("-") : child.className;
    return event.className === "All Classes" || event.className === grade;
  });
}

module.exports = { publicFilter, isPublic, canView };
