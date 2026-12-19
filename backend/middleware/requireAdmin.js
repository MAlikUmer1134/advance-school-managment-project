const requireAuth = require("./requireAuth");

module.exports = function requireAdmin(req, res, next) {
  return requireAuth(req, res, () => {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Administrator access required." });
    }
    next();
  });
};
