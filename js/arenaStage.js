import { THREE } from "./models.js";
import { houseFloorHeight, sequence } from "./arenaMaps.js";
import { arenaGround, texture } from "./arenaMaterials.js";
import { buildStructures } from "./arenaStructures.js";

// Atmospheric backdrop in camera space. The planet, rings and clouds stay
// fixed on the horizon while the nearby towers have true 3D parallax.
function makeSky(group, name, style) {
  const rng = sequence(713);
  const noise = new THREE.DataTexture(
    Uint8Array.from({ length: 256 * 256 }, () => rng() * 256),
    256,
    256,
    THREE.RedFormat,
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
      rings: { value: ["nexus", "relay"].includes(name) ? 1 : 0 },
      planetSize: { value: name === "relay" ? 0.23 : 0.128 },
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
        if (rings>0. && dot(orbit,d)>0.) {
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

        vec2 uv = d.xz / (h+.13);
        float wisps = clouds(uv*vec2(.026,.055));
        float veil = clouds(uv*.009 + wisps*.014);
        float amount = smoothstep(.46,.78, .4*wisps+.6*veil);
        vec3 overcast = mix(horizon*.83,vec3(.94,.93,.9),smoothstep(.34,.7,wisps));
        color = mix(color,overcast,amount*(1.-smoothstep(.16,.85,h))*(1.-.65*rings));
        color += vec3(1.,.9,.74) * (.56 * exp(-sunDist*4.7) + .76*exp(-sunDist*31.)
            + (1.-smoothstep(.014,.017,sunDist)));
        if (rings < .5 && h < .32) {
          // Distant ridges stay behind the real, traversable districts.
          vec2 bearing = normalize(d.xz);
          float farH = clouds(bearing*.037)*.3 - .026;
          float nearH = clouds(bearing*.024+vec2(.31,.6))*.235-.05;
          color = mix(color,sky*.42+horizon*.57,1.-smoothstep(farH-.003,farH,h));
          color = mix(color,sky*.29+horizon*.54,1.-smoothstep(nearH-.003,nearH,h));
          color = mix(horizon,color,smoothstep(.0,.085,h));
        }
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

function buildDirtBlasts(group, style) {
  const cloudMap = texture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, "#c19a6bde");
    g.addColorStop(0.5, "#81664bb8");
    g.addColorStop(1, "#57463800");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  return style.trenches.slice(0, 4).map((trench, index) => {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: cloudMap,
        color: "#c49b6c",
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    sprite.position.set(200 + trench.x, 1.5, trench.z);
    sprite.scale.set(1, 1, 1);
    group.add(sprite);
    const points = new Float32Array(18 * 3);
    for (let i = 0; i < 18; i++) points[i * 3 + 1] = 0.2;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(points, 3));
    const dirt = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: "#b28a5e", size: 0.22, transparent: true, opacity: 0, depthWrite: false }),
    );
    dirt.position.set(200 + trench.x, 0, trench.z);
    group.add(dirt);
    return { sprite, dirt, origin: { x: 200 + trench.x, z: trench.z }, phase: index * 0.83 };
  });
}

