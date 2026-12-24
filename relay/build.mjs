// Builds public/ from web/: copies the pages, and packs the viewer with the parts of
// three.js they use into small files.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const out = path.join(here, "public");

// The tests start several relays at once. They build first, so the relays don't build over each other.
if (process.env.RELAY_BUILT) process.exit(0);

await fs.rm(out, { recursive: true, force: true });
await fs.mkdir(out, { recursive: true });
await fs.cp(path.join(root, "web"), path.join(out, "static"), {
  recursive: true,
  filter: (src) => !/\.(html|js)$/.test(src), // the scripts are packed below
});
await fs.copyFile(path.join(root, "web/home.html"), path.join(out, "index.html"));
for (const page of ["viewer.html", "privacy.html"]) await fs.copyFile(path.join(root, "web", page), path.join(out, page));
await build({
  entryPoints: ["viewer", "home"].map((name) => path.join(root, `web/${name}.js`)),
  outdir: path.join(out, "static"),
  splitting: true, chunkNames: "[name]-[hash]", bundle: true, minify: true, format: "esm", target: "es2022", legalComments: "inline", logLevel: "warning",
  plugins: [{
    name: "three",
    setup: (b) => b.onResolve({ filter: /^\/vendor\/three\// }, (a) => ({
      path: path.join(root, "node_modules/three", a.path.slice("/vendor/three/".length)), sideEffects: false,
    })),
  }],
});
await fs.writeFile(path.join(out, "_headers"), `/*
  Content-Security-Policy: default-src 'self'; connect-src 'self' wss: ws:; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
`);
console.log("Built relay/public");
