"use strict";
/**
 * سرور توسعهٔ خانه‌ساز — سرو فایل‌های ایستای پوشهٔ dist.
 * پورت و میزبان از آرگومان‌های خط فرمان (--port/--host) یا متغیر محیطی خوانده می‌شوند.
 */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "dist");

function argValue(name, fallback) {
  const flag = "--" + name;
  const inline = process.argv.find(arg => arg.startsWith(flag + "="));
  if (inline) return inline.slice(flag.length + 1);
  const index = process.argv.indexOf(flag);
  return index !== -1 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

const port = Number(process.env.PORT || argValue("port", 7100));
const host = process.env.HOST || argValue("host", "127.0.0.1");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".ttf": "font/ttf",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".bin": "application/octet-stream",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm"
};

http.createServer((req, res) => {
  let filePath;
  try {
    const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    filePath = path.normalize(path.join(root, pathname));
  } catch {
    res.writeHead(400).end("Bad request");
    return;
  }
  if (!filePath.startsWith(root)) {
    res.writeHead(403).end("Forbidden");
    return;
  }
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, "index.html");
  }
  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("صفحه پیدا نشد");
      return;
    }
    res.writeHead(200, {
      "Content-Type": MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream",
      "Cache-Control": "no-cache"
    });
    res.end(data);
  });
}).listen(port, host, () => {
  console.log("چاره در حال اجراست: http://" + host + ":" + port + "/");
});
