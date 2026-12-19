const mongoose = require("mongoose");

// One pool per warm instance. Concurrent cold requests share the in-flight attempt.
function createConnector(driver) {
  let pending;
  return async function connect(uri) {
    if (pending) return pending;
    if (driver.connection.readyState === 1) return driver;
    pending = driver.connect(uri, {
      maxPoolSize: 5,
      serverSelectionTimeoutMS: 5000
    }).finally(() => { pending = undefined; });
    return pending;
  };
}

const connect = createConnector(mongoose);
async function connectDatabase() {
  const { MONGODB_URI, JWT_SECRET } = process.env;
  if (!/^mongodb(?:\+srv)?:\/\/\S+$/i.test(MONGODB_URI || "") ||
      !JWT_SECRET || JWT_SECRET.trim().length < 32 || new Set(JWT_SECRET).size < 10 ||
      /^(replace|change|placeholder|your[_-]|example|default)/i.test(JWT_SECRET.trim())) {
    throw new Error("Check MONGODB_URI and JWT_SECRET (minimum 32 characters).");
  }
  return connect(MONGODB_URI);
}

module.exports = { connectDatabase, createConnector };