function buildRuinsFire(group, style) {
  const rng = sequence(9459);
  const map = texture(128, 192, (ctx) => {
    for (let i = 0; i < 98; i++) {
      const t = rng(),
        x = 64 + (rng() - 0.5) * (78 - 48 * t),
        y = 157 - t * 117;
      const r = 6 + (1 - t) * 23;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
      glow.addColorStop(0, t < 0.28 ? "#ffe9a0c5" : "#f580287d");
      glow.addColorStop(1, "#b84b1300");
      ctx.fillStyle = glow;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
  return style.houses.map(({ x, z }, i) => {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    );
    sprite.position.set(200 + x, 1.35, z);
    const light = new THREE.PointLight("#ff803e", 9, 9, 1.7);
    light.position.set(200 + x, 0.8, z);
    group.add(sprite, light);
    return { sprite, light, phase: i * 1.9 };
  });
}

// Borrow the shared lights for the current match and restore them on exit.
export class ArenaStage {
  constructor(world) {
    this.world = world;
    this.root = new THREE.Group();
    this.root.visible = false;
    world.scene.add(this.root);
  }
  build(layout) {
    const { name, style, half } = layout;
    if (this.name === name && this.half === half) return;
    const resources = new Set();
    this.root.traverse((mesh) => {
      if (!mesh.isSprite) resources.add(mesh.geometry);
      if (mesh.isInstancedMesh) mesh.dispose();
      resources.add(mesh.material);
      resources.add(mesh.material?.map);
      resources.add(mesh.material?.aoMap);
    });
    for (const resource of resources) resource?.dispose();
    this.sky?.noiseMap.value.dispose();
    this.root.clear();
    this.name = name;
    this.half = half;
    this.sky = makeSky(this.root, name, style);
    this.root.add(arenaGround(layout));
    this.details = buildStructures(this.root, layout);
    this.dirtBlasts = name === "ruins" ? buildDirtBlasts(this.root, style) : [];
    if (["pillars", "dunes", "foundry", "ruins", "frontline", "canopy"].includes(name)) {
      const rng = sequence(731 + name.length);
      const count = name === "pillars" ? 320 : 95;
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        positions[i * 3] = 200 + (rng() - 0.5) * 52;
        positions[i * 3 + 1] = 0.8 + rng() * 17;
        positions[i * 3 + 2] = (rng() - 0.5) * 52;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      this.weather = new THREE.Points(
        geo,
        new THREE.PointsMaterial({
          color: name === "pillars" ? "#ecf8ff" : name === "foundry" ? "#ff874a" : "#ac9a79",
          size: name === "pillars" ? 0.055 : 0.035,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
          sizeAttenuation: true,
        }),
      );
      this.weather.frustumCulled = false;
      this.root.add(this.weather);
    } else this.weather = null;
    this.fires = name === "ruins" ? buildRuinsFire(this.root, style) : [];
  }
  show(layout) {
    this.hide();
    this.build(layout);
    const { scene, sun, camera } = this.world;
    const { style } = layout;
    const skyLight = scene.children.find((o) => o.isHemisphereLight);
    this.previous = {
      fog: scene.fog,
      far: camera.far,
      sun: sun.position.clone(),
      target: sun.target.position.clone(),
      color: sun.color.clone(),
      intensity: sun.intensity,
      skyLight,
      sky: skyLight.color.clone(),
      bounce: skyLight.groundColor.clone(),
      ambient: skyLight.intensity,
    };
    skyLight.color.set("#d8e3ec");
    skyLight.groundColor.set(style.deck);
    skyLight.intensity = 1.76;
    scene.fog = new THREE.Fog(style.horizon, 24, 164);
    camera.far = 220;
    camera.updateProjectionMatrix();
    sun.color.set(style.sun);
    sun.intensity = 3.4;
    this.root.visible = true;
    this.trackPlayer();
  }
  hide() {
    if (!this.root.visible) return;
    const { scene, sun, camera } = this.world;
    const p = this.previous;
    p.skyLight.color.copy(p.sky);
    p.skyLight.groundColor.copy(p.bounce);
    p.skyLight.intensity = p.ambient;
    scene.fog = p.fog;
    camera.far = p.far;
    camera.updateProjectionMatrix();
    sun.position.copy(p.sun);
    sun.target.position.copy(p.target);
    sun.target.updateMatrixWorld();
    sun.color.copy(p.color);
    sun.intensity = p.intensity;
    this.root.visible = false;
  }
  floorHeightAt(x, z) {
    return houseFloorHeight(this.name, x, z);
  }
  trackPlayer() {
    const { sun, position: p } = this.world;
    // Keep a high-resolution shadow frustum around the player, including
    // when moving beyond the old arena or starting a new round in a suburb.
    const x = Math.round(p.x / 4) * 4,
      z = Math.round(p.z / 4) * 4;
    if (x !== sun.target.position.x || z !== sun.target.position.z) {
      sun.position.set(x + 49, 66, z - 45);
      sun.target.position.set(x, 0, z);
      sun.target.updateMatrixWorld();
    }
    for (const { mesh, x, z, radius } of this.details)
      mesh.visible = (p.x - x) ** 2 + (p.z - z) ** 2 < radius * radius;
  }
  tick(dt) {
    if (!this.root.visible) return;
    this.trackPlayer();
    this.sky.time.value += dt;
    if (this.weather) {
      const attr = this.weather.geometry.attributes.position;
      const fall = this.name === "pillars" ? 3.5 : this.name === "foundry" ? -1.7 : 0.58;
      const { x, z } = this.world.position;
      for (let i = 0; i < attr.count; i++) {
        const dx = attr.getX(i) - x + dt * 0.48;
        const dz = attr.getZ(i) - z + dt * 0.22;
        attr.setXYZ(
          i,
          x + dx - 52 * Math.round(dx / 52),
          (attr.getY(i) - dt * fall + 18) % 18,
          z + dz - 52 * Math.round(dz / 52),
        );
      }
      attr.needsUpdate = true;
    }
    for (const fire of this.fires || []) {
      const flicker =
        1 +
        Math.sin(this.sky.time.value * 11 + fire.phase) * 0.11 +
        Math.sin(this.sky.time.value * 19 + fire.phase) * 0.055;
      fire.sprite.scale.set(1.9 * flicker, 3.4 * flicker, 1);
      fire.sprite.material.opacity = 0.78 + Math.sin(this.sky.time.value * 8 + fire.phase) * 0.12;
      fire.light.intensity = 7.5 + Math.sin(this.sky.time.value * 17 + fire.phase) * 2.2;
    }
    for (const blast of this.dirtBlasts || []) {
      const phase = (this.sky.time.value * 0.31 + blast.phase) % 1;
      const envelope = phase < 0.2 ? phase / 0.2 : Math.max(0, (0.38 - phase) / 0.18);
      blast.sprite.visible = envelope > 0.01;
      blast.sprite.position.y = 0.9 + envelope * 2.8;
      blast.sprite.scale.set(2 + envelope * 7, 1.5 + envelope * 4, 1);
      blast.sprite.material.opacity = envelope * 0.72;
      blast.dirt.visible = envelope > 0.01;
      blast.dirt.material.opacity = envelope * 0.95;
      const attr = blast.dirt.geometry.attributes.position;
      for (let i = 0; i < attr.count; i++) {
        const angle = i * 2.399;
        attr.setXYZ(
          i,
          Math.cos(angle) * (0.25 + envelope * 2.6),
          0.15 + envelope * (1.2 + (i % 4) * 0.48),
          Math.sin(angle) * (0.25 + envelope * 2.6),
        );
      }
      attr.needsUpdate = true;
    }
  }
}
