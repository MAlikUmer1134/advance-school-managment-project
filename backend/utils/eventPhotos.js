const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
// Keep metadata and account routes available if a native binary is missing.
function imageProcessor() {
  try {
    return require("sharp");
  } catch {
    throw Object.assign(new Error("Image processing unavailable"), { code: "IMAGE_PROCESSOR_UNAVAILABLE" });
  }
}
const sdk = require("@vercel/blob");

const directory = path.join(__dirname, "..", "uploads", "events");
const formats = {
  jpg: ["image/jpeg", "ffd8ff"],
  png: ["image/png", "89504e470d0a1a0a"],
  gif: ["image/gif", "47494638"],
  webp: ["image/webp", "52494646"]
};

function formatOf(bytes) {
  return Object.keys(formats).find(ext =>
    bytes.subarray(0, 12).toString("hex").startsWith(formats[ext][1]) &&
    (ext !== "webp" || bytes.toString("ascii", 8, 12) === "WEBP")
  );
}

// Accept only supported raster formats. Re-encode instead of retaining EXIF/GPS,
// trailing payloads, or untrusted source bytes. Animated uploads are rejected.
async function decode(image) {
  const data = typeof image?.data === "string" ? image.data : "";
  const prefix = "data:" + image?.type + ";base64,";
  const encoded = data.startsWith(prefix) ? data.slice(prefix.length) : data;
  if (!encoded || encoded.length > 2796204 || encoded.length % 4 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw new Error("Invalid base64");
  const input = Buffer.from(encoded, "base64");
  const ext = formatOf(input);
  if (!ext || formats[ext][0] !== image.type || input.length > 2 * 1024 * 1024) {
    throw new Error("Invalid event image");
  }
  const pipeline = imageProcessor()(input, { limitInputPixels: 16000000, failOn: "warning" });
  const info = await pipeline.metadata();
  if (!info.width || !info.height || Math.max(info.width, info.height) > 8192 ||
      (info.pages || 1) > 1 || info.format !== (ext === "jpg" ? "jpeg" : ext)) {
    throw new Error("Unsupported dimensions or format");
  }
  const bytes = await pipeline.rotate().resize({
    width: 2560, height: 2560, fit: "inside", withoutEnlargement: true
  }).webp({ quality: 85 }).toBuffer();
  if (bytes.length > 2 * 1024 * 1024) throw new Error("Processed photo too large");
  return { bytes, ext: "webp" };
}

// No URLs or storage keys are accepted from clients. Legacy records are local only.
function photoStore({ local = false, blob = sdk, enabled = !!process.env.BLOB_READ_WRITE_TOKEN } = {}) {
  function available(photo) {
    return /^[a-zA-Z0-9_-]+\.(jpg|png|gif|webp)$/.test(photo.filename) &&
      (photo.storage === "blob" ? enabled : local);
  }

  return {
    available,
    writable: enabled || local,
    async save({ bytes, ext }) {
      const filename = randomUUID() + "." + ext;
      if (enabled) {
        await blob.put("events/" + filename, bytes, {
          access: "private", addRandomSuffix: false, contentType: formats[ext][0]
        });
        return { filename, storage: "blob" };
      }
      if (!local) throw new Error("Storage unavailable");
      await fs.mkdir(directory, { recursive: true });
      await fs.writeFile(path.join(directory, filename), bytes, { flag: "wx" });
      return { filename, storage: "local" };
    },
    async read(photo) {
      if (!available(photo)) return null;
      let bytes;
      if (photo.storage === "blob") {
        const result = await blob.get("events/" + photo.filename, { access: "private", useCache: false });
        if (!result?.stream) return null;
        bytes = Buffer.from(await new Response(result.stream).arrayBuffer());
      } else {
        // Historical local images may still contain EXIF coordinates. Never serve
        // the original, and do not modify it as part of a read.
        const input = await fs.readFile(path.join(directory, photo.filename));
        const original = formatOf(input);
        if (!original || input.length > 2 * 1024 * 1024) return null;
        ({ bytes } = await decode({ type: formats[original][0], data: input.toString("base64") }));
      }
      const ext = formatOf(bytes);
      return ext ? { bytes, type: formats[ext][0] } : null;
    },
    async remove(photo) {
      if (!available(photo)) throw new Error("Storage unavailable");
      if (photo.storage === "blob") return blob.del("events/" + photo.filename);
      await fs.rm(path.join(directory, photo.filename), { force: true });
    }
  };
}

module.exports = { photoStore, decode };
