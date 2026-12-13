import { THREE } from "./models.js";
import { arenaMaps } from "./arenaMaps.js";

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
      rings: { value: ["nexus", "pillars", "arena"].includes(name) ? 1 : 0 },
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
    ctx.fillStyle = "#162031";
    ctx.fillRect(-28, -28, 56, 56);
    for (let z = -28; z < 28; z += 4) {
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
  const pale = name === "arena";
  const basalt = pale ? "#7394ab" : dark;
  const trim = style.trim;
  const mountain = name === "dunes" || pale;
  if (mountain) landscape(group, pale, rng);

  function face(x, z, yaw) {
    const dx = Math.cos(yaw), dz = Math.sin(yaw);
    return (batch, a, y, out, w, h, d, color, roll) => batch.add(
      x + dx*a + dz*out, y, z - dz*a + dx*out, w, h, d, color, yaw, roll,
    );
  }

  for (const [x, z, w, d, h] of style.blocks) {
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
        if (name === "pillars" || (name === "nexus" && x === 200))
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
    if (mountain) continue;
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
  tick(dt) {
    if (!this.root.visible) return;
    this.sky.time.value += dt;
    if (this.core) {
      this.core.rotation.y += dt*.53;
      this.core.rotation.z = Math.sin(this.sky.time.value * .75) * .18;
    }
  }
}
