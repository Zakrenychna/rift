import { THREE } from "./models.js";

const CAPACITY = 512;
export const FX_QUALITY = {
  low: { budget: 80, resolution: 512 },
  medium: { budget: 160, resolution: 512 },
  high: { budget: 320, resolution: 1024 },
  ultra: { budget: 512, resolution: 1024 },
};
export const FX_FRAMES = {
  muzzle: [0, 4],
  impact: [4, 4],
  burst: [8, 4],
  shard: [12, 1],
  spark: [13, 1],
  halo: [14, 1],
  wisp: [15, 1],
};
const vertexShader = `
  attribute vec3 offset;
  attribute vec3 scaleRotation;
  attribute vec4 tintOpacity;
  attribute float tile;
  attribute vec4 endPoint;
  uniform vec3 cameraRight;
  uniform vec3 cameraUp;
  varying vec2 atlasUV;
  varying vec2 localUV;
  varying vec4 tint;
  void main(){
    float c=cos(scaleRotation.z),s=sin(scaleRotation.z);
    vec2 corner=position.xy*scaleRotation.xy;
    vec2 rotated=vec2(c*corner.x-s*corner.y,s*corner.x+c*corner.y);
    vec3 world=offset+cameraRight*rotated.x+cameraUp*rotated.y;
    if(endPoint.w>.5){
      vec3 axis=endPoint.xyz-offset;
      vec3 side=cross(axis,cameraPosition-(offset+endPoint.xyz)*.5);
      side=length(side)>.0001?normalize(side):cameraRight;
      world=offset+axis*(position.x+.5)+side*position.y*scaleRotation.x;
    }
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.0);
    float column=mod(tile,4.0),row=floor(tile/4.0);
    // Inset by one pixel of the smallest atlas to avoid sampling adjacent cells.
    localUV=uv;
    atlasUV=(vec2(column,3.0-row)+mix(vec2(.008),vec2(.992),uv))/4.0;
    tint=tintOpacity;
  }
`;
const fragmentShader = `
  uniform sampler2D atlas;
  varying vec2 atlasUV;
  varying vec2 localUV;
  varying vec4 tint;
  void main(){
    vec3 energy=texture2D(atlas,atlasUV).rgb;
    float edge=min(min(localUV.x,localUV.y),min(1.0-localUV.x,1.0-localUV.y));
    float opacity=tint.a*smoothstep(0.0,.045,edge);
    if(max(max(energy.r,energy.g),energy.b)*opacity<.006)discard;
    gl_FragColor=vec4(energy*tint.rgb,opacity);
    #include <colorspace_fragment>
  }
`;

