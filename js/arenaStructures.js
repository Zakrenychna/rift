import { THREE } from "./models.js";
import { CENTER_X, houseRamp, sequence } from "./arenaMaps.js";
import { arenaMaterials } from "./arenaMaterials.js";

const PI = Math.PI;
const dark = "#292e30",
  steel = "#515657",
  zinc = "#989990",
  light = "#dfd6c3";

// Main silhouettes are always present. Batch small hardware by neighborhood
// so distant windows, bolts and vents don't occupy the shadow or color pass.
class Batches {
  constructor(materials, pitch) {
    this.materials = materials;
    this.pitch = pitch;
    this.batches = new Map();
    this.transform = new THREE.Object3D();
    this.geometries = {
      box: new THREE.BoxGeometry(),
      pipe: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
      trunk: new THREE.CylinderGeometry(0.43, 0.55, 1, 10),
      rubble: new THREE.DodecahedronGeometry(0.5, 0),
    };
  }
  add(kind, x, y, z, w, h, d, color, yaw = 0, roll = 0, shape = "box", pitch = 0) {
    const small =
      kind === "leaves" ||
      shape === "trunk" ||
      kind === "detail" ||
      kind === "hatch" ||
      kind === "sign" ||
      kind === "light" ||
      shape === "rubble";
    const dx = Math.round((x - CENTER_X) / this.pitch),
      dz = Math.round(z / this.pitch);
    const key = kind + shape + (small ? dx + "/" + dz : "");
    if (!this.batches.has(key))
      this.batches.set(key, {
        geometry: this.geometries[shape],
        material: this.materials[kind],
        parts: [],
        local: small && {
          x: CENTER_X + dx * this.pitch,
          z: dz * this.pitch,
          radius: shape === "trunk" || shape === "crown" ? 160 : 102,
        },
        shadow: !["light", "sign"].includes(kind),
      });
    const t = this.transform;
    t.position.set(x, y, z);
    t.scale.set(w, h, d);
    t.rotation.set(pitch, yaw, roll, "YXZ");
    t.updateMatrix();
    this.batches.get(key).parts.push([t.matrix.clone(), new THREE.Color(color)]);
  }
  draw(group) {
    const nearby = [];
    for (const { geometry, material, parts, shadow, local } of this.batches.values()) {
      const mesh = new THREE.InstancedMesh(geometry, material, parts.length);
      parts.forEach(([matrix, color], i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color);
      });
      mesh.receiveShadow = mesh.castShadow = shadow;
      mesh.computeBoundingSphere();
      group.add(mesh);
      if (local) nearby.push({ ...local, mesh });
    }
    return nearby;
  }
}

// Each side uses a local horizontal axis and an outward normal.
function face(batch, x, z, yaw) {
  const dx = Math.cos(yaw),
    dz = Math.sin(yaw);
  return (kind, a, y, out, w, h, d, color, roll, shape) =>
    batch.add(kind, x + dx * a + dz * out, y, z - dz * a + dx * out, w, h, d, color, yaw, roll, shape);
}

