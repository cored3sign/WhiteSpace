// Runs the shared end-to-end tests against this relay under `wrangler dev`, with
// throwaway storage. Needs no Cloudflare account.
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = "http://127.0.0.1:8791";
const store = await fs.mkdtemp(path.join(os.tmpdir(), "whitespace-relay-"));

await import("./build.mjs");
const dev = spawn(path.join(here, "node_modules/.bin/wrangler"), ["dev", "--local", "--port", "8791", "--ip", "127.0.0.1", "--persist-to", store, "--show-interactive-dev-session=false"], {
  cwd: here, stdio: ["ignore", "pipe", "pipe"], detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
});
let log = "";
for (const s of [dev.stdout, dev.stderr]) s.on("data", (d) => { log += d; });

let status = 1;
try {
  const deadline = Date.now() + 90_000;
  for (;;) {
    if ((await fetch(BASE).catch(() => null))?.ok) break;
    if (Date.now() > deadline || dev.exitCode !== null) throw new Error("wrangler dev didn't start");
    await new Promise((ok) => setTimeout(ok, 300));
  }
  status = await new Promise((ok) => {
    spawn(process.execPath, ["--test", "server/server.test.js"], { cwd: path.join(here, ".."), stdio: "inherit", env: { ...process.env, BASE } }).on("exit", ok);
  });
} catch (err) {
  console.error(err.message);
}
if (status !== 0) console.error(log.slice(-4000));
try { process.kill(-dev.pid); } catch { /* already gone */ }
await fs.rm(store, { recursive: true, force: true });
process.exit(status);
