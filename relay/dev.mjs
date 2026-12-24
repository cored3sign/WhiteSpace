// Runs the relay on this computer for the tests. Needs no Cloudflare account.
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

export async function startRelay({ port, store, vars = {} }) {
  const base = `http://127.0.0.1:${port}`;
  const flags = Object.entries(vars).flatMap(([k, v]) => ["--var", `${k}:${v}`]);
  const dev = spawn(path.join(root, "node_modules/.bin/wrangler"), ["dev", "--local", "--port", String(port), "--inspector-port", String(port + 100), "--ip", "127.0.0.1", "--persist-to", store, "--show-interactive-dev-session=false", ...flags], {
    cwd: root, stdio: ["ignore", "pipe", "pipe"], detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
  });
  let log = "";
  for (const s of [dev.stdout, dev.stderr]) s.on("data", (d) => { log += d; });
  const gone = new Promise((ok) => dev.on("exit", ok));
  const stop = async () => {
    try { process.kill(-dev.pid); } catch { /* already gone */ }
    await gone;
  };
  process.on("exit", () => { try { process.kill(-dev.pid); } catch { /* already gone */ } });
  const deadline = Date.now() + 60_000;
  while (!(await fetch(`${base}/api/hello`).catch(() => null))?.ok) {
    if (Date.now() > deadline || dev.exitCode !== null) { await stop(); throw new Error(`wrangler dev didn't start\n${log.slice(-3000)}`); }
    await new Promise((ok) => setTimeout(ok, 200));
  }
  return { base, stop, log: () => log };
}