function buildings(batch, { blocks, name, style }, rng) {
  const arid = name === "dunes",
    war = ["frontline", "ruins"].includes(name);
  const cargo = ["#a4573d", "#7c8885", "#576666", "#a28d64", "#515f66", style.hull];
  const orbital = ["nexus", "relay"].includes(name);
  const add = batch.add.bind(batch);
  for (const [index, [x, z, w, d, h]] of blocks.entries()) {
    const tower = (name === "crossfire" && h >= 4) || (name === "ruins" && h > 5);
    const container = !arid && !war && !tower && h >= 2.35 && h <= 3.1;
    const shed = !tower && !arid && !war && h > 3.1;
    const bunker = !tower && !container && !shed;
    const skin = tower ? "windows" : bunker ? "concrete" : "steel";
    const paint = new THREE.Color(container ? cargo[Math.floor(rng() * cargo.length)] : style.hull);
    paint.multiplyScalar(0.8 + rng() * 0.55);
    if (tower) paint.lerp(new THREE.Color("#c4beb4"), 0.54);
    add(skin, x, h * 0.5, z, w, h, d, paint);
    add("detail", x, 0.15, z, w + 0.14, 0.3, d + 0.14, arid ? "#87725a" : steel);
    add(
      "detail",
      x,
      h - 0.11,
      z,
      w + 0.16,
      0.16,
      d + 0.16,
      name === "pillars" ? "#d4d8d6" : arid ? "#c6ac8a" : dark,
    );
    if (tower || name === "pillars")
      add("concrete", x, h + 0.015, z, w + 0.12, 0.06, d + 0.12, name === "pillars" ? "#e8e9e6" : zinc);
    if (tower || shed) {
      // Roofline, utility rooms, exhausts and service rails.
      const rw = Math.min(w * 0.45, 3.2),
        rd = Math.min(d * 0.52, 3);
      add("steel", x, h + 0.57, z, rw, 1.15, rd, steel);
      add("detail", x, h + 1.18, z, rw + 0.16, 0.12, rd + 0.16, dark);
      if (rng() > 0.4 || index < 5) {
        const tx = x + w * 0.28;
        add("detail", tx, h + 1.65, z, 0.1, 3.3, 0.1, zinc);
        for (let i = 0; i < 3; i++) add("detail", tx, h + 2.45 + i * 0.32, z, 1.25 - i * 0.25, 0.045, 0.055, dark);
        add("light", tx, h + 3.32, z, 0.13, 0.12, 0.13, "#e27955");
      }
      if (name === "foundry" || (orbital && h >= 7)) {
        const height = 6 + rng() * 12,
          diameter = Math.min(w, d) * 0.37;
        add("frame", x, h + height / 2, z, diameter, height, diameter, steel, 0, 0, "pipe");
        for (let i = 0; i < 3; i++)
          add(
            "detail",
            x,
            h + height - 0.35 - i * 0.78,
            z,
            diameter + 0.09,
            0.33,
            diameter + 0.09,
            i === 0 ? dark : style.paint,
            0,
            0,
            "pipe",
          );
      }
    }
    for (let i = 0; i < 4; i++) {
      const yaw = (i * PI) / 2,
        len = i % 2 ? d : w;
      const put = face(batch, x + (Math.sin(yaw) * w) / 2, z + (Math.cos(yaw) * d) / 2, yaw);
      if (bunker) {
        if (name === "frontline") {
          // Staggered sandbag courses and an armored firing slit.
          const count = Math.max(1, Math.floor(len / 0.92));
          for (let row = 0; row < 2; row++)
            for (let j = 0; j < count - row; j++) {
              const a = ((j - (count - row - 1) / 2) * len) / count;
              put(
                "detail",
                a,
                h - 0.38 + row * 0.27,
                0.025,
                len / count,
                0.32,
                0.48,
                (j + row) % 3 ? "#958668" : "#766e56",
                Math.sin(a) * 0.03,
                "bag",
              );
            }
          if (h >= 1.9 && len >= 4) {
            put("detail", 0, 1.18, 0.038, len * 0.62, 0.29, 0.12, dark);
            put("detail", 0, 1.37, 0.12, len * 0.7, 0.12, 0.34, steel);
            for (const side of [-1, 1]) {
              put("detail", side * len * 0.19, 1.18, 0.11, 0.14, 0.32, 0.17, steel);
              put("detail", side * (len / 2 - 0.38), 0.67, 0.059, 0.28, 1.31, 0.16, "#716e60");
            }
          }
        } else if (war || arid) {
          // Broken coping and small scree piles within the collision margin.
          for (let j = 0; j < Math.floor(len * 0.85); j++) {
            const a = (rng() - 0.5) * (len - 0.8),
              size = 0.14 + rng() * 0.35;
            put("detail", a, 0.08, 0.07, size * 1.5, size * 0.72, size, paint, rng() * 0.6, "rubble");
            if (j % 2)
              put("detail", a, h + 0.02, -0.24, size * 1.8, size * 0.7, size, paint, rng() * 0.3, "rubble");
          }
        } else if (len >= 4) {
          put("detail", 0, h - 0.34, 0.025, len - 0.18, 0.23, 0.06, style.paint);
          for (const s of [-1, 1]) {
            put("detail", s * (len / 2 - 0.32), h / 2, 0.055, 0.32, h, 0.11, steel);
            put("detail", s * (len / 2 - 0.32), h - 0.34, 0.13, 0.24, 0.18, 0.04, light);
          }
        }
        continue;
      }
      if (tower) {
        // Drip edges, drain pipes, fan housings and recessed service doors.
        for (let y = 3.2; y < h - 0.4; y += 3.2) put("detail", 0, y, 0.04, len + 0.12, 0.11, 0.22, zinc);
        put("detail", len / 2 - 0.26, h * 0.5, 0.12, 0.12, h, 0.12, steel, 0, "pipe");
        if (len > 4) {
          put("hatch", -len * 0.16, 1.26, 0.08, 2.15, 2.52, 0.17, "#958f83");
          put("detail", -len * 0.16, 2.63, 0.25, 2.45, 0.12, 0.7, dark);
          put("detail", len * 0.26, 3.45, 0.14, 1.1, 0.67, 0.4, zinc);
          put("detail", len * 0.26, 3.44, 0.35, 0.88, 0.47, 0.05, steel);
          for (let k = 0; k < 5; k++) put("detail", len * 0.26, 3.26 + k * 0.09, 0.39, 0.85, 0.025, 0.04, dark);
        }
        continue;
      }
      if (container && len <= Math.min(w, d)) {
        put("hatch", 0, h * 0.5, 0.025, len - 0.24, h - 0.22, 0.08, light);
      } else if (len > 3.6) {
        if (shed) {
          const y = Math.min(3.1, h - 0.82);
          put("detail", 0, y, 0.04, len - 0.42, 0.87, 0.14, dark);
          for (let j = 0; j < Math.floor(len); j++)
            put(
              "detail",
              j - (Math.floor(len) - 1) * 0.5,
              y,
              0.128,
              0.89,
              0.66,
              0.04,
              rng() > 0.85 ? "#b4ab8d" : "#52636b",
            );
          put("hatch", -len * 0.19, 1.16, 0.09, 2.05, 2.32, 0.19, "#b8bbb7");
        }
        if (index % 3 !== 0) put("sign", len * 0.19, Math.min(h * 0.61, 1.56), 0.07, 1.85, 0.72, 0.056, "#ffffff");
        if (orbital || name === "foundry") {
          put("detail", 0, h - 0.19, 0.1, len * 0.7, 0.23, 0.22, dark);
          put("light", 0, h - 0.2, 0.22, len * 0.41, 0.048, 0.028, style.trim);
        }
      }
      for (const s of [-1, 1]) {
        const a = s * (len / 2 - 0.09);
        put("detail", a, h / 2, 0.036, 0.19, h + 0.015, 0.13, steel);
        put("detail", a, 0.34, 0.11, 0.19, 0.41, 0.055, style.paint);
      }
    }
  }
}

