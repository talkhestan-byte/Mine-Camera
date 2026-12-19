const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const CONFIG_PATH = process.env.CAMERA_CONFIG || path.join(__dirname, "cameras.json");
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || "127.0.0.1";
const SNAPSHOT_TIMEOUT_MS = 12000;
const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml"
};

function loadCameras() {
  if (!fs.existsSync(CONFIG_PATH)) return [];
  const parsed = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
  if (!Array.isArray(parsed.cameras)) throw new Error("cameras must be an array");
  return parsed.cameras;
}
function publicCamera(camera) {
  return {
    id: camera.id, name: camera.name, type: camera.type || "ip",
    location: camera.location || "", host: camera.host || "",
    streamUrl: camera.webrtcUrl || null,
    configured: Boolean(camera.rtspUrl)
  };
}
function send(res, status, data, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  res.end(type.startsWith("application/json") ? JSON.stringify(data) : data);
}
function safeId(value) { return /^[a-zA-Z0-9_-]{1,64}$/.test(value); }

async function snapshot(res, camera) {
  if (!camera.rtspUrl) return send(res, 503, { error: "camera_not_configured" });
  const ffmpeg = process.env.FFMPEG_PATH || "ffmpeg";
  const args = ["-hide_banner", "-loglevel", "error", "-rtsp_transport", "tcp", "-i", camera.rtspUrl,
    "-frames:v", "1", "-q:v", "3", "-f", "image2pipe", "-vcodec", "mjpeg", "pipe:1"];
  const child = spawn(ffmpeg, args, { stdio: ["ignore", "pipe", "ignore"] });
  const chunks = [];
  let finished = false;
  const timer = setTimeout(() => child.kill("SIGKILL"), SNAPSHOT_TIMEOUT_MS);
  child.stdout.on("data", chunk => chunks.push(chunk));
  child.on("error", () => {
    if (!finished) { finished = true; clearTimeout(timer); send(res, 503, { error: "ffmpeg_unavailable" }); }
  });
  child.on("close", code => {
    if (finished) return;
    finished = true; clearTimeout(timer);
    const image = Buffer.concat(chunks);
    if (code !== 0 || image.length < 4) return send(res, 502, { error: "snapshot_failed" });
    res.writeHead(200, { "Content-Type": "image/jpeg", "Content-Length": image.length, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    res.end(image);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://" + (req.headers.host || "localhost"));
  try {
    if (req.method === "GET" && url.pathname === "/api/health") {
      return send(res, 200, { ok: true, service: "mine-camera-api" });
    }
    if (req.method === "GET" && url.pathname === "/api/cameras") {
      const cameras = loadCameras();
      return send(res, 200, { cameras: cameras.map(publicCamera) });
    }
    const match = url.pathname.match(/^\/api\/cameras\/([^/]+)\/snapshot$/);
    if (req.method === "GET" && match) {
      if (!safeId(match[1])) return send(res, 400, { error: "invalid_camera_id" });
      const camera = loadCameras().find(item => item.id === match[1]);
      if (!camera) return send(res, 404, { error: "camera_not_found" });
      return snapshot(res, camera);
    }
    if (req.method !== "GET") return send(res, 405, { error: "method_not_allowed" });
    const relative = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname).replace(/^\/+/, "");
    const segments = relative.split(/[\\/]+/);
    if (segments.some(part => !part || part.startsWith(".") || part.toLowerCase() === "server")) {
      return send(res, 404, { error: "not_found" });
    }
    const file = path.resolve(ROOT, relative);
    if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      return send(res, 404, { error: "not_found" });
    }
    const body = fs.readFileSync(file);
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream", "X-Content-Type-Options": "nosniff" });
    res.end(body);
  } catch (error) {
    console.error("Request failed:", error.message);
    send(res, 500, { error: "server_error" });
  }
});
server.listen(PORT, HOST, () => console.log(`Mine-Camera API listening on http://${HOST}:${PORT}`));
