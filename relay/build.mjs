// Builds public/ from web/: copies the pages, and packs the viewer with the parts of
// three.js it uses into one small file.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const out = path.join(here, "public");

await fs.rm(out, { recursive: true, force: true });
await fs.mkdir(out, { recursive: true });
await fs.cp(path.join(root, "web"), path.join(out, "static"), {
  recursive: true,
  filter: (src) => !/(\.html|\.test\.js|\/viewer\.js|\/ink[^/]*\.js)$/.test(src),
});
await fs.copyFile(path.join(root, "web/lobby.html"), path.join(out, "index.html"));
for (const page of ["viewer.html", "privacy.html"]) await fs.copyFile(path.join(root, "web", page), path.join(out, page));
await build({
  entryPoints: [path.join(root, "web/viewer.js")],
  outfile: path.join(out, "static/viewer.js"),
  bundle: true, minify: true, format: "esm", target: "es2022", legalComments: "inline", logLevel: "warning",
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
