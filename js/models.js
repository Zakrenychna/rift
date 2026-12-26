import * as THREE from "../node_modules/three/build/three.module.js";
import { hash, colors, rarity, collections } from "./data.js";
import { getWeapon } from "./weaponData.js";
export { THREE };
const textureCache = new Map();
function textureFor(skin) {
  const id = skin?.id || "stock";
  if (textureCache.has(id)) return textureCache.get(id);
  const seed = hash(id),
    canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!skin) {
    // Milled, worn gunmetal for the standard finish. Painted skins retain
    // their individual patterns and animated components.
    const img = ctx.createImageData(128,128);
    let n = 827;
    for (let i=0;i<img.data.length;i+=4) {
      n = (Math.imul(n,1664525) + 1013904223) >>> 0;
      const value = 177 + (n>>>26) + 8*Math.sin(i/512);
      img.data[i] = img.data[i+1] = img.data[i+2] = value;
      img.data[i+3] = 255;
    }
    ctx.putImageData(img,0,0);
    for (let i=0;i<110;i++) {
      ctx.fillStyle = i%3 ? "#1e232625" : "#ffffee46";
      ctx.fillRect((i*57)%128,(i*37)%128,2+i%21,.6);
    }
    ctx.strokeStyle = "#fdf4e690";
    ctx.strokeRect(.6,.6,127,127);
  } else {
    ctx.fillStyle = "#c8ccd1";
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = "#343e52";
    ctx.lineWidth = 1;
    for (let i = 0; i < 18; i++) {
      const x = (seed * (i + 1)) % 127,
        y = ((seed >> 4) * (i + 3)) % 127;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 128);
      ctx.moveTo(0, y);
      ctx.lineTo(128, y);
      ctx.stroke();
    }
    ctx.strokeStyle = "#f4faff";
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(0, i * 32 + (seed % 15));
      ctx.lineTo(50, i * 32 + 15);
      ctx.lineTo(90, i * 32);
      ctx.lineTo(128, i * 32);
      ctx.stroke();
    }
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  textureCache.set(id, t);
  return t;
}
// Collapse rigid meshes by material. The magazine and all moving attachments
// stay independent so switching, inspections and reloads still work.
function mergeWeaponParts(group) {
  const batches = new Map();
  for (const part of [...group.children]) {
    if (!part.isMesh || part.userData.magazine) continue;
    part.updateMatrix();
    const geometry = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry;
    geometry.applyMatrix4(part.matrix);
    if (!batches.has(part.material)) batches.set(part.material,[]);
    batches.get(part.material).push(geometry);
    group.remove(part);
  }
  for (const [material,parts] of batches) {
    const merged = new THREE.BufferGeometry();
    for (const attr of ["position","normal","uv"]) {
      const data = parts.map(g => g.attributes[attr].array);
      const buffer = new Float32Array(data.reduce((n,a) => n+a.length,0));
      let offset = 0;
      for (const a of data) {
        buffer.set(a,offset);
        offset += a.length;
      }
      merged.setAttribute(attr,new THREE.BufferAttribute(buffer,attr==="uv"?2:3));
    }
    const mesh = new THREE.Mesh(merged,material);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
}

export function buildWeapon(name, skin) {
  const cfg = getWeapon(name),
    seed = skin?.seed || hash(name),
    tier = rarity.indexOf(skin?.rarity || "Common"),
    collection = collections.find((c) => c.name === skin?.collection);
  const accent = new THREE.Color(
    collection?.color || colors[skin?.rarity] || cfg.color,
  );
  if (skin && !collection && tier < 5)
    accent.setHSL((seed % 360) / 360, 0.7, 0.6);
  const material = new THREE.MeshStandardMaterial({
    color:
      collection?.name === "ASCENSION"
        ? "#f0ecdf"
        : tier >= 7
          ? "#262331"
          : skin ? "#48566a" : "#777871",
    metalness: 0.8,
    roughness: skin ? 0.25 + (seed % 20) / 100 : .56,
    map: textureFor(skin),
  });
  const glow = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 0.65,
    roughness: 0.22,
    metalness: 0.6,
  });
  const black = new THREE.MeshStandardMaterial({
    color: "#353939",
    metalness: .48,
    roughness: .58,
    map: textureFor(),
  });
  const white = new THREE.MeshStandardMaterial({
    color: skin ? "#becdd6" : "#a3a195",
    map: textureFor(),
    metalness: 0.85,
    roughness: 0.2,
  });
  const group = new THREE.Group();
  group.userData = {
    cfg,
    skin,
    parts: [],
    muzzle: new THREE.Vector3(0, 0, -1.2),
  };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const box = (x, y, z, w, h, d, mat = material) =>
    add(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
  const cylinder = (x, y, z, r, h, mat = material) =>
    add(new THREE.CylinderGeometry(r, r, h, 12), mat, x, y, z, Math.PI / 2);
  const ring = (x, y, z, r, mat = glow) =>
    add(new THREE.TorusGeometry(r, 0.025, 8, 32), mat, x, y, z);
  const blade = (x, y, z, length, angle = 0) => {
    const b = add(
      new THREE.ConeGeometry(0.12, length, 3),
      white,
      x,
      y,
      z,
      Math.PI / 2,
      angle,
    );
    ring(x, y, z, 0.13);
    return b;
  };
  const m = cfg.model;
  if (cfg.type === "utility") {
    const core = add(new THREE.IcosahedronGeometry(0.21, 1), glow, 0, 0, -0.3);
    core.userData.spin = true;
    if (["wall", "barrier"].includes(m)) {
      box(0, 0, -0.3, 0.65, 0.25, 0.2);
      box(0, 0.1, -0.3, 0.7, 0.04, 0.24, glow);
    } else if (["beacon", "rift", "scanner", "mine"].includes(m)) {
      cylinder(0, -0.1, -0.3, 0.28, 0.15);
      ring(0, 0, -0.42, 0.25);
    } else
      for (let i = 0; i < 3; i++) {
        const r = ring(0, 0, -0.3, 0.3 + i * 0.045);
        r.rotation.y = (i * Math.PI) / 3;
        r.userData.spin = true;
      }
    if (["drone", "barrier", "decoy"].includes(m))
      for (const side of [-1, 1]) {
        box(side * 0.37, 0, -0.3, 0.3, 0.07, 0.12);
        cylinder(side * 0.49, 0, -0.3, 0.12, 0.03, glow);
      }
  } else if (cfg.type === "melee" || m === "dagger") {
    if (m === "butterfly") {
      const violet = new THREE.MeshStandardMaterial({
        color: "#c45bff", emissive: "#8b19ff", emissiveIntensity: 1.8,
        metalness: 0.72, roughness: 0.18,
      });
      const orchid = new THREE.MeshStandardMaterial({
        color: "#f2a0ff", emissive: "#d84aff", emissiveIntensity: 1.5,
        metalness: 0.65, roughness: 0.2,
      });
      const bladeAssembly = new THREE.Group();
      bladeAssembly.position.set(0, -0.04, -0.48);
      group.add(bladeAssembly);
      const bladePiece = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.62, 0.045), violet);
      bladePiece.position.y = 0.33;
      bladeAssembly.add(bladePiece);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.054, 0.19, 4), orchid);
      tip.position.y = 0.72;
      bladeAssembly.add(tip);
      for (const side of [-1, 1]) {
        const edge = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.5, 0.052), orchid);
        edge.position.set(side * 0.038, 0.34, 0);
        bladeAssembly.add(edge);
      }
      const pivots = [];
      for (const side of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.07, -0.22, -0.48);
        group.add(pivot);
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.48, 0.09), black);
        handle.position.y = 0.2;
        pivot.add(handle);
        const inlay = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.31, 0.096), violet);
        inlay.position.set(side * 0.012, 0.2, 0);
        pivot.add(inlay);
        const pommel = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 8, 20), orchid);
        pommel.position.y = 0.43;
        pivot.add(pommel);
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.11, 12), orchid);
        pin.rotation.z = Math.PI / 2;
        pivot.add(pin);
        pivots.push(pivot);
      }
      group.userData.butterflyPivots = pivots;
      group.userData.specialMaterials = [violet, orchid];
    } else if (["hammer", "fists", "hatchets"].includes(m)) {
      for (const side of m === "hammer" ? [1] : [-1, 1]) {
        const x = side * 0.25;
        box(x, -0.22, -0.3, 0.09, 0.5, 0.1, black);
        if (m === "fists") {
          box(x, 0, -0.4, 0.28, 0.2, 0.25);
          for (let j = 0; j < 4; j++)
            box(x - 0.1 + j * 0.065, 0.1, -0.51, 0.05, 0.06, 0.09, glow);
        } else {
          box(x, 0.12, -0.35, m === "hammer" ? 0.65 : 0.36, 0.28, 0.3);
          box(x, 0.12, -0.51, 0.4, 0.13, 0.03, glow);
        }
      }
    } else if (m === "whip") {
      box(0, -0.1, -0.2, 0.12, 0.5, 0.15);
      const pts = Array.from(
        { length: 24 },
        (_, i) =>
          new THREE.Vector3(
            Math.sin(i * 0.45) * 0.16,
            i * 0.035,
            -0.3 - i * 0.04,
          ),
      );
      add(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3(pts),
          40,
          0.025,
          6,
          false,
        ),
        glow,
        0,
        0,
        0,
      );
    } else {
      for (const side of ["blades"].includes(m) ? [-1, 1] : [0]) {
        const x = side * 0.28;
        box(x, -0.2, -0.2, 0.09, 0.4, 0.12, black);
        blade(x, 0.18, -0.55, m === "lance" ? 1.9 : 1.05);
        box(x, -0.02, -0.3, 0.32, 0.05, 0.1, glow);
        if (m === "scythe") blade(x + 0.25, 0.65, -0.3, 0.85, Math.PI / 2);
      }
    }
  } else {
    const small = cfg.type === "secondary",
      len = small ? 0.52 : 0.9;
    // Chamfered receiver, steel muzzle collar and raised sight rail.
    const body = cylinder(0,0,-.35,.134,len);
    body.scale.z = .9;
    box(0,-.036,-.35,.232,.154,len*.98);
    box(0, -0.23, -0.12, 0.14, 0.36, 0.21, black);
    const mag = box(0, -0.24, -0.4, 0.14, 0.32, 0.23);
    mag.userData.magazine = true;
    cylinder(0, 0.02, -0.35 - len / 2, 0.065, small ? 0.5 : 0.8, black);
    const muzzle = small ? -.85 : -1.2;
    cylinder(0,.02,muzzle+.045,.082,.16,black);
    cylinder(0,.02,muzzle+.1,.085,.02,white);
    cylinder(0,.02,muzzle-.018,.083,.012,glow);
    group.userData.muzzle.z = muzzle-.05;
    box(0,.125,-.35,.144,.038,len*.91,black);
    const teeth = small ? 9 : 16;
    for (let j=0;j<teeth;j++)
      box(0,.154,-.35+(j-(teeth-1)/2)*.049,.152,.021,.029,material);
    for (const side of [-1,1]) {
      const x = side*.12;
      box(x,.004,-.36,.034,.134,len*.76);
      box(x*1.15,.029,-.33,.009,.023,len*.57,black);
      for (let j=0;j<(small?3:6);j++) {
        const z = -.35-len*.33+j*.059;
        box(x*1.17,-.028,z,.012,.055,.035,black).rotation.x = -.22;
      }
      for (const z of [-.35-len*.34,-.35+len*.34])
        add(new THREE.CylinderGeometry(.017,.017,.014,6),white,x*1.15,.046,z,0,0,Math.PI/2);
      box(side*.125,.016,-.16,.038,.019,.092,glow);
    }
    // An open notch on sidearms and a hooded optic on service rifles.
    if (small) {
      for (const s of [-1,1]) box(s*.047,.186,-.16,.036,.055,.056,black);
      box(0,.187,-.56,.024,.058,.042,black);
    } else {
      box(0,.18,-.15,.195,.046,.19,black);
      if (!["rail","crossbow"].includes(m)) {
        for (const sign of [-1,1]) {
          box(.084*sign,.253,-.14,.022,.136,.084,black).rotation.z=sign*.12;
          box(.072*sign,.325,-.14,.017,.044,.084,material).rotation.z=sign*.63;
          box(.078*sign,.211,-.096,.022,.009,.008,white);
        }
        box(0,.341,-.14,.126,.019,.084,black);
        box(0,.266,-.164,.009,.009,.008,glow);
        add(new THREE.CylinderGeometry(.033,.033,.043,12),material,-.103,.228,-.134,0,0,Math.PI/2);
      }
      cylinder(0,.018,.21,.08,.36,black);
      box(0,-.032,.26,.174,.178,.287,black);
      box(0,.054,.249,.187,.067,.244,material);
      for (let j=0;j<6;j++) box(0,.084,.16+j*.033,.164,.014,.014,black);
      box(0,-.054,.396,.183,.258,.044,black).rotation.x=-.13;
      box(0,-.058,.416,.135,.198,.023,material).rotation.x=-.13;
      for (const side of [-1,1]) {
        box(side*.089,-.034,.27,.012,.053,.184,material);
        box(side*.095,.019,.3,.008,.014,.095,white);
      }
    }
    if (cfg.name === "Cryo Rifle") {
      cylinder(-0.19, 0, -0.45, 0.065, 0.4, glow);
      cylinder(0.19, 0, -0.45, 0.065, 0.4, glow);
    }
    if (cfg.name === "Thunderbolt") {
      box(0, 0.28, -0.65, 0.05, 0.12, 0.24, glow);
      box(0, 0.3, -0.65, 0.25, 0.035, 0.2, white);
    }
    if (cfg.name === "Photon Rifle") {
      for (const z of [-.71,-.95]) box(0,.019,z,.361,.11,.068,black);
      for (const side of [-1, 1]) {
        box(side*.18,.02,-.85,.055,.147,.41,material);
        box(side*.209,.04,-.86,.01,.022,.33,black);
        for (let j=0;j<5;j++) box(side*.209,-.012,-.98+j*.066,.012,.042,.028,black);
      }
    }
    if (["rail", "crossbow"].includes(m)) {
      box(0,.197,-.395,.09,.11,.24,black);
      cylinder(0,.271,-.4,.068,.36);
      for (const z of [-.575,-.49,-.31,-.227])
        cylinder(0,.271,z,.082,.043,black);
      cylinder(0,.271,-.599,.064,.012,glow);
      cylinder(0,.271,-.204,.059,.008,white);
      cylinder(0,.271,-.198,.051,.008,black);
      add(new THREE.CylinderGeometry(.038,.038,.059,16),black,0,.342,-.403);
      add(new THREE.CylinderGeometry(.036,.036,.058,16),material,-.071,.271,-.403,0,0,Math.PI/2);
    }
    if (["shotgun", "dual"].includes(m)) {
      cylinder(0.14, 0.02, -0.8, 0.07, 0.7, black);
      ring(0.14, 0.02, -1.16, 0.08);
    }
    if (["cannon", "heavy", "coil", "orb", "portal"].includes(m)) {
      const radius = m === "heavy" ? 0.2 : 0.17;
      for (let i = 0; i < 4; i++) ring(0, 0, -0.45 - i * 0.16, radius);
      if (m === "orb" || m === "portal") {
        add(new THREE.SphereGeometry(0.15, 16, 12), glow, 0, 0, -0.82);
      }
      if (m === "heavy")
        for (let i = 0; i < 6; i++)
          cylinder(Math.cos(i) * 0.15, Math.sin(i) * 0.15, -0.9, 0.04, 0.7);
    }
    if (m === "revolver") {
      cylinder(0, 0, -0.32, 0.16, 0.22);
      box(0, 0.17, -0.25, 0.06, 0.05, 0.1, glow);
    }
    if (m === "boomerang" || m === "crossbow") {
      for (const side of [-1, 1]) {
        const arm = box(side * 0.3, 0, -0.7, 0.55, 0.07, 0.12, glow);
        arm.rotation.y = side * 0.5;
      }
    }
    if (cfg.name === "Pulse SMG") {
      box(0,.24,-.52,.12,.09,.45,glow);
      cylinder(-.2,.02,-.46,.06,.45,black);cylinder(.2,.02,-.46,.06,.45,black);
    } else if (cfg.name === "Bunker Buster") {
      cylinder(0,.02,-1.02,.16,.8,black);
      ring(0,.02,-1.34,.17,glow);
      box(0,-.12,.15,.26,.35,.38,glow);
    } else if (cfg.name === "Arc Shotgun") {
      for (const side of [-1,0,1]) {
        cylinder(side*.13,.035,-.87,.065,.8,black);
        ring(side*.13,.035,-1.28,.072,glow);
      }
      box(0,.27,-.64,.42,.08,.28,glow);
    } else if (cfg.name === "Plasma LMG") {
      cylinder(0,-.28,-.42,.24,.48,black);
      ring(0,-.28,-.67,.25,glow);
      box(0,.28,-.54,.42,.1,.52,black);
    }
  }
  if (cfg.type === "primary" || cfg.type === "secondary") mergeWeaponParts(group);
  // Distinct seeded geometry is attached to shared model families, independent of weapon stats.
  if (skin) {
    const count = 2 + (seed % 5);
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1;
      const z = -0.2 - (i / count) * 0.65;
      let p;
      switch (seed % 4) {
        case 0:
          p = add(
            new THREE.OctahedronGeometry(0.06 + (seed % 5) * 0.008),
            glow,
            side * 0.17,
            0.11,
            z,
          );
          p.scale.y = 1.8;
          break;
        case 1:
          p = box(side * 0.15, 0.1, z, 0.04, 0.17, 0.1, white);
          p.rotation.z = side * 0.35;
          break;
        case 2:
          p = ring(0, 0, z, 0.17);
          p.rotation.y = 0.2;
          break;
        default:
          p = box(side * 0.16, 0.12, z, 0.06, 0.06, 0.18, glow);
      }
      if (tier >= 5) {
        p.userData.orbit = (i / count) * Math.PI * 2;
        p.userData.origin = p.position.clone();
      }
    }
    if (tier >= 3) {
      const core = add(
        new THREE.IcosahedronGeometry(0.07, 1),
        glow,
        0,
        0.23,
        -0.35,
      );
      core.userData.spin = true;
    }
    if (tier >= 6 || skin.name === "THE LAST ARTIFACT")
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2,
          p = add(
            new THREE.TetrahedronGeometry(0.065),
            i % 2 ? white : glow,
            Math.cos(a) * 0.32,
            Math.sin(a) * 0.32,
            -0.55,
          );
        p.userData.orbit = a;
        p.userData.origin = p.position.clone();
      }
  }
  group.userData.materials = [material, glow, black, white, ...(group.userData.specialMaterials || [])];
  return group;
}
export function animateWeapon(group, t) {
  if (group.userData.butterflyPivots) {
    const progress = THREE.MathUtils.clamp((t - (group.userData.drawStart ?? t)) / 0.58, 0, 1);
    const flourish = Math.sin(progress * Math.PI * 4) * (1 - progress) * 1.15;
    group.userData.butterflyPivots.forEach((pivot, i) => {
      pivot.rotation.z = (i ? -1 : 1) * (progress >= 1 ? 0 : Math.PI * 0.82 * (1 - progress) + flourish);
    });
  }
  for (const p of group.children) {
    if (p.userData.spin) {
      p.rotation.y = t;
      p.rotation.z = t * 0.5;
    }
    if (p.userData.origin) {
      const o = p.userData.origin,
        a = p.userData.orbit;
      p.position.set(
        o.x + Math.sin(t + a) * 0.025,
        o.y + Math.cos(t * 1.3 + a) * 0.04,
        o.z,
      );
      p.rotation.y = t * 0.5 + a;
    }
  }
  const glow = group.userData.materials?.[1];
  if (glow) {
    glow.emissiveIntensity = 0.65 + Math.sin(t * 2) * 0.2;
    if (group.userData.skin?.collection === "PRISMATIC") {
      glow.color.setHSL((t * 0.08) % 1, 0.8, 0.55);
      glow.emissive.copy(glow.color);
    }
  }
}
export function disposeModel(group) {
  group.traverse((o) => o.geometry?.dispose());
  for (const m of group.userData.materials || []) m.dispose();
}
export function buildCase(index, color) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: "#29333b",
    map: textureFor(),
    metalness: 0.85,
    roughness: 0.28,
  });
  const glow = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 2,
  });
  const box = (x, y, z, w, h, d, m) => {
    const a = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    a.position.set(x, y, z);
    g.add(a);
    return a;
  };
  box(0, -0.1, 0, 1.3, 0.65, 0.8, mat);
  const lid = box(0, 0.28, 0, 1.35, 0.13, 0.85, mat);
  lid.userData.lid = true;
  for (const x of [-0.5, 0.5]) box(x, -0.02, 0.42, 0.07, 0.65, 0.035, glow);
  for (let i = 0; i < (index % 5) + 1; i++)
    box(-0.3 + i * 0.15, 0, 0.43, 0.07, 0.11, 0.04, glow);
  box(0, 0.36, 0, 1.1, 0.025, 0.1, glow);
  g.userData.materials = [mat, glow];
  return g;
}
