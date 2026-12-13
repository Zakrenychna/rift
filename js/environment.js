import { THREE, buildWeapon, animateWeapon } from "./models.js";
import { nexusMaterials } from "./nexusMaterials.js";
import { buildGate } from "./nexusGate.js";

export function buildEnvironment(world) {
  const { scene } = world;
  const { panel, stencil, wash } = nexusMaterials();
  const hub = new THREE.Group(), range = new THREE.Group();
  scene.add(hub, range);
  world.rooms = { hub, range };
  let room = hub;
  const materialCache = new Map();
  const mat = (c, glow = 0, metal = 0.29) => {
    const key = `${c}:${glow}:${metal}`;
    if (!materialCache.has(key))
      materialCache.set(key, new THREE.MeshStandardMaterial({
        color: c, emissive: c, emissiveIntensity: glow,
        roughness: 0.43, metalness: metal,
      }));
    return materialCache.get(key);
  };
  const dark = mat("#263342"), wall = mat("#52657a"),
    white = mat("#cad2dc"), cyan = mat("#2ccfff", 1.9),
    purple = mat("#9752ff", 1.6), gold = mat("#ff9941", 1.15),
    pearl = mat("#c7f5ff", 2);
  world.colliders = [];
  world.doors = [];
  world.displays = [];
  world.stations = [];

  // Batch transforms directly instead of allocating thousands of disposable
  // meshes. Separate rooms so only the active location draws and casts shadows.
  const cube = new THREE.BoxGeometry(), quad = new THREE.PlaneGeometry();
  const batches = new Map();
  const instance = (geo, material, castShadow, x, y, z, w, h, d) => {
    const key = [room.id, geo.id, material.id, castShadow].join("/");
    if (!batches.has(key))
      batches.set(key, { room, geo, material, castShadow, pieces: [] });
    const part = new THREE.Object3D();
    part.position.set(x, y, z);
    part.scale.set(w, h, d);
    batches.get(key).pieces.push(part);
    return part;
  };
  const box = (x, y, z, w, h, d, m = wall, solid = false) => {
    if (solid) world.colliders.push({ x, z, w: w / 2 + 0.4, d: d / 2 + 0.4, height: y + h / 2 });
    return instance(cube, m, solid && h > 0.7, x, y, z, w, h, d);
  };
  const plane = (x, y, z, w, h, m, rotation = -Math.PI / 2) => {
    const q = instance(quad, m, false, x, y, z, w, h, 1);
    q.rotation.x = rotation;
    return q;
  };
  const text = (label, x, y, z, size = 2, color = "#b5f6ff") => {
    const mesh = makeText(label, size, color);
    mesh.position.set(x, y, z);
    room.add(mesh);
    return mesh;
  };
  scene.add(new THREE.HemisphereLight(0xb5daff, 0x302047, 2.8));
  scene.add(new THREE.AmbientLight(0x9badd1, 0.6));
  const sun = new THREE.DirectionalLight(0xbfdcff, 2.2);
  sun.position.set(12, 25, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const shadow = sun.shadow.camera;
  shadow.left = -50;
  shadow.right = 50;
  shadow.top = 40;
  shadow.bottom = -40;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.035;
  scene.add(sun, sun.target);
  world.sun = sun;

  box(0, -0.25, 0, 88, 0.5, 70, panel("#afb5bf", 22, 18));
  box(0, 13, 0, 88, 0.4, 70, panel("#61738b", 16, 12));
  box(0, 0.6, -35, 88, 1.2, 1, wall);
  box(0, 12, -35, 88, 2, 1, wall);
  world.colliders.push({ x: 0, z: -35, w: 44, d: 0.9 });
  box(-44, 6, 0, 1, 12, 70, wall, true);
  box(44, 6, 0, 1, 12, 70, wall, true);
  box(0, 6, 35, 88, 12, 1, panel("#c6cdd5", 18, 3), true);
  // Three depths of illuminated spires behind the observation deck.
  const windows = mat("#79afff", 0.52), skyline = mat("#223654", 0.18);
  for (let i = 0; i < 55; i++) {
    const x = -104 + i * 3.8,
      h = 6 + ((i * 17) % 30),
      z = -49 - (i % 3) * 10;
    box(x, h / 2 - 5, z, 2.5, h, 3, skyline);
    box(x, h - 4, z, 0.12, 2, 0.12, dark);
    box(x, h - 3, z, 0.15, 0.16, 0.15, gold);
    for (let j = 1; j < h / 1.2; j++) {
      if ((j + i) % 3 === 0) continue;
      box(x, j * 1.2 - 5, z + 1.52, 1.95, 0.12, 0.03,
        (j + 2 * i) % 7 ? windows : purple);
    }
  }
  for (let x = -40; x <= 40; x += 10) {
    box(x, 6, -34, 0.34, 11, 0.4, dark);
    box(x, 2.2, -33.7, 0.14, 2, 0.15, cyan);
  }
  box(0, 1.24, -34.1, 87, 0.09, 0.32, cyan);
  for (let x = -40; x <= 40; x += 8) {
    box(x, 12.65, 0, 0.48, 0.25, 67, dark);
    box(x, 12.46, -5, 0.075, 0.04, 56, cyan);
  }
  // Broad paths, lit guide strips, and suspended soft lights.
  for (const x of [-21, -15, -1, 9, 21, 37]) {
    const neon = x < -2 ? purple : cyan;
    box(x, 0.006, 0, 0.36, 0.01, 66, dark);
    for (let z = -29; z < 32; z += 6) {
      box(x, 0.017, z, 0.075, 0.01, 4.9, neon);
      box(x, 0.018, z + 2.7, 0.12, 0.01, 0.12, white);
      plane(x, 0.026, z, 1.75, 7, wash(x < -2 ? "#884aff" : "#179bff", 0.36));
    }
  }
  for (let z = -28; z < 34; z += 12) {
    box(0, 11.9, z, 87, 0.55, 0.65, wall);
    for (const x of [-32, -15, 4, 23, 36]) {
      box(x, 11.57, z, 7, 0.24, 2.4, dark);
      for (const side of [-1, 1]) {
        box(x, 11.42, z + side * 0.5, 5.9, 0.09, 0.43, pearl);
        box(x + side * 3.5, 11.58, z, 0.35, 0.3, 2.5, white);
      }
      plane(x, 11.32, z, 13, 5, wash("#74dfff", 0.58), Math.PI / 2);
      plane(x, 0.029, z, 12, 8, wash("#68bfff", 0.19));
    }
  }
  for (const side of [-1, 1])
    for (let z = -26; z < 32; z += 9) {
      box(side * 43.3, 3.2, z, 0.4, 5.8, 7, dark);
      box(side * 43, 3.2, z, 0.06, 4.8, 0.08, purple);
      box(side * 42.9, 5.9, z, 0.1, 0.05, 6, cyan);
    }
  for (const x of [-26, 26])
    for (const z of [-26, -10, 10, 27]) {
      box(x, 5, z, 1.3, 10, 1.3, wall, true);
      box(x, 5, z + 0.67, 0.36, 8, 0.07, dark);
      box(x, 5, z + 0.72, 0.12, 7.5, 0.04, x > 0 ? cyan : purple);
      box(x, 0.7, z, 1.75, 1.4, 1.75, dark);
      box(x, 1.38, z, 1.79, 0.1, 1.79, white);
      box(x, 10.4, z, 3, 0.9, 3, dark);
      for (const side of [-1, 1])
        box(x + side * 1.6, 10, z, 0.64, 5.45, 1.1, wall).rotation.z = -side * 0.71;
    }
  world.animateGate = buildGate(hub, mat, box, plane, wash);
  world.colliders.push({ x: 4, z: -8, w: 4.7, d: 4.7 });
  world.stations.push({ label: "BOT ARENA", page: "arena", x: 4, z: -2.4 });
  plane(4, 10.65, -8, 10.5, 2.25, stencil("NEXUS   /   07", "#d0f5ff"), 0);
  plane(4, 0.04, 6.7, 7.7, 2.4, stencil("BOT ARENA", "#b6eaff"));
  for (let i = 0; i < 4; i++)
    for (const side of [-1, 1])
      box(4 + side * 0.64, 0.035, 1 - i * 0.83, 1.5, 0.02, 0.14, cyan)
        .rotation.y = -side * 0.51;
  plane(19.5, 0.042, 6, 8, 2.1, stencil("PRACTICE", "#c4eaff", true));
  // Distinct shop wing and the illuminated main entrance.
  for (const z of [-19, 10]) {
    box(-29, 4.3, z, 1, 8.6, 12, panel("#9ca4b5", 3, 2), true);
    for (const side of [-1, 1]) {
      box(-28.47, 4.3, z + side * 5.6, 0.09, 8.6, 0.11, purple);
      box(-28.46, 2.95, z + side * 5.23, 0.1, 5.9, 0.18, white);
    }
    box(-28.44, 0.71, z, 0.15, 1.42, 11, dark);
    box(-28.43, 1.46, z, 0.2, 0.1, 11, purple);
    box(-29, 8.8, z, 3, 0.3, 14, dark);
  }
  text("NEXUS EXCHANGE", -34, 7, -8, 1.6, "#b693ff");
  text("SHOP", -24, 9, 4, 2.1, "#b693ff");
  text("BATTLE PASS", -36, 6, 20, 1.3, "#ffe4a1");
  text("01 / AFTERLIGHT", -36, 4.7, 20, 0.6, "#ffffff");
  const addDisplay = (name, skin, x, z, label, color) => {
    box(x, 0.5, z, 3, 1, 2.4, dark, true);
    box(x, 1.02, z, 2.8, 0.035, 2.2, mat(color, 2));
    box(x, 0.16, z, 3.05, 0.06, 2.45, mat(color, 2));
    plane(x, 0.03, z, 8, 7, wash(color, 0.6));
    const weapon = buildWeapon(name, skin);
    weapon.position.set(x, 2.3, z);
    weapon.rotation.y = 0.7;
    weapon.scale.setScalar(1.5);
    room.add(weapon);
    world.displays.push(weapon);
    text(label, x, 3.9, z, 0.65, color);
  };
  const skin = {
    id: "artifact",
    name: "THE LAST ARTIFACT",
    rarity: "Contraband",
    seed: 151,
    collection: "RIFT RELICS",
  };
  addDisplay("Plasma AR", skin, -36, -13, "THE LAST ARTIFACT", "#b68aff");
  addDisplay(
    "Phase Blade",
    { ...skin, collection: "ASCENSION" },
    -36,
    -4,
    "ASCENSION",
    "#ffe4a1",
  );
  addDisplay(
    "Railgun",
    { ...skin, collection: "CORRUPTED" },
    -36,
    5,
    "CORRUPTED",
    "#ff6384",
  );
  // Interactive concierges, stations and room signage.
  const station = (label, page, x, z, color = "#65ecff") => {
    box(x, 1, z, 1.5, 2, 0.7, dark, true);
    box(x, 2.2, z, 1.8, 0.7, 0.1, mat(color, 1.2));
    box(x, 0.17, z, 1.9, 0.34, 1.15, wall);
    box(x, 1.3, z + 0.41, 1.2, 0.62, 0.16, wall);
    for (const side of [-1, 1]) box(x + side * 0.72, 1.1, z, 0.08, 1.63, 0.85, mat(color, 1.2));
    plane(x, 0.046, z, 6, 6, wash(color, 0.36));
    text(label, x, 3, z, 0.9, color);
    world.stations.push({ label, page, x, z });
  };
  station("EXCHANGE", "shop", -26, 3, "#bd8aff");
  station("SEASON TERMINAL", "pass", -36, 22, "#ffe1a0");
  station("ARCHIVE", "collection", 18, -26);
  station("LOADOUT", "inventory", 32, 15);
  station("TRADE SIMULATION", "trade", -15, 24, "#ffb888");
  const npc = (x, z, label, page) => {
    const glow = page === "shop" ? purple : cyan;
    plane(x, 0.039, z, 3, 3, wash("#000000", 0.88));
    world.colliders.push({ x, z, w: 0.79, d: 0.67, height: 2.2 });
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.28, 1.1, 8),
      white,
    );
    torso.position.y = 1.15;
    g.add(torso);
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.29, 1), dark);
    head.position.y = 1.95;
    g.add(head);
    box(x, 1.95, z, 0.63, 0.09, 0.63, glow);
    box(x, 1.48, z, 0.74, 0.16, 0.74, dark);
    box(x, 1.47, z, 0.76, 0.05, 0.76, glow);
    box(x, 0.74, z, 0.65, 0.17, 0.63, wall);
    for (const s of [-1, 1]) {
      box(x + s * 0.2, 0.35, z, 0.19, 0.7, 0.2, dark);
      box(x + s * 0.2, 0.24, z, 0.24, 0.35, 0.27, white);
      box(x + s * 0.2, 0.08, z, 0.26, 0.15, 0.32, dark);
      box(x + s * 0.5, 1.1, z, 0.15, 0.85, 0.18, dark);
      box(x + s * 0.5, 1.46, z, 0.22, 0.28, 0.39, white);
      box(x + s * 0.5, 0.98, z, 0.21, 0.35, 0.28, white);
      box(x + s * 0.5, 0.82, z, 0.22, 0.05, 0.29, glow);
    }
    room.add(g);
    text(label, x, 2.7, z, 0.75);
    world.stations.push({ label, page, x, z });
  };
  npc(-20, 4.4, "NOVA / SHOP", "shop");
  npc(25, 5, "RANGE OFFICER", "practice");
  // Side gate slides open when approached, triggering the connected range.
  box(29, 5, -4, 12, 0.6, 1, wall);
  for (const x of [23.3, 34.7]) box(x, 2.5, -4, 0.5, 5, 1, wall, true);
  box(29, 5.68, -4, 11, 1.89, 0.88, dark);
  box(29, 6.62, -4, 11, 0.09, 0.91, gold);
  plane(29, 5.72, -3.53, 9, 1.7, stencil("PRACTICE RANGE", "#ffd38e"), 0);
  for (const side of [-1, 1]) {
    const door = new THREE.Mesh(cube, panel("#99a5b3", 2, 2));
    door.scale.set(5.3, 4.8, 0.4);
    door.position.set(29 + side * 2.7, 2.5, -4);
    room.add(door);
    world.doors.push({ mesh: door, side, baseX: 29 + side * 2.7, open: 0 });
    box(29 + side * 5.3, 2.5, -3.7, 0.08, 4.6, 0.05, cyan);
  }
  world.stations.push({
    label: "ENTER PRACTICE RANGE",
    page: "practice",
    x: 29,
    z: -1,
  });
  text("ARRIVAL // 07", 0, 7, 32, 2);
  for (const x of [-7, 7]) box(x, 4, 32, 0.3, 8, 0.4, cyan);
  box(0, 8, 32, 14, 0.2, 0.4, purple);
  // Back engineering area, machines and holographic advertisements.
  for (let i = 0; i < 5; i++) {
    box(-18 + i * 4, 1.5, -28, 2.7, 3, 1.6, dark, true);
    for (let j = 0; j < 3; j++)
      box(
        -18 + i * 4,
        1.2 + j * 0.4,
        -27.16,
        2,
        0.09,
        0.04,
        j % 2 ? purple : cyan,
      );
  }
  text("ENGINEERING // AFTERLIGHT", -10, 5, -30, 1.3);
  text("NEW SIGNAL. NEW SEASON.", 14, 6, -31, 1.2, "#b091ff");
  for (const x of [-36, 30]) {
    const light = new THREE.PointLight(
      x < 0 ? 0x9659ff : 0x3acfff,
      140,
      28,
      2,
    );
    light.position.set(x, 7, 0);
    room.add(light);
  }
  room = range;
  const slate = panel("#869caa", 7, 2), stripe = mat("#ffc367", 0.4);
  box(100, -0.25, 0, 60, 0.5, 60, panel("#c1c3c0", 15, 15));
  box(100, 7, -30, 60, 14, 1, slate, true);
  box(70, 7, 0, 1, 14, 60, slate, true);
  box(130, 7, 0, 1, 14, 60, slate, true);
  box(100, 13, 0, 60, 0.3, 60, panel("#718492", 12, 12));
  box(100, 6, 30, 60, 12, 1, slate, true);
  // Put the five lanes entirely between the walls and center the starting
  // position in lane 03. The three depths stay visible past the near target.
  const trim = targetTrim();
  const target = (x, z) => {
    world.createTarget(x, z);
    const group = world.targets[world.targets.length - 1];
    range.add(group);
    trim(group);
    plane(x, 0.025, z, 5, 5, wash("#000000", 0.92));
    for (const side of [-1, 1]) {
      box(x + side * 1.35, 0.03, z, 0.09, 0.04, 1.9, stripe);
      for (const end of [-1, 1])
        box(x + side * 1.15, 0.03, z + end * 0.91, 0.5, 0.04, 0.09, stripe);
    }
  };
  const divider = panel("#afb9c3", 12, 1);
  for (let lane = 0; lane < 5; lane++) {
    const x = 76 + lane * 12;
    if (lane > 0) {
      box(x - 6, 1.25, -7.5, 0.38, 2.5, 37, divider, true);
      box(x - 6, 2.5, -7.5, 0.46, 0.11, 37, cyan);
      box(x - 6, 1.28, 11.02, 0.52, 2.62, 0.17, dark);
      box(x - 6, 1.28, 11.15, 0.15, 2.1, 0.08, gold);
      for (let z = -25; z < 11; z += 5) {
        box(x - 6, 1.24, z, 0.46, 2.42, 0.15, dark);
        box(x - 6, 2.17, z, 0.5, 0.17, 0.18, white);
      }
    }
    for (const side of [-1, 1]) {
      box(x + side * 5.33, 0.013, -4.2, 0.1, 0.02, 44, cyan);
      box(x + side * 4.9, 0.011, -4.2, 0.06, 0.02, 44, white);
      box(x + side * 5.4, 5, -28.9, 0.35, 10, 0.6, dark);
      box(x + side * 5.4, 4.3, -28.55, 0.1, 6.2, 0.1, gold);
    }
    box(x, 4, -29.23, 9.5, 7.6, 0.25, dark);
    box(x, 7.79, -29.04, 9.5, 0.12, 0.13, cyan);
    plane(x, 5.05, -29.06, 16, 5, stencil("0" + (lane + 1), "#cce0ec"), 0);
    plane(x, 0.033, 11.1, 9.8, 2.5, stencil("LANE   /   0" + (lane + 1), "#c6e4f0"));
    for (let i = -5; i <= 5; i++)
      box(x + i * 0.86, 0.023, 8.85, 0.32, 0.035, 0.61, stripe).rotation.y = 0.53;
    for (let z = -24; z <= 25; z += 8) {
      box(x, 11.92, z, 11.9, 0.7, 1, dark);
      box(x, 11.54, z, 8.6, 0.11, 1.9, white);
      for (const side of [-1, 1]) {
        box(x + side * 4.45, 11.46, z, 0.18, 0.36, 2.5, gold);
        box(x, 11.38, z + side * 0.47, 8.1, 0.24, 0.41, pearl);
        box(x + side * 5.47, 11.44, z, 0.45, 0.33, 6.7, wall);
      }
      plane(x, 11.19, z, 16, 7.2, wash("#77d5ff", 0.68), Math.PI / 2);
      plane(x, 0.02, z, 14, 10, wash("#76d2ff", 0.21));
    }
    target(x - 2.55, 4);
    target(x + 4.1, -9);
    target(x, -22);
  }
  target(100, 15);
  plane(100, 9.62, -29.11, 17, 2.5, stencil("NEXUS   /   PRACTICE", "#e0f2ff"), 0);
  plane(100, 6.7, 29.3, 20, 3.6, stencil("RETURN TO HUB", "#e0f2ff", true), 0).rotation.y = Math.PI;
  station("ARMORY / Q", "armory", 78, 23);
  station("RETURN TO NEXUS", "home", 121, 23);
  for (let z = -25; z < 30; z += 5) {
    for (const x of [70.7, 129.3]) {
      box(x, 4, z, 0.3, 6, 3.8, dark);
      box(x, 7, z, 0.4, 0.14, 3.8, gold);
      box(x, 10, z, 0.9, 5.85, 0.45, wall);
    }
  }
  world.rangeSpawn = new THREE.Vector3(100, 1.7, 20);
  const rangeLight = new THREE.PointLight(0x93caff, 95, 35, 1.6);
  rangeLight.position.set(100, 7, 17);
  range.add(rangeLight);
  const rimLight = new THREE.PointLight(0xff9959, 95, 38, 1.65);
  rimLight.position.set(105, 5, 8);
  range.add(rimLight);

  for (const { room, geo, material, castShadow, pieces } of batches.values()) {
    const batch = new THREE.InstancedMesh(geo, material, pieces.length);
    pieces.forEach((part, i) => {
      part.updateMatrix();
      batch.setMatrixAt(i, part.matrix);
    });
    batch.receiveShadow = geo === cube;
    batch.castShadow = castShadow;
    batch.computeBoundingSphere();
    room.add(batch);
  }
  // Dynamic labels and effects are added to the shared scene after construction.
  room = scene;
  world.text = text;
  range.visible = false;
}

