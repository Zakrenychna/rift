import sharp from "sharp";
import { mkdir, stat, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const directory = new URL("../assets/sprites/", import.meta.url);
const source = new URL("source/rift-fx-additive-v1.png", directory);
const grid = 4;
await mkdir(directory, { recursive: true });
const metadata = await sharp(fileURLToPath(source)).metadata();
if (metadata.width !== metadata.height)
  throw Error("The VFX source atlas must be square.");
const variants = {};
for (const size of [512, 1024]) {
  const name = `rift-fx-${size}-v1.webp`,
    path = new URL(name, directory);
  await sharp(fileURLToPath(source))
    .removeAlpha()
    .resize(size, size, { kernel: "lanczos3" })
    .webp({ quality: 88, effort: 6, smartSubsample: true })
    .toFile(fileURLToPath(path));
  variants[size] = {
    file: name,
    width: size,
    height: size,
    bytes: (await stat(path)).size,
    tileSize: size / grid,
  };
}
const manifest = {
  version: 1,
  grid: { columns: grid, rows: grid },
  blend: "additive",
  background: "black; invisible with additive blending",
  variants,
  sequences: {
    muzzle: { start: 0, count: 4 },
    impact: { start: 4, count: 4 },
    voidBurst: { start: 8, count: 4 },
    shard: { start: 12, count: 1 },
    spark: { start: 13, count: 1 },
    halo: { start: 14, count: 1 },
    wisp: { start: 15, count: 1 },
  },
};
await writeFile(
  new URL("rift-fx-v1.json", directory),
  JSON.stringify(manifest, null, 2) + "\n",
);
console.log(JSON.stringify(variants, null, 2));
