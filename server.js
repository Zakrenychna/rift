import http from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
const root = resolve(".");
const types = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
};
http
  .createServer(async (req, res) => {
    try {
      const path = resolve(
        root,
        "." + decodeURIComponent(new URL(req.url, "http://localhost").pathname),
      );
      if (path !== root && !path.startsWith(root + sep)) {
        res.writeHead(403);
        return res.end();
      }
      const file = path === root ? resolve(root, "index.html") : path;
      const data = await readFile(file);
      res.writeHead(200, {
        "Content-Type": types[extname(file)]
          ? types[extname(file)] +
            ([".html", ".css", ".js", ".json", ".svg"].includes(extname(file))
              ? "; charset=utf-8"
              : "")
          : "application/octet-stream",
      });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end("Not found");
    }
  })
  .listen(8000, "127.0.0.1", () =>
    console.log("RIFT running at http://localhost:8000"),
  );