export class SpriteFX {
  constructor(scene, camera) {
    this.camera = camera;
    this.capacity = CAPACITY;
    this.count = 0;
    this.dropped = 0;
    this.ready = false;
    this.loadError = null;
    this.generation = 0;
    this.budget = 320;
    this.quality = "high";
    this.particles = Array.from({ length: CAPACITY }, () => ({}));
    this.offsets = new Float32Array(CAPACITY * 3);
    this.scales = new Float32Array(CAPACITY * 3);
    this.tints = new Float32Array(CAPACITY * 4);
    this.tiles = new Float32Array(CAPACITY);
    this.endPoints = new Float32Array(CAPACITY * 4);
    this.geometry = new THREE.InstancedBufferGeometry();
    this.geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(
        [-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0],
        3,
      ),
    );
    this.geometry.setAttribute(
      "uv",
      new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2),
    );
    this.geometry.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [name, array, size] of [
      ["offset", this.offsets, 3],
      ["scaleRotation", this.scales, 3],
      ["tintOpacity", this.tints, 4],
      ["tile", this.tiles, 1],
      ["endPoint", this.endPoints, 4],
    ])
      this.geometry.setAttribute(
        name,
        new THREE.InstancedBufferAttribute(array, size).setUsage(
          THREE.DynamicDrawUsage,
        ),
      );
    this.geometry.instanceCount = 0;
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        atlas: { value: null },
        cameraRight: { value: new THREE.Vector3(1, 0, 0) },
        cameraUp: { value: new THREE.Vector3(0, 1, 0) },
      },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = "RIFT pooled sprite VFX";
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 2;
    scene.add(this.mesh);
  }
  setQuality(quality) {
    const config = FX_QUALITY[quality] || FX_QUALITY.high;
    this.quality = quality in FX_QUALITY ? quality : "high";
    this.budget = config.budget;
    this.count = Math.min(this.count, this.budget);
    if (this.resolution === config.resolution) return;
    this.resolution = config.resolution;
    const generation = ++this.generation;
    this.ready = false;
    this.loadError = null;
    const url = new URL(
      `../assets/sprites/rift-fx-${config.resolution}-v1.webp`,
      import.meta.url,
    ).href;
    new THREE.TextureLoader().load(
      url,
      (texture) => {
        if (generation !== this.generation) {
          texture.dispose();
          return;
        }
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.generateMipmaps = true;
        texture.anisotropy = 1;
        this.material.uniforms.atlas.value?.dispose();
        this.material.uniforms.atlas.value = texture;
        this.ready = true;
      },
      undefined,
      () => {
        if (generation === this.generation) {
          this.loadError = "VFX atlas failed to load";
          console.error(this.loadError, url);
        }
      },
    );
  }
  emit(kind, position, color, size = 0.4, lifetime = 0.3, options = {}) {
    if (!this.ready) return false;
    const dx = position.x - this.camera.position.x,
      dy = position.y - this.camera.position.y,
      dz = position.z - this.camera.position.z;
    if (dx * dx + dy * dy + dz * dz > 6400) return false;
    if (this.count >= this.budget) {
      this.dropped++;
      return false;
    }
    const p = this.particles[this.count++],
      frames = FX_FRAMES[kind] || FX_FRAMES.spark;
    const tint = (this.colorScratch ??= new THREE.Color());
    tint.set(color);
    p.x = position.x;
    p.y = position.y;
    p.z = position.z;
    p.vx = options.vx || 0;
    p.vy = options.vy || 0;
    p.vz = options.vz || 0;
    p.age = 0;
    p.life = Math.max(0.02, lifetime);
    p.size = size;
    p.aspect = options.aspect || 1;
    p.grow = options.grow ?? 1.6;
    p.rotation = options.rotation ?? Math.random() * Math.PI * 2;
    p.spin = options.spin || 0;
    p.gravity = options.gravity || 0;
    p.start = frames[0];
    p.frames = frames[1];
    p.r = tint.r;
    p.g = tint.g;
    p.b = tint.b;
    p.opacity = options.opacity ?? 1;
    p.follow = options.follow || null;
    p.beam = !!options.end;
    p.endX = options.end?.x || 0;
    p.endY = options.end?.y || 0;
    p.endZ = options.end?.z || 0;
    return true;
  }
  muzzle(point, color, scale = 1, follow = null) {
    this.emit("muzzle", point, color, 0.46 * scale, 0.085, {
      grow: 1.2,
      opacity: 1.5,
      follow,
    });
  }
  beam(start, end, color, width = 0.045, lifetime = 0.07) {
    return this.emit("spark", start, color, width, lifetime, {
      end,
      grow: 1,
      opacity: 1.15,
      rotation: 0,
    });
  }
  impact(point, color) {
    this.emit("impact", point, color, 0.6, 0.23, { grow: 1.5 });
    this.scatter(point, color, 4, 0.6);
  }
  burst(point, color, count = 12) {
    this.emit("burst", point, color, 1.25, 0.55, { grow: 2, opacity: 1.3 });
    this.emit("halo", point, color, 0.5, 0.35, { grow: 4, opacity: 0.45 });
    this.scatter(point, color, count, 1);
  }
  scatter(point, color, count, scale) {
    const amount = Math.max(
      2,
      Math.ceil(
        Math.min(24, count) *
          (this.quality === "low" ? 0.4 : this.quality === "medium" ? 0.65 : 1),
      ),
    );
    for (let i = 0; i < amount; i++)
      this.emit(
        i % 3 ? "spark" : "shard",
        point,
        color,
        (i % 3 ? 0.18 : 0.26) * scale,
        0.25 + Math.random() * 0.35,
        {
          vx: (Math.random() - 0.5) * 5 * scale,
          vy: (Math.random() - 0.15) * 4 * scale,
          vz: (Math.random() - 0.5) * 5 * scale,
          grow: 0.35,
          spin: (Math.random() - 0.5) * 5,
          gravity: 3,
        },
      );
  }
  elimination(point, tier) {
    const color =
      tier === "Divine"
        ? "#ffe39a"
        : tier === "Contraband"
          ? "#ae79ff"
          : "#f184ff";
    this.emit("burst", point, color, 2.5, 0.85, { grow: 1.8, spin: 0.6 });
    for (let i = 0; i < 3; i++)
      this.emit(
        "wisp",
        { x: point.x + (i - 1) * 0.5, y: point.y, z: point.z },
        color,
        1.1,
        0.8,
        { grow: 1.6, vy: 0.7 + i * 0.2, spin: i % 2 ? 1 : -1, opacity: 0.7 },
      );
  }
  update(dt) {
    this.camera.updateMatrixWorld();
    this.material.uniforms.cameraRight.value.setFromMatrixColumn(
      this.camera.matrixWorld,
      0,
    );
    this.material.uniforms.cameraUp.value.setFromMatrixColumn(
      this.camera.matrixWorld,
      1,
    );
    for (let i = 0; i < this.count;) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.particles[i] = this.particles[--this.count];
        this.particles[this.count] = p;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= p.gravity * dt;
      p.rotation += p.spin * dt;
      if (p.follow) {
        this.followScratch ??= new THREE.Vector3();
        this.followScratch.copy(p.follow).applyMatrix4(this.camera.matrixWorld);
        p.x = this.followScratch.x;
        p.y = this.followScratch.y;
        p.z = this.followScratch.z;
      }
      const t = p.age / p.life,
        size = p.size * (1 + (p.grow - 1) * t),
        alpha = p.opacity * Math.pow(1 - t, 1.35);
      const a = i * 3,
        b = i * 4;
      this.offsets[a] = p.x;
      this.offsets[a + 1] = p.y;
      this.offsets[a + 2] = p.z;
      this.scales[a] = size * p.aspect;
      this.scales[a + 1] = size;
      this.scales[a + 2] = p.rotation;
      this.tints[b] = p.r;
      this.tints[b + 1] = p.g;
      this.tints[b + 2] = p.b;
      this.tints[b + 3] = alpha;
      this.tiles[i] =
        p.start + Math.min(p.frames - 1, Math.floor(t * p.frames));
      this.endPoints[b] = p.endX;
      this.endPoints[b + 1] = p.endY;
      this.endPoints[b + 2] = p.endZ;
      this.endPoints[b + 3] = p.beam ? 1 : 0;
      i++;
    }
    this.geometry.instanceCount = this.count;
    this.mesh.visible = this.ready && this.count > 0;
    if (this.count)
      for (const name of [
        "offset",
        "scaleRotation",
        "tintOpacity",
        "tile",
        "endPoint",
      ]) {
        const attribute = this.geometry.getAttribute(name);
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, this.count * attribute.itemSize);
        attribute.needsUpdate = true;
      }
  }
  clear() {
    this.count = 0;
    this.geometry.instanceCount = 0;
    this.mesh.visible = false;
  }
  dispose() {
    this.generation++;
    this.clear();
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.uniforms.atlas.value?.dispose();
    this.material.dispose();
  }
}
