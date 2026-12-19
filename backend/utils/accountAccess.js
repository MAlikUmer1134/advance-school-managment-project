const Teacher = require("../models/Teacher");
const Student = require("../models/Student");
const User = require("../models/User");

// Login and authenticated requests must enforce the same live links. Never
// infer identity from the JWT role, a display name or an editable email.
async function hasAccountAccess(user) {
  if (!user?.isActive) return false;
  switch (user.role) {
    case "admin":
      return true;
    case "teacher":
      return !!user.linkedTeacherId &&
        !!await Teacher.exists({ _id: user.linkedTeacherId }) &&
        !await User.exists({ role: "teacher", linkedTeacherId: user.linkedTeacherId, _id: { $ne: user._id } });
    case "student":
      return !!user.linkedStudentId && !!await Student.exists({ _id: user.linkedStudentId });
    case "parent": {
      const ids = [user.linkedStudentId, ...(user.linkedStudentIds || [])].filter(Boolean);
      return ids.length > 0 && !!await Student.exists({ _id: { $in: ids } });
    }
    default:
      return false;
  }
}

// Earlier notifications may name a child who is no longer linked. Existing
// records do not reliably identify that child, so use a conservative cutoff.
function inboxScope(user) {
  return {
    userId: user._id,
    ...(user.notificationsAfter ? { createdAt: { $gt: user.notificationsAfter } } : {})
  };
}

module.exports = { hasAccountAccess, inboxScope };
