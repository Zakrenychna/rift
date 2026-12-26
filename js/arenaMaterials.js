import { THREE } from "./models.js";
import { CENTER_X, sequence } from "./arenaMaps.js";

export function texture(width, height, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d"));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}

// Overlay tileable, seeded noise at several physical scales, from weather
// stains down to aggregate. A small wrapped border hides the filtering seam.
function grain(c, rng, strength) {
  const { width: w, height: h } = c.canvas;
  const layer = document.createElement("canvas");
  c.save();
  c.globalCompositeOperation = "overlay";
  for (const step of [8, 24, 72, 200]) {
    layer.width = layer.height = step + 2;
    const ctx = layer.getContext("2d");
    const noise = ctx.createImageData(step + 2, step + 2);
    const data = Uint8Array.from({ length: step * step }, () => 255 * rng());
    for (let y = 0; y < step + 2; y++)
      for (let x = 0; x < step + 2; x++) {
        const i = (y * (step + 2) + x) * 4;
        noise.data[i] = noise.data[i + 1] = noise.data[i + 2] = data[(y % step) * step + (x % step)];
        noise.data[i + 3] = 255;
      }
    ctx.putImageData(noise, 0, 0);
    c.globalAlpha = strength;
    c.drawImage(layer, 1, 1, step, step, 0, 0, w, h);
  }
  c.restore();
  const pixels = c.getImageData(0, 0, w, h);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const v = (rng() - 0.5) * strength * 290;
    for (let j = i; j < i + 3; j++) pixels.data[j] += v;
  }
  c.putImageData(pixels, 0, 0);
}

function rect(c, color, x, y, w, h) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}

function streaks(c, rng, amount) {
  for (let i = 0; i < amount; i++) {
    const x = rng() * c.canvas.width,
      y = rng() * c.canvas.height;
    const length = 5 + rng() ** 3 * 120;
    const grad = c.createLinearGradient(0, y, 0, y + length);
    grad.addColorStop(0, i % 4 ? "#3125174a" : "#bd723651");
    grad.addColorStop(1, "#45322600");
    rect(c, grad, x, y, 0.5 + rng() ** 4 * 7, length);
  }
}

function weatheredMasonry(c, rng, count) {
  for (let i = 0; i < count; i++) {
    const x = 21 + rng() * 470,
      y = 20 + rng() * 216;
    const r = 2 + rng() ** 3 * 12;
    const dust = c.createRadialGradient(x, y, 1, x, y, 2.3 * r);
    dust.addColorStop(0, "#372d2457");
    dust.addColorStop(1, "#392c2000");
    rect(c, dust, x - 3 * r, y - 3 * r, 6 * r, 6 * r);
    for (let j = 0; j < 32; j++) {
      const a = rng() * Math.PI * 2,
        d = rng() * r;
      const u = x + Math.cos(a) * d,
        v = y + Math.sin(a) * d;
      const size = 1 + (r - d) * 0.46;
      rect(c, "#fff3d950", u, v + 1.2, size, size);
      rect(c, "#2c26225a", u, v, size, size);
    }
    if (r < 6) continue;
    for (let j = 0; j < 3; j++) {
      let u = x,
        v = y;
      const a = j * 2.1 + rng();
      c.beginPath();
      c.moveTo(u, v);
      for (let k = 0; k < 9; k++) {
        u += Math.cos(a) * r * 0.34 + (rng() - 0.5) * 7;
        v += Math.sin(a) * r * 0.34 + (rng() - 0.5) * 7;
        c.lineTo(u, v);
      }
      c.strokeStyle = "#2b242065";
      c.lineWidth = 1.2;
      c.stroke();
    }
  }
}

