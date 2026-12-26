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
    add(new THREE.CylinderGeometry(top, base, h, 12), ...args);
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
    vertexColors: true, roughness: .78, metalness: .12,
  });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const dark = "#262b2c", metal = "#5d625e", webbing = "#7b786b";
  const armor = team ? "#78483e" : "#3d5763";
  const accent = team ? "#ed6054" : "#59bfdf";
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
  // Layered plate carrier, back panel, belt and headset.
  chest.box(.5,.44,.16,metal,0,1.35,-.36);
  chest.box(.37,.28,.12,dark,0,1.32,-.45);
  for (let i=0;i<4;i++) {
    chest.box(.38,.025,.014,webbing,0,1.2+.07*i,-.516);
    chest.box(.46,.026,.08,metal,0,1.22+.057*i,.319);
  }
  chest.box(.1,.25,.095,dark,-.29,1.56,-.28);
  chest.box(.014,.28,.014,metal,-.29,1.82,-.28);
  chest.box(.17,.087,.043,webbing,0,.965,.34);
  head.add(new THREE.SphereGeometry(.253,18,12), dark, 0, 1.975, 0);
  head.add(new THREE.SphereGeometry(.269,18,9,0,Math.PI*2,0,Math.PI*.45), metal, 0, 2.006, 0);
  head.shell(.245,.273,.067,armor,0,2.097,0);
  head.box(.158,.1,.076,metal,0,2.144,.228);
  head.shell(.25, .207, .14, metal, 0, 1.887, .02);
  head.box(.43, .14, .16, dark, 0, 2, .19);
  head.box(.38,.105,.074,"#141a1c",0,2,.26);
  visor.box(.32,.015,.012,accent,0,2.033,.3);
  for (let i=-2;i<=2;i++) head.box(.014,.068,.028,dark,.032*i,1.876,.25);
  visor.box(.19, .037, .04, accent, 0, 2.07, -.262);

  const legs = [];
  for (const side of [-1, 1]) {
    head.box(.069, .19, .16, armor, side*.246, 1.975, -.012);
    chest.box(.09,.32,.12,webbing,side*.223,1.502,.276,-.11,side*.3,-side*.19);
    chest.box(.16,.21,.12,metal,side*.178,1.123,.295);
    chest.box(.172,.067,.14,dark,side*.178,1.178,.323);
    chest.box(.078,.078,.14,webbing,side*.178,1.176,.341);
    chest.box(.174,.184,.11,metal,side*.191,1.027,-.286);
    lights.box(.17, .031, .05, accent, side*.146, 1.42, .366, 0, side*.3, side*.21);
    lights.box(.108, .04, .03, accent, side*.1, 1.535, -.45);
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
    leg.box(.211,.156,.344,dark,0,-.79,.04);
    leg.box(.221,.048,.369,"#151716",0,-.855,.04);
    leg.box(.146,.122,.077,metal,0,-.4,.165);
    for (let i=0;i<3;i++) leg.box(.128,.018,.043,webbing,0,-.676-i*.036,.118);
    leg.box(.074,.204,.172,metal,side*.123,-.173,-.012);
    leg.box(.083,.059,.19,webbing,side*.126,-.101,-.012);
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
  tag.scale.set(.093, .036, 1);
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
  const shell = type === "health" ? "#586756" : "#726346";
  const rubber = "#242b2c";
  casing.box(1.1,.58,.66,shell,0,.325,0);
  casing.box(1.14,.13,.7,rubber,0,.6,0);
  casing.box(1.09,.067,.66,shell,0,.69,0);
  casing.box(1.14,.08,.7,rubber,0,.045,0);
  casing.box(.38,.065,.09,rubber,0,.81,0);
  for (const side of [-1,1]) {
    casing.box(.064,.11,.09,rubber,side*.166,.76,0);
    casing.box(.046,.32,.52,rubber,side*.56,.36,0);
    badge.box(.014,.052,.43,color,side*.585,.45,0);
    for (const sign of [-1,1]) {
      casing.box(.116,.65,.089,rubber,sign*.476,.35,side*.314);
      casing.box(.114,.18,.04,"#939689",sign*.324,.576,side*.354);
      casing.box(.071,.063,.043,rubber,sign*.324,.536,side*.363);
    }
    casing.box(.56,.402,.022,rubber,0,.315,side*.335);
    if (type === "health") {
      badge.box(.32,.102,.03,color,0,.318,side*.352);
      badge.box(.102,.32,.032,color,0,.318,side*.352);
    } else {
      for (const i of [-1,0,1]) {
        badge.box(.071,.201,.03,color,.116*i,.3,side*.351);
        badge.shell(.01,.04,.083,color,.116*i,.436,side*.351);
      }
    }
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
