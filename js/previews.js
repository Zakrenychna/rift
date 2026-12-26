import {
  THREE,
  buildWeapon,
  buildCase,
  animateWeapon,
  disposeModel,
} from "./models.js";
export class Preview {
  constructor() {
    this.renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    this.renderer.setSize(480, 300);
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(35, 480 / 300, 0.01, 50);
    this.camera.position.set(2.7, 0.9, 0.9);
    this.camera.lookAt(0, 0, -0.4);
    this.scene.add(new THREE.HemisphereLight(0xd6eaff, 0x39254c, 3));
    const l = new THREE.DirectionalLight(0xffffff, 4);
    l.position.set(2, 4, 3);
    this.scene.add(l);
    this.cache = new Map();
    this.running = false;
  }
  model(item) {
    const previous = this.object;
    if (previous) this.scene.remove(previous);
    this.object = item.weapon
      ? buildWeapon(item.weapon, item)
      : buildCase(item.id, item.color);
    this.scene.add(this.object);
    // Acquire shared shader programs before disposing the old model. Dropping
    // the last material first forces WebGL to recompile on every preview.
    this.renderer.compile(this.scene, this.camera);
    if (previous) disposeModel(previous);
    return this.object;
  }
  icon(item) {
    if (this.cache.has(item.id)) return this.cache.get(item.id);
    this.model(item);
    this.renderer.setSize(300, 190);
    this.camera.aspect = 300 / 190;
    this.camera.updateProjectionMatrix();
    this.object.rotation.y = 0.35;
    this.renderer.render(this.scene, this.camera);
    const url = this.renderer.domElement.toDataURL();
    this.cache.set(item.id, url);
    return url;
  }
  mount(host, item) {
    this.stop();
    this.dragging = false;
    this.caseOpenAt = 0;
    this.camera.position.set(2.7, 0.9, 0.9);
    this.model(item);
    this.renderer.setSize(480, 280);
    this.camera.aspect = 480 / 280;
    this.camera.updateProjectionMatrix();
    host.appendChild(this.renderer.domElement);
    this.running = true;
    this.rotation = 0.4;
    let last = performance.now();
    const frame = (now) => {
      if (!this.running) return;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (!this.dragging) this.rotation += dt * 0.22;
      this.object.rotation.y = this.rotation;
      if (this.caseOpenAt) {
        const p = Math.min(1, (now - this.caseOpenAt) / 1000);
        this.object.children.forEach((c) => {
          if (c.userData.lid) {
            c.position.y = 0.28 + p * 0.7;
            c.rotation.x = -p * 0.8;
          }
        });
        this.camera.position.x = 2.7 - p * 0.5;
        this.camera.lookAt(0, 0, -0.4);
      }
      animateWeapon(this.object, now / 1000);
      this.renderer.render(this.scene, this.camera);
      this.frame = requestAnimationFrame(frame);
    };
    this.frame = requestAnimationFrame(frame);
    this.renderer.domElement.onpointerdown = (e) => {
      this.dragging = true;
      this.dragX = e.clientX;
      this.renderer.domElement.setPointerCapture(e.pointerId);
    };
    this.renderer.domElement.onpointermove = (e) => {
      if (this.dragging) {
        this.rotation += (e.clientX - this.dragX) * 0.015;
        this.dragX = e.clientX;
      }
    };
    this.renderer.domElement.onpointerup = () => (this.dragging = false);
  }
  inspect() {
    if (!this.object) return;
    this.object.rotation.z = 0.4;
    setTimeout(() => {
      if (this.object) this.object.rotation.z = 0;
    }, 1100);
  }
  openCase() {
    this.caseOpenAt = performance.now();
  }
  stop() {
    this.running = false;
    cancelAnimationFrame(this.frame);
    this.renderer.domElement.remove();
  }
}