function groundMap(style, hard, metal) {
  const rng = sequence(83);
  return texture(1024, 1024, (c) => {
    rect(c, style.deck, 0, 0, 1024, 1024);
    if (metal) {
      for (let x = 0; x < 1024; x += 256)
        for (let y = 0; y < 1024; y += 256) {
          rect(c, "#15191c", x, y, 256, 256);
          rect(c, style.deck, x + 1, y + 1, 254, 254);
          rect(c, "#ffffff42", x + 2, y + 2, 252, 1.6);
          rect(c, "#ffffff24", x + 2, y + 2, 1, 252);
          rect(c, "rgba(0,0,0," + rng() * 0.12 + ")", x, y, 256, 256);
          for (const u of [10, 246])
            for (const v of [10, 246]) {
              rect(c, "#1e2629", x + u - 2, y + v - 2, 4, 4);
              rect(c, "#898d87", x + u - 1, y + v - 1, 2, 2);
            }
        }
      for (const x of [485, 518]) {
        rect(c, "#25272a", x, 0, 21, 1024);
        for (let i = 0; i < 1024; i += 8) rect(c, "#787872", x + 1, i, 19, 3);
      }
    }
    if (hard) {
      // Patched asphalt, expansion cracks and worn paint.
      for (let i = 0; i < 12; i++) {
        let x = rng() * 1024,
          y = rng() * 1024;
        c.beginPath();
        c.moveTo(x, y);
        for (let n = 0; n < 26; n++) {
          x += (rng() - 0.5) * 16;
          y += rng() * 7;
          c.lineTo(x, y);
        }
        c.strokeStyle = "#16161585";
        c.lineWidth = rng() * 1.6 + 0.4;
        c.stroke();
      }
    }
    // Parallel tire impressions in dirt, snow and loading yards.
    for (let track = 0; track < 4; track++) {
      c.save();
      c.translate(rng() * 1024, rng() * 1024);
      c.rotate((rng() - 0.5) * 2);
      for (let n = -50; n < 50; n++) {
        c.globalAlpha = (hard ? 0.19 : 0.28) * (1 - Math.abs(n) / 50) * rng();
        for (const x of [-58, 58]) {
          rect(c, "#24221b", x, n * 8, 17, 5);
          rect(c, "#131514", x + 3, n * 8, 2, 8);
          rect(c, "#131514", x + 11, n * 8, 2, 8);
        }
      }
      c.restore();
    }
    for (let i = 0; i < (hard ? 3000 : 12000); i++) {
      const x = rng() * 1024,
        y = rng() * 1024,
        s = 0.4 + rng() ** 6 * (hard ? 2 : 5);
      rect(c, "#100e0d60", x, y, s * 1.4, s);
      rect(c, "#eadbc752", x + 0.1, y + s * 0.62, s * 1.35, s * 0.62);
    }
    grain(c, rng, hard ? 0.14 : 0.23);
  });
}

export function arenaGround(layout) {
  const { half, style, blocks, walls, name } = layout;
  const metal = ["nexus", "relay", "foundry"].includes(name);
  const hard = metal || name === "crossfire";
  const size = half * 2 + 6;
  const map = groundMap(style, hard, metal);
  map.repeat.setScalar(size / 16);
  // A second, world-sized UV set preserves contact shadows independently
  // of the repeating high-frequency ground material, even on Low graphics.
  const aoMap = texture(1536, 1536, (c) => {
    c.translate(768, 768);
    c.scale(1536 / size, 1536 / size);
    rect(c, "#fafafa", -size / 2, -size / 2, size, size);
    for (const [x, z, w, d] of [...blocks, ...walls]) {
      for (let i = 1; i <= 12; i++) {
        const r = i * i * 0.021;
        rect(c, "#100e0b28", x - CENTER_X - w / 2 - r, z - d / 2 - r, w + 2 * r, d + 2 * r);
      }
    }
  });
  aoMap.colorSpace = THREE.NoColorSpace;
  aoMap.channel = 1;
  const geometry = new THREE.PlaneGeometry(size, size);
  geometry.setAttribute("uv1", geometry.attributes.uv);
  const floor = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      map,
      aoMap,
      roughness: metal ? 0.72 : 0.95,
      metalness: metal ? 0.22 : 0,
      bumpMap: map,
      bumpScale: hard ? 0.016 : 0.028,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.x = CENTER_X;
  floor.receiveShadow = true;
  return floor;
}