function ruinedVillage(batch, layout, rng) {
  const { style, walls } = layout;
  const add = batch.add.bind(batch);
  for (const [x, z, w, d, h] of walls) {
    add("concrete", x, h / 2, z, w, h, d, style.hull);
    const along = Math.max(w, d);
    for (let i = 0; i < along; i++) {
      const a = i - (along - 1) / 2;
      const y = h + 0.2 * Math.sin(i * 1.3);
      add(
        "detail",
        x + (w > d ? a : 0),
        y,
        z + (d > w ? a : 0),
        0.98,
        0.32 + rng() * 0.67,
        0.92,
        i % 2 ? steel : style.hull,
        0,
        rng() * 0.23,
      );
      if (rng() > 0.48)
        add(
          "detail",
          x + (w > d ? a : 0),
          y + 0.4,
          z + (d > w ? a : 0),
          0.05,
          1.6,
          0.05,
          "#563e2c",
          0,
          rng() * 0.5 - 0.25,
        );
    }
    // The bays are on the wall surface, outside the room and door opening.
    if (along > 3)
      for (const sign of [-1, 1]) {
        const side = face(
          batch,
          x + (w < d ? (sign * w) / 2 : 0),
          z + (w > d ? (sign * d) / 2 : 0),
          (w > d ? 0 : PI / 2) + (sign < 0 ? PI : 0),
        );
        side("windows", 0, 5.89, 0.03, along - 0.3, 5.75, 0.09, "#a49b8d");
        side("detail", 0, 3.08, 0.12, along, 0.19, 0.36, "#5f5446");
        side("detail", 0, 6.03, 0.12, along, 0.17, 0.36, "#50473f");
      }
  }
  for (const house of style.houses) {
    const { w, d, z } = house,
      cx = CENTER_X + house.x;
    const { x, width, height, start, end, dir } = houseRamp(house);
    const run = Math.abs(end - start),
      len = Math.hypot(run, height);
    const a = -dir * Math.atan2(height, run);
    add("detail", x, height / 2 - 0.12, (start + end) / 2, width, 0.21, len, "#68533f", 0, 0, "box", a);
    for (let j = 0; j < 24; j++) {
      const t = (j + 0.5) / 24;
      add("detail", x, t * height - 0.02, start + (end - start) * t, width, 0.065, 0.16, "#8a7764", 0, 0, "box", a);
    }
    add("concrete", cx, height - 0.15, z + dir * d * 0.325, w - 0.8, 0.3, d * 0.35, style.hull);
    add("windows", cx, 6.2, z - dir * d * 0.5, 3.6, 5.75, 0.9, "#746e66");
    for (const side of [-1, 1]) {
      add("detail", cx + side * 1.72, 6.14, z - dir * d * 0.5, 0.21, 5.92, 1.08, "#534c42");
      add("detail", cx, 6.19, z - dir * d * 0.5 + side * 0.48, 3.84, 0.22, 0.32, steel);
    }
    add("detail", cx, 3.24, z - dir * d * 0.5, 4.3, 0.35, 1.15, steel);
    for (const sign of [-1, 1]) {
      add("detail", cx + sign * 1.92, 1.58, z - dir * d * 0.5, 0.3, 3.1, 1.02, dark);
      add("detail", cx + sign * w * 0.36, 8.62, z, w * 0.22, 0.26, d - 0.65, dark, 0, sign * 0.12);
    }
  }
  for (const { x, z, length, width, angle } of style.trenches) {
    const put = face(batch, CENTER_X + x, z, angle);
    put("concrete", 0, 0.014, 0, length, 0.02, width, "#625646");
    for (const side of [-1, 1])
      for (let i = 0; i < length; i++) {
        const offset = i - length / 2;
        put(
          "detail",
          offset,
          0.08,
          side * width * 0.57,
          1.65,
          0.25 + rng() * 0.42,
          0.93,
          style.hull,
          rng() * 0.2,
          "rubble",
        );
        if (!(i % 3)) put("detail", offset, 0.12, side * width * 0.45, 0.12, 0.47, 0.15, "#54422f", 0.1);
      }
  }
}

