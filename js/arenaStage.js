import { THREE } from "./models.js";
import { arenaMaps, houseFloorHeight, houseSegments } from "./arenaMaps.js";

const PI = Math.PI;
const ally = "#40dbff", rival = "#ff4666";
const dark = "#192639", steel = "#334358";

// Local deterministic noise keeps the map the same on every visit and does
// not consume the game's random numbers when switching maps.
function sequence(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function texture(width, height, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d"));
  const result = new THREE.CanvasTexture(canvas);
  result.colorSpace = THREE.SRGBColorSpace;
  result.anisotropy = 4;
  return result;
}

// Atmospheric backdrop in camera space. The planet, rings and clouds stay
// fixed on the horizon while the nearby towers have true 3D parallax.
function makeSky(group, name, style) {
  const rng = sequence(713);
  const noise = new THREE.DataTexture(
    Uint8Array.from({ length: 256 * 256 }, () => rng() * 256),
    256, 256, THREE.RedFormat,
  );
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.magFilter = noise.minFilter = THREE.LinearFilter;
  noise.needsUpdate = true;
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      noiseMap: { value: noise },
      horizon: { value: new THREE.Color(style.horizon) },
      sky: { value: new THREE.Color(style.sky) },
      zenith: { value: new THREE.Color(style.zenith) },
      rings: { value: ["nexus", "pillars", "arena", "relay"].includes(name) ? 1 : 0 },
      planetSize: { value: name === "foundry" ? 0.105 : name === "pillars" ? 0.26 : 0.185 },
      time: { value: 0 },
    },
    vertexShader: `
      varying vec3 viewDir;
      void main() {
        viewDir = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
      }`,
    fragmentShader: `
      varying vec3 viewDir;
      uniform vec3 sky, zenith, horizon;
      uniform sampler2D noiseMap;
      uniform float rings, planetSize, time;
      float clouds(vec2 p) {
        vec2 uv = p + vec2(time * 0.0007, 0.);
        return texture2D(noiseMap, uv).r * 0.56
          + texture2D(noiseMap, uv * 2.1).r * 0.27
          + texture2D(noiseMap, uv * 4.5).r * 0.12
          + texture2D(noiseMap, uv * 10.).r * 0.05;
      }
      void main() {
        vec3 d = normalize(viewDir);
        float h = max(0.,d.y);
        vec3 color = mix(horizon, sky, smoothstep(0.02,0.46,h));
        color = mix(color, zenith, smoothstep(0.24,0.85,h));
        vec3 orbit = normalize(vec3(-0.61, 0.395, -1.));
        vec3 right = normalize(cross(orbit, vec3(0.,1.,0.)));
        vec2 p = vec2(dot(d,right),dot(d,cross(right,orbit))) / planetSize;
        p = mat2(0.936,-0.352,0.352,0.936) * p;
        float r = length(p);
        if (dot(orbit,d)>0.) {
          color += horizon * (0.3 * exp(-abs(1.-r)*3.));
          if (r < 1.) {
            vec3 normal = vec3(p, sqrt(max(0.,1.-r*r)));
            float rim = pow(1.-normal.z, 2.);
            float light = smoothstep(-0.48,1.,dot(normal, normalize(vec3(1.,-0.45,0.26))));
            float bands = clouds(vec2(p.x * .017, p.y * .12));
            vec3 planet = mix(zenith, horizon, light * (0.52 + bands * 0.64));
            planet += sky * bands * .17;
            color = mix(color, planet, 0.77) + horizon * rim * 1.4;
          }
          float ringR = length(p*vec2(1.,5.25));
          if (rings>0. && (p.y<0. || r>1.) && ringR>1.19 && ringR<2.22) {
            float bands = smoothstep(1.19,1.6,ringR) * (1.-smoothstep(2.,2.22,ringR));
            bands *= 0.49 + 0.11 * sin(70.*ringR) + 0.22 * sin(40.*ringR);
            if (ringR>1.82 && ringR<1.88) bands = 0.04;
            color = mix(color, vec3(1.,.85,.78), bands);
          }
        }
        float sunDist = distance(d,normalize(vec3(0.87,0.32,-1.)));
        color += vec3(1.,.84,.62) * (0.47 * exp(-sunDist*5.) + (1.-smoothstep(0.043,0.047,sunDist)));
        vec2 uv = d.xz / (h+.13);
        float wisps = clouds(uv*vec2(.022,.049));
        color = mix(color,horizon,smoothstep(.51,.9,wisps) * (1.-smoothstep(.13,.65,h)) * .54);
        gl_FragColor = vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 100;
  group.add(mesh);
  return material.uniforms;
}

// Bake seams, paint, light spill and contact shading into a single floor map.
// Markings line up with the physical structures even when shadows are off.
function floorMap(style) {
  return texture(2048, 2048, (ctx) => {
    const rng = sequence(19);
    ctx.scale(2048 / 56, 2048 / 56);
    ctx.translate(28, 28);
    ctx.fillStyle = style.architecture === "ruins" ? style.deck : "#162031";
    ctx.fillRect(-28, -28, 56, 56);
    if (style.architecture === "ruins") {
      for (let i=0;i<9000;i++) {
        ctx.fillStyle=i%3===0?"#c5a07820":i%3===1?"#1a171522":"#d2b08b18";
        ctx.beginPath();
        ctx.ellipse(rng()*56-28,rng()*56-28,.08+rng()*.45,.035+rng()*.13,rng()*PI,0,PI*2);
        ctx.fill();
      }
      for (const x of [-24,-16,-8,0,8,16,24]) {
        ctx.fillStyle="#a28a6e19";ctx.fillRect(x,-28,.28,56);
      }
    } else for (let z = -28; z < 28; z += 4) {
      for (let x = -28; x < 28; x += 4) {
        ctx.fillStyle = style.deck;
        ctx.fillRect(x + .022, z + .022, 3.956, 3.956);
        ctx.fillStyle = `rgba(12,22,28,${rng() * 0.17})`;
        ctx.fillRect(x, z, 4, 4);
        ctx.fillStyle = "#ffffff48";
        ctx.fillRect(x + .035, z + .035, 3.93, .025);
        ctx.fillRect(x + .035, z + .035, .025, 3.93);
        ctx.fillStyle = "#0a152881";
        for (const a of [.14, 3.86]) {
          for (const b of [.14, 3.86]) ctx.fillRect(x+a-.04, z+b-.04, .08, .08);
        }
        for (let i = 0; i < 6; i++) ctx.fillRect(x + .26 + i * .11, z + .12, .07, .18);
      }
    }
    // Terrain language is painted into the single shared floor texture.
    if (style.architecture === "city") {
      ctx.strokeStyle = "#171d2780"; ctx.lineWidth = .72;
      for (const x of [-11, 0, 11]) {
        ctx.beginPath(); ctx.moveTo(x,-28); ctx.lineTo(x,28); ctx.stroke();
      }
      ctx.setLineDash([.7,.8]); ctx.strokeStyle="#f0c77a"; ctx.lineWidth=.12;
      ctx.beginPath(); ctx.moveTo(0,-28); ctx.lineTo(0,28); ctx.stroke(); ctx.setLineDash([]);
    } else if (style.architecture === "alpine") {
      ctx.strokeStyle="#f0fbff99"; ctx.lineWidth=.09;
      for (let i=0;i<38;i++) {
        const x=-26+rng()*52, z=-26+rng()*52;
        ctx.beginPath(); ctx.moveTo(x,z); ctx.lineTo(x+rng()*2-1,z+rng()*2-1); ctx.stroke();
      }
    } else if (style.architecture === "island") {
      ctx.strokeStyle="#f7e0a766"; ctx.lineWidth=.13;
      for (let z=-25;z<26;z+=2.7) {
        ctx.beginPath(); ctx.moveTo(-27,z); ctx.quadraticCurveTo(-8,z+.8,4,z-.2); ctx.quadraticCurveTo(17,z-.9,27,z+.2); ctx.stroke();
      }
      ctx.fillStyle="#43b7a433"; ctx.beginPath(); ctx.ellipse(0,0,5.8,3.8,-.2,0,PI*2); ctx.fill();
    } else if (style.architecture === "industrial") {
      ctx.fillStyle="#f3a72c77";
      for (const z of [-25,25]) for (let x=-27;x<27;x+=1.2) {
        ctx.beginPath(); ctx.moveTo(x,z- .22); ctx.lineTo(x+.42,z-.22); ctx.lineTo(x+1.05,z+.22); ctx.lineTo(x+.63,z+.22); ctx.fill();
      }
      ctx.strokeStyle="#17191d99"; ctx.lineWidth=.25;
      for (const x of [-7,7]) { ctx.beginPath();ctx.moveTo(x,-25);ctx.lineTo(x,25);ctx.stroke(); }
    } else if (style.architecture === "desert") {
      ctx.strokeStyle="#f8d09672"; ctx.lineWidth=.22;
      for (let i=0;i<18;i++) {
        const z=-25+i*2.9;
        ctx.beginPath();ctx.moveTo(-28,z);ctx.bezierCurveTo(-9,z-1.8,10,z+1.5,28,z-.4);ctx.stroke();
      }
    } else if (style.architecture === "space") {
      ctx.strokeStyle="#6fe4ff55";ctx.lineWidth=.12;
      for (const x of [-20,-10,0,10,20]) {ctx.beginPath();ctx.moveTo(x,-27);ctx.lineTo(x,27);ctx.stroke();}
      ctx.strokeStyle="#e2a9ff88";ctx.lineWidth=.2;ctx.strokeRect(-7,-7,14,14);
    } else if (style.architecture === "battlefield") {
      ctx.strokeStyle="#d3b18973";ctx.lineWidth=.28;
      for (let i=0;i<20;i++) {
        const z=-26+i*2.6;ctx.beginPath();ctx.moveTo(-28,z);ctx.bezierCurveTo(-9,z-1,10,z+1,28,z-.5);ctx.stroke();
      }
    } else if (style.architecture === "jungle") {
      for (let i=0;i<80;i++) {
        const x=rng()*52-26,z=rng()*52-26;
        ctx.fillStyle=i%2?"#244e37aa":"#90a95599";ctx.beginPath();ctx.arc(x,z,.14+rng()*.32,0,PI*2);ctx.fill();
      }
    }
    for (const sign of [-1, 1]) {
      ctx.save();
      if (sign === -1) ctx.rotate(PI);
      const side = sign === 1 ? ally : rival;
      ctx.fillStyle = `${side}25`;
      ctx.fillRect(-13, 20, 26, 7);
      ctx.fillStyle = side;
      ctx.fillRect(-13, 19.96, 26, .08);
      for (let i = -25; i <= 25; i++) {
        ctx.fillStyle = "#d3e4e787";
        ctx.fillRect(i, 19.68, .045, .19);
        ctx.fillStyle = style.paint;
        for (const x of [-16, 16]) ctx.fillRect(x-.05, i, .08, .56);
      }
      for (const x of [-6, 6]) {
        ctx.fillStyle = `${side}99`;
        for (let z = 15; z <= 24; z += 3) {
          ctx.beginPath();
          ctx.moveTo(x - .75, z + .45);
          ctx.lineTo(x, z);
          ctx.lineTo(x + .75, z + .45);
          ctx.lineTo(x + .75, z + .68);
          ctx.lineTo(x, z + .23);
          ctx.lineTo(x - .75, z + .68);
          ctx.fill();
        }
      }
      ctx.fillStyle = "#eff6ff6a";
      ctx.font = "900 1.45px Arial";
      ctx.textAlign = "center";
      ctx.fillText(sign > 0 ? "CYAN  //  01" : "EMBER  //  02", 0, 25.85);
      ctx.restore();
    }
    ctx.strokeStyle = "#d9eeff6f";
    ctx.lineWidth = .065;
    ctx.beginPath();
    ctx.arc(0, 0, 7.6, 0, PI * 2);
    ctx.stroke();
    for (const [x, z, w, d] of style.blocks) {
      const left = x - 200 - w / 2, top = z - d / 2;
      ctx.strokeStyle = style.paint;
      ctx.lineWidth = .07;
      ctx.strokeRect(left - .75, top - .75, w + 1.5, d + 1.5);
      for (let i = 1; i < 26; i++) {
        const r = i * .074;
        ctx.fillStyle = "#020c1914";
        ctx.fillRect(left-r, top-r, w+2*r, d+2*r);
      }
    }
    for (const house of style.houses || []) {
      const x=house.x-house.w/2, z=house.z-house.d/2;
      ctx.strokeStyle="#dfc4a26e";ctx.lineWidth=.16;
      ctx.strokeRect(x,z,house.w,house.d);
      const doorZ=house.door === "south" ? z+house.d : z;
      ctx.fillStyle=style.deck;ctx.fillRect(house.x-1.35,doorZ-.18,2.7,.36);
      ctx.fillStyle="#ef703c99";ctx.beginPath();ctx.arc(house.x,house.z,.34,0,PI*2);ctx.fill();
    }
    for (let i = 0; i < 28; i++) {
      ctx.lineWidth = .12 * i;
      ctx.strokeStyle = "#06142910";
      ctx.strokeRect(-27, -27, 54, 54);
    }
    for (let i = 0; i < 32000; i++) {
      ctx.fillStyle = i % 2 ? "#0e152426" : "#ffffff14";
      ctx.fillRect(rng() * 56 - 28, rng() * 56 - 28, rng() * .14, .034);
    }
  });
}

function hullMap() {
  return texture(512, 256, (c) => {
    const bg = c.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0, "#6b849d");
    bg.addColorStop(.1, "#c8d3d9");
    bg.addColorStop(.38, "#ffffff");
    bg.addColorStop(1, "#91a3b6");
    c.fillStyle = bg;
    c.fillRect(0, 0, 512, 256);
    c.lineWidth = 4;
    c.strokeStyle = "#4b5d70";
    c.strokeRect(12, 8, 488, 240);
    c.strokeStyle = "#fafafa";
    c.strokeRect(14, 11, 484, 234);
    c.fillStyle = "#354353";
    for (const x of [28, 478]) for (const y of [22, 228]) c.fillRect(x,y,6,6);
    for (const x of [66, 426]) for (let y = 52; y < 213; y += 12)
      c.fillRect(x,y,20,6);
    c.fillRect(118, 24, 276, 4);
    c.fillRect(118, 228, 276, 4);
    for (let x = 172; x < 345; x += 13) c.fillRect(x,218,7,8);
    c.strokeStyle = "#23313f6a";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(116, 54);
    c.lineTo(182, 54);
    c.lineTo(220, 92);
    c.lineTo(390, 92);
    c.moveTo(116, 166);
    c.lineTo(292, 166);
    c.lineTo(334, 202);
    c.lineTo(390, 202);
    c.stroke();
  });
}

// Each set of static parts shares one draw call even when individual panels
// have different colors and orientations.
class Parts {
  constructor(material, shadows = false) {
    this.material = material;
    this.shadows = shadows;
    this.matrices = [];
    this.colors = [];
    this.transform = new THREE.Object3D();
  }
  add(x, y, z, w, h, d, color, yaw = 0, roll = 0) {
    const t = this.transform;
    t.position.set(x, y, z);
    t.rotation.set(0, yaw, roll, "YXZ");
    t.scale.set(w, h, d);
    t.updateMatrix();
    this.matrices.push(t.matrix.clone());
    this.colors.push(new THREE.Color(color));
  }
  draw(group) {
    if (!this.matrices.length) return;
    const batch = new THREE.InstancedMesh(
      new THREE.BoxGeometry(), this.material, this.matrices.length,
    );
    this.matrices.forEach((matrix, index) => {
      batch.setMatrixAt(index, matrix);
      batch.setColorAt(index, this.colors[index]);
    });
    batch.castShadow = batch.receiveShadow = this.shadows;
    group.add(batch);
  }
}

// Two ridgelines with irregular crests, folded faces and snow or sandstone caps.
function landscape(group, snowy, rng) {
  const triangles = [], colors = [];
  const rock = new THREE.Color(snowy ? "#6894b6" : "#a76443");
  const cap = new THREE.Color(snowy ? "#f3fbff" : "#ef9d5c");
  function triangle(a, b, c, tint) {
    triangles.push(...a, ...b, ...c);
    const color = tint.clone().multiplyScalar(.55 + rng()*.69);
    for (let i=0; i<3; i++) colors.push(color.r, color.g, color.b);
  }
  for (const radius of [58, 82]) {
    const count = 112;
    const ridge = [];
    for (let i = 0; i < count; i++) {
      const angle = i * PI * 2 / count;
      const x = Math.sin(angle), z = Math.cos(angle);
      const prominent = .68 - .32 * Math.cos(angle*4);
      const h = radius * (.16 + (.17 + .35*rng())*prominent);
      const r = radius + rng()*8;
      const peak = [200+x*r, h, z*r];
      const mid = [200+x*(r-5), h*(.56+.3*rng()), z*(r-5)];
      const base = [200+x*(r-14), -3, z*(r-14)];
      ridge.push({peak, mid, base});
    }
    ridge.forEach(({ peak, mid, base }, i) => {
      const next = ridge[(i+1)%count];
      triangle(peak, next.peak, next.mid, cap);
      triangle(peak, next.mid, mid, snowy ? cap : rock);
      triangle(mid, next.mid, base, rock);
      triangle(base, next.mid, next.base, rock);
    });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(triangles, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  group.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    side: THREE.DoubleSide, vertexColors: true, toneMapped: false,
  })));
}

function structures(group, name, style) {
  const armor = new Parts(new THREE.MeshStandardMaterial({ roughness: .72, metalness: .17 }), true);
  const panels = new Parts(new THREE.MeshStandardMaterial({
    roughness: .56, metalness: .15, map: hullMap(),
  }), true);
  const lights = new Parts(new THREE.MeshBasicMaterial({ toneMapped: false }));
  const backdrop = new Parts(new THREE.MeshBasicMaterial({ toneMapped: false }));
  const rng = sequence(105 + name.length);
  const pale = name === "pillars";
  const basalt = pale ? "#7394ab" : dark;
  const trim = style.trim;
  const mountain = ["dunes", "pillars"].includes(name);
  if (mountain) landscape(group, pale, rng);

  function face(x, z, yaw) {
    const dx = Math.cos(yaw), dz = Math.sin(yaw);
    return (batch, a, y, out, w, h, d, color, roll) => batch.add(
      x + dx*a + dz*out, y, z - dz*a + dx*out, w, h, d, color, yaw, roll,
    );
  }

  for (const [x, z, w, d, h] of (style.architecture === "ruins" ? [] : style.blocks)) {
    armor.add(x, h/2, z, w, h, d, basalt);
    panels.add(x, h-.095, z, w+.15, .2, d+.15, style.hull);
    for (let i = 0; i < 4; i++) {
      const length = i%2 === 0 ? w : d;
      const yaw = i * PI/2;
      const side = face(x + Math.sin(yaw)*w/2, z + Math.cos(yaw)*d/2, yaw);
      const count = Math.ceil(length / 4);
      const span = (length-.36) / count;
      for (let j = 0; j < count; j++) {
        const offset = (j - (count - 1)/2) * span;
        side(panels, offset, h/2, .04, span - .09, h-.57, .095, style.hull);
        side(armor, offset, h-.19, .10, span-.06, .16, .13, steel);
        side(lights, offset, h-.18, .17, span*.76, .057, .02, trim);
        if (length > 3.5) {
          side(armor, offset, h*.5, .13, Math.min(span*.42,1.55), .21, .1, basalt);
          for (let t = -1; t < 2; t++) {
            side(lights, offset + .125*t, h*.5, .19, .064, .13, .02, style.paint, -.55);
          }
        }
      }
      for (const sign of [-1,1]) {
        side(armor, sign * (length/2 - .07), h/2, .046, .23, h-.1, .15, steel);
        side(armor, sign * (length/2 - .07), h*.27, .095, .23, h*.14, .1, style.paint);
        if (style.architecture === "orbital" || (style.architecture === "alpine" && h > 4))
          side(lights, sign * (length/2 - .07), h*.65, .136, .075, h*.4, .05, trim);
      }
      side(armor, 0, .13, .072, length, .22, .17, basalt);
    }
  }

  for (let i = 0; i < 4; i++) {
    const yaw = i*PI/2;
    const wall = face(200 - Math.sin(yaw)*27.3, -Math.cos(yaw)*27.3, yaw);
    const edge = i === 0 ? rival : i === 2 ? ally : trim;
    wall(armor, 0, 1.8, -.52, 56, 3.6, 1, basalt);
    for (let j = -3; j <= 3; j++) {
      const x = j*8;
      wall(panels, x, 1.83, 0, 7.9, 2.86, .15, style.hull);
      wall(armor, x, 3.51, .035, 8, .29, .32, steel);
      wall(lights, x, 3.4, .212, 6.7, .058, .03, edge);
      wall(armor, x, .32, .11, 8, .5, .35, basalt);
      wall(lights, x, .64, .14, 4, .045, .04, edge);
      for (const sign of [-1, 1]) {
        wall(armor, x + sign*3.72, 2, .15, .55, 4, .68, steel);
        wall(armor, x + sign*3.72, 1.09, .546, .44, 1.95, .22, basalt);
        wall(lights, x + sign*3.72, 2.9, .51, .09, 1.24, .04, edge);
        wall(armor, x + sign*2.97, 1.92, .21, .28, 3.05, .24, basalt, -.42*sign);
      }
      if (Math.abs(j) === 2) {
        wall(armor, x, 5, -1.32, 7.4, 3.35, 2.67, basalt);
        wall(armor, x, 6.92, -.83, 8.4, .49, 4.4, style.hull);
        wall(panels, x, 5.84, .11, 7, 1.55, .25, style.hull);
        wall(lights, x, 4.38, .09, 6.84, .67, .2, edge);
        for (let k = -3; k <= 3; k++) wall(armor, x+k, 4.36, .25, .12, .97, .2, basalt);
        wall(armor, x+.7, 8.6, -1.25, .12, 4, .12, steel);
        wall(lights, x+.7, 10.52, -1.25, .15, .17, .17, edge);
      }
    }
    if (mountain || name === "arena" || ["ruins","space","battlefield","jungle"].includes(style.architecture)) continue;
    for (let j = -10; j <= 10; j++) {
      // Leave a vista behind the nearest objective and the ringed planet.
      const x = j * 7 + rng() * 4;
      const far = 19 + rng() * 34;
      const chimney = name === "foundry";
      const height = (10 + rng()**2 * 34) * (j >= -6 && j <= 3 ? .46 : 1);
      const width = chimney ? 2.6 : 3 + rng() * 6;
      const base = new THREE.Color(basalt).lerp(new THREE.Color(style.horizon), .05 + rng()*.2);
      wall(backdrop, x, height/2, -far, width, height, 6, base);
      wall(backdrop, x, height, -far, width*.72, 1.2, 5.5, base);
      wall(backdrop, x-.45, height+1, -far, .2, 5, .2, base);
      wall(lights, x-.45, height+3.5, -far, .25, .28, .25, "#ff7e88");
      if (chimney) {
        for (let t = 0; t < 4; t++)
          wall(lights, x, height-t*1.8, -far, width+.06, .48, 6.13, trim);
      } else {
        wall(lights, x+width*.29, height*.81, -far+3.01, .15, height*.34, .1, trim);
        for (let y = 3; y < height; y += 1.3) {
          wall(lights, x-width*.16, y, -far + 3.02, width*.33, .15, .08, rng() > .66 ? trim : style.paint);
        }
      }
    }
  }
  armor.draw(group);
  panels.draw(group);
  lights.draw(group);
  backdrop.draw(group);
  if (style.architecture === "ruins") ruinedHouses(group, style);
}

function ruinedHouses(group, style) {
  const masonry = new THREE.MeshStandardMaterial({color:style.hull,roughness:.96});
  const char = new THREE.MeshStandardMaterial({color:"#292724",roughness:1});
  const timber = new THREE.MeshStandardMaterial({color:"#49382e",roughness:.95});
  const ash = new THREE.MeshStandardMaterial({color:"#86796c",roughness:1});
  const addBox=(x,y,z,w,h,d,mat,rz=0,rx=0)=>{
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
    mesh.position.set(x,y,z);mesh.rotation.set(rx,0,rz);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;
  };
  for (const house of style.houses) {
    const cx=200+house.x, cz=house.z, w=house.w, d=house.d;
    for (const p of houseSegments("ruins")) {
      if (Math.abs(p.x-cx) < w+1 && Math.abs(p.z-cz) < d+1) {
        const height=p.h;
        addBox(p.x,.12+height/2,p.z,p.w,height,p.d,p.z===cz?char:masonry);
        // Jagged burnt wall tops and exposed beams make the rooms readable.
        if (p.w > p.d) {
          addBox(p.x,.12+height+.12,p.z,p.w*.55,.24,p.d*1.28,timber,(p.x%2)*.025);
          if (p.w > 3) addBox(p.x-p.w*.34,.12+height*.73,p.z,p.w*.08,height*.55,p.d*1.6,char);
        } else {
          addBox(p.x,.12+height+.12,p.z,p.w*1.5,.24,p.d*.5,timber);
        }
      }
    }
    // Repeated window bays and balcony slabs read as a burnt two or three
    // storey apartment block, while the missing roof exposes the rooms below.
    for (const level of [4.1,7.1]) {
      for (const side of [-1,1]) for (const offset of [-w*.29,0,w*.29]) {
        addBox(cx+offset,level,cz+side*(d/2+.065),1.55,1.35,.13,char);
      }
      for (const side of [-1,1]) for (const offset of [-d*.25,d*.25]) {
        addBox(cx+side*(w/2+.065),level,cz+offset,.13,1.35,1.5,char);
      }
      addBox(cx+w*.23,level-.9,cz+d/2+.55,w*.42,.3,1.1,timber,.025);
      addBox(cx-w*.28,level-.9,cz-d/2-.46,w*.33,.3,.9,char,-.035);
    }
    for (const y of [3.15,6.2]) {
      addBox(cx,y,cz+d/2+.1,w*.92,.3,.36,timber);
      addBox(cx,y,cz-d/2-.1,w*.92,.3,.36,char);
    }
    // Broken roof wings sit above the apartment floors and leave a large opening.
    const roofY=house.height-.35;
    addBox(cx-w*.27,roofY,cz-d*.43,w*.47,.3,d*.19,char,-.035);
    addBox(cx+w*.34,roofY-.35,cz+d*.38,w*.3,.3,d*.22,masonry,.055);
    addBox(cx-w*.42,roofY-.7,cz+d*.05,w*.15,.24,d*.72,timber,.08);
    // A broad ramp climbs to the surviving upper apartment floor.
    const rear=house.door === "south" ? -1 : 1;
    const slope=Math.atan(3.2/(d*.84));
    addBox(cx+w*.31,1.6,cz,2.8,.3,d*.84,timber,0,house.door === "south" ? slope : -slope);
    addBox(cx+w*.31-1.42,1.9,cz, .16,.18,d*.84,char,0,house.door === "south" ? slope : -slope);
    const landingZ=cz+rear*d*.27;
    addBox(cx,3.25,landingZ,w-1.2,.3,d*.43,masonry);
    addBox(cx+w*.31,3.55,landingZ,.2,.48,d*.36,timber);
    // Interior rubble stays low enough to walk over and does not close the room.
    for (const [dx,dz,s] of [[-.7,-.4,.55],[.9,.75,.42],[-1.2,1.1,.34]]) {
      const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(s,0),ash);
      rock.position.set(cx+dx,.25,cz+dz);rock.scale.y=.5;rock.rotation.set(.2,dx,dz);group.add(rock);
    }
  }
  for (const [x,z,w,d,h] of style.blocks) {
    const slab=addBox(200+x,.22+h*.36,z,w,h*.72,d,char,(x%3)*.035);
    slab.scale.y=.7;
    for (let i=0;i<3;i++) {
      const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(.55+i*.12,0),i%2?masonry:ash);
      rock.position.set(200+x+(i-1)*w*.28,.3+i*.12,z+(i%2?d*.2:-d*.2));
      rock.rotation.set(i*.31,i*.8,i*.27);group.add(rock);
    }
  }
}

function buildRuinsTrenches(group,style) {
  const floorMat=new THREE.MeshStandardMaterial({color:"#342b26",roughness:1});
  const dirt=new THREE.MeshStandardMaterial({color:"#76604b",roughness:1});
  const rubble=new THREE.MeshStandardMaterial({color:"#8b7056",roughness:1});
  for (const trench of style.trenches) {
    const x=200+trench.x,z=trench.z,a=trench.angle;
    const strip=new THREE.Mesh(new THREE.BoxGeometry(trench.length,.035,trench.width),floorMat);
    strip.position.set(x,.025,z);strip.rotation.y=a;group.add(strip);
    for (const side of [-1,1]) {
      const offset=side*(trench.width*.72);
      const berm=new THREE.Mesh(new THREE.BoxGeometry(trench.length,.62,trench.width*.5),dirt);
      berm.position.set(x+Math.sin(a)*offset,.24,z+Math.cos(a)*offset);
      berm.rotation.set(0,a,side*.035);berm.castShadow=berm.receiveShadow=true;group.add(berm);
    }
    for (let i=0;i<Math.floor(trench.length/2.5);i++) {
      const along=(i/(trench.length/2.5)-.5)*trench.length;
      const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(.24+(i%3)*.09,0),rubble);
      rock.position.set(x+Math.cos(a)*along,.18,z-Math.sin(a)*along);
      rock.scale.y=.55;group.add(rock);
    }
  }
}

function buildDirtBlasts(group,style) {
  const cloudMap=texture(128,128,(ctx)=>{
    const g=ctx.createRadialGradient(64,64,4,64,64,64);
    g.addColorStop(0,"#c19a6bde");g.addColorStop(.5,"#81664bb8");g.addColorStop(1,"#57463800");
    ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  });
  return style.trenches.slice(0,4).map((trench,index)=>{
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({
      map:cloudMap,color:"#c49b6c",transparent:true,opacity:0,depthWrite:false,
    }));
    sprite.position.set(200+trench.x,1.5,trench.z);sprite.scale.set(1,1,1);group.add(sprite);
    const points=new Float32Array(18*3);
    for (let i=0;i<18;i++) points[i*3+1]=.2;
    const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.BufferAttribute(points,3));
    const dirt=new THREE.Points(geo,new THREE.PointsMaterial({color:"#b28a5e",size:.22,transparent:true,opacity:0,depthWrite:false}));
    dirt.position.set(200+trench.x,0,trench.z);group.add(dirt);
    return {sprite,dirt,origin:{x:200+trench.x,z:trench.z},phase:index*.83};
  });
}

function buildRuinsFire(group) {
  const map=texture(128,192,(ctx)=>{
    const glow=ctx.createRadialGradient(64,143,4,64,143,82);
    glow.addColorStop(0,"#fff9c9");glow.addColorStop(.23,"#ffd34a");
    glow.addColorStop(.57,"#ff6a20");glow.addColorStop(1,"#d82d0800");
    ctx.fillStyle=glow;ctx.fillRect(0,0,128,192);
    ctx.beginPath();ctx.moveTo(64,8);ctx.bezierCurveTo(42,50,17,73,37,143);
    ctx.quadraticCurveTo(50,169,64,174);ctx.quadraticCurveTo(98,158,92,127);
    ctx.bezierCurveTo(118,88,77,49,64,8);ctx.fillStyle="#fff0a8";ctx.fill();
    ctx.beginPath();ctx.moveTo(63,75);ctx.bezierCurveTo(40,108,52,147,67,151);
    ctx.bezierCurveTo(86,133,80,103,63,75);ctx.fillStyle="#ff8c21";ctx.fill();
  });
  const fires=[];
  for (const [x,z] of [[-12,-12],[13,-12],[0,13]]) {
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({
      map,color:"#ff9b3d",transparent:true,opacity:.9,depthWrite:false,
      blending:THREE.AdditiveBlending,toneMapped:false,
    }));
    sprite.position.set(200+x,2.1,z);sprite.scale.set(3.3,5,1);group.add(sprite);
    const light=new THREE.PointLight("#ff5b19",10,10,1.7);
    light.position.set(200+x,.8,z);group.add(light);
    fires.push({sprite,light,phase:fires.length*1.9});
  }
  return fires;
}

// One silhouette per world: tall urban spire, alpine beacon, island palms,
// orbital ring, foundry stacks, and a desert arch. These landmark meshes are
// intentionally low-poly and cheap; the cover remains in arenaMaps.js.
function landmark(group, name, style) {
  const material = (color, metalness = 0.05, roughness = 0.75) =>
    new THREE.MeshStandardMaterial({ color, metalness, roughness });
  const stone = material(style.hull), trim = material(style.trim, .38, .3);
  const darkStone = material(style.deck), leaf = material(name === "arena" ? "#27856a" : "#4f726d");
  const box = (x,y,z,w,h,d,mat,yaw=0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
    mesh.position.set(200+x,y,z); mesh.rotation.y=yaw; mesh.castShadow=true; mesh.receiveShadow=true; group.add(mesh); return mesh;
  };
  const cylinder = (x,y,z,r1,r2,h,mat,segments=8) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,segments),mat);
    mesh.position.set(200+x,y,z); mesh.castShadow=true; group.add(mesh); return mesh;
  };
  if (name === "nexus") {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(8.8,.18,8,56),trim);
    ring.rotation.x=Math.PI/2; ring.position.set(200,11,0); group.add(ring);
    for (const x of [-8.5,8.5]) for (const z of [-8.5,8.5]) {
      cylinder(x,3,z,.2,.65,6,trim,6);
      box(x,6,z,1.2,.2,1.2,darkStone);
    }
  } else if (name === "crossfire") {
    // Split skyline with a suspended transit bridge crossing the long street.
    for (const [x,z,h,w] of [[-15,-18,19,5],[15,-18,22,6],[-15,18,13,5],[2,18,18,6]]) {
      box(x,h/2,z,w,h,w*.75,stone);
      for (let y=2;y<h-1;y+=2.3) box(x,y,z+w*.38,w*.72,.14,.08,trim);
      box(x,h+.22,z,w+.8,.45,w*.8,darkStone);
    }
    box(0,7,0,17,.55,1.3,trim);
    for (let x=-8;x<=8;x+=2) cylinder(x,6.4,0,.035,.035,1.2,darkStone,5);
  } else if (name === "pillars") {
    // Alpine radar mast and a bright dish above the low station blocks.
    cylinder(0,6,0,.55,.95,12,darkStone,6);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(2.2,12,7,0,Math.PI*2,0,Math.PI/2),trim);
    dish.position.set(200,12.4,0); dish.rotation.x=Math.PI; group.add(dish);
    cylinder(0,14.3,0,.08,.08,3,trim,6);
  } else if (name === "arena") {
    // Island navigation marker and four angular palms frame the central lagoon.
    cylinder(0,2.1,0,.45,.78,4.2,darkStone,7);
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(1.25),trim);
    beacon.position.set(200,4.8,0); group.add(beacon);
    for (const [x,z,sign] of [[-18,-17,-1],[14,-18,1],[-16,17,-1],[17,17,1]]) {
      cylinder(x,2.1,z,.19,.32,4.2,material("#725039"),6);
      for (let i=0;i<5;i++) {
        const frond = new THREE.Mesh(new THREE.ConeGeometry(.42,4.2,5),leaf);
        frond.position.set(200+x+sign*(i-2)*.66,4.3+(i%2)*.13,z+(i-2)*.25);
        frond.rotation.z=sign*(.65+Math.abs(i-2)*.13); frond.rotation.x=(i-2)*.12; group.add(frond);
      }
    }
  } else if (name === "foundry") {
    for (const [x,z,h] of [[-16,-19,15],[16,-19,20],[-16,19,19],[16,19,13]]) {
      cylinder(x,h/2,z,1,1.8,h,darkStone,8);
      cylinder(x,h*.72,z,1.84,1.84,.42,trim,8);
      cylinder(x,h*.87,z,.12,.12,h*.24,stone,6);
      box(x,h*.5,z,2.5,.22,2.5,trim);
    }
    box(0,5,0,15,.8,1.2,darkStone);
    for (let x=-6;x<=6;x+=3) cylinder(x,6,0,.12,.12,2,trim,5);
  } else if (name === "relay") {
    // Orbital cargo gantry and a broad traffic halo above the station.
    const halo=new THREE.Mesh(new THREE.TorusGeometry(10,.24,8,56),trim);
    halo.rotation.x=Math.PI/2;halo.position.set(200,13,0);group.add(halo);
    for (const x of [-14,14]) {
      cylinder(x,6,0,.35,.8,12,darkStone,6);
      box(x,12,0,5,.7,3,trim);
      box(x,8,-8,8,2.8,4,stone,.08*x);
      box(x,8,8,8,2.8,4,darkStone,-.08*x);
    }
    box(0,5,0,24,.5,2,trim);
  } else if (name === "frontline") {
    // Sandbag command post with a raised watch platform and signal flags.
    for (const x of [-12,-9,-6,6,9,12]) {
      const bag=new THREE.Mesh(new THREE.SphereGeometry(.72,8,6),darkStone);
      bag.scale.set(1.4,.65,.72);bag.position.set(200+x,.55,3);group.add(bag);
      const upper=new THREE.Mesh(new THREE.SphereGeometry(.68,8,6),stone);
      upper.scale.set(1.4,.65,.72);upper.position.set(200+x+.5,1.45,3);group.add(upper);
    }
    box(0,3.2,3,15,.45,1.1,darkStone);
    box(-9,4,3,1,6,1,stone);box(9,4,3,1,6,1,stone);
    box(0,7,3,19,.5,1.5,trim);
    for (const x of [-10,10]) {
      box(x,8,3,.08,4,.08,darkStone);
      box(x+1,9.2,3,.9,.5,.06,trim,.08);
    }
  } else if (name === "canopy") {
    // Dense low-poly canopy, broad jungle trunks and a camouflaged outpost.
    const bark=material("#59452e"), foliage=material("#3e8a52");
    for (const [x,z,h] of [[-24,-20,13],[24,-18,16],[-23,20,15],[24,20,12],[-5,-24,11],[17,3,14]]) {
      cylinder(x,h/2,z,.55,.82,h,bark,7);
      for (const y of [h*.72,h*.88]) {
        const crown=new THREE.Mesh(new THREE.ConeGeometry(3.1,4.3,7),foliage);
        crown.position.set(200+x,y,z);group.add(crown);
      }
      cylinder(x,h*.66,z,.1,.1,4,trim,5);
    }
    box(0,1.5,0,10,3,6,darkStone);
    box(0,3.2,0,12,.55,8,stone);
    box(0,2,3.1,3,2,.08,trim);
  } else if (name === "dunes") {
    // A broken sandstone arch provides a strong horizon shape without blocking play.
    box(-7,4.5,0,2,9,4,stone,-.12); box(7,4.5,0,2,9,4,stone,.12);
    box(0,9,0,15,2,4,stone);
    box(-7,10.1,0,2.4,.3,4.5,trim,-.12); box(7,10.1,0,2.4,.3,4.5,trim,.12);
    for (const [x,z] of [[-15,-13],[15,-13],[-15,13],[15,13]]) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.7,0),darkStone);
      rock.position.set(200+x,1,z); rock.scale.set(1.5,.7,1); group.add(rock);
    }
  } else {
    // A distant collapsed bell tower anchors the burned village skyline.
    box(-1,5,-23,3,10,3,darkStone);
    box(-1,10.3,-23,4.4,.75,4.2,stone,-.09);
    box(-2.1,5.2,-21.35,.32,4.4,.12,darkStone);
    box(-1.9,2.9,-21.3,.3,4,.12,darkStone,.08);
    box(1.4,4.6,-23,7,.5,1.2,stone,-.2);
    box(3.4,3.1,-22.6,3.2,.4,1.1,darkStone,.44);
  }
}

function core(group, style, name) {
  const orb = new THREE.Group();
  const tint = new THREE.MeshBasicMaterial({ color: style.trim, toneMapped: false });
  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.26),
    new THREE.MeshStandardMaterial({
      color: style.hull, flatShading: true, metalness: .34, roughness: .25,
      emissive: style.trim, emissiveIntensity: .2,
    }),
  );
  crystal.scale.y = 1.52;
  orb.add(crystal);
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(crystal.geometry),
    new THREE.LineBasicMaterial({ color: "#dbffff", toneMapped: false }),
  );
  edges.scale.copy(crystal.scale);
  orb.add(edges);
  for (const sign of [-1,1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.73, .036, 6, 64, 4.7), tint);
    ring.rotation.set(1.12, sign*.41, sign*.76);
    orb.add(ring);
  }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    color: style.trim, depthWrite: false, blending: THREE.AdditiveBlending,
    map: texture(128, 128, (c) => {
      const g = c.createRadialGradient(64,64,0,64,64,64);
      g.addColorStop(0,"#ffffffcc");
      g.addColorStop(.38,"#ffffff44");
      g.addColorStop(1,"#ffffff00");
      c.fillStyle = g;
      c.fillRect(0,0,128,128);
    }),
  }));
  glow.scale.set(9,9,1);
  orb.add(glow);
  orb.position.set(200, name === "nexus" ? 7.4 : 9, 0);
  group.add(orb);
  return orb;
}

// Keep only the current map resident. Lights and fog are borrowed from the
// shared world for the duration of a match and restored before leaving.
export class ArenaStage {
  constructor(world) {
    this.world = world;
    this.root = new THREE.Group();
    this.root.visible = false;
    world.scene.add(this.root);
  }
  build(name) {
    if (this.name === name) return;
    this.root.traverse((mesh) => {
      mesh.geometry?.dispose();
      if (mesh.isInstancedMesh) mesh.dispose();
      mesh.material?.map?.dispose();
      mesh.material?.dispose();
    });
    this.sky?.noiseMap.value.dispose();
    this.root.clear();
    this.name = name;
    const style = arenaMaps[name];
    this.sky = makeSky(this.root, name, style);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(56, 56),
      new THREE.MeshStandardMaterial({ map: floorMap(style), roughness: .62, metalness: .18 }),
    );
    floor.rotation.x = -PI/2;
    floor.position.set(200, 0, 0);
    floor.receiveShadow = true;
    this.root.add(floor);
    structures(this.root, name, style);
    landmark(this.root, name, style);
    this.dirtBlasts = name === "ruins" ? buildDirtBlasts(this.root,style) : [];
    if (name === "ruins") buildRuinsTrenches(this.root,style);
    if (["pillars", "dunes", "foundry", "ruins", "frontline", "canopy"].includes(name)) {
      const rng = sequence(731 + name.length);
      const count = name === "pillars" ? 240 : name === "ruins" ? 150 : name === "canopy" ? 90 : 120;
      const positions = new Float32Array(count * 3);
      for (let i=0;i<count;i++) {
        positions[i*3] = 200 + (rng()-.5)*52;
        positions[i*3+1] = .8 + rng()*17;
        positions[i*3+2] = (rng()-.5)*52;
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute("position",new THREE.BufferAttribute(positions,3));
      const points = new THREE.Points(geo,new THREE.PointsMaterial({
        color: name === "pillars" ? "#ecf8ff" : name === "dunes" ? "#ffd59a" : name === "ruins" ? "#786e68" : name === "canopy" ? "#d4e79b" : name === "frontline" ? "#b8946e" : "#ff874a",
        size: name === "foundry" ? .13 : .09, transparent:true, opacity:name === "ruins" ? .3 : name === "frontline" ? .32 : .66,
        depthWrite:false, sizeAttenuation:true,
      }));
      points.userData.weather=name; this.root.add(points); this.weather=points;
    } else this.weather=null;
    this.fires = name === "ruins" ? buildRuinsFire(this.root) : [];
    this.core = ["nexus", "pillars"].includes(name) && core(this.root, style, name);
    const light = new THREE.PointLight(style.trim, 68, 26, 1.5);
    light.position.set(200, 6.5, 0);
    this.root.add(light);
  }
  show(name) {
    this.hide();
    this.build(name);
    const { scene, sun } = this.world;
    const style = arenaMaps[name];
    this.previous = {
      fog: scene.fog,
      sun: sun.position.clone(),
      target: sun.target.position.clone(),
      color: sun.color.clone(),
      intensity: sun.intensity,
    };
    scene.fog = new THREE.Fog(style.horizon, 22, 120);
    sun.position.set(231, 38, -20);
    sun.target.position.set(200, 0, 0);
    sun.target.updateMatrixWorld();
    sun.color.set(style.sun);
    sun.intensity = 3.8;
    this.root.visible = true;
  }
  hide() {
    if (!this.root.visible) return;
    const { scene, sun } = this.world;
    scene.fog = this.previous.fog;
    sun.position.copy(this.previous.sun);
    sun.target.position.copy(this.previous.target);
    sun.target.updateMatrixWorld();
    sun.color.copy(this.previous.color);
    sun.intensity = this.previous.intensity;
    this.root.visible = false;
  }
  floorHeightAt(x,z) {
    if (this.name !== "ruins") return 0;
    const scale=this.mapScale || 1;
    return houseFloorHeight("ruins",200+(x-200)/scale,z/scale)*scale;
  }
  tick(dt) {
    if (!this.root.visible) return;
    this.sky.time.value += dt;
    if (this.weather) {
      const attr=this.weather.geometry.attributes.position;
      const fall=this.weather.userData.weather === "pillars" ? 3.5 : this.weather.userData.weather === "foundry" ? 2.1 : this.weather.userData.weather === "ruins" ? .42 : this.weather.userData.weather === "canopy" ? .24 : 1.1;
      for (let i=0;i<attr.count;i++) {
        const y=(attr.getY(i)-dt*fall+18)%18;
        attr.setY(i,y<0?y+18:y);
        if (["dunes","frontline"].includes(this.weather.userData.weather)) attr.setX(i,200+((attr.getX(i)-200+dt*1.8+26)%52)-26);
        if (this.weather.userData.weather === "canopy") attr.setZ(i,((attr.getZ(i)+dt*.45+26)%52)-26);
      }
      attr.needsUpdate=true;
    }
    for (const fire of this.fires || []) {
      const flicker=1+Math.sin(this.sky.time.value*11+fire.phase)*.11+
        Math.sin(this.sky.time.value*19+fire.phase)*.055;
      fire.sprite.scale.set(3.3*flicker,5*flicker,1);
      fire.sprite.material.opacity=.78+Math.sin(this.sky.time.value*8+fire.phase)*.12;
      fire.light.intensity=7.5+Math.sin(this.sky.time.value*17+fire.phase)*2.2;
    }
    for (const blast of this.dirtBlasts || []) {
      const phase=(this.sky.time.value*.31+blast.phase)%1;
      const envelope=phase<.2?phase/.2:Math.max(0,(.38-phase)/.18);
      blast.sprite.visible=envelope>.01;
      blast.sprite.position.y=.9+envelope*2.8;
      blast.sprite.scale.set(2+envelope*7,1.5+envelope*4,1);
      blast.sprite.material.opacity=envelope*.72;
      blast.dirt.visible=envelope>.01;
      blast.dirt.material.opacity=envelope*.95;
      const attr=blast.dirt.geometry.attributes.position;
      for (let i=0;i<attr.count;i++) {
        const angle=i*2.399;
        attr.setXYZ(i,Math.cos(angle)*(.25+envelope*2.6),.15+envelope*(1.2+(i%4)*.48),Math.sin(angle)*(.25+envelope*2.6));
      }
      attr.needsUpdate=true;
    }
    if (this.core) {
      this.core.rotation.y += dt*.53;
      this.core.rotation.z = Math.sin(this.sky.time.value * .75) * .18;
    }
  }
}
