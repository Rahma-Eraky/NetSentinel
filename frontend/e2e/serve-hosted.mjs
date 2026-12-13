import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";

const root = join(import.meta.dirname, "..", "dist-hosted");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".pdf": "application/pdf", ".md": "text/markdown", ".xml": "application/xml" };

createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url, "http://127.0.0.1").pathname);
  const inside = path.startsWith("/NetSentinel/") ? normalize(path.slice("/NetSentinel".length)) : null;
  try {
    if (!inside) throw new Error("outside the site");
    const file = inside.endsWith("/") ? `${inside}index.html` : inside;
    const body = await readFile(join(root, file));
    response.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" }).end(body);
  } catch {
    response.writeHead(404).end("Not found");
  }
}).listen(Number(process.argv[2]), "127.0.0.1");
