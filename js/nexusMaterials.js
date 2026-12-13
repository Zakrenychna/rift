import { THREE } from "./models.js";

function canvasTexture(w, h, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d"));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// A repeatable stamped panel. Paint the bevels and fasteners once and let
// mipmapping handle details on the long, grazing views down the practice lanes.
function panelMap() {
  return canvasTexture(512, 512, (ctx) => {
    const block = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    };
    block(0, 0, 512, 512, "#202a33");
    block(2, 2, 508, 508, "#8797a6");
    block(4, 4, 506, 506, "#596976");
    block(7, 7, 498, 498, "#404b55");
    block(9, 9, 494, 494, "#586772");
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.translate(256, 256);
      ctx.rotate(i * Math.PI / 2);
      ctx.translate(-256, -256);
      ctx.beginPath();
      ctx.moveTo(8, 8);
      ctx.lineTo(84, 8);
      ctx.lineTo(8, 84);
      ctx.fillStyle = "#313f4d";
      ctx.fill();
      block(21, 21, 11, 11, "#192533");
      block(23, 23, 8, 8, "#647580");
      block(23, 26, 8, 2, "#242d36");
      block(195, 10, 122, 12, "#36424b");
      block(208, 15, 96, 3, "#72808a");
      for (let j = 0; j < 9; j++)
        block(110 + j * 7, 19, 3, 8, "#8193a0");
      ctx.restore();
    }
    // Subtle brushed grain with a fixed seed, independent of gameplay RNG.
    const layer = ctx.getImageData(0, 0, 512, 512);
    let seed = 8901;
    for (let i = 0; i < layer.data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const v = (seed >>> 28) - 8;
      for (let k = 0; k < 3; k++) layer.data[i + k] += v;
    }
    ctx.putImageData(layer, 0, 0);
  });
}

export function nexusMaterials() {
  const texture = panelMap();
  const materials = new Map();
  const panel = (color, x = 1, z = 1) => {
    const key = color + "/" + x + "/" + z;
    if (materials.has(key)) return materials.get(key);
    const map = texture.clone();
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(x, z);
    const material = new THREE.MeshStandardMaterial({
      map,
      color,
      roughness: 0.43,
      metalness: 0.28,
    });
    materials.set(key, material);
    return material;
  };
  const glow = canvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "#fff");
    g.addColorStop(0.2, "rgba(255,255,255,.52)");
    g.addColorStop(0.5, "rgba(255,255,255,.16)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  const wash = (color, opacity = 0.5) => {
    const key = color + "/" + opacity;
    if (!materials.has(key))
      materials.set(key, new THREE.MeshBasicMaterial({
        map: glow,
        color,
        toneMapped: false,
        depthWrite: false,
        transparent: true,
        blending: color === "#000000" ? THREE.NormalBlending : THREE.AdditiveBlending,
        opacity,
      }));
    return materials.get(key);
  };
  const stencil = (label, color, directional = false) => {
    const key = label + color + directional;
    if (materials.has(key)) return materials.get(key);
    const map = canvasTexture(1024, 256, (ctx) => {
      ctx.fillStyle = color;
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      ctx.font = "900 172px Arial, sans-serif";
      ctx.fillText(label, directional ? 425 : 512, 138, directional ? 790 : 974);
      if (directional) {
        for (const x of [845, 932]) {
          ctx.beginPath();
          ctx.moveTo(x, 50);
          ctx.lineTo(x + 45, 50);
          ctx.lineTo(x + 93, 128);
          ctx.lineTo(x + 45, 206);
          ctx.lineTo(x, 206);
          ctx.lineTo(x + 48, 128);
          ctx.fill();
        }
      }
    });
    const material = new THREE.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    materials.set(key, material);
    return material;
  };
  return { panel, wash, stencil };
}
