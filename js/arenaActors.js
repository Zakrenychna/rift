import { THREE } from "./models.js";

// Combine the small armor details into solid parts. The head, body and both
// legs remain separate direct children for picking and hip animation.
function part(group, material, head = false) {
  const positions = [], normals = [], colors = [];
  const transform = new THREE.Object3D();
  function add(geometry, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    const rgb = new THREE.Color(color);
    transform.position.set(x, y, z);
    transform.rotation.set(rx, ry, rz);
    transform.updateMatrix();
    geometry.applyMatrix4(transform.matrix);
    const data = geometry.index ? geometry.toNonIndexed() : geometry;
    positions.push(...data.attributes.position.array);
    normals.push(...data.attributes.normal.array);
    for (let i = 0; i < data.attributes.position.count; i++) colors.push(rgb.r, rgb.g, rgb.b);
  }
  function box(w, h, d, ...args) {
    add(new THREE.BoxGeometry(w, h, d), ...args);
  }
  function shell(top, base, h, ...args) {
    add(new THREE.CylinderGeometry(top, base, h, 8), ...args);
  }
  function build(x = 0, y = 0) {
    const geometry = new THREE.BufferGeometry();
    for (const [name, values] of [["position", positions], ["normal", normals], ["color", colors]])
      geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, 3));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.position.set(x, y, 0);
    mesh.userData.head = head;
    group.add(mesh);
    return mesh;
  }
  return { add, box, shell, build };
}

export function makeArenaBot(team) {
  const group = new THREE.Group();
  const suit = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .54, metalness: .19, flatShading: true,
  });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const dark = "#172234", metal = "#63819a", white = "#d9ebff";
  const armor = team ? "#ce3452" : "#208dcc";
  const accent = team ? "#ff446f" : "#37ecff";
  const chest = part(group, suit);
  const lights = part(group, glow);
  const head = part(group, suit, true);
  const visor = part(group, glow, true);

  chest.shell(.31, .29, .45, dark, 0, 1.07, 0);
  chest.shell(.29, .33, .13, metal, 0, .96, 0);
  chest.shell(.44, .29, .46, armor, 0, 1.4, 0);
  chest.shell(.35, .42, .1, dark, 0, 1.65, 0);
  chest.shell(.18, .22, .15, metal, 0, 1.72, 0);
  chest.box(.43, .56, .22, dark, 0, 1.35, -.33);
  head.add(new THREE.IcosahedronGeometry(.28, 1), dark, 0, 1.99, 0);
  head.shell(.19, .293, .14, armor, 0, 2.125, 0);
  head.shell(.25, .207, .14, metal, 0, 1.887, .02);
  head.box(.43, .14, .16, dark, 0, 2, .19);
  visor.box(.38, .07, .06, accent, 0, 2, .265);
  visor.box(.15, .026, .02, white, 0, 2, .293);
  visor.box(.19, .037, .04, accent, 0, 2.07, -.262);

  const legs = [];
  for (const side of [-1, 1]) {
    head.box(.069, .19, .16, armor, side*.246, 1.975, -.012);
    chest.box(.31, .18, .13, white, side*.16, 1.51, .306, 0, side*.3, side*.2);
    lights.box(.26, .046, .05, accent, side*.146, 1.42, .366, 0, side*.3, side*.21);
    lights.box(.065, .38, .05, accent, side*.128, 1.39, -.432);
    // Segment each arm into a shoulder cap, elbow joint and bracer.
    chest.shell(.12, .102, .41, dark, side*.45, 1.36, .07, -.3);
    chest.shell(.119, .172, .21, armor, side*.47, 1.565, .018, 0, 0, side*.16);
    lights.box(.055, .07, .24, accent, side*.591, 1.556, .015);
    chest.box(.17, .16, .2, metal, side*.45, 1.155, .138);
    chest.box(.18, .18, .41, armor, side*.34, 1.16, .32, -.16, -side*.55);
    chest.box(.144, .149, .18, dark, side*.214, 1.19, .482);

    const leg = part(group, suit);
    leg.shell(.141, .11, .4, dark, 0, -.18, 0);
    leg.box(.186, .22, .12, metal, 0, -.196, .062);
    leg.box(.209, .153, .192, armor, 0, -.4, .07);
    leg.shell(.119, .081, .35, metal, 0, -.61, -.017, .09);
    leg.shell(.115, .11, .083, armor, 0, -.627, -.017);
    leg.box(.214, .147, .352, dark, 0, -.803, .04);
    legs.push(leg.build(side*.184, .88));
  }
  chest.build();
  lights.build();
  head.build();
  visor.build();
  return { group, legs };
}

