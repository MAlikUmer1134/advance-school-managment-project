const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const app = require("./app");
const { connectDatabase } = require("./database");

// Legacy local photos also pass through the event authorization route.
app.locals.photoStore = require("./utils/eventPhotos").photoStore({ local: true });

const port = process.env.PORT || 5000;
connectDatabase().then(() => {
  app.listen(port, () => console.log("API listening on port", port));
}).catch(() => {
  console.error("Check MONGODB_URI, JWT_SECRET (minimum 32 characters) and database connectivity.");
  process.exitCode = 1;
});