// Keep body/head hit meshes untouched. Their decorative armor is one instanced
// draw per moving dummy and inherits lift, removal and respawn from the group.
function targetTrim() {
  const armor = new THREE.MeshStandardMaterial({ roughness: 0.31, metalness: 0.32 });
  const cube = new THREE.BoxGeometry();
  const pieces = [
    [0, 1.72, 0, 0.57, 0.13, 0.52],
    [0, 1.03, 0, 0.64, 0.15, 0.63],
    [0, 1.99, 0.236, 0.49, 0.19, 0.09],
    [0, 1.84, 0.18, 0.27, 0.14, 0.13],
  ];
  for (const side of [-1, 1]) {
    pieces.push(
      [side * 0.51, 1.56, 0, 0.26, 0.25, 0.42],
      [side * 0.51, 1.55, 0.211, 0.22, 0.07, 0.04, "#ff762b"],
      [side * 0.54, 0.97, 0, 0.18, 0.32, 0.25],
      [side * 0.19, 0.51, 0, 0.235, 0.22, 0.27],
      [side * 0.19, 0.19, 0.05, 0.28, 0.18, 0.38],
      [side * 0.28, 2, 0, 0.08, 0.18, 0.19],
      [side * 0.22, 1.4, 0.32, 0.069, 0.37, 0.12, "#efefff"],
    );
  }
  return (target) => {
    const detail = new THREE.Group();
    const plate = new THREE.InstancedMesh(cube, armor, pieces.length);
    const transform = new THREE.Object3D();
    pieces.forEach(([x, y, z, w, h, d, color], i) => {
      transform.position.set(x, y, z);
      transform.scale.set(w, h, d);
      transform.updateMatrix();
      plate.setMatrixAt(i, transform.matrix);
      plate.setColorAt(i, new THREE.Color(color || "#27354d"));
    });
    detail.add(plate);
    target.add(detail);
  };
}
export function makeText(text, size, color) {
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d");
  ctx.font = "900 90px Arial";
  c.width = Math.ceil(ctx.measureText(text).width) + 48;
  c.height = 144;
  ctx.font = "900 90px Arial";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;
  ctx.fillText(text, c.width / 2, 72);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
    }),
  );
  s.scale.set(size * 3, (size * 3 * c.height) / c.width, 1);
  return s;
}
export function animateEnvironment(world, t, dt) {
  const { range, hub } = world.rooms;
  const inRange = world.inRange && !world.inArena;
  const inHub = !world.inRange && !world.inArena;
  if (!world.inArena && (range.visible !== inRange || hub.visible !== inHub)) {
    const x = inRange ? 100 : 0;
    world.sun.position.set(x + 12, 25, 10);
    world.sun.target.position.set(x, 0, 0);
  }
  range.visible = inRange;
  hub.visible = inHub;
  if (!inHub) return;
  world.animateGate(t);
  for (const d of world.displays) {
    d.rotation.y = t * 0.3;
    d.position.y = 2.3 + Math.sin(t) * 0.07;
    animateWeapon(d, t);
  }
  const near = Math.hypot(world.position.x - 29, world.position.z + 1) < 9;
  for (const d of world.doors) {
    d.open = THREE.MathUtils.damp(d.open, near ? 1 : 0, 6, dt);
    d.mesh.position.x = d.baseX + d.side * d.open * 4.8;
  }
}