// A crown made of curved, split fronds. Share it between all palms.
function palmCrown(rng) {
  const positions = [],
    colors = [];
  function triangle(a, b, c, v) {
    positions.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) colors.push(v * 0.65, v, v * 0.56);
  }
  for (let i = 0; i < 16; i++) {
    const yaw = i * 2.4,
      dx = Math.cos(yaw),
      dz = Math.sin(yaw);
    const rise = (i / 16) * 3.4,
      reach = 3 + rng() * 1.8 - rise * 0.39;
    const p = (t, width = 0) => [
      t * reach * dx + dz * width,
      t * rise + Math.sin(t * PI) * 1.05 - t * t * 1.6 - Math.abs(width) * 0.48,
      t * reach * dz - dx * width,
    ];
    const tint = 0.61 + rng() * 0.44;
    for (let j = 0; j < 12; j++) {
      const t = j / 12;
      for (const side of [-1, 1]) {
        const edge = Math.sin(PI * (t + 0.04)) * side * (0.45 + rng() * 0.32);
        triangle(p(t), p(t + 0.105), p(t + 0.13, edge), tint);
        triangle(p(t), p(t + 0.13, edge), p(t + 0.064, edge * 0.83), tint);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function perimeter(batch, layout, rng) {
  const { half, name, style, pitch, rings } = layout;
  const urban = ["nexus", "relay", "foundry", "crossfire"].includes(name);
  const count = Math.ceil((half * 2) / 7),
    span = (half * 2 + 2) / count;
  for (let i = 0; i < 4; i++) {
    const yaw = (i * PI) / 2,
      r = half + 0.95;
    const put = face(batch, CENTER_X - Math.sin(yaw) * r, -Math.cos(yaw) * r, yaw);
    // Roads run between districts. Keep a broken, faded center stripe.
    if (urban && i < 2) {
      for (let lane = -rings; lane < rings; lane++) {
        const offset = r + (lane + 0.5) * pitch;
        put("frame", 0, 0.009, offset, half * 2, 0.012, 5.5, "#3e4141");
        for (const s of [-1, 1]) put("frame", 0, 0.018, offset + s * 2.46, half * 2, 0.006, 0.085, "#a59b80");
        for (let j = 0; j < count; j++)
          put("frame", (j - (count - 1) * 0.5) * span, 0.024, offset, span * 0.45, 0.006, 0.105, "#c5ac75");
      }
    }
    for (let j = 0; j < count; j++) {
      const x = (j - (count - 1) * 0.5) * span;
      put("concrete", x, 1.4, 0, span, 2.8, 0.75, style.hull);
      put("frame", x, 1.55, 0.37, 0.31, 3.1, 0.4, steel);
      put("frame", x, 2.86, 0, span, 0.13, 1, steel);
      if (j % 3 === 1) {
        put("detail", x, 3.45, 0, 0.12, 2.1, 0.12, steel);
        put("detail", x, 4.54, 0.21, 0.85, 0.31, 0.6, dark);
        put("light", x, 4.52, 0.536, 0.72, 0.22, 0.05, light);
      }
      if (urban && j % 2 === 0) {
        const h = 9 + rng() * 36;
        put("windows", x, h / 2, -9 - rng() * 31, 8 + rng() * 7, h, 8, zinc);
      }
    }
  }
  if (urban) {
    // Mark the central approach with edge paint, drains and stop bars.
    for (const s of [-1, 1]) {
      for (const t of [-1, 1]) {
        const put = face(batch, CENTER_X + 4.3 * s, 16 * t, 0);
        put("detail", 0, 0.006, 0, 0.12, 0.008, 17, "#bd934f");
        put("detail", 0.22 * s, 0.006, 0, 0.04, 0.008, 17, light);
        for (let j = 0; j < 8; j++) put("detail", -0.36 * s, 0.01, j * 2 - 7, 0.09, 0.014, 0.63, "#e8deca");
      }
      for (let k = -6; k <= 6; k++)
        batch.add("detail", CENTER_X + 0.56 * k, 0.007, s * 23.8, 0.32, 0.01, 1.3, "#b8b6a7");
    }
  }
}

// Clusters of blades with dark roots and sunlit tips break up the edge
// between the terrain and the foundation. They remain below eye level.
function groundCover(batch, { name, blocks, trees }, rng) {
  const lush = name === "canopy" || name === "arena";
  if (!lush && !["dunes", "ruins", "frontline"].includes(name)) return;
  const coords = [],
    colors = [];
  for (let i = 0; i < 26; i++) {
    const angle = rng() * 2 * PI,
      dx = Math.sin(angle),
      dz = Math.cos(angle);
    const x = (rng() - 0.5) * 0.92,
      z = (rng() - 0.5) * 0.75;
    const width = 0.017 + rng() * 0.041,
      h = 0.15 + rng() * 0.55;
    const tip = [x + dx * h * 0.56, h, z + dz * h * 0.56];
    const u = [x - dz * width, 0, z + dx * width],
      v = [x + dz * width, 0, z - dx * width];
    coords.push(...u, ...v, ...tip);
    colors.push(0.21, 0.21, 0.18, 0.54, 0.5, 0.46, 1, 0.94, 0.82);
  }
  const blades = new THREE.BufferGeometry();
  blades.setAttribute("position", new THREE.Float32BufferAttribute(coords, 3));
  blades.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  blades.computeVertexNormals();
  batch.geometries.blades = blades;
  const patch = (x, z, size, color) =>
    batch.add("leaves", x, 0.01, z, size, size, size, color, rng() * PI, 0, "blades");
  for (const [x, z] of trees) {
    for (let i = 0; i < 12; i++)
      patch(x + rng() * 2.5 - 1.25, z + rng() * 2.5 - 1.25, 0.7 + rng(), i % 3 ? "#728443" : "#949356");
    if (name === "canopy") batch.add("leaves", x, 0.46, z, 0.44, 0.45, 0.44, "#778c42", rng() * PI, 0, "crown");
  }
  for (const [x, z, w, d] of blocks) {
    for (let i = 0; i < (lush ? 16 : 5); i++) {
      const side = i % 2 ? 1 : -1;
      const dx = i % 4 < 2 ? w * (rng() - 0.5) : side * (w / 2 + 0.29);
      const dz = i % 4 < 2 ? side * (d / 2 + 0.29) : d * (rng() - 0.5);
      patch(x + dx, z + dz, (lush ? 0.53 : 0.24) + rng() * 0.77, lush ? "#828c50" : "#a39268");
    }
  }
}

function landmarks(group, batch, { name, style, trees }, rng) {
  const add = batch.add.bind(batch);
  function mast(x, z, base, h) {
    add("frame", x, base + h / 2, z, 0.32, h, 0.32, steel, 0, 0, "pipe");
    for (let i = 0; i < 4; i++) {
      const y = base + h - 1.2 - i * 1.7;
      add("detail", x, y, z, 0.38, 0.72, 0.38, i % 2 ? "#a15c3e" : light, 0, 0, "pipe");
    }
    add("light", x, base + h, z, 0.2, 0.2, 0.2, "#e36048");
  }
  if (name === "nexus" || name === "relay") {
    if (name === "relay") {
      // An overhead cargo trolley on two trusses, clear of the play space.
      for (const side of [-1, 1]) {
        for (const y of [13.6, 15.6]) add("frame", 200, y, side * 1.25, 32, 0.42, 0.42, steel);
        for (let j = 0; j < 16; j++)
          add("detail", 185 + j * 2, 14.6, side * 1.25, 0.27, 2.85, 0.27, zinc, 0, j % 2 ? PI / 4 : -PI / 4);
        for (const s of [-1, 1]) add("frame", 204 + s * 2.4, 12, side * 0.93, 0.07, 4, 0.07, dark);
      }
      add("frame", 204, 14.1, 0, 6, 1.8, 4, style.paint);
      add("steel", 204, 9.2, 0, 6.8, 2.6, 2.6, "#ac6642");
      add("sign", 204, 9.2, 1.34, 2, 0.8, 0.09, light);
    } else {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(10.3, 0.36, 12, 96), batch.materials.frame);
      ring.rotation.x = PI / 2;
      ring.position.set(CENTER_X, 14, 0);
      group.add(ring);
      for (let i = 0; i < 32; i++) {
        const a = (i * PI) / 16,
          x = CENTER_X + Math.sin(a) * 10.3,
          z = Math.cos(a) * 10.3;
        add("detail", x, 14, z, 1.92, i % 4 === 0 ? 1.5 : 0.85, 1.1, i % 4 === 0 ? steel : zinc, a);
        add("light", x, 13.76, z, 1.55, 0.066, 1.15, i % 4 === 0 ? style.paint : style.trim, a);
      }
    }
    // Braced gantry spans the two long central cover positions.
    const offset = name === "relay" ? 13 : 14;
    for (const sign of [-1, 1]) {
      const z = name === "relay" ? 0 : -sign * 6;
      const x = CENTER_X + sign * offset;
      for (const u of [-0.8, 0.8]) add("frame", x + u, 7, z, 0.46, 14, 0.68, steel);
      for (let j = 0; j < 6; j++)
        add("detail", x, 3.9 + j * 1.8, z, 0.22, 2.47, 0.29, j % 2 ? zinc : style.paint, 0, j % 2 ? 0.73 : -0.73);
      add("frame", x - sign * 2.7, 14, z, 7.9, 0.62, 1.1, steel);
      mast(x, z, 14, 7);
    }
  } else if (name === "pillars") {
    mast(200, -7, 2, 11);
    const dish = new THREE.Mesh(
      new THREE.SphereGeometry(3.8, 32, 12, 0, PI * 2, 0, PI * 0.32),
      new THREE.MeshStandardMaterial({ color: "#c9c9ba", roughness: 0.64, side: THREE.DoubleSide }),
    );
    dish.position.set(200, 12, -4.7);
    group.add(dish);
    // Feed horn and support struts converge in front of the reflector.
    dish.rotation.set(-1.91, 0, 0.46);
    const origin = new THREE.Vector3(0, 1.12, 0);
    const points = [];
    for (let i = 0; i < 8; i++) {
      const a = (i * PI) / 4;
      const v = new THREE.Vector3(Math.sin(a) * 3.15, 2.12, Math.cos(a) * 3.15);
      points.push(origin, v, v, new THREE.Vector3(0, 3.86, 0));
    }
    dish.add(
      new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(points),
        new THREE.LineBasicMaterial({ color: dark }),
      ),
    );
    const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.38, 1.1, 16), batch.materials.frame);
    feed.position.copy(origin);
    dish.add(feed);
    add("frame", 200, 12, -6, 0.5, 0.52, 3, steel);
  } else if (name === "frontline" || name === "foundry") {
    for (const s of [-1, 1]) {
      const x = CENTER_X + s * (name === "foundry" ? 8 : 16),
        z = name === "foundry" ? -6 : 17;
      mast(x, z, 3, 14);
      if (name === "frontline") {
        for (const t of [-1, 1]) {
          for (const u of [-1, 1]) add("frame", x + t, 7, z + u, 0.25, 10, 0.28, steel, 0, t * 0.07);
          for (let i = 0; i < 4; i++)
            add("frame", x, 3.6 + i * 1.74, z + t, 0.18, 2.78, 0.2, steel, 0, i % 2 ? 0.86 : -0.86);
        }
      }
      add("steel", x, 11, z, 3, 2.4, 3, style.hull);
      add("frame", x, 11.45, z, 3.14, 0.85, 3.12, dark);
      add("frame", x, 12.27, z, 3.6, 0.27, 3.6, steel);
    }
    if (name === "foundry") {
      add("frame", 200, 9, -6, 16, 0.62, 1.25, style.paint);
      for (let j = -7; j <= 7; j++) add("detail", 200 + j, 9.8, -6, 0.08, 1.1, 0.09, steel);
      add("frame", 200, 10.3, -6, 15, 0.09, 0.09, steel);
    }
  } else if (name === "dunes") {
    for (const s of [-1, 1]) {
      const x = s < 0 ? 185 : 214,
        z = s < 0 ? 1 : 4;
      add("concrete", x, 5, z, 3, 8, 3, style.hull);
      for (const y of [2.16, 2.55, 7.75, 8.27]) {
        add("concrete", x, y, z, 3.42, 0.29, 3.42, "#c7ab85");
        add("detail", x, y - 0.17, z, 3.13, 0.12, 3.13, "#755e40");
      }
      for (const a of [-1, 1])
        for (const b of [-1, 1]) add("concrete", x + 1.36 * a, 5.1, z + 1.36 * b, 0.52, 5.28, 0.52, style.hull);
      add("concrete", x, 9, z, 4, 0.9, 4, "#b79671");
      for (let i = 0; i < 4; i++)
        add("concrete", x - s * i * 1.43, 9.7 + i * 0.7, z, 2.3, 1.5, 3, style.hull, 0, -s * 0.35);
    }
  }
  if (trees.length) {
    batch.geometries.crown = palmCrown(rng);
    for (const [x, z, w, , h] of trees) {
      add("frame", x, h / 2, z, w, h, w, "#60523f", 0, 0, "trunk");
      add("leaves", x, h, z, 1, 1, 1, name === "canopy" ? "#637b3e" : "#838c47", rng() * PI, 0, "crown");
      if (name === "canopy") add("leaves", x, h * 0.74, z, 1.36, 0.86, 1.36, "#4c693e", rng() * PI, 0, "crown");
      for (let j = 0; j < 6; j++) add("detail", x, 0.68 + j * 0.72, z, 0.6, 0.11, 0.6, "#493e32", 0, 0, "pipe");
    }
  }
}

export function buildStructures(group, layout) {
  const materials = arenaMaterials(layout.name);
  materials.frame = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.17 });
  materials.leaves = new THREE.MeshStandardMaterial({
    roughness: 0.93,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  const batch = new Batches(materials, layout.pitch);
  const rng = sequence(613 + layout.name.length);
  if (layout.name === "frontline") {
    const bag = new THREE.SphereGeometry(0.5, 8, 5);
    const attr = bag.attributes.position;
    for (let i = 0; i < attr.array.length; i++) {
      const v = attr.array[i];
      attr.array[i] = Math.sign(v) * 0.5 * Math.pow(Math.abs(2 * v), 0.46);
    }
    bag.computeVertexNormals();
    batch.geometries.bag = bag;
  }
  buildings(batch, layout, rng);
  if (layout.name === "ruins") ruinedVillage(batch, layout, rng);
  perimeter(batch, layout, rng);
  landmarks(group, batch, layout, rng);
  groundCover(batch, layout, rng);
  return batch.draw(group);
}
