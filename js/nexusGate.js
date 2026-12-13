import { THREE } from "./models.js";

// The vortex shades only its own disc. A swirling flow field in Cartesian
// coordinates avoids a seam across the angle wrap, even right up to the gate.
const vortex = `
uniform float time;
varying vec2 p;
float hash(vec2 q) {
  vec3 b = fract(vec3(q.xyx) * vec3(.1031, .11369, .13787));
  b += dot(b, b.yzx + 19.19);
  return fract((b.x + b.y) * b.z);
}
float noise(vec2 q) {
  vec2 i = floor(q);
  vec2 f = fract(q);
  f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
             mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}
vec2 rotate2(vec2 v, float a) {
  float c = cos(a), s = sin(a);
  return vec2(c*v.x-s*v.y,s*v.x+c*v.y);
}
void main() {
  float r = length(p);
  vec2 q = rotate2(p, 5.2*r + .45*time);
  float flow = noise(q*4.2+time*.13)*.55 +
               noise(q*8.7-time*.19)*.26 +
               noise(q*23.2+time*.28)*.14 +
               noise(q*53.-time*.4)*.05;
  float cloud = (flow-.47)*.17;
  float rim = abs(r-.7-cloud);
  float core = abs(r-.22-cloud*.35);
  float hot = .5+.5*sin(3.4*p.y-2.*p.x+5.*flow+.42*time);
  vec3 tint = mix(vec3(.30,.008,1.), vec3(.008,.61,1.), hot);
  vec3 light = vec3(.009,.008,.04);
  light += tint * (.018 / (.032+rim) + .006 / (.019+core));
  light += tint * (.49+.41*sin(93.*r + 40.*flow - time*2.)) *
            pow(max(flow*1.6,0.),5.) * smoothstep(.24,.47,r);
  light += vec3(.72,.98,1.) * (.006 / (.003+rim) + .002 / (.004+core));
  vec2 stars = rotate2(p,.09*time)*94.;
  light += step(.983,hash(floor(stars))) *
           (1.-smoothstep(.0,.38,length(fract(stars)-.5)));
  light *= smoothstep(.105,.22,r);
  float alpha = 1.-smoothstep(.68,.98,r-cloud);
  gl_FragColor = vec4(light, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function buildGate(hub, mat, box, plane, wash) {
  const portal = new THREE.Group();
  portal.position.set(4, 4.95, -8);
  portal.rotation.y = 0.22;
  hub.add(portal);
  const pulse = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader: `
      varying vec2 p;
      void main() {
        p = uv * 2. - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: vortex,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const aperture = new THREE.Mesh(new THREE.PlaneGeometry(10.2, 10.2), pulse);
  aperture.renderOrder = 1;
  portal.add(aperture);

  const graphite = mat("#172633"), shell = mat("#82a0bb"),
    ice = mat("#64eaff", 1.8), plasma = mat("#8b5bff", 1.8);
  const cylinder = (rt, rb, h, y, material) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 48), material);
    mesh.position.set(4, y, -8);
    mesh.receiveShadow = true;
    hub.add(mesh);
  };
  cylinder(4.65, 4.85, 0.35, 0.18, graphite);
  cylinder(4.62, 4.64, 0.08, 0.39, ice);
  cylinder(4.15, 4.65, 0.28, 0.57, shell);
  cylinder(3.98, 4.12, 0.08, 0.74, graphite);
  const tau = 2 * Math.PI;
  for (let i = 0; i < 64; i++) {
    const a = tau * i / 64, large = i % 4 === 0;
    const x = 4 + Math.sin(a) * 3.49, z = -8 + Math.cos(a) * 3.49;
    box(x, 0.8, z, large ? 0.16 : 0.09, 0.04, large ? 0.72 : 0.33,
        large ? ice : shell).rotation.y = a;
  }
  plane(4, 0.013, -8, 24, 24, wash("#287afa", 0.94));
  plane(4, 0.015, -1.2, 5, 19, wash("#33bbff", 0.4));
  for (const side of [-1, 1]) {
    const x = 4 + 3.95 * side;
    box(x, 1.54, -8 - side * 0.86, 0.84, 2.4, 1.26, graphite);
    box(x, 2.48, -8 - side * 0.86, 0.95, 0.54, 1.33, shell);
    box(x, 1.51, -7.34 - side * 0.86, 0.17, 1.2, 0.05, ice);
    box(x, 1.51, -8.66 - side * 0.86, 0.17, 1.2, 0.05, ice);
  }

  const orbit = new THREE.Group();
  portal.add(orbit);
  const ring = (r, tube, material, parent = portal) => {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 100), material);
    parent.add(mesh);
    return mesh;
  };
  ring(3.81, 0.16, shell);
  ring(3.99, 0.046, plasma);
  ring(3.64, 0.036, ice);
  const segments = new THREE.InstancedMesh(new THREE.BoxGeometry(), graphite, 72);
  const ticks = new THREE.InstancedMesh(new THREE.BoxGeometry(), ice, 72);
  const segment = new THREE.Object3D();
  for (let i = 0; i < 72; i++) {
    const a = i * tau / 72, large = i % 6 === 0;
    segment.rotation.z = a;
    segment.position.set(-Math.sin(a) * 3.93, Math.cos(a) * 3.93, 0);
    segment.scale.set(0.31, large ? 0.84 : 0.39, large ? 0.68 : 0.45);
    segment.updateMatrix();
    segments.setMatrixAt(i, segment.matrix);
    segment.scale.set(large ? 0.155 : 0.11, large ? 0.61 : 0.1, large ? 0.72 : 0.5);
    segment.updateMatrix();
    ticks.setMatrixAt(i, segment.matrix);
  }
  orbit.add(segments, ticks);

  const flecks = new THREE.BufferGeometry();
  const points = [];
  for (let i = 0; i < 370; i++) {
    const a = i * 2.4, r = 3.25 + Math.sin(i * 19) * 1.3 + Math.cos(i);
    points.push(Math.cos(a) * r, Math.sin(a) * r, Math.sin(i * 5.1) * 2.5);
  }
  flecks.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  const sparks = new THREE.Points(flecks, new THREE.PointsMaterial({
    color: "#c1edff", size: 0.035, depthWrite: false,
    transparent: true, blending: THREE.AdditiveBlending,
  }));
  sparks.renderOrder = 2;
  portal.add(sparks);
  const light = new THREE.PointLight(0x578bff, 145, 26, 1.7);
  light.position.set(4, 4.75, -6);
  hub.add(light);

  return (time) => {
    pulse.uniforms.time.value = time;
    orbit.rotation.z = time * 0.14;
    sparks.rotation.z = -time * 0.32;
    sparks.rotation.y = Math.sin(time * 0.21) * 0.28;
    light.intensity = 145 + 25 * Math.sin(time * 1.7);
  };
}
