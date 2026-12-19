const jwt = require("jsonwebtoken");
const { hasAccountAccess } = require("../utils/accountAccess");
const User = require("../models/User");

module.exports = async function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: "Please log in to continue." });
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
    const user = await User.findById(decoded.id).select("name email role isActive sessionVersion notificationsAfter linkedStudentId linkedStudentIds linkedTeacherId");
    if (!user || !user.isActive || !Number.isSafeInteger(decoded.sv) || decoded.sv !== user.sessionVersion) return res.status(401).json({ message: "Your account is unavailable. Please contact the school administrator." });
    if (!await hasAccountAccess(user)) {
      return res.status(403).json({ message: "Please ask the administrator to check your account links." });
    }
    req.user = user;
    next();
  } catch (_error) {
    return res.status(401).json({ message: "Your session has expired. Please log in again." });
  }
};
