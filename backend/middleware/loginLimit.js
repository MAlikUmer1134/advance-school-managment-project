const mongoose = require("mongoose");
const { createHash } = require("node:crypto");

// Shared across function instances. Only hashed bucket IDs are persisted.
const attempts = mongoose.model("LoginAttempt", new mongoose.Schema({
  _id: String,
  count: Number,
  expiresAt: { type: Date, expires: 0 }
}));
const windowMs = 15 * 60 * 1000;

async function loginLimit(req, res, next) {
  const now = Date.now();
  const bucket = Math.floor(now / windowMs);
  const expiresAt = new Date((bucket + 1) * windowMs);
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  if (!email || email.length > 254 || typeof req.body.password !== "string") {
    return res.status(400).json({ message: "Email and password are required." });
  }
  // Only trust the platform-supplied client header on Vercel, never arbitrary forwarding headers.
  const source = (process.env.VERCEL === "1" && req.get("x-vercel-forwarded-for")) || req.ip;
  for (const [key, limit] of [["ip:" + source, 100], ["account:" + email, 10]]) {
    const _id = createHash("sha256").update(bucket + ":" + key).digest("hex");
    const result = await attempts.findOneAndUpdate({ _id },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt } }, { upsert: true, returnDocument: "after" });
    if (result.count > limit) {
      res.set("Retry-After", String(Math.ceil((expiresAt.getTime() - now) / 1000)));
      return res.status(429).json({ message: "Too many login attempts. Try again later." });
    }
    res.locals.loginBucket = _id;
  }
  next();
}

module.exports = { loginLimit, attempts };
