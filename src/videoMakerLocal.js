import express from "express";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import videoMaker from "./lib/videoMaker.js";

const host = "127.0.0.1";
const port = 32127;
const origins = new Set(["http://localhost:3000", "http://127.0.0.1:3000"]);
if (process.env.PORT) {
  origins.add(`http://localhost:${process.env.PORT}`);
  origins.add(`http://127.0.0.1:${process.env.PORT}`);
}
if (process.env.VIDEO_MAKER_ORIGIN) origins.add(new URL(process.env.VIDEO_MAKER_ORIGIN).origin);
const storage = await mkdtemp(join(tmpdir(), "konser-export-"));
const app = express();

app.use("/api/video-maker", (req, res, next) => {
  const origin = req.get("Origin");
  if (req.get("Host") !== `${host}:${port}` || !origins.has(origin)) return res.sendStatus(403);
  if (!/^\/(?:ping|upload|local\/media|export\/(?:start|[a-f0-9-]+\/(?:frame|download|cancel)))$/.test(req.path)) {
    return res.sendStatus(404);
  }
  res.vary("Origin");
  res.set("Access-Control-Allow-Origin", origin);
  res.set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.set("Access-Control-Allow-Headers", "Content-Type, X-Konser-Session");
  if (req.get("Access-Control-Request-Private-Network") === "true") {
    res.set("Access-Control-Allow-Private-Network", "true");
  }
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
}, videoMaker({
  storage,
  demo: fileURLToPath(new URL("../public/video-maker/konser-band/assets/video-maker-demo.wav", import.meta.url)),
  localEncoder: true,
}));

app.listen(port, host, () => {
  console.log(`Encoder KonserBand siap di http://${host}:${port} untuk ${[...origins].join(", ")}`);
}).on("error", (error) => {
  console.error("[Video Maker] Encoder lokal gagal dijalankan:", error.message);
  if (!process.argv.includes("--video-maker-local")) process.exitCode = 1;
});
