import { THREE, buildWeapon, animateWeapon } from "./models.js";
export function buildEnvironment(world) {
  const { scene } = world;
  const materialCache = new Map();
  const mat = (c, glow = 0, metal = 0.45) => {
    const key = `${c}:${glow}:${metal}`;
    if (!materialCache.has(key))
      materialCache.set(
        key,
        new THREE.MeshStandardMaterial({
          color: c,
          emissive: c,
          emissiveIntensity: glow,
          roughness: 0.4,
          metalness: metal,
        }),
      );
    return materialCache.get(key);
  };
  const floor = mat("#263344"),
    dark = mat("#101924"),
    wall = mat("#354a64"),
    white = mat("#a4b5c6"),
    cyan = mat("#05bde9", 1.1),
    purple = mat("#8b38ed", 1.2),
    gold = mat("#dfac58", 1.2);
  world.colliders = [];
  world.doors = [];
  world.displays = [];
  world.stations = [];
  world.decor = [];
  const box = (x, y, z, w, h, d, m = wall, solid = false) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = h > 1;
    mesh.receiveShadow = true;
    scene.add(mesh);
    if (solid) world.colliders.push({ x, z, w: w / 2 + 0.4, d: d / 2 + 0.4 });
    return mesh;
  };
  const text = (label, x, y, z, size = 2, color = "#b5f6ff") => {
    const mesh = makeText(label, size, color);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    return mesh;
  };
  world.text = text;
  scene.add(new THREE.HemisphereLight(0xb5daff, 0x302047, 2.8));
  scene.add(new THREE.AmbientLight(0x9badd1, 0.6));
  const sun = new THREE.DirectionalLight(0xa3caff, 2.2);
  sun.position.set(12, 25, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -50;
  sun.shadow.camera.right = 50;
  sun.shadow.camera.top = 40;
  sun.shadow.camera.bottom = -40;
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  world.sun = sun;
  box(0, -0.25, 0, 88, 0.5, 70, floor);
  box(0, 13, 0, 88, 0.4, 70, dark);
  box(0, 0.6, -35, 88, 1.2, 1, wall);
  box(0, 12, -35, 88, 2, 1, wall);
  world.colliders.push({ x: 0, z: -35, w: 44, d: 0.9 });
  box(-44, 6, 0, 1, 12, 70, wall, true);
  box(44, 6, 0, 1, 12, 70, wall, true);
  box(0, 6, 35, 88, 12, 1, wall, true);
  // A panoramic window and an animated city outside the atrium.
  for (let x = -35; x <= 35; x += 10) {
    box(
      x,
      6,
      -34.35,
      9,
      8,
      0.12,
      new THREE.MeshPhysicalMaterial({
        color: "#5592bd",
        transparent: true,
        opacity: 0.12,
        metalness: 0.2,
        roughness: 0.1,
      }),
    );
    box(x - 4.8, 6, -34, 0.18, 11, 0.4, dark);
  }
  for (let i = 0; i < 50; i++) {
    const x = -100 + i * 4,
      h = 8 + ((i * 17) % 30),
      z = -48 - (i % 5) * 6;
    box(x, h / 2 - 5, z, 2.5, h, 3, mat(i % 3 ? "#14283c" : "#213d55"));
    for (let j = 1; j < h / 2; j++)
      box(x, j * 2 - 5, z + 1.55, 1.3, 0.08, 0.03, j % 3 ? cyan : purple);
  }
  for (let x = -40; x <= 40; x += 8) {
    box(x, 0.015, 0, 0.035, 0.025, 66, white);
    box(x, 12.65, 0, 0.3, 0.05, 67, dark);
    box(x, 12.6, -5, 0.06, 0.04, 40, cyan);
  }
  for (let z = -32; z < 35; z += 4) box(0, 0.02, z, 84, 0.03, 0.025, white);
  // Recessed floor plates and overhead structural ribs give the atrium scale.
  for (let x = -36; x <= 36; x += 12)
    for (let z = -24; z <= 24; z += 12) {
      box(x, 0.024, z, 10.8, 0.025, 10.8, mat("#1c2939"));
      box(x - 5.2, 0.048, z, 0.07, 0.02, 7, cyan);
      box(x + 5.2, 0.048, z, 0.07, 0.02, 7, purple);
    }
  for (let z = -28; z < 34; z += 12) {
    box(0, 11.9, z, 85, 0.55, 0.65, wall);
    for (const x of [-19, 19]) {
      box(x, 11.5, z, 8, 0.08, 2, white);
      box(x, 11.4, z, 7, 0.03, 0.5, cyan);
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
      box(x + 0.67, 5, z, 0.04, 9, 1.1, cyan);
      box(x - 0.67, 5, z, 0.04, 9, 1.1, purple);
      box(x, 10.4, z, 3, 0.35, 3, dark);
    }
  // Floating rift installation: central showpiece, with a clear walkable ring around it.
  const platform = new THREE.Mesh(
    new THREE.CylinderGeometry(4.5, 4.8, 0.35, 64),
    dark,
  );
  platform.position.set(4, 0.175, -8);
  scene.add(platform);
  world.colliders.push({ x: 4, z: -8, w: 4.7, d: 4.7 });
  for (const r of [3.4, 4.4]) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.035, 8, 100),
      cyan,
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(4, 0.38, -8);
    scene.add(ring);
  }
  const portal = new THREE.Group();
  portal.position.set(4, 5.1, -8);
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.8 + i * 0.16, 0.065, 8, 80),
      i % 2 ? purple : cyan,
    );
    ring.rotation.set(i * 0.6, i * 0.4, 0);
    portal.add(ring);
  }
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.3, 1),
    new THREE.MeshStandardMaterial({
      color: "#141523",
      metalness: 0.9,
      roughness: 0.12,
      emissive: "#713bba",
      emissiveIntensity: 0.4,
    }),
  );
  portal.add(core);
  scene.add(portal);
  world.portal = portal;
  text("RIFT", 4, 10, -8, 4.7, "#d2f9ff");
  text("N E X U S   / /   S E C T O R   0 7", 4, 8.6, -8, 0.65);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2,
      shard = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.12, 0),
        i % 2 ? cyan : purple,
      );
    shard.position.set(
      4 + Math.cos(a) * 3.8,
      4 + Math.sin(a * 3),
      -8 + Math.sin(a) * 3.8,
    );
    scene.add(shard);
    world.decor.push(shard);
  }
  // Distinct shop wing and the illuminated main entrance.
  for (const z of [-19, 10]) {
    box(-29, 4.3, z, 1, 8.6, 12, wall, true);
    box(-29, 8.8, z, 3, 0.3, 14, dark);
  }
  text("NEXUS EXCHANGE", -34, 7, -8, 1.6, "#b693ff");
  text("SHOP", -24, 9, 4, 2.1, "#b693ff");
  text("BATTLE PASS", -36, 6, 20, 1.3, "#ffe4a1");
  text("01 / AFTERLIGHT", -36, 4.7, 20, 0.6, "#ffffff");
  const addDisplay = (name, skin, x, z, label, color) => {
    box(x, 0.5, z, 3, 1, 2.4, dark, true);
    box(x, 1.02, z, 2.8, 0.035, 2.2, mat(color, 2));
    const weapon = buildWeapon(name, skin);
    weapon.position.set(x, 2.3, z);
    weapon.rotation.y = 0.7;
    weapon.scale.setScalar(1.5);
    scene.add(weapon);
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
    text(label, x, 3, z, 0.75, color);
    world.stations.push({ label, page, x, z });
  };
  station("EXCHANGE", "shop", -26, 3, "#bd8aff");
  station("SEASON TERMINAL", "pass", -36, 22, "#ffe1a0");
  station("ARCHIVE", "collection", 18, -26);
  station("LOADOUT", "inventory", 32, 15);
  station("TRADE SIMULATION", "trade", -15, 24, "#ffb888");
  const npc = (x, z, label, page) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.28, 1.1, 8),
      white,
    );
    torso.position.y = 1.15;
    g.add(torso);
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.27, 1), cyan);
    head.position.y = 1.95;
    g.add(head);
    for (const s of [-1, 1]) {
      const leg = box(x + s * 0.2, 0.35, z, 0.19, 0.7, 0.2, dark);
      const arm = box(x + s * 0.5, 1.1, z, 0.15, 0.85, 0.18, wall);
    }
    scene.add(g);
    text(label, x, 2.6, z, 0.6);
    world.stations.push({ label, page, x, z });
  };
  npc(-20, 8, "NOVA / SHOP CONCIERGE", "shop");
  npc(25, 7, "RANGE OFFICER", "practice");
  // Side gate slides open when approached, triggering the connected range.
  box(29, 5, -4, 12, 0.6, 1, wall);
  for (const x of [23.3, 34.7]) box(x, 2.5, -4, 0.5, 5, 1, wall, true);
  text("PRACTICE RANGE", 29, 6.2, -4, 1.5);
  text("ALL WEAPONS / FREE ACCESS", 29, 5.4, -4, 0.5);
  for (const side of [-1, 1]) {
    const door = box(29 + side * 2.7, 2.5, -4, 5.3, 4.8, 0.4, dark);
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
  for (const x of [-36, 0, 30]) {
    const light = new THREE.PointLight(
      x === 0 ? 0x9659ff : 0x3acfff,
      35,
      28,
      2,
    );
    light.position.set(x, 7, 0);
    scene.add(light);
  }
  // Range: five collision-aware lanes, stationary dummies, close melee dummy and free armory.
  box(100, -0.25, 0, 60, 0.5, 60, floor);
  box(100, 7, -30, 60, 14, 1, wall, true);
  box(70, 7, 0, 1, 14, 60, wall, true);
  box(130, 7, 0, 1, 14, 60, wall, true);
  box(100, 13, 0, 60, 0.3, 60, dark);
  box(100, 6, 30, 60, 12, 1, wall, true);
  for (let lane = 0; lane < 5; lane++) {
    const x = 76 + lane * 12;
    for (const z of [-15, 0]) box(x, 1.25, z, 0.18, 2.5, 22, dark, true);
    box(x, 0.08, -5, 0.12, 0.06, 44, cyan);
    text(`0${lane + 1}`, x + 6, 5, -29, 1.5);
    for (const z of [-22, -9, 4]) world.createTarget(x + 6, z);
  }
  world.createTarget(100, 15);
  text("NEXUS / PRACTICE", 100, 9, -29, 3);
  text("PRECISION IS A CHOICE.", 100, 6.8, -29, 1);
  station("ARMORY / Q", "armory", 78, 23);
  station("RETURN TO NEXUS", "home", 121, 23);
  for (let z = -25; z < 30; z += 5) {
    box(100, 0.025, z, 58, 0.03, 0.025, white);
    box(100, 12.7, z, 48, 0.05, 0.15, cyan);
    for (const x of [70.7, 129.3]) {
      box(x, 4, z, 0.15, 6, 3.8, dark);
      box(x, 7, z, 0.2, 0.09, 3.8, purple);
    }
  }
  world.rangeSpawn = new THREE.Vector3(100, 1.7, 20);
  const rangeLight = new THREE.PointLight(0x55bfff, 100, 65, 1.5);
  rangeLight.position.set(100, 9, 14);
  scene.add(rangeLight);
  // Static boxes share one draw call per material. Doors and display models stay animated.
  const batches = new Map(),
    doors = new Set(world.doors.map((d) => d.mesh));
  for (const mesh of [...scene.children])
    if (
      mesh.isMesh &&
      mesh.geometry.type === "BoxGeometry" &&
      !doors.has(mesh)
    ) {
      const id = mesh.material.uuid + mesh.castShadow;
      if (!batches.has(id)) batches.set(id, []);
      batches.get(id).push(mesh);
    }
  for (const meshes of batches.values()) {
    const batch = new THREE.InstancedMesh(
        new THREE.BoxGeometry(),
        meshes[0].material,
        meshes.length,
      ),
      matrix = new THREE.Matrix4();
    meshes.forEach((mesh, i) => {
      const p = mesh.geometry.parameters;
      mesh.updateMatrix();
      matrix
        .copy(mesh.matrix)
        .scale(new THREE.Vector3(p.width, p.height, p.depth));
      batch.setMatrixAt(i, matrix);
      scene.remove(mesh);
      mesh.geometry.dispose();
    });
    batch.receiveShadow = true;
    batch.castShadow = meshes[0].castShadow;
    batch.computeBoundingSphere();
    scene.add(batch);
  }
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
  world.portal.rotation.y = t * 0.12;
  world.portal.children.forEach((c, i) => {
    if (i < 3) c.rotation.z = t * (i % 2 ? 0.2 : -0.2);
  });
  for (const d of world.displays) {
    d.rotation.y = t * 0.3;
    d.position.y = 2.3 + Math.sin(t) * 0.07;
    animateWeapon(d, t);
  }
  world.decor.forEach((d, i) => {
    d.rotation.y = t + i;
    d.position.y = 4 + Math.sin(t + i) * 1.4;
  });
  for (const d of world.doors) {
    const near = world.position.distanceTo(new THREE.Vector3(29, 1.7, -1)) < 9;
    d.open = THREE.MathUtils.damp(d.open, near ? 1 : 0, 6, dt);
    d.mesh.position.x = d.baseX + d.side * d.open * 4.8;
  }
}
