import express from "express";
import { spawn, execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { constants, createReadStream } from "node:fs";
import { copyFile, mkdir, mkdtemp, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";

const exec = promisify(execFile);
const ffmpeg = process.env.VIDEO_MAKER_FFMPEG || "ffmpeg";
const windowsOutput = process.platform === "win32" ? join(homedir(), "Videos", "LiveGame") : null;
const dimensions = new Set(["1280x720", "720x1280", "1920x1080", "1080x1920", "3840x2160", "2160x3840"]);
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const assetPattern = /^custom\/(?:[\w-]+\/)*[\w-]+\.(png|json)$/;
const audioFormats = "mp3,wav,mov,mp4,m4a,3gp,3g2,mj2,aac,ogg,flac,matroska,webm,aiff";
const validAudio = /\.(mp3|wav|m4a|aac|ogg|flac|webm|opus|aiff|mp4)$/i;

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

function filename(value) {
  if (typeof value !== "string" || !/^[\p{L}\p{N} _().-]{1,180}$/u.test(value) ||
      value === "." || value === ".." || /[. ]$/.test(value) ||
      /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(value)) {
    fail(400, "Nama file tidak valid.");
  }
  return value;
}

function checkVideo({ w, h, fps, bitrate }) {
  if (!dimensions.has(`${w}x${h}`) || ![30, 60].includes(fps) ||
      !Number.isInteger(bitrate) || bitrate < 100 || bitrate > 100000) {
    fail(400, "Pengaturan video tidak valid.");
  }
}

const codecOptions = {
  h264_nvenc: ["-preset", "p2", "-rc", "vbr", "-cq", "23", "-b:v", "0"],
  h264_qsv: ["-preset", "veryfast", "-global_quality", "23"],
  h264_amf: ["-quality", "speed", "-rc", "cqp", "-qp_i", "23", "-qp_p", "23", "-qp_b", "23"],
  h264_videotoolbox: [],
  libx264: ["-preset", "veryfast", "-crf", "23"],
};

function localVideoOptions(codec, bitrate) {
  return ["-c:v", codec, ...codecOptions[codec],
    ...(codec === "h264_videotoolbox" ? ["-b:v", `${bitrate}k`] : []), "-pix_fmt", pixelFormat(codec)];
}

function pixelFormat(codec) {
  return codec === "h264_qsv" ? "nv12" : "yuv420p";
}

async function chooseLocalEncoder({ w, h, fps, bitrate }, request) {
  const codecs = request === "auto" ? Object.keys(codecOptions) : [request];
  for (const codec of codecs) {
    if (!Object.hasOwn(codecOptions, codec)) break;
    try {
      await exec(ffmpeg, ["-v", "error", "-nostdin", "-f", "lavfi", "-i",
        `color=s=${w}x${h}:r=${fps}`, "-frames:v", "1", ...localVideoOptions(codec, bitrate), "-f", "null", "-"],
        { windowsHide: true, timeout: 5000 });
      return codec;
    } catch {}
  }
  fail(422, "Encoder FFmpeg lokal tidak mendukung pengaturan ini. Coba Otomatis atau pilih resolusi dan FPS yang lebih rendah.");
}

async function saveWindowsOutput(job) {
  await mkdir(windowsOutput, { recursive: true });
  for (let index = 0; ; index++) {
    const path = join(windowsOutput, job.title + (index ? ` (${index})` : "") + ".mp4");
    try {
      await copyFile(job.output, path, constants.COPYFILE_EXCL);
      return path;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
  }
}

const mp4AudioOptions = ["-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart"];

function encoder(args, output) {
  const child = spawn(ffmpeg, ["-hide_banner", "-loglevel", "error", "-abort_on", "empty_output_stream", "-y", ...args, output],
    { windowsHide: true, stdio: ["pipe", "ignore", "pipe"] });
  let stderr = "";
  child.stderr.on("data", (chunk) => { stderr = (stderr + chunk).slice(-2000); });
  child.stdin.on("error", () => {});
  const done = new Promise((resolve) => {
    child.on("error", () => resolve("FFmpeg tidak dapat dijalankan."));
    child.on("close", (code) => resolve(code === 0 ? null : stderr.trim() || "Encoder berhenti."));
  });
  return { child, done };
}

async function fileFor(session, name, demo) {
  name = filename(name);
  if (!validAudio.test(name)) fail(400, "Format audio tidak didukung.");
  return name === "video-maker-demo.wav" ? demo : join(session, "media", name);
}

function bandAudio(files, clips, start, duration) {
  const inputs = files.flatMap((path) => ["-protocol_whitelist", "file", "-format_whitelist", audioFormats, "-i", path]);
  if (!files.length) return { inputs, filter: "[0:v]vflip[v]", map: [] };
  let parts;
  if (files.length === 1 && clips.length) {
    parts = clips.flatMap(({ s, e, src }) => {
      const from = Math.max(start, s), to = Math.min(start + duration, e);
      if (to <= from) return [];
      const offset = Math.max(0, src + from - s);
      const delay = Math.round((from - start) * 1000);
      return [`[1:a]atrim=start=${offset}:duration=${to - from},asetpts=PTS-STARTPTS,adelay=${delay}:all=1`];
    });
  } else {
    parts = files.map((_, index) => `[${index + 1}:a]atrim=start=${start},asetpts=PTS-STARTPTS`);
  }
  if (!parts.length) return { inputs: [], filter: "[0:v]vflip[v]", map: [] };
  const labels = parts.map((_, index) => `[a${index}]`);
  const filters = parts.map((part, index) => part + labels[index]);
  filters.push(`${labels.join("")}amix=inputs=${parts.length}:normalize=0,apad[a]`);
  return { inputs, filter: ["[0:v]vflip[v]", ...filters].join(";"), map: ["-map", "[a]"] };
}

export default function videoMaker({ storage, demo, analyzer, localEncoder = false }) {
  const router = express.Router();
  const jobs = new Map();
  const transcodes = new Set();
  const upload = express.raw({ type: () => true, limit: "128mb" });
  const frame = express.raw({ type: () => true, limit: "32mb" });
  const json = express.json({ limit: "64mb" });
  const document = express.text({ type: () => true, limit: "64mb" });
  const route = (handler) => (req, res, next) => Promise.resolve().then(() => handler(req, res)).catch(next);
  const send = (res, path, type) => new Promise((resolve, reject) => {
    if (type) res.type(type);
    res.sendFile(path, (error) => error ? reject(error) : resolve());
  });

  router.use((req, res, next) => {
    if (localEncoder) {
      const session = req.get("X-Konser-Session");
      if (!uuid.test(session || "")) return res.status(403).json({ error: "Sesi ekspor lokal tidak valid." });
      req.studio = join(storage, session);
      return next();
    }
    if (req.path.startsWith("/export/")) {
      return res.status(404).json({ error: "Ekspor KonserBand tersedia melalui FFmpeg lokal." });
    }
    const cookie = req.headers.cookie?.match(/(?:^|; *)video_maker=([^;]+)/)?.[1];
    const id = uuid.test(cookie || "") ? cookie : randomUUID();
    if (id !== cookie) res.cookie("video_maker", id, {
      httpOnly: true, sameSite: "strict", secure: req.secure, path: "/api/video-maker", maxAge: 31536000000,
    });
    req.studio = join(storage, id);
    if (req.method === "POST" && req.get("sec-fetch-site") === "cross-site") {
      return res.status(403).json({ error: "Permintaan lintas situs ditolak." });
    }
    next();
  });

  let ffmpegCheck;
  const codecChecks = new Map();
  router.get("/ping", route(async (_req, res) => {
    ffmpegCheck ??= exec(ffmpeg, ["-hide_banner", "-encoders"], { windowsHide: true, timeout: 5000 })
      .then(({ stdout }) => Object.keys(codecOptions).filter(codec => stdout.includes(` ${codec} `)), () => []);
    const codecs = await ffmpegCheck;
    res.json({ ok: true, ffmpeg: localEncoder ? !!codecs.length : codecs.includes("libx264"),
      ...(localEncoder && { codecs, windowsOutput }) });
  }));
  router.get("/media/:name", route(async (req, res) => send(res, await fileFor(req.studio, req.params.name, demo))));
  router.post("/upload", upload, route(async (req, res) => {
    const name = filename(req.query.name);
    if (name === "video-maker-demo.wav") fail(400, "Nama demo digunakan oleh aplikasi.");
    const path = await fileFor(req.studio, name, demo);
    if (!req.body?.length) fail(400, "File audio kosong.");
    await mkdir(join(req.studio, "media"), { recursive: true });
    const staging = path + randomUUID();
    await writeFile(staging, req.body);
    try { await rename(staging, path); } finally { await rm(staging, { force: true }); }
    res.json({ file: name });
  }));
  router.get("/auto-midi", route(async (req, res) => {
    const path = await fileFor(req.studio, req.query.file, demo);
    await stat(path);
    await mkdir(req.studio, { recursive: true });
    const dir = await mkdtemp(join(req.studio, "midi-"));
    try {
      const { stdout } = await exec(process.env.VIDEO_MAKER_PYTHON || "python",
        [analyzer, path, join(dir, "analysis.mid"), ffmpeg], { timeout: 120000, maxBuffer: 32 * 1024 * 1024, windowsHide: true });
      const result = JSON.parse(stdout);
      if (result.midi_file) {
        const midi = `${randomUUID()}.mid`;
        await mkdir(join(req.studio, "midi"), { recursive: true });
        await rename(join(dir, "analysis.mid"), join(req.studio, "midi", midi));
        result.midi_file = `/api/video-maker/midi/${midi}`;
      }
      res.json(result);
    } catch {
      fail(422, "Auto-MIDI gagal. Analisis ketukan dilanjutkan di browser.");
    } finally { await rm(dir, { recursive: true, force: true }); }
  }));
  router.get("/midi/:name", route(async (req, res) => {
    const name = req.params.name;
    if (!name.endsWith(".mid") || !uuid.test(name.slice(0, -4))) fail(404, "MIDI tidak ditemukan.");
    await send(res, join(req.studio, "midi", name), "audio/midi");
  }));
  router.get("/project/list", route(async (req, res) => {
    const files = await readdir(join(req.studio, "projects")).catch((error) => {
      if (error.code === "ENOENT") return [];
      throw error;
    });
    res.json(files.filter((name) => name.endsWith(".json")).map((name) => name.slice(0, -5)).sort());
  }));
  router.get("/project/load", route(async (req, res) =>
    send(res, join(req.studio, "projects", filename(req.query.name) + ".json"), "application/json")));
  router.post("/project/save", document, route(async (req, res) => {
    const name = filename(req.query.name);
    try { JSON.parse(req.body); } catch { fail(400, "Proyek bukan JSON yang valid."); }
    const dir = join(req.studio, "projects");
    await mkdir(dir, { recursive: true });
    const staging = join(dir, randomUUID());
    await writeFile(staging, req.body);
    try { await rename(staging, join(dir, name + ".json")); } finally { await rm(staging, { force: true }); }
    res.json({ saved: name });
  }));

  function customAsset(req, path) {
    if (typeof path !== "string" || !assetPattern.test(path)) fail(400, "Jalur aset tidak valid.");
    return join(req.studio, "assets", path);
  }

  router.get(/^\/assets\/(custom\/.*)$/, route(async (req, res) => {
    const asset = req.params[0];
    const path = customAsset(req, asset);
    if (asset === "custom/pose.json" || asset === "custom/manifest.json") {
      const content = await readFile(path, "utf8").catch((error) => {
        if (error.code === "ENOENT") return "{}";
        throw error;
      });
      return res.type("json").send(content);
    }
    await send(res, path);
  }));
  router.post("/asset", upload, route(async (req, res) => {
    const path = customAsset(req, req.query.path);
    if (!req.body?.length) fail(400, "Aset kosong.");
    if (path.endsWith(".png") && req.body.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") fail(400, "Aset bukan PNG.");
    if (path.endsWith(".json")) {
      try { JSON.parse(req.body); } catch { fail(400, "Aset bukan JSON."); }
    }
    await mkdir(join(path, ".."), { recursive: true });
    await writeFile(path, req.body);
    res.json({ saved: req.query.path });
  }));

  function stop(id, job) {
    clearTimeout(job.timer);
    jobs.delete(id);
    job.child.kill();
    job.done.finally(() => rm(job.dir, { recursive: true, force: true })).catch(console.error);
  }

  function findJob(req) {
    const job = jobs.get(req.params.id);
    if (!job || job.session !== req.studio) fail(404, "Ekspor tidak ditemukan.");
    return job;
  }

  if (localEncoder) router.delete("/local/media", route(async (req, res) => {
    await rm(join(req.studio, "media"), { recursive: true, force: true });
    res.json({});
  }));

  router.post("/export/start", json, route(async (req, res) => {
    const { w, h, fps, bitrate, name, audio = [], audio_clips: clips = [], dur, start = 0, software = false } = req.body;
    checkVideo(req.body);
    if (!Number.isFinite(dur) || dur < 0.1 || dur > 3600 || !Number.isFinite(start) || start < 0 ||
        !Array.isArray(audio) || audio.length > 8 || !Array.isArray(clips) || clips.length > 100 ||
        clips.some((clip) => !clip || ![clip.s, clip.e, clip.src].every(Number.isFinite))) {
      fail(400, "Rentang atau trek audio tidak valid.");
    }
    const requestedCodec = req.body.codec || "auto";
    const codecKey = JSON.stringify([w, h, fps, bitrate, requestedCodec]);
    let codec = codecChecks.get(codecKey);
    if (!codec) {
      codec = await chooseLocalEncoder({ w, h, fps, bitrate }, requestedCodec);
      if (codecChecks.size >= 32) codecChecks.clear();
      codecChecks.set(codecKey, codec);
    }
    const title = filename(name || "konser-band").replace(/\.mp4$/i, "");
    const files = await Promise.all(audio.map((name) => fileFor(req.studio, name, demo)));
    await Promise.all(files.map((path) => stat(path)));
    if (jobs.size >= 4 || [...jobs.values()].some((job) => job.session === req.studio)) fail(409, "Ekspor lain sedang berjalan.");
    const id = randomUUID();
    const dir = join(req.studio, "export-" + id);
    const output = join(dir, "video.mp4");
    const upscale = software === true && Math.max(w, h) === 3840;
    const width = upscale ? w / 3 : w;
    const height = upscale ? h / 3 : h;
    const sound = bandAudio(files, clips, start, dur);
    const filter = upscale ? sound.filter.replace("vflip[v]", `vflip,scale=${w}:${h}:flags=lanczos[v]`) : sound.filter;
    const args = ["-f", "rawvideo", "-pixel_format", "rgba", "-video_size", `${width}x${height}`, "-framerate", String(fps), "-i", "pipe:0",
      ...sound.inputs, "-filter_complex", filter, "-map", "[v]", ...sound.map, "-t", String(dur),
      ...localVideoOptions(codec, bitrate), ...mp4AudioOptions];
    await mkdir(dir, { recursive: true });
    if (jobs.size >= 4 || [...jobs.values()].some((job) => job.session === req.studio)) {
      await rm(dir, { recursive: true, force: true });
      fail(409, "Ekspor lain sedang berjalan.");
    }
    const job = { ...encoder(args, output), dir, output, title, session: req.studio, bytes: width * height * 4, frames: 0, expected: Math.round(dur * fps) };
    job.timer = setTimeout(() => stop(id, job), 15 * 60 * 1000).unref();
    jobs.set(id, job);
    res.json({ id, codec });
  }));

  router.post("/export/:id/frame", frame, route(async (req, res) => {
    const job = findJob(req);
    if (job.busy || job.ended || job.frames >= job.expected) fail(409, "Frame di luar urutan.");
    const count = req.body?.length / job.bytes;
    if (!Number.isInteger(count) || count < 1) fail(400, "Ukuran frame tidak cocok dengan resolusi.");
    if (job.frames + count > job.expected) fail(409, "Jumlah frame melebihi durasi ekspor.");
    job.busy = true;
    job.timer.refresh();
    try {
      await new Promise((resolve, reject) => job.child.stdin.write(req.body, (error) => error ? reject(error) : resolve()));
      job.frames += count;
      if (job.frames === job.expected) job.child.stdin.end();
      res.json({ frames: job.frames });
    } catch {
      fail(422, await job.done || "Encoder berhenti menerima frame.");
    } finally {
      job.busy = false;
    }
  }));

  router.post("/export/:id/cancel", route(async (req, res) => {
    stop(req.params.id, findJob(req));
    res.json({});
  }));

  const finish = route(async (req, res) => {
    if (req.method === "POST" && (!localEncoder || !windowsOutput)) fail(400, "Folder output Windows tidak tersedia.");
    const job = findJob(req);
    if (job.busy || job.ended || job.frames !== job.expected) fail(409, "Frame ekspor belum lengkap.");
    job.ended = true;
    job.timer.refresh();
    try {
      const error = await job.done;
      if (error) fail(422, error);
      if (req.method === "POST") {
        try {
          return res.json({ path: await saveWindowsOutput(job) });
        } catch (error) {
          console.warn("[Video Maker] Gagal menyimpan ke Videos/LiveGame:", error.code);
        }
      }
      res.attachment(job.title + ".mp4");
      await pipeline(createReadStream(job.output), res);
    } finally {
      stop(req.params.id, job);
    }
  });
  router.get("/export/:id/download", finish);
  router.post("/export/:id/download", finish);

  router.post("/adu/export", upload, route(async (req, res) => {
    const options = Object.fromEntries(["w", "h", "fps", "bitrate"].map((key) => [key, Number(req.query[key])]));
    checkVideo(options);
    if (!req.body?.length) fail(400, "Rekaman kosong.");
    if (transcodes.size >= 4 || transcodes.has(req.studio)) fail(409, "Konversi lain sedang berjalan.");
    transcodes.add(req.studio);
    const controller = new AbortController();
    const abort = () => controller.abort();
    res.once("close", abort);
    let dir;
    try {
      await mkdir(req.studio, { recursive: true });
      dir = await mkdtemp(join(req.studio, "adu-"));
      const input = join(dir, "capture.webm"), output = join(dir, "video.mp4");
      await writeFile(input, req.body);
      const { w, h, fps, bitrate } = options;
      await exec(ffmpeg, ["-v", "error", "-nostdin", "-abort_on", "empty_output_stream",
        "-protocol_whitelist", "file", "-f", "matroska", "-i", input,
        "-map", "0:v:0", "-map", "0:a?", "-vf", `scale=${w}:${h},fps=${fps}`, "-t", "600",
        "-c:v", "libx264", "-preset", "ultrafast", "-b:v", `${bitrate}k`, "-pix_fmt", "yuv420p", ...mp4AudioOptions, output],
      { timeout: 600000, windowsHide: true, signal: controller.signal });
      res.attachment("adu-tanding.mp4");
      await pipeline(createReadStream(output), res);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (!res.headersSent) fail(422, "Konversi MP4 gagal. Pastikan rekaman berisi video dan ffmpeg tersedia.");
      throw error;
    } finally {
      res.off("close", abort);
      transcodes.delete(req.studio);
      if (dir) await rm(dir, { recursive: true, force: true });
    }
  }));

  router.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    const status = error.status || (error.code === "ENOENT" ? 404 : 500);
    res.status(status).json({ error: status === 500 ? "Operasi Video Maker gagal." : error.message });
  });
  return router;
}
