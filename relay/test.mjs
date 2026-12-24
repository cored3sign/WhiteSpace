// Runs the shared end-to-end tests against the relay, and the relay's own tests, on
// this computer with throwaway storage.
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { startRelay } from "./dev.mjs";

await import("./build.mjs");
process.env.RELAY_BUILT = "1"; // passed on to every relay started from here

const store = await fs.mkdtemp(path.join(os.tmpdir(), "whitespace-relay-"));
const run = (file, env = {}) => new Promise((ok) => {
  spawn(process.execPath, ["--test", file], { stdio: "inherit", env: { ...process.env, ...env } }).on("exit", ok);
});
let status = 1;
try {
  const [shared, restart] = await Promise.all([
    (async () => {
      const relay = await startRelay({ port: 8791, store, vars: { ROUND_SECONDS: 3, ROOM_CREATES_MAX: 1000 } });
      const code = await run("server/server.test.js", { BASE: relay.base });
      if (code) console.error(relay.log().slice(-4000));
      await relay.stop();
      return code;
    })(),
    run("relay/restart.test.mjs"),
  ]);
  status = shared || restart;
} catch (err) {
  console.error(err.message);
}
await fs.rm(store, { recursive: true, force: true });
process.exit(status);