// A screen-sized tag stays legible both up close and against the sky. Keep
// depth testing on so solid geometry can occlude it.
export function botNameplate(name, team) {
  const canvas = document.createElement("canvas");
  canvas.width = 240;
  canvas.height = 92;
  const ctx = canvas.getContext("2d");
  const accent = team ? "#ff4463" : "#30e0ff";
  ctx.fillStyle = team ? "#340e1dde" : "#032b41de";
  ctx.fillRect(0, 0, 240, 68);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 63, 240, 5);
  ctx.beginPath();
  ctx.moveTo(94, 66);
  ctx.lineTo(120, 91);
  ctx.lineTo(146, 66);
  ctx.fill();
  ctx.font = "bold 45px Arial";
  ctx.fillStyle = "white";
  ctx.textAlign = "center";
  ctx.fillText(name, 120, 48);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({
    map, sizeAttenuation: false, transparent: true,
    depthWrite: false, toneMapped: false, fog: false,
  }));
  tag.center.y = 0;
  tag.scale.set(.115, .044, 1);
  tag.position.y = 2.36;
  return tag;
}

export function pickupModel({type, color}) {
  const group = new THREE.Group();
  const badge = part(group, new THREE.MeshBasicMaterial({
    vertexColors: true, toneMapped: false,
  }));
  const casing = part(group, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .45,
  }));
  casing.box(.95, .95, .25, "#17263b", 0, 0, 0, 0, 0, Math.PI / 4);
  for (const sign of [-1, 1]) {
    for (const edge of [-1, 1])
      badge.box(.92, .041, .3, color, sign*.32, edge*.32, 0, 0, 0, -sign*edge*Math.PI/4);
  }
  if (type === "health") {
    badge.box(.64, .195, .29, color, 0, 0, 0);
    badge.box(.195, .64, .295, color, 0, 0, 0);
  } else {
    for (const i of [-1,0,1]) badge.box(.112, .454, .29, color, .18*i, 0, 0, 0, 0, -.19);
  }
  badge.build();
  casing.build();
  return group;
}

// The footprint is the exact five-meter scoring radius. Paint the range just
// above the deck and fade the rim toward the top so actors remain readable.
export function captureZone() {
  const color = new THREE.Color("#dce6ff");
  const boundary = new THREE.Mesh(
    new THREE.TorusGeometry(5, .043, 6, 96),
    new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 1.6,
      transparent: true, opacity: .95, depthWrite: false,
    }),
  );
  const add = (geometry, width, height, paint) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    paint(canvas.getContext("2d"));
    const material = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    material.color = boundary.material.color;
    material.forceSinglePass = true;
    boundary.add(new THREE.Mesh(geometry, material));
  };
  add(new THREE.PlaneGeometry(10, 10).translate(0, 0, .09), 512, 512, (ctx) => {
    ctx.translate(256, 256);
    const fill = ctx.createRadialGradient(0, 0, 0, 0, 0, 256);
    fill.addColorStop(0, "#ffffff11");
    fill.addColorStop(.75, "#ffffff20");
    fill.addColorStop(1, "#ffffff50");
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(0, 0, 256, 0, 2*Math.PI);
    ctx.fill();
    ctx.strokeStyle = "#ffffffa0";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = "#ffffffe5";
    for (let i = 0; i < 64; i++) {
      const length = i % 4 === 0 ? 15 : 6;
      ctx.fillRect(-1.5, 248-length, 3, length);
      if (i % 16 === 0) {
        ctx.beginPath();
        ctx.moveTo(-17, 223);
        ctx.lineTo(17, 223);
        ctx.lineTo(0, 204);
        ctx.fill();
      }
      ctx.rotate(Math.PI/32);
    }
  });
  const rim = new THREE.CylinderGeometry(5, 5, .88, 96, 1, true);
  rim.rotateX(-Math.PI/2).translate(0, 0, -.32);
  add(rim, 8, 128, (ctx) => {
    const fade = ctx.createLinearGradient(0, 0, 0, 128);
    fade.addColorStop(0, "#ffffff00");
    fade.addColorStop(.75, "#ffffff30");
    fade.addColorStop(1, "#ffffff64");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 8, 128);
  });
  boundary.rotation.x = Math.PI/2;
  boundary.position.set(200, .12, 0);
  boundary.visible = false;
  return boundary;
}