// Use the instance dimensions to repeat the facade at roughly one floor
// per 3.2 m. This also keeps fasteners and masonry human-sized on long walls.
function tiled(map, width, height, metalness = 0, bumpScale = 0.015) {
  const material = new THREE.MeshStandardMaterial({
    map,
    bumpMap: map,
    bumpScale,
    metalness,
    roughness: 0.91 - metalness * 0.66,
  });
  material.customProgramCacheKey = () => "facade-" + width + "-" + height;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <uv_vertex>",
      `
      #include <uv_vertex>
      vec3 side = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      vec2 span = vec2(mix(side.x,side.z,abs(normal.x)),mix(side.y,side.z,abs(normal.y)));
      vMapUv = uv * max(vec2(1.),floor(span / vec2(${width},${height}) + 0.5));
      vBumpMapUv = vMapUv;
    `,
    );
  };
  return material;
}

export function arenaMaterials(name) {
  const stone = name === "dunes",
    burnt = name === "ruins";
  const rng = sequence(756371);
  const concrete = texture(512, 256, (c) => {
    rect(c, "#dedcd6", 0, 0, 512, 256);
    const rows = stone ? 5 : burnt ? 10 : 2;
    for (let i = 0; i < rows; i++) {
      const y = (i * 256) / rows,
        width = stone ? 118 : burnt ? 56 : 256;
      for (let x = i % 2 ? -width / 2 : 0; x < 512; x += width) {
        rect(c, "rgba(30,20,10," + rng() * (stone || burnt ? 0.25 : 0.09) + ")", x, y, width, 256 / rows);
        rect(c, "#312d2866", x, y, width, 1.8);
        rect(c, "#231f1966", x, y, 1.8, 256 / rows);
        rect(c, "#ffffff75", x, y + 2, width, 1);
        if (rows === 2)
          for (const dx of [23, 228])
            for (const dy of [22, 106]) {
              rect(c, "#f9f7ee", x + dx, y + dy, 5, 6);
              rect(c, "#4b4944", x + dx, y + dy, 5, 4);
            }
      }
    }
    if (stone || burnt || name === "frontline") weatheredMasonry(c, sequence(9761), burnt ? 21 : stone ? 7 : 12);
    streaks(c, rng, 160);
    grain(c, rng, 0.19);
  });
  const windows = texture(512, 256, (c) => {
    rect(c, "#bdbab1", 0, 0, 512, 256);
    rect(c, "#474541", 0, 0, 512, 13);
    rect(c, "#e2e0dc", 0, 13, 512, 9);
    for (let x = 0; x < 512; x += 128) {
      rect(c, "#5a5959", x, 0, 2, 256);
      rect(c, "#23252a", x + 14, 54, 100, 135);
      const g = c.createLinearGradient(0, 60, 0, 180);
      g.addColorStop(0, burnt ? "#1e1d1d" : "#1d2933");
      g.addColorStop(1, burnt ? "#443c37" : "#718796");
      for (const dx of [21, 67]) {
        rect(c, g, x + dx, 62, 40, 119);
        if (rng() < 0.5) rect(c, "#11141977", x + dx, 62, 40, 119);
        if (!burnt && rng() > 0.65) for (let i = 0; i < 11; i++) rect(c, "#e7e4d897", x + dx, 64 + i * 5, 40, 3);
      }
      rect(c, "#181c21", x + 17, 104, 93, 6);
      rect(c, "#e1ded9", x + 10, 189, 108, 5);
      rect(c, "#6e655d", x + 10, 194, 108, 4);
      if (burnt) {
        const soot = c.createRadialGradient(x + 63, 61, 12, x + 63, 61, 96);
        soot.addColorStop(0, "#211d1ae3");
        soot.addColorStop(1, "#322b2300");
        rect(c, soot, x - 24, 0, 176, 160);
        for (let i = 0; i < 8; i++) {
          const depth = 6 + ((i * 17 + x) % 25);
          rect(c, "#322c2760", x + 20 + i * 11, 57 - depth, 7, depth);
        }
      }
    }
    streaks(c, rng, burnt ? 430 : 120);
    grain(c, rng, burnt ? 0.19 : 0.09);
  });
  const steel = texture(512, 256, (c) => {
    rect(c, "#cfceca", 0, 0, 512, 256);
    for (let x = 0; x < 512; x += 32) {
      rect(c, "#575957", x, 0, 12, 256);
      rect(c, "#9a9c99", x + 1, 0, 10, 256);
      rect(c, "#eeece5", x + 12, 0, 3, 256);
    }
    for (const y of [0, 238]) {
      rect(c, "#474d4f", 0, y, 512, 18);
      rect(c, "#dcdbd5", 0, y + 1, 512, 13);
      for (let i = 6; i < 512; i += 32) rect(c, "#515354", i, y + 6, 4, 4);
    }
    streaks(c, rng, 250);
    grain(c, rng, 0.11);
  });
  const hatch = texture(512, 512, (c) => {
    rect(c, "#383f41", 0, 0, 512, 512);
    rect(c, "#707575", 8, 8, 496, 496);
    for (let i = 0; i < 2; i++) {
      const x = i * 244 + 14;
      rect(c, "#25282b", x, 16, 239, 484);
      rect(c, "#a2a29d", x + 4, 20, 231, 475);
      for (let j = 0; j < 4; j++) {
        rect(c, "#535757", x + 12, 30 + j * 114, 214, 105);
        rect(c, "#838686", x + 16, 34 + j * 114, 206, 100);
      }
      for (const u of [42, 187]) {
        rect(c, "#21282a", x + u, 8, 16, 496);
        rect(c, "#c4c4bb", x + u + 2, 10, 9, 492);
        for (let j = 0; j < 4; j++) rect(c, "#474a47", x + u - 6, 25 + j * 146, 26, 19);
        rect(c, "#424546", x + u, 338, 37, 12);
      }
      rect(c, "#e9dec6", x + 71, 269, 94, 34);
      rect(c, "#b97e30", x + 71, 309, 94, 12);
      c.font = "bold 21px monospace";
      c.fillStyle = "#202626";
      c.fillText(i ? "LOCK 02" : "SEC 04", x + 79, 294);
    }
    streaks(c, rng, 220);
    grain(c, rng, 0.11);
  });
  const sign = texture(512, 192, (c) => {
    rect(c, "#313637", 0, 0, 512, 192);
    rect(c, "#c58435", 7, 8, 9, 176);
    c.fillStyle = "#ded9c5";
    c.font = "bold 133px Arial";
    c.fillText(name.slice(0, 2).toUpperCase() + " 07", 36, 128, 435);
    c.font = "bold 22px monospace";
    c.fillText("RESTRICTED   /   AUTHORIZED ONLY", 42, 168);
    grain(c, rng, 0.15);
  });
  return {
    concrete: tiled(concrete, 5.6, 2.8),
    windows: tiled(windows, 6.4, 3.2, 0.13, 0.012),
    steel: tiled(steel, 5.8, 2.8, 0.32, 0.028),
    hatch: new THREE.MeshStandardMaterial({
      map: hatch,
      roughness: 0.68,
      metalness: 0.28,
      bumpMap: hatch,
      bumpScale: 0.022,
    }),
    sign: new THREE.MeshStandardMaterial({ map: sign, roughness: 0.8 }),
    detail: new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.2 }),
    light: new THREE.MeshBasicMaterial({ toneMapped: false }),
  };
}
