import { THREE, buildWeapon, animateWeapon, disposeModel } from "./models.js";
import { buildEnvironment, animateEnvironment } from "./environment.js";
import { getWeapon } from "./weaponData.js";
import { Sound } from "./audio.js";
import { BotArena } from "./arena.js";
import { SpriteFX } from "./spriteFX.js";

export class RiftWorld {
  constructor(events = {}) {
    this.events = events;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#091420");
    this.scene.fog = new THREE.Fog("#091420", 40, 155);
    this.camera = new THREE.PerspectiveCamera(
      72,
      innerWidth / innerHeight,
      0.04,
      250,
    );
    this.camera.rotation.order = "YXZ";
    this.scene.add(this.camera);
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    document.querySelector("#world").appendChild(this.renderer.domElement);
    this.clock = new THREE.Clock();
    this.keys = {};
    this.position = new THREE.Vector3(10, 1.7, 18);
    this.yaw = 0;
    this.pitch = 0;
    this.velocity = new THREE.Vector3();
    this.velocityY = 0;
    this.height = 1.7;
    this.onGround = true;
    this.locked = false;
    this.inRange = false;
    this.inArena = false;
    this.exploring = false;
    this.targets = [];
    this.effects = [];
    this.spriteFX = new SpriteFX(this.scene, this.camera);
    this.fov = 72;
    this.health = 100;
    this.matchAmmo = {};
    this.sound = new Sound();
    this.lastShot = 0;
    this.knifeParticleAt = 0;
    this.recoil = 0;
    this.reloadEnd = 0;
    this.inspectEnd = 0;
    this.slideEnd = 0;
    this.held = false;
    this.resetMedkit();
    this.scanUntil = 0;
    this.elapsed = 0;
    this.playTime = 0;
    this.session = { shots: 0, hits: 0, kills: 0, damage: 0 };
    buildEnvironment(this);
    this.arena = new BotArena(this);
    this.setWeapon("Plasma AR");
    this.gun.visible = false;
    this.bind();
    this.animate();
  }
  createTarget(x, z) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    const metal = new THREE.MeshStandardMaterial({
        color: "#91a8ba",
        metalness: 0.6,
        roughness: 0.3,
      }),
      glow = new THREE.MeshStandardMaterial({
        color: "#ff667e",
        emissive: "#ff315c",
        emissiveIntensity: 2,
      });
    const add = (geo, m, px, py, pz, head = false) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(px, py, pz);
      mesh.castShadow = true;
      mesh.userData.head = head;
      group.add(mesh);
    };
    add(new THREE.CylinderGeometry(0.45, 0.3, 0.95, 8), metal, 0, 1.3, 0);
    add(new THREE.IcosahedronGeometry(0.29, 1), metal, 0, 2, 0, true);
    add(new THREE.BoxGeometry(0.35, 0.12, 0.08), glow, 0, 2, 0.25, true);
    add(new THREE.SphereGeometry(0.16, 10, 8), glow, 0, 1.4, 0.4);
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(0.18, 0.8, 0.22), metal, s * 0.19, 0.45, 0);
      add(new THREE.BoxGeometry(0.14, 0.8, 0.19), metal, s * 0.54, 1.23, 0);
    }
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.8, 0.9, 0.1, 24),
      metal,
    );
    base.position.y = 0.05;
    group.add(base);
    group.userData = { hp: 100, active: true, respawn: 0, baseY: 0 };
    this.scene.add(group);
    this.targets.push(group);
  }
  bind() {
    window.addEventListener("resize", () => {
      this.camera.aspect = innerWidth / innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(innerWidth, innerHeight);
    });
    window.addEventListener("blur", () => {
      if (this.locked) this.unlock();
    });
    document.addEventListener("pointerlockchange", () => {
      if (!this.touch && !this.dragLook)
        this.setLocked(document.pointerLockElement === this.renderer.domElement);
    });
    document.addEventListener("pointerlockerror", () => this.lockFailed());
    document.addEventListener("mousemove", (e) => {
      if (!this.locked || this.touch || (this.dragLook && !(e.buttons & 2))) return;
      this.yaw -= e.movementX * 0.002 * this.sensitivity;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch - e.movementY * 0.002 * this.sensitivity,
        -1.48,
        1.48,
      );
    });
    window.addEventListener("keydown", (e) => {
      if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      if (e.code === "Escape" && this.locked && (this.dragLook || this.touch)) return this.unlock();
      if (!this.locked || !this.canAct()) return;
      this.keys[e.code] = true;
      if (["Space", "Tab"].includes(e.code)) e.preventDefault();
      if (e.code === "KeyG" && !e.repeat && this.inArena && this.arena.rally()) {
        this.sound.tone(650, .22, "sine", 1050);
        this.events.message?.("Rally point placed · Allies regroup for 8s");
      }
      if (this.inArena && this.arena.time < this.arena.warmup) return;
      if (e.code === "Space" && this.onGround) {
        this.velocityY = 6.8;
        this.onGround = false;
      }
      if (
        ["ControlLeft", "ControlRight", "KeyC"].includes(e.code) &&
        !e.repeat && (this.keys.ShiftLeft || this.keys.ShiftRight) && this.onGround &&
        (this.slideEnd === 0 || this.elapsed >= this.slideEnd + 0.45)
      ) {
        this.slideEnd = this.elapsed + 0.75;
        this.velocity.set(
          -Math.sin(this.yaw) * 14,
          0,
          -Math.cos(this.yaw) * 14,
        );
      }
      if (e.code === "KeyR") this.reload();
      if (e.code === "KeyI") this.inspect();
      if (e.code === "KeyE") this.interact();
      if (e.code === "KeyF" && !e.repeat && this.inArena && this.elapsed >= this.medkitReadyAt) {
        if (this.health >= 100) return;
        this.medkitStarted = this.elapsed;
      }
    });
    window.addEventListener("keyup", (e) => {
      this.keys[e.code] = false;
      if (e.code === "KeyF" && this.medkitStarted !== null) {
        this.healPlayer(this.elapsed - this.medkitStarted >= 3 ? 100 : 35);
        this.medkitStarted = null;
      }
    });
    this.renderer.domElement.addEventListener("mousedown", (e) => {
      if (!this.locked || !this.canAct() || this.touch) return;
      if (e.button === 2) {
        this.aiming = true;
        return;
      }
      if (e.button !== 0) return;
      if (this.locked && (this.inRange || this.inArena)) {
        this.pressFire();
      }
    });
    window.addEventListener("mouseup", (e) => {
      if (e.button === 0) this.held = false;
      if (e.button === 2) this.aiming = false;
    });
    this.renderer.domElement.addEventListener("contextmenu", (e) =>
      e.preventDefault(),
    );
    this.renderer.domElement.addEventListener("click", () => {
      if (!this.touch && !this.locked && this.exploring && !this.arena.finished) this.lock();
    });
  }
  canAct() {
    return !this.inArena || (this.arena.player.active && !this.arena.finished && !this.arena.roundResetAt);
  }
  setLocked(value) {
    this.locked = value;
    this.keys = {};
    this.held = this.aiming = false;
    this.medkitStarted = null;
    this.burstLeft = undefined;
    document.body.classList.toggle("pointer-locked", value);
    document.body.classList.toggle("is-aiming", value && this.aiming);
    document.body.classList.toggle("drag-look", !!this.dragLook && value);
    this.events.lock?.(value);
  }
  unlock() {
    if (document.pointerLockElement) document.exitPointerLock();
    if (this.locked) this.setLocked(false);
  }
  lockFailed() {
    if (this.locked || !this.exploring) return;
    // Embedded browsers may not expose pointer lock. A held right button
    // scopes mouse motion to deliberate drags; arrow keys allow full turns.
    this.dragLook = true;
    this.setLocked(true);
    this.events.message?.("Mouse capture unavailable · Right-drag or use arrows to look · Esc pauses");
  }
  lock() {
    this.exploring = true;
    document.activeElement?.blur();
    if (this.touch || this.dragLook) return this.setLocked(true);
    try {
      this.renderer.domElement.requestPointerLock()?.catch(() => this.lockFailed());
    } catch {
      this.lockFailed();
    }
  }
  removeEffect(effect) {
    effect.restore?.();
    if (effect.mesh) {
      this.scene.remove(effect.mesh);
      effect.mesh.geometry?.dispose();
      effect.mesh.material?.map?.dispose();
      effect.mesh.material?.dispose();
    }
  }
  setRange(value) {
    this.spriteFX.clear();
    this.arena.stop();
    this.effects.forEach((e) => this.removeEffect(e));
    this.effects = [];
    this.colliders = this.colliders.filter((c) => !c.expires);
    this.keys = {};
    this.resetMedkit();
    this.burstLeft = undefined;
    this.slideEnd = this.inspectEnd = this.scanUntil = this.timeEnd = 0;
    this.aiming = this.held = false;
    this.height = 1.7;
    this.onGround = true;
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();
    this.lastShot = -Infinity;
    this.nearest = null;
    this.events.prompt?.("");
    if (value) {
      for (const target of this.targets) {
        target.visible = target.userData.active = true;
        target.userData.hp = 100;
        target.userData.liftEnd = 0;
        target.position.y = 0;
      }
    }
    this.inArena = false;
    this.inRange = value;
    this.exploring = true;
    this.position.copy(
      value ? this.rangeSpawn : new THREE.Vector3(10, 1.7, 18),
    );
    this.yaw = 0;
    this.pitch = 0;
    this.camera.position.copy(this.position);
    this.camera.rotation.set(0, 0, 0);
    this.camera.updateMatrixWorld(true);
    this.velocity.set(0, 0, 0);
    this.velocityY = 0;
    this.gun.visible = value;
    if (value) this.rooms.range.updateMatrixWorld(true);
    this.reloadEnd = 0;
    this.ammo = this.cfg.magazine;
    this.events.ammo?.(this.ammo, false);
  }
  resetMedkit() {
    this.medkitStarted = null;
    this.medkitReadyAt = 0;
  }
  healPlayer(amount) {
    if (!this.inArena || !this.locked || !this.canAct() || this.elapsed < this.medkitReadyAt || this.health >= 100) return;
    const before = this.health;
    this.arena.healPlayer(amount);
    this.medkitReadyAt = this.elapsed + (amount === 35 ? 9 : 15);
    this.sound.tone(380, 0.3, "sine", 880);
    this.events.message?.(`Medkit · +${Math.ceil(this.health - before)} HP`);
  }
  startArena(options) {
    this.setRange(false);
    this.matchAmmo = {};
    this.inArena = true;
    this.gun.visible = true;
    this.arena.start(options);
    this.camera.position.copy(this.position);
    this.camera.rotation.set(0, 0, 0);
    this.camera.updateMatrixWorld(true);
  }
  combatTargets() {
    return this.inArena ? this.arena.targets() : this.targets;
  }
  setWeapon(name, skin, color = null) {
    if (this.inArena && this.cfg) this.matchAmmo[this.weapon] = this.ammo;
    this.cfg = getWeapon(name);
    this.weapon = this.cfg.name;
    this.skin = skin;
    if (this.gun) {
      this.camera.remove(this.gun);
      disposeModel(this.gun);
    }
    this.gun = buildWeapon(this.weapon, skin);
    this.gun.userData.drawStart = this.elapsed;
    for (const material of this.gun.userData.materials) {
      material.userData.weaponBaseColor = material.color.clone();
      if (material.emissive) material.userData.weaponBaseEmissive = material.emissive.clone();
    }
    this.setWeaponColor(color);
    if (this.weapon === "Butterfly Knife") {
      const violet = "#c56bff";
      const point = this.position.clone().add(
        new THREE.Vector3(0, -0.15, -0.7).applyQuaternion(this.camera.quaternion),
      );
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        this.spriteFX.emit("spark", point, violet, 0.12, 0.32, {
          vx: Math.cos(angle) * 1.4,
          vy: 0.45 + Math.sin(angle) * 0.8,
          vz: Math.sin(angle) * 1.4,
          grow: 0.25,
          spin: 5,
        });
      }
      this.spriteFX.emit("halo", point, violet, 0.24, 0.4, { grow: 3, opacity: 0.75 });
      this.events.message?.("Butterfly Knife · +20% movement speed");
    }
    // Keep the foreground readable in the shadowed half of each arena.
    for (const material of this.gun.userData.materials)
      material.metalness = Math.min(.4, material.metalness);
    this.gun.position.set(0.3, -0.3, -0.55);
    this.gun.scale.setScalar(0.58);
    this.camera.add(this.gun);
    // The view model follows the camera and should never cast a floating shadow.
    this.gun.traverse((part) => { part.castShadow = part.receiveShadow = false; });
    this.gun.visible =
      this.inRange || (this.inArena && this.arena.player.active);
    this.ammo = this.inArena
      ? (this.matchAmmo[this.weapon] ?? this.cfg.magazine)
      : this.cfg.magazine;
    this.reloadEnd = 0;
    this.equipEnd = this.elapsed + 0.6;
    this.burstLeft = undefined;
    this.addHands();
    this.setCharm(this.charm);
    this.events.ammo?.(this.ammo, false);
  }
  setWeaponColor(color) {
    this.weaponColor = typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color) ? color : null;
    if (!this.gun?.userData.materials) return;
    const tint = this.weaponColor ? new THREE.Color(this.weaponColor) : null;
    this.gun.userData.materials.forEach((material, index) => {
      const base = material.userData.weaponBaseColor;
      if (!base) return;
      if (index === 2) material.color.copy(base);
      else material.color.copy(tint ? base.clone().lerp(tint, index === 1 || index >= 4 ? 0.92 : 0.58) : base);
      if (material.emissive && material.userData.weaponBaseEmissive)
        material.emissive.copy(tint && (index === 1 || index >= 4)
          ? material.userData.weaponBaseEmissive.clone().lerp(tint, 0.95)
          : material.userData.weaponBaseEmissive);
    });
  }
  addHands() {
    const glove = new THREE.MeshStandardMaterial({
        color: "#172839",
        roughness: 0.55,
        metalness: 0.4,
      }),
      plate = new THREE.MeshStandardMaterial({
        color: "#607c92",
        roughness: 0.35,
        metalness: 0.7,
      });
    this.gun.userData.materials.push(glove, plate);
    for (const side of [0, 1]) {
      const hand = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.18, 0.22),
        glove,
      );
      hand.position.set(
        side ? -0.05 : 0.015,
        side ? -0.14 : -0.25,
        side ? -0.65 : -0.08,
      );
      hand.rotation.x = -0.25;
      this.gun.add(hand);
      const arm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.13, 0.55, 8),
        glove,
      );
      arm.position.set(side ? -0.18 : 0.06, -0.42, side ? -0.39 : 0.1);
      arm.rotation.x = -0.75;
      arm.rotation.z = side ? -0.5 : 0;
      this.gun.add(arm);
      const armor = new THREE.Mesh(
        new THREE.BoxGeometry(0.15, 0.1, 0.18),
        plate,
      );
      armor.position.set(
        side ? -0.05 : 0.015,
        side ? -0.1 : -0.19,
        side ? -0.65 : -0.08,
      );
      this.gun.add(armor);
    }
  }
  setCharm(name) {
    this.charm = name || "";
    if (!this.gun) return;
    for (const p of this.gun.children.filter((p) => p.userData.charm)) {
      this.gun.remove(p);
      p.geometry.dispose();
    }
    if (!name) return;
    const charm = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.065),
      this.gun.userData.materials[1],
    );
    charm.position.set(0.22, -0.16, -0.2);
    charm.userData.charm = true;
    this.gun.add(charm);
  }
  setSkin(skin) {
    this.setWeapon(this.weapon, skin, this.weaponColor);
  }
  inspect() {
    if (this.reloadEnd) return;
    this.inspectDuration =
      this.skin?.rarity === "Contraband" || this.masterInspect ? 3.5 : 2;
    this.inspectEnd = this.elapsed + this.inspectDuration;
    this.sound.tone(240 + ((this.skin?.seed || 0) % 400), 0.5, "sine", 750);
  }
  reload() {
    if (
      !(this.inRange || this.inArena) ||
      this.reloadEnd ||
      this.ammo === this.cfg.magazine ||
      this.cfg.type === "melee"
    )
      return;
    this.reloadEnd = this.elapsed + this.cfg.reload;
    this.inspectEnd = 0;
    this.sound.reload();
    this.events.ammo?.(this.ammo, true);
  }
  applySettings(settings) {
    this.spriteFX.setQuality(settings.quality);
    this.sensitivity = settings.sensitivity;
    this.fov = settings.fov ?? 72;
    this.adaptive = settings.adaptive ?? true;
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();
    this.sound.volume = settings.volume;
    const q = {
      low: [0.75, false],
      medium: [1, false],
      high: [1.5, true],
      ultra: [2, true],
    }[settings.quality] || [1.5, true];
    this.maxScale = Math.min(devicePixelRatio, q[0]);
    this.frameSeconds = this.frames = 0;
    this.renderer.setPixelRatio(this.maxScale);
    this.renderer.shadowMap.enabled = q[1];
    this.renderer.setSize(innerWidth, innerHeight);
  }
  pressFire() {
    this.held = true;
    // Input arrives between frames. Do not count the preceding slow frame
    // as time spent holding the new press.
    this.newPress = true;
    this.shoot();
  }
  shoot() {
    const cfg = this.cfg;
    if (
      !(this.inRange || this.inArena) ||
      !this.canAct() ||
      (this.inArena && this.arena.time < this.arena.warmup) ||
      !this.locked ||
      this.reloadEnd ||
      this.elapsed - this.lastShot < 60 / cfg.rpm
    )
      return;
    if (!this.ammo && cfg.type !== "melee") {
      this.reload();
      return;
    }
    this.lastShot = this.elapsed;
    this.inspectEnd = 0;
    this.recoil = cfg.recoil;
    this.sound.fire(cfg, this.skin);
    if (cfg.type !== "melee") this.ammo--;
    this.session.shots++;
    this.events.shot?.();
    this.events.ammo?.(this.ammo, false);
    if (this.inArena) this.arena.hearShot(0, this.position);
    this.camera.updateMatrixWorld();
    if (cfg.type === "utility") {
      if (this.useUtility() === false) {
        this.ammo++;
        this.events.ammo?.(this.ammo, false);
      }
      return;
    }
    if (cfg.type !== "melee" && cfg.model !== "dagger") {
      const local = this.gun.userData.muzzle
        .clone()
        .applyMatrix4(this.gun.matrixWorld)
        .applyMatrix4(this.camera.matrixWorldInverse);
      local.z -= 0.04;
      const point = local.clone().applyMatrix4(this.camera.matrixWorld);
      this.spriteFX.muzzle(
        point,
        cfg.color,
        cfg.name === "Double Barrel" ? 1.4 : 1,
        local,
      );
    }
    let hitAny = false;
    const targetMeshes = this.combatTargets()
      .filter((t) => t.userData.active)
      .flatMap((t) => {
        t.updateWorldMatrix(true, true);
        return t.children.filter((child) => child.isMesh);
      });
    for (let i = 0; i < cfg.pellets; i++) {
      const ray = new THREE.Raycaster();
      const spread = this.keys.ShiftLeft
        ? cfg.spread * 2
        : this.keys.ControlLeft
          ? cfg.spread * 0.6
          : cfg.spread;
      ray.setFromCamera(
        new THREE.Vector2(
          (Math.random() - 0.5) * spread,
          (Math.random() - 0.5) * spread,
        ),
        this.camera,
      );
      ray.far = cfg.range;
      const hits = ray.intersectObjects(targetMeshes, false).filter((h) => h.object.parent.userData.active);
      let end = this.camera.position
        .clone()
        .addScaledVector(ray.ray.direction, cfg.range);
      if (hits.length) {
        const h = hits[0];
        const blocked = this.inArena
          ? this.arena.navigator.blocked(ray.ray.origin, h.point, null)
          : this.colliders.some(
              (b) =>
                ray.ray
                  .intersectBox(
                    new THREE.Box3(
                      new THREE.Vector3(b.x - b.w, 0, b.z - b.d),
                      new THREE.Vector3(b.x + b.w, b.height ?? 2.5, b.z + b.d),
                    ),
                    new THREE.Vector3(),
                  )
                  ?.distanceTo(ray.ray.origin) < h.distance,
            );
        if (!blocked) {
          end = h.point;
          hitAny = this.damageTarget(
            h.object.parent,
            cfg.damage * (h.object.userData.head ? 2 : 1),
            h.point,
          ) || hitAny;
          if (cfg.explosionRadius && this.inArena) {
            this.arena.applyBlast(h.point,cfg);
            this.spriteFX.emit("burst",h.point,cfg.color,2.4,.48,{vy:1.2,gravity:-2,opacity:.9});
          }
        }
      }
      const trail =
        this.skin &&
        ["Mythical", "Divine", "Contraband"].includes(this.skin.rarity)
          ? "#" + this.gun.userData.materials[1].color.getHexString()
          : cfg.color;
      this.tracer(end, trail, cfg.type === "melee");
    }
    if (hitAny) {
      this.session.hits++;
      this.events.hitShot?.();
    }
    // Keep the view steady while aiming; hip fire still has camera recoil.
    if (!this.aiming) {
      this.pitch = THREE.MathUtils.clamp(this.pitch + cfg.recoil, -1.45, 1.45);
      this.yaw += (Math.random() - 0.5) * cfg.recoil * 0.5;
    }
    if (cfg.name === "Burst Sidearm" && this.burstLeft === undefined) {
      this.burstLeft = 2;
      this.burstAt = this.elapsed + 60 / cfg.rpm;
    }
  }
  damageTarget(target, damage, point) {
    if (!target?.userData.active) return;
    let killed;
    if (target.userData.bot) {
      const result = this.arena.hitByPlayer(target, damage);
      if (!result.applied) return;
      killed = result.killed;
    } else {
      target.userData.hp -= damage;
      killed = target.userData.hp <= 0;
    }
    this.session.damage += damage;
    this.spriteFX.impact(point, this.cfg.color);
    if (killed) {
      target.userData.active = false;
      target.visible = false;
      target.userData.respawn = this.elapsed + 2.2;
      this.session.kills++;
      this.explosion(
        point,
        this.skin?.rarity === "Contraband" ? "#b88aff" : this.cfg.color,
        14,
      );
      this.eliminationEffect(point);
    }
    this.sound.hit(killed);
    this.events.hit?.({ killed, damage, headshot: damage > this.cfg.damage });
    const label = this.text(
      String(damage),
      point.x,
      point.y + 0.25,
      point.z,
      0.35,
      killed ? "#ffb47a" : "#ffffff",
    );
    this.effects.push({ mesh: label, end: this.elapsed + 0.65, label: true });
    return true;
  }
  tracer(end, color, melee) {
    if (melee) {
      this.explosion(end, color, 3);
      return;
    }
    const start = this.gun.userData.muzzle
      .clone()
      .applyMatrix4(this.gun.matrixWorld);
    this.spriteFX.beam(start, end, color);
  }
  explosion(point, color, count = 12) {
    if (count <= 4) this.spriteFX.scatter(point, color, count, 0.5);
    else this.spriteFX.burst(point, color, count);
  }
  eliminationEffect(point) {
    const tier = this.skin?.rarity;
    if (!["Mythical", "Divine", "Contraband"].includes(tier)) return;
    this.spriteFX.elimination(point, tier);
  }
  useUtility() {
    const cfg = this.cfg,
      dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const point = this.position.clone().addScaledVector(dir, 5);
    // Keep deployed fields inside the playable floor even when the aim ray
    // points through or over a boundary wall.
    const bounds = this.inArena ? this.arena.bounds : this.inRange
      ? [71, 129, -29, 29]
      : [-43, 43, -34, 34];
    point.x = THREE.MathUtils.clamp(point.x, bounds[0] + 2.5, bounds[1] - 2.5);
    point.z = THREE.MathUtils.clamp(point.z, bounds[2] + 2.5, bounds[3] - 2.5);
    const base = this.inArena ? this.arena.floorHeightAt(point.x,point.z) : 0;
    point.y = base + 1;
    const model = cfg.model;
    let geo = new THREE.SphereGeometry(2, 20, 12),
      duration = 6,
      wallCollider = null;
    if (["wall", "barrier"].includes(model)) {
      geo = new THREE.BoxGeometry(6, 3, 0.25);
      point.y = base + 1.5;
      const halfX = Math.abs(Math.cos(this.yaw)) * 3 + Math.abs(Math.sin(this.yaw)) * 0.125;
      const halfZ = Math.abs(Math.sin(this.yaw)) * 3 + Math.abs(Math.cos(this.yaw)) * 0.125;
      wallCollider = {
        x: point.x,
        z: point.z,
        w: halfX + 0.4,
        d: halfZ + 0.4,
        height: base + 3, padding: .4,
        expires: this.elapsed + 6,
        arenaMapPiece: this.inArena,
      };
      if (this.inArena && this.arena.wallOverlapsActor(wallCollider)) {
        this.events.message?.("Barrier blocked · Choose a clear spot");
        geo.dispose();
        return false;
      }
      this.colliders.push(wallCollider);
    }
    if (model === "drone") {
      if (this.inArena) this.arena.healPlayer(30);
      else this.health = Math.min(100, this.health + 30);
      point.y = base + 2.5;
      geo = new THREE.IcosahedronGeometry(0.4, 1);
    }
    if (model === "decoy") {
      geo = new THREE.CapsuleGeometry(0.3, 1, 4, 8);
      point.y = base + 1;
    }
    if (["beacon", "rift"].includes(model)) {
      const dest = this.position.clone().addScaledVector(dir, 8);
      if (this.canMove(dest.x, dest.z)) {
        this.position.x = dest.x;
        this.position.z = dest.z;
      }
      geo = new THREE.TorusGeometry(1, 0.09, 10, 40);
    }
    if (model === "scanner") {
      this.scanUntil = this.elapsed + 5;
      // Multiple parts share armor materials. Extend an existing scan once
      // per material so the second restoration cannot reapply the highlight.
      const materials = new Set(this.combatTargets().flatMap(
        (target) => target.children.map((c) => c.material).filter((m) => m?.emissive),
      ));
      for (const material of materials) {
        const scan = this.effects.find((e) => e.scan === material);
        if (scan) { scan.end = this.scanUntil; continue; }
        const original = material.emissive.getHex();
        material.emissive.set("#62ffe2");
        this.effects.push({
          scan: material,
          end: this.scanUntil,
          restore: () => material.emissive.setHex(original),
        });
      }
    }
    if (
      ["echo", "mine", "gravity", "magnet"].includes(model) &&
      !(this.inArena && model === "mine")
    ) {
      let hit = false;
      for (const t of this.combatTargets().filter(
        (t) =>
          t.userData.active &&
          t.position.distanceTo(point) < (model === "echo" ? 12 : 7),
      )) {
        this.damageTarget(
          t,
          model === "mine" ? 90 : 35,
          t.position.clone().add(new THREE.Vector3(0, 1.4, 0)),
        );
        if (model === "gravity" || model === "magnet")
          t.userData.liftEnd = this.elapsed + 3;
        hit = true;
      }
      if (hit) {
        this.session.hits++;
        this.events.hitShot?.();
      }
    }
    if (model === "time") {
      this.timeEnd = this.elapsed + 7;
      duration = 7;
    }
    const effect = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        color: cfg.color,
        transparent: true,
        opacity: 0.2,
        wireframe: !["wall", "barrier"].includes(model),
        depthWrite: false,
      }),
    );
    effect.position.copy(point);
    if (["wall", "barrier"].includes(model)) effect.rotation.y = this.yaw;
    this.scene.add(effect);
    if (this.inArena)
      this.arena.deploy(model, point, effect, duration, wallCollider);
    this.effects.push({
      mesh: effect,
      end: this.elapsed + duration,
      spin: !["wall", "barrier"].includes(model),
    });
    this.events.message?.(`${cfg.name} deployed · ${duration}s`);
  }
  canMove(x, z) {
    const bounds = this.inArena
      ? this.arena.bounds
      : this.inRange
        ? [71, 129, -29, 29]
        : [-43, 43, -34, 34];
    if (x < bounds[0] || x > bounds[1] || z < bounds[2] || z > bounds[3])
      return false;
    if (this.inArena) {
      const p = { x,z };
      if (this.arena.navigator.blocked(p,p,0)) return false;
      // A high landing must be approached on its ramp.
      return this.arena.floorHeightAt(x,z) <= this.position.y - this.height + .42;
    }
    return (
      !this.colliders.some(
        (b) => Math.abs(x - b.x) < b.w && Math.abs(z - b.z) < b.d,
      )
    );
  }
  interact() {
    if (this.nearest) this.events.interact?.(this.nearest.page);
  }
  update(dt) {
    const t = this.elapsed;
    // Recover cleanly if a collision or teleport ever leaves the player past
    // the arena edge; otherwise subsequent movement checks can trap them out.
    const playBounds = this.inArena ? this.arena.bounds : this.inRange
      ? [71, 129, -29, 29]
      : [-43, 43, -34, 34];
    const margin = this.inArena ? 0 : .75;
    const safeX = THREE.MathUtils.clamp(this.position.x, playBounds[0] + margin, playBounds[1] - margin);
    const safeZ = THREE.MathUtils.clamp(this.position.z, playBounds[2] + margin, playBounds[3] - margin);
    if (safeX !== this.position.x || safeZ !== this.position.z) {
      this.position.x = safeX;
      this.position.z = safeZ;
      this.velocity.set(0, 0, 0);
    }
    if (this.locked && this.dragLook) {
      const turn = dt * 2.2 * this.sensitivity;
      this.yaw += ((this.keys.ArrowLeft ? 1 : 0) - (this.keys.ArrowRight ? 1 : 0)) * turn;
      this.pitch = THREE.MathUtils.clamp(this.pitch +
        ((this.keys.ArrowUp ? 1 : 0) - (this.keys.ArrowDown ? 1 : 0)) * turn * .6, -1.48, 1.48);
    }
    if (
      this.locked &&
      (this.canAct() || (this.inArena && this.arena.player.active && this.arena.roundResetAt))
    ) {
      this.playTime += dt;
      const moving = !!(
          this.keys.KeyW ||
          this.keys.KeyS ||
          this.keys.KeyA ||
          this.keys.KeyD
        ),
        crouch = this.keys.ControlLeft || this.keys.ControlRight || this.keys.KeyC,
        sprint = this.keys.ShiftLeft || this.keys.ShiftRight,
        slowed = this.inArena && this.arena.fields.some(
          (field) => field.type === "time" && field.team === 1 && Math.hypot(this.position.x - field.point.x, this.position.z - field.point.z) < 6,
        ),
        sliding = t < this.slideEnd,
        weaponBoost = this.weapon === "Butterfly Knife" ? 1.2 : 1,
        speed = (sliding ? 13 : crouch ? 2.8 : sprint ? 9 : 5.5) * weaponBoost * (slowed ? 0.4 : 1);
      const input = new THREE.Vector3(
        (this.keys.KeyD ? 1 : 0) - (this.keys.KeyA ? 1 : 0),
        0,
        (this.keys.KeyS ? 1 : 0) - (this.keys.KeyW ? 1 : 0),
      )
        .normalize()
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw)
        .multiplyScalar(speed);
      this.velocity.lerp(input, 1 - Math.exp(-dt * (sliding ? 2 : 13)));
      // Sweep movement in short steps so a fast slide or a delayed frame cannot
      // jump from one side of a thin collider to the other in a single update.
      const moveAxis = (axis, amount) => {
        const steps = Math.max(1, Math.ceil(Math.abs(amount) / 0.2));
        const step = amount / steps;
        for (let i = 0; i < steps; i++) {
          const x = this.position.x + (axis === "x" ? step : 0);
          const z = this.position.z + (axis === "z" ? step : 0);
          if (!this.canMove(x, z)) break;
          this.position[axis] += step;
        }
      };
      moveAxis("x", this.velocity.x * dt);
      moveAxis("z", this.velocity.z * dt);
      this.height = THREE.MathUtils.damp(
        this.height,
        crouch || sliding ? 1 : 1.7,
        12,
        dt,
      );
      const supportY = this.height + (this.inArena ? this.arena.floorHeightAt(this.position.x,this.position.z) : 0);
      if (this.onGround && supportY >= this.position.y - 0.45) {
        this.position.y = supportY;
        this.velocityY = 0;
      } else {
        if (this.onGround) this.onGround = false;
        this.velocityY -= 19 * dt;
        this.position.y += this.velocityY * dt;
        if (this.position.y <= supportY) {
          this.position.y = supportY;
          this.velocityY = 0;
          this.onGround = true;
        }
      }
      this.camera.position.copy(this.position);
      this.camera.rotation.set(this.pitch, this.yaw, sliding ? -0.045 : 0);
      if (this.weapon === "Butterfly Knife" && t >= this.knifeParticleAt) {
        this.camera.updateMatrixWorld();
        const trailPoint = new THREE.Vector3(0.3, -0.48, -0.92).applyMatrix4(this.camera.matrixWorld);
        this.spriteFX.emit(moving ? "wisp" : "spark", trailPoint, "#c56bff", moving ? 0.14 : 0.08, moving ? 0.48 : 0.24, {
          vx: moving ? -this.velocity.x * 0.12 : 0,
          vy: moving ? 0.28 : 0.08,
          vz: moving ? -this.velocity.z * 0.12 : 0,
          grow: 0.25,
          spin: moving ? 2.5 : 4,
          opacity: 0.8,
        });
        this.knifeParticleAt = t + (moving ? 0.075 : 0.22);
      }
      this.camera.fov = THREE.MathUtils.damp(
        this.camera.fov,
        this.aiming ? this.fov * 2 / 3 : this.fov + (sprint && moving ? 8 : 0),
        6,
        dt,
      );
      document.body.classList.toggle("is-aiming", this.aiming);
      this.camera.updateProjectionMatrix();
      if (this.held && !this.newPress && this.cfg.automatic) this.shoot();
    } else if (this.inArena && this.arena.player.active) {
      this.camera.position.copy(this.position);
      this.camera.rotation.set(this.pitch, this.yaw, 0);
    }
    this.nearest = this.inArena ? null : this.stations
      .filter(
        (s) => this.position.distanceTo(new THREE.Vector3(s.x, 1.7, s.z)) < 4,
      )
      .sort(
        (a, b) =>
          Math.hypot(a.x - this.position.x, a.z - this.position.z) -
          Math.hypot(b.x - this.position.x, b.z - this.position.z),
      )[0];
    this.events.prompt?.(
      this.locked && this.nearest ? `[E] ${this.nearest.label}` : "",
    );
    if (this.reloadEnd && t >= this.reloadEnd) {
      this.ammo = this.cfg.magazine;
      this.reloadEnd = 0;
      this.events.ammo?.(this.ammo, false);
      this.sound.reload();
    }
    if (this.burstLeft !== undefined && t >= this.burstAt) {
      if (this.burstLeft > 0) {
        this.burstLeft--;
        this.shoot();
        this.burstAt = t + 60 / this.cfg.rpm;
      } else delete this.burstLeft;
    }
    this.recoil = THREE.MathUtils.damp(this.recoil, 0, 15, dt);
    let reload = this.reloadEnd
        ? Math.sin((1 - (this.reloadEnd - t) / this.cfg.reload) * Math.PI)
        : 0,
      inspect =
        this.inspectEnd > t
          ? Math.sin(
              ((this.inspectEnd - t) / (this.inspectDuration || 2)) * Math.PI,
            )
          : 0;
    this.gun.position.set(
      this.aiming ? 0.02 : 0.3,
      -0.3 -
        reload * 0.3 -
        (this.equipEnd > t ? (this.equipEnd - t) * 1.2 : 0) +
        Math.sin(t * 8) * Math.min(this.velocity.length(), 6) * 0.0015,
      -0.55 + this.recoil * 0.8,
    );
    this.gun.rotation.set(
      0.06 - reload * (0.5 + (this.cfg.id % 3) * 0.15) + inspect * 0.4,
      -0.16 + inspect * (this.masterInspect ? 2 : 1.1),
      0.025 + inspect * 0.65 - reload * 0.3,
    );
    animateWeapon(this.gun, t);
    for (const p of this.gun.children) {
      if (p.userData.charm) p.rotation.z = Math.sin(t * 4) * 0.3;
      if (p.userData.origin) {
        const assembly = Math.max(0, this.equipEnd - t);
        p.position.addScaledVector(p.userData.origin, assembly * 3);
        if (inspect && this.skin?.rarity === "Contraband")
          p.position.addScaledVector(p.userData.origin, inspect * 0.8);
      }
    }
    this.gun.children.forEach((p) => {
      if (p.userData.magazine) p.position.y = -0.24 - reload * 0.3;
    });
    for (const target of this.targets) {
      if (target.userData.liftEnd > t)
        target.position.y = Math.sin(t * 2) * 0.3 + 0.7;
      else target.position.y = 0;
      if (
        !target.userData.active &&
        t >= target.userData.respawn &&
        !(this.timeEnd > t)
      ) {
        target.visible = true;
        target.userData.active = true;
        target.userData.hp = 100;
      }
    }
    this.colliders = this.colliders.filter((c) => !c.expires || c.expires > t);
    this.effects = this.effects.filter((e) => {
      if (t >= e.end) {
        this.removeEffect(e);
        return false;
      }
      if (e.velocity) e.mesh.position.addScaledVector(e.velocity, dt);
      if (e.label) e.mesh.position.y += dt * 0.6;
      if (e.expand) {
        e.mesh.scale.multiplyScalar(1 + dt * 2);
        e.mesh.material.opacity = Math.max(0, e.end - t) * 0.7;
      }
      if (e.spin) e.mesh.rotation.y += dt;
      return true;
    });
    animateEnvironment(this, t, dt);
    this.arena.update(dt);
    if (
      this.medkitStarted !== null &&
      this.canAct() &&
      this.elapsed - this.medkitStarted >= 3
    ) {
      this.healPlayer(100);
      this.medkitStarted = null;
    }
    this.spriteFX.update(dt);
  }
  adjustResolution(dt) {
    // Change only scene resolution. Keep HUD text and pointer motion native.
    this.frames++;
    this.frameSeconds += dt;
    if (this.frameSeconds < 1.25 || this.frames < 8) return;
    const fps = this.frames / this.frameSeconds;
    const scale = this.renderer.getPixelRatio();
    const next = fps < 32 ? Math.max(Math.min(.65, this.maxScale), scale - .15)
      : fps > 55 ? Math.min(this.maxScale, scale + .075) : scale;
    if (next !== scale) this.renderer.setPixelRatio(next);
    this.frameSeconds = this.frames = 0;
  }
  animate() {
    requestAnimationFrame(() => this.animate());
    // Menus use their own art. A paused scene retains its last frame and
    // simulation time, including cooldowns, reloads and practice effects.
    let delta = Math.min(this.clock.getDelta(), 0.15);
    if (!this.exploring || !this.locked || document.hidden) return;
    if (this.adaptive) this.adjustResolution(delta);
    while (delta > 0) {
      const step = Math.min(delta, 1 / 30);
      this.elapsed += step;
      this.update(step);
      delta -= step;
      if (!this.locked) break;
    }
    this.newPress = false;
    this.renderer.render(this.scene, this.camera);
  }
}
