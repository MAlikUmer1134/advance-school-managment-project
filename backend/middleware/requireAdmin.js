const jwt = require("jsonwebtoken");
const User = require("../models/User");

module.exports = async function requireAdmin(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: "Please log in to continue." });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const currentUser = await User.findById(decoded.id).select("role isActive");
    if (!currentUser || !currentUser.isActive) {
      return res.status(401).json({ message: "This account is unavailable. Please contact the school administrator." });
    }
    if (currentUser.role !== "admin") {
      return res.status(403).json({ message: "Only an admin can perform this action." });
    }
    req.user = { id: currentUser._id.toString(), role: currentUser.role };
    next();
  } catch (error) {
    return res.status(401).json({ message: "Your session has expired. Please log in again." });
  }
};
