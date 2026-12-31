// Local stand-in for the live board: runs the REAL ../src/worker.js with an in-memory KV.
// Used by tests and screenshots so nothing ever writes to the live Cloudflare board.
//
//   node scripts/mock-board-server.mjs [port] [seed.json] [write-key]
import http from "node:http";
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const workerPath = fileURLToPath(new URL("../../src/worker.js", import.meta.url));

export async function startMockServer({ port = 0, seed = null, writeKey = null } = {}) {
  const { default: worker } = await import(pathToFileURL(workerPath).href);
  const kv = new Map();
  if (seed) kv.set("state", JSON.stringify(seed));
  if (writeKey) kv.set("write-key", writeKey);
  const env = {
    BOARD: {
      get: async (k) => (kv.has(k) ? kv.get(k) : null),
      put: async (k, v) => { kv.set(k, String(v)); },
    },
    ASSETS: { fetch: async () => new Response("mock assets", { status: 200 }) },
  };
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const request = new Request(`http://${req.headers.host}${req.url}`, {
      method: req.method,
      headers: Object.entries(req.headers).filter(([, v]) => typeof v === "string"),
      body: req.method === "GET" || req.method === "HEAD" ? undefined : body,
    });
    const response = await worker.fetch(request, env);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  });
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  const address = server.address();
  return {
    url: `http://127.0.0.1:${address.port}`,
    kv,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.argv[2] || 8787);
  const seed = process.argv[3] ? JSON.parse(readFileSync(process.argv[3], "utf8")) : null;
  const writeKey = process.argv[4] || null;
  const s = await startMockServer({ port, seed, writeKey });
  console.log("mock board on " + s.url);
}
