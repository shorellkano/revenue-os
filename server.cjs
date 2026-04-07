const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 5000;
const DIST = path.join(__dirname, "dist");

const MIME = {
  ".html": "text/html",
  ".js": "application/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".webp": "image/webp",
};

http
  .createServer((req, res) => {
    let urlPath = req.url.split("?")[0];
    let filePath = path.join(DIST, urlPath);

    const tryFile = (fp) => {
      if (fs.existsSync(fp) && fs.statSync(fp).isFile()) {
        const ext = path.extname(fp).toLowerCase();
        res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
        fs.createReadStream(fp).pipe(res);
        return true;
      }
      return false;
    };

    if (!tryFile(filePath)) {
      const index = path.join(DIST, "index.html");
      if (fs.existsSync(index)) {
        res.writeHead(200, { "Content-Type": "text/html" });
        fs.createReadStream(index).pipe(res);
      } else {
        res.writeHead(404);
        res.end("Not found");
      }
    }
  })
  .listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
