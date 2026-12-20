import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { arenaMaps } from "../js/arenaMaps.js";

const dataUrl = async (file, mime) =>
  `data:${mime};base64,${(await readFile(file)).toString("base64")}`;
const images = {};
for (const map of Object.keys(arenaMaps)) {
  const svg = ["ruins", "relay", "frontline", "canopy"].includes(map);
  const name = `maps/${map}.${svg ? "svg" : "webp"}`;
  images[name] = await dataUrl("assets/" + name, svg ? "image/svg+xml" : "image/webp");
}
for (const name of ["sprites/rift-fx-512-v1.webp", "sprites/rift-fx-1024-v1.webp"])
  images[name] = await dataUrl("assets/" + name, "image/webp");

let html = await readFile("index.html", "utf8");
const styles = [];
html = html.replace(/<link rel="stylesheet" href="([^"]+)" \/>/g, (_, path) => {
  styles.push(`@import "${path}";`);
  return "";
});
const shared = { write: false, bundle: true, minify: true, target: "es2022" };
const [js, css] = await Promise.all([
  build({
    ...shared,
    entryPoints: ["js/main.js"],
    format: "esm",
    define: { RIFT_BUNDLE: JSON.stringify(images) },
  }),
  build({
    ...shared,
    stdin: { contents: styles.join("\n"), loader: "css", resolveDir: process.cwd() },
    loader: { ".webp": "dataurl", ".woff2": "dataurl", ".woff": "dataurl" },
  }),
]);

// Inline the two local marks and keep the licenses with the distributed file.
for (const name of ["mark", "rift"]) {
  const path = "./assets/menu/" + name + ".svg";
  html = html.replaceAll(path, await dataUrl(path, "image/svg+xml"));
}
const notices = await Promise.all(["three", "@fontsource/barlow-condensed", "@fontsource/space-mono"]
  .map((pkg) => readFile("node_modules/" + pkg + "/LICENSE", "utf8")));
html = html
  .replace(/<link rel="preload"[^>]+>/, "")
  .replace("</head>", () => `<style>${css.outputFiles[0].text}</style>\n</head>`)
  .replace('<script type="module" src="./js/main.js"></script>', () =>
    `<script type="module">${js.outputFiles[0].text}</script>\n<!--\n${notices.join("\n")}\n-->`);
await mkdir("dist", {recursive: true});
await writeFile("dist/RIFT.html", html);
console.log("dist/RIFT.html · " + (Buffer.byteLength(html)/1048576).toFixed(2) + " MiB");
