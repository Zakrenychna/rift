import { THREE, buildWeapon } from "./models.js";
import { makeText } from "./environment.js";
import {
  BotBrain,
  Navigator,
  segmentBlocked,
  distance,
  difficulties,
} from "./botAI.js";
import { getWeapon } from "./weaponData.js";
import { skins } from "./data.js";

export class BotArena {
  constructor(world) {
    this.world = world;
    this.time = 0;
    this.active = false;
    this.bots = [];
    this.score = [0, 0];
    this.killFeed = [];
    this.fields = [];
    this.decoys = [];
    this.bounds = [174, 226, -26, 26];
    this.spawns = [
      [
        { x: 200, z: 23 },
        { x: 194, z: 22 },
        { x: 206, z: 22 },
      ],
      [
        { x: 194, z: -22 },
        { x: 200, z: -23 },
        { x: 206, z: -22 },
      ],
    ];
    this.covers = [];
    this.mapMeshes = [];
    this.permanentMapMeshes = new Set();
    this.alternateMapMeshes = { crossfire: [], pillars: [], arena: [] };
    this.originalMapMaterials = new Map();
    this.whiteoutMaterial = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      emissive: "#555555",
      roughness: 0.82,
      metalness: 0.05,
    });
    this.mapLabels = {};
    this.defaultMapLabels = [];
    this.mapLight = null;
    this.build();
    this.navigator = new Navigator([176, 224, -24, 24], this.obstacles());
    for (let i = 0; i < 5; i++) this.createBot(i, i < 2 ? 0 : 1);
    this.player = {
      id: "player",
      team: 0,
      position: world.position,
      active: true,
      hp: 100,
      name: "YOU",
    };
  }
  obstacles() {
    return this.mapObstacles || this.world.colliders.filter((o) => o.x > 170 && o.x < 230);
  }
  visible(a, b) {
    return distance(a, b) < 48 && !segmentBlocked(a, b, this.obstacles());
  }
  build() {
    const scene = this.world.scene;
    const metal = new THREE.MeshStandardMaterial({
      color: "#26374c",
      roughness: 0.5,
      metalness: 0.6,
    });
    const dark = new THREE.MeshStandardMaterial({
      color: "#101c2e",
      roughness: 0.4,
      metalness: 0.7,
    });
    const materials = [
      metal,
      dark,
      ...["#29c9ed", "#fa496e"].map(
        (c) =>
          new THREE.MeshStandardMaterial({
            color: c,
            emissive: c,
            emissiveIntensity: 0.8,
          }),
      ),
    ];
    const box = (x, y, z, w, h, d, material = metal, solid = false) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      m.position.set(x, y, z);
      m.receiveShadow = true;
      m.castShadow = solid;
      scene.add(m);
      this.mapMeshes.push(m);
      if (solid)
        this.world.colliders.push({
          x,
          z,
          w: w / 2 + 0.4,
          d: d / 2 + 0.4,
          height: h,
          arenaMapPiece: true,
        });
      return m;
    };
    this.permanentMapMeshes.add(box(200, -0.3, 0, 56, 0.6, 56));
    for (const wall of [
      box(172, 5, 0, 1, 10, 56, dark, true),
      box(228, 5, 0, 1, 10, 56, dark, true),
      box(200, 5, -28, 56, 10, 1, dark, true),
      box(200, 5, 28, 56, 10, 1, dark, true),
    ]) this.permanentMapMeshes.add(wall);
    const structures = [
      [192, -10, 10, 2, 3],
      [208, 10, 10, 2, 3],
      [186, 6, 3, 9, 2.7],
      [214, -6, 3, 9, 2.7],
      [200, 0, 5, 5, 4.5],
      [180, -16, 4, 4, 2.7],
      [220, 16, 4, 4, 2.7],
    ];
    for (const [x, z, w, d, h] of structures) {
      box(x, h / 2, z, w, h, d, metal, true);
      box(x, h + 0.035, z, w + 0.1, 0.07, d + 0.1, materials[x < 200 ? 2 : 3]);
      for (const side of [-1, 1]) {
        box(x + (side * w) / 2, h * 0.55, z, 0.03, 0.14, d * 0.7, materials[2]);
        this.covers.push({ x: x + side * (w / 2 + 2), z: z + d / 2 + 2 });
      }
    }
    for (let x = 176; x <= 224; x += 4) box(x, 0.015, 0, 0.025, 0.02, 54, dark);
    for (let z = -24; z <= 24; z += 4) {
      box(200, 0.015, z, 54, 0.02, 0.025, dark);
      for (const x of [174, 226])
        box(x, 2.5, z, 0.06, 0.12, 2, materials[z > 0 ? 2 : 3]);
    }
    for (const [team, z] of [
      [0, 25],
      [1, -25],
    ]) {
      box(200, 0.035, z, 24, 0.05, 0.25, materials[team + 2]);
      this.defaultMapLabels.push(this.world.text(
        team ? "EMBER / BOT SQUAD" : "CYAN / YOUR SQUAD",
        200,
        6,
        z,
        3,
        team ? "#ff7799" : "#69eaff",
      ));
    }
    this.defaultMapLabels.push(this.world.text("BREACH // BOT ARENA", 200, 9, -27, 4, "#9cdfff"));
    const light = new THREE.PointLight(0x83baff, 160, 65, 1.5);
    light.position.set(200, 14, 0);
    scene.add(light);
    this.mapLight = light;
    const reactor = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.3, 1),
      materials[2],
    );
    reactor.position.set(200, 6, 0);
    scene.add(reactor);
    this.mapMeshes.push(reactor);
    this.reactor = reactor;
    this.world.stations.push({
      label: "BOT ARENA / TEAM DEATHMATCH",
      page: "arena",
      x: 17,
      z: 22,
    });
    this.world.text("BOT ARENA", 17, 4, 22, 1.4, "#ffbc86");
    this.buildAlternateLayouts();
  }
  buildAlternateLayouts() {
    const scene = this.world.scene;
    const configs = {
      crossfire: { body: "#775342", trim: "#f0a768", blocks: [[188, -12, 14, 2, 2.6], [212, 12, 14, 2, 2.6], [188, 12, 2, 12, 2.6], [212, -12, 2, 12, 2.6], [200, 0, 7, 3, 1.4]] },
      pillars: { body: "#403c68", trim: "#a8a0ff", blocks: [[184, -16, 4, 4, 5], [200, -16, 4, 4, 5], [216, -16, 4, 4, 5], [184, 0, 4, 4, 5], [216, 0, 4, 4, 5], [184, 16, 4, 4, 5], [200, 16, 4, 4, 5], [216, 16, 4, 4, 5]] },
      arena: { body: "#ffffff", trim: "#ffffff", blocks: [[188, -12, 8, 2, 1.8], [212, 12, 8, 2, 1.8], [188, 12, 2, 8, 1.8], [212, -12, 2, 8, 1.8], [200, 0, 4, 4, 1.2]] },
    };
    for (const [map, config] of Object.entries(configs)) {
      const body = new THREE.MeshStandardMaterial({ color: config.body, roughness: 0.68, metalness: 0.22 });
      const trim = new THREE.MeshStandardMaterial({ color: config.trim, emissive: config.trim, emissiveIntensity: map === "arena" ? 0 : 0.35 });
      for (const [x, z, w, d, h] of config.blocks) {
        const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), body);
        block.position.set(x, h / 2, z);
        block.castShadow = block.receiveShadow = true;
        block.visible = false;
        scene.add(block);
        this.alternateMapMeshes[map].push(block);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.08, d + 0.08), trim);
        cap.position.set(x, h + 0.04, z);
        cap.visible = false;
        scene.add(cap);
        this.alternateMapMeshes[map].push(cap);
      }
      const label = this.world.text(map === "arena" ? "ARENA / WHITEOUT" : map.toUpperCase(), 200, 9, -27, 3.2, map === "arena" ? "#ffffff" : config.trim);
      label.visible = false;
      this.mapLabels[map] = label;
    }
  }
  createBot(id, team) {
    const group = new THREE.Group(),
      body = new THREE.MeshStandardMaterial({
        color: team ? "#4d243d" : "#23485e",
        metalness: 0.6,
        roughness: 0.4,
      }),
      accent = new THREE.MeshStandardMaterial({
        color: team ? "#ff587a" : "#52dfff",
        emissive: team ? "#d12551" : "#12a4cf",
        emissiveIntensity: 0.75,
      });
    const part = (geometry, material, x, y, z, head = false) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.userData.head = head;
      group.add(mesh);
      return mesh;
    };
    part(new THREE.CylinderGeometry(0.42, 0.3, 0.9, 8), body, 0, 1.25, 0);
    part(new THREE.BoxGeometry(0.55, 0.2, 0.13), accent, 0, 1.4, 0.32);
    part(new THREE.IcosahedronGeometry(0.29, 1), body, 0, 1.98, 0, true);
    part(new THREE.BoxGeometry(0.42, 0.1, 0.1), accent, 0, 2, 0.25, true);
    const legs = [];
    for (const side of [-1, 1]) {
      legs.push(
        part(
          new THREE.BoxGeometry(0.19, 0.78, 0.23),
          body,
          side * 0.19,
          0.43,
          0,
        ),
      );
      part(
        new THREE.BoxGeometry(0.22, 0.16, 0.35),
        accent,
        side * 0.19,
        0.08,
        0.07,
      );
      const arm = part(
        new THREE.BoxGeometry(0.17, 0.7, 0.2),
        body,
        side * 0.49,
        1.24,
        0.1,
      );
      arm.rotation.x = -0.5;
      part(
        new THREE.BoxGeometry(0.22, 0.18, 0.25),
        accent,
        side * 0.48,
        1.55,
        0,
      );
    }
    const names = ["NOVA", "VECTOR", "EMBER", "GHOST", "KITE"],
      cfg = getWeapon(
        [
          "Plasma AR",
          "Photon Rifle",
          "Plasma AR",
          "Cryo Rifle",
          "Machine Pistol",
        ][id],
      );
    const gun = buildWeapon(
      cfg.name,
      skins.find(
        (s) =>
          s.weapon === cfg.name &&
          s.collection === (team ? "HELLBOUND" : "OVERDRIVE"),
      ),
    );
    gun.scale.setScalar(0.48);
    gun.position.set(0.22, 1.25, 0.4);
    gun.rotation.y = Math.PI;
    group.add(gun);
    const label = makeText(names[id], 0.65, team ? "#ff8ba1" : "#77ecff");
    label.position.y = 2.6;
    group.add(label);
    group.userData = { bot: true, hp: 100, active: false };
    group.visible = false;
    this.world.scene.add(group);
    this.bots.push({
      id,
      team,
      name: names[id],
      model: group,
      position: group.position,
      cfg,
      legs,
      gun,
      active: false,
      hp: 100,
      ammo: cfg.magazine,
      magazine: cfg.magazine,
      reloading: false,
      reloadUntil: 0,
      respawnAt: 0,
      path: [],
      nextPath: 0,
      role: ["anchor", "flanker", "aggressor", "flanker", "anchor"][id],
    });
  }
  start(options = {}) {
    this.map = ["nexus", "crossfire", "pillars", "arena"].includes(options.map)
      ? options.map
      : "nexus";
    this.applyMapStyle(this.map);
    const layouts = {
      nexus: [[192, -10, 10, 2], [208, 10, 10, 2], [186, 6, 3, 9], [214, -6, 3, 9], [200, 0, 5, 5], [180, -16, 4, 4], [220, 16, 4, 4]],
      crossfire: [[190, 0, 3, 16], [210, 0, 3, 16], [200, -12, 12, 2], [200, 12, 12, 2]],
      pillars: [[184, -16, 4, 4], [184, 0, 4, 4], [184, 16, 4, 4], [200, -16, 4, 4], [200, 0, 4, 4], [200, 16, 4, 4], [216, -16, 4, 4], [216, 0, 4, 4], [216, 16, 4, 4]],
      arena: [[188, -10, 4, 4], [212, 10, 4, 4], [200, -15, 10, 2], [200, 15, 10, 2]],
    };
    this.mapObstacles = layouts[this.map].map(([x, z, w, d]) => ({ x, z, w: w / 2 + 0.4, d: d / 2 + 0.4, height: 3 }));
    this.world.colliders = this.world.colliders.filter((c) => !c.arenaMapPiece);
    this.world.colliders.push(...this.mapObstacles.map((o) => ({ ...o, arenaMapPiece: true })));
    this.navigator.obstacles = this.mapObstacles;
    this.skill = Object.hasOwn(difficulties, options.difficulty)
      ? options.difficulty
      : "operative";
    this.score = [0, 0];
    this.time = 0;
    this.limit = 180;
    this.targetScore = 15;
    this.active = true;
    this.finished = false;
    this.playerKills = 0;
    this.deaths = 0;
    this.killFeed = [];
    this.fields = [];
    this.decoys = [];
    this.playerDeadUntil = 0;
    this.warmup = 3;
    this.player.active = true;
    this.player.hp = 100;
    this.playerInvulnerable = 5;
    this.world.health = 100;
    this.world.position.set(200, 1.7, 23);
    this.world.height = 1.7;
    for (const b of this.bots) {
      b.brain = new BotBrain(b.role, this.skill);
      b.kills = 0;
      b.deaths = 0;
      this.respawnBot(b);
    }
    this.world.events.arena?.(this.snapshot());
  }
  applyMapStyle(map) {
    for (const mesh of this.mapMeshes) {
      if (!this.originalMapMaterials.has(mesh))
        this.originalMapMaterials.set(mesh, mesh.material);
      mesh.visible = map === "nexus" || this.permanentMapMeshes.has(mesh);
      mesh.material = map === "arena"
        ? this.whiteoutMaterial
        : this.originalMapMaterials.get(mesh);
    }
    for (const [name, meshes] of Object.entries(this.alternateMapMeshes))
      for (const mesh of meshes) mesh.visible = map === name;
    for (const [name, label] of Object.entries(this.mapLabels))
      label.visible = map === name;
    for (const label of this.defaultMapLabels) label.visible = map === "nexus";
    const sky = { nexus: "#091420", crossfire: "#a87355", pillars: "#353253", arena: "#68baf5" }[map];
    this.world.scene.background.set(sky);
    if (this.world.scene.fog)
      this.world.scene.fog.color.set(sky);
    if (this.mapLight) this.mapLight.intensity = map === "arena" ? 80 : map === "nexus" ? 160 : 115;
  }
  respawnBot(bot) {
    const index = bot.team ? bot.id - 2 : bot.id + 1,
      p = this.safeSpawn(bot.team, index);
    bot.position.set(p.x, 0, p.z);
    bot.hp = 100;
    bot.active = true;
    bot.ammo = bot.cfg.magazine;
    bot.reloading = false;
    bot.path = [];
    bot.nextPath = 0;
    bot.protectedUntil = this.time + 1.5;
    bot.model.userData.hp = 100;
    bot.model.userData.active = true;
    bot.model.userData.liftEnd = 0;
    bot.model.visible = true;
    bot.brain.memory = null;
    bot.brain.targetId = null;
    bot.brain.nextShot = this.time + 1;
  }
  safeSpawn(team, index = 0) {
    const enemies = this.actors().filter((a) => a.team !== team && a.active);
    const allies = this.actors().filter((a) => a.team === team && a.active);
    return this.spawns[team]
      .map((p, i) => ({
        p,
        score:
          (enemies.length
            ? Math.min(...enemies.map((e) => distance(p, e.position)))
            : 20 - (i === index ? 0 : 1)) -
          allies.filter((a) => distance(p, a.position) < 1.5).length * 15,
      }))
      .sort((a, b) => b.score - a.score)[0].p;
  }
  actors() {
    return [this.player, ...this.bots, ...this.decoys].filter(Boolean);
  }
  opponents(team) {
    return this.actors().filter((a) => a.team !== team && a.active);
  }
  targets() {
    return this.active
      ? this.bots.filter((b) => b.team === 1 && b.active).map((b) => b.model)
      : [];
  }
  snapshot() {
    return {
      active: this.active,
      finished: this.finished,
      time: this.time,
      remaining: Math.max(0, this.limit - this.time),
      score: [...this.score],
      target: this.targetScore,
      health: this.world.health,
      dead: !this.player.active,
      respawn: Math.max(0, this.playerDeadUntil - this.time),
      kills: this.playerKills,
      deaths: this.deaths,
      feed: this.killFeed.slice(-4),
      bots: this.bots.map((b) => ({
        name: b.name,
        team: b.team,
        hp: Math.max(0, b.hp),
        active: b.active,
        state: b.brain?.state || "patrol",
        kills: b.kills,
        deaths: b.deaths,
      })),
      warmup: Math.max(0, this.warmup - this.time),
    };
  }
  hearShot(team, point) {
    for (const b of this.bots)
      if (b.team !== team && b.active && distance(b.position, point) < 30)
        b.brain.hear(point, this.time);
  }
  hitByPlayer(model, damage) {
    const bot = this.bots.find((b) => b.model === model);
    if (!bot || !bot.active || this.time < bot.protectedUntil || this.finished)
      return { applied: 0, killed: false };
    const killed = this.hurt(bot, damage, this.player);
    return { applied: damage, killed };
  }
  hurt(actor, damage, attacker) {
    if (!this.active || !actor.active || actor.team === attacker.team)
      return false;
    if (actor === this.player && this.time < this.playerInvulnerable)
      return false;
    if (actor !== this.player && this.time < actor.protectedUntil) return false;
    actor.hp = Math.max(0, actor.hp - damage);
    if (actor.decoy) {
      if (!actor.hp) {
        actor.active = false;
        actor.model.visible = false;
      }
      return false;
    }
    if (actor === this.player) {
      this.world.health = actor.hp;
      this.world.events.hurt?.(damage);
    } else actor.model.userData.hp = actor.hp;
    if (actor.hp > 0) return false;
    actor.active = false;
    this.score[attacker.team]++;
    if (attacker === this.player) this.playerKills++;
    else attacker.kills++;
    if (actor === this.player) {
      this.deaths++;
      this.playerDeadUntil = this.time + 3;
      this.world.held = false;
      this.world.gun.visible = false;
    } else {
      actor.deaths++;
      actor.respawnAt = this.time + 3;
      actor.model.visible = false;
      actor.model.userData.active = false;
    }
    this.killFeed.push({
      killer: attacker.name,
      victim: actor.name,
      team: attacker.team,
    });
    this.killFeed = this.killFeed.slice(-8);
    this.world.explosion(
      actor.position.clone().setY(1.3),
      actor.team ? "#ff587a" : "#52dfff",
      10,
    );
    if (this.score[attacker.team] >= this.targetScore) this.finish();
    return true;
  }
  healPlayer(amount) {
    if (this.player.active) {
      this.player.hp = Math.min(100, this.player.hp + amount);
      this.world.health = this.player.hp;
    }
  }
  deploy(type, point, mesh, duration) {
    if (type === "decoy")
      this.decoys.push({
        id: "decoy-" + this.time,
        team: 0,
        name: "DECOY",
        decoy: true,
        hp: 40,
        active: true,
        position: point.clone(),
        model: mesh,
        expires: this.time + duration,
      });
    if (["time", "mine", "drone"].includes(type))
      this.fields.push({
        type,
        point: point.clone(),
        mesh,
        expires: this.time + duration,
      });
  }
  move(bot, goal, dt) {
    if (!goal) return;
    const dest = {
      x: Math.max(176, Math.min(224, goal.x)),
      z: Math.max(-24, Math.min(24, goal.z)),
    };
    if (this.time >= bot.nextPath || !bot.path.length) {
      bot.path = this.navigator.path(bot.position, dest);
      bot.nextPath = this.time + 0.8 + bot.id * 0.09;
    }
    while (bot.path.length && distance(bot.position, bot.path[0]) < 0.45)
      bot.path.shift();
    const next = bot.path[0];
    if (!next) return;
    const dx = next.x - bot.position.x,
      dz = next.z - bot.position.z,
      len = Math.hypot(dx, dz),
      speed = bot.brain.skill.speed * (bot.reloading ? 0.75 : 1) * dt;
    const step = Math.min(speed, len),
      nx = bot.position.x + (dx / len) * step,
      nz = bot.position.z + (dz / len) * step;
    const blocked = (x, z) =>
      this.obstacles().some(
        (o) => Math.abs(x - o.x) < o.w + 0.1 && Math.abs(z - o.z) < o.d + 0.1,
      );
    const origin = { x: bot.position.x, z: bot.position.z };
    if (!blocked(nx, bot.position.z)) bot.position.x = nx;
    if (!blocked(bot.position.x, nz)) bot.position.z = nz;
    for (const other of this.actors())
      if (
        other !== bot &&
        other.active &&
        distance(bot.position, other.position) < 0.8
      ) {
        bot.position.x = origin.x;
        bot.position.z = origin.z;
        // Yield sideways instead of letting two agents block the same route forever.
        for (const side of [1, -1]) {
          const candidate = {
            x: origin.x - (dz / len) * step * side,
            z: origin.z + (dx / len) * step * side,
          };
          if (
            !blocked(candidate.x, candidate.z) &&
            !this.actors().some(
              (a) =>
                a !== bot && a.active && distance(candidate, a.position) < 0.65,
            )
          ) {
            bot.position.x = candidate.x;
            bot.position.z = candidate.z;
            break;
          }
        }
        break;
      }
    for (let i = 0; i < bot.legs.length; i++)
      bot.legs[i].rotation.x =
        Math.sin(this.time * 10 + bot.id + i * Math.PI) * 0.35;
  }
  fire(bot, target) {
    if (
      !target?.active ||
      !bot.ammo ||
      !this.visible(bot.position, target.position)
    )
      return;
    bot.ammo--;
    bot.brain.fired(this.time);
    this.hearShot(bot.team, bot.position);
    const origin = bot.position.clone().setY(1.45),
      aim = target.position
        .clone()
        .setY(
          target === this.player
            ? Math.max(0.55, this.world.position.y - 0.35)
            : 1.3,
        ),
      spread = bot.brain.skill.spread * distance(bot.position, target.position);
    aim.x += (Math.random() - 0.5) * spread * 2;
    aim.y += (Math.random() - 0.5) * spread * 2;
    const direction = aim.clone().sub(origin).normalize(),
      ray = new THREE.Ray(origin, direction);
    let nearest = null,
      hitPoint = null,
      closest = 60,
      head = false;
    for (const enemy of this.opponents(bot.team))
      for (const part of [
        {
          y: enemy === this.player ? this.world.position.y - 0.45 : 1.3,
          r: 0.43,
          head: false,
        },
        {
          y: enemy === this.player ? this.world.position.y : 1.98,
          r: 0.25,
          head: true,
        },
      ]) {
        const center = enemy.position.clone().setY(part.y),
          p = ray.intersectSphere(
            new THREE.Sphere(center, part.r),
            new THREE.Vector3(),
          );
        if (
          p &&
          p.distanceTo(origin) < closest &&
          !segmentBlocked(origin, p, this.obstacles(), p.y)
        ) {
          closest = p.distanceTo(origin);
          nearest = enemy;
          hitPoint = p;
          head = part.head;
        }
      }
    const end =
      hitPoint ||
      origin
        .clone()
        .addScaledVector(direction, Math.min(45, distance(origin, aim)));
    const color = bot.team ? "#ff5d82" : "#63ddff";
    this.world.spriteFX.beam(origin, end, color, 0.055, 0.09);
    this.world.spriteFX.muzzle(origin, color, 0.8);
    if (distance(bot.position, this.world.position) < 22)
      this.world.sound.tone(190 + bot.id * 50, 0.05, "sawtooth", 70);
    if (nearest) this.hurt(nearest, bot.cfg.damage * (head ? 2 : 1), bot);
  }
  update(dt) {
    this.reactor.rotation.y += dt * 0.4;
    if (!this.active || this.finished || !this.world.locked) return;
    this.navigator.obstacles = this.obstacles();
    this.time += dt;
    if (this.time >= this.limit) {
      this.finish();
      return;
    }
    if (!this.player.active && this.time >= this.playerDeadUntil) {
      const p = this.safeSpawn(0);
      this.player.active = true;
      this.player.hp = 100;
      this.world.health = 100;
      this.world.position.set(p.x, 1.7, p.z);
      this.world.velocity.set(0, 0, 0);
      this.world.velocityY = 0;
      this.world.yaw = 0;
      this.world.pitch = 0;
      this.playerInvulnerable = this.time + 2;
      this.world.matchAmmo = {};
      this.world.ammo = this.world.cfg.magazine;
      this.world.reloadEnd = 0;
      this.world.gun.visible = true;
      this.world.events.ammo?.(this.world.ammo, false);
    }
    this.decoys = this.decoys.filter((d) => {
      if (this.time >= d.expires) {
        d.active = false;
        d.model.visible = false;
        return false;
      }
      return d.active;
    });
    this.fields = this.fields.filter((f) => {
      if (this.time >= f.expires) {
        f.mesh.visible = false;
        return false;
      }
      if (
        f.type === "mine" &&
        this.bots.some(
          (b) => b.team === 1 && b.active && distance(b.position, f.point) < 3,
        )
      ) {
        for (const b of this.bots.filter(
          (b) => b.team === 1 && b.active && distance(b.position, f.point) < 5,
        ))
          this.hurt(b, 90, this.player);
        this.world.explosion(f.point, "#8ddfff", 12);
        f.mesh.visible = false;
        return false;
      }
      if (f.type === "drone") {
        if (distance(this.player.position, f.point) < 6)
          this.healPlayer(dt * 8);
        for (const b of this.bots.filter(
          (b) => b.team === 0 && b.active && distance(b.position, f.point) < 6,
        )) {
          b.hp = Math.min(100, b.hp + dt * 8);
          b.model.userData.hp = b.hp;
        }
      }
      return true;
    });
    for (const b of this.bots) {
      if (!b.active) {
        if (this.time >= b.respawnAt) this.respawnBot(b);
        continue;
      }
      if (this.time < this.warmup) continue;
      if (b.reloading && this.time >= b.reloadUntil) {
        b.ammo = b.magazine;
        b.reloading = false;
      }
      const patrol = {
        x: [180, 200, 220][(Math.floor(this.time / 8) + b.id) % 3],
        z: b.team ? 12 : -12,
      };
      const action = b.brain.decide(
        b,
        this.opponents(b.team),
        this.time,
        (a, p) => this.visible(a, p),
        this.covers,
        patrol,
      );
      if (action.reload && !b.reloading) {
        b.reloading = true;
        b.reloadUntil = this.time + b.cfg.reload;
      }
      if (action.target) {
        b.model.rotation.y = Math.atan2(
          action.target.position.x - b.position.x,
          action.target.position.z - b.position.z,
        );
      } else if (b.path[0])
        b.model.rotation.y = Math.atan2(
          b.path[0].x - b.position.x,
          b.path[0].z - b.position.z,
        );
      const lifted = b.model.userData.liftEnd > this.world.elapsed;
      b.position.y = lifted ? 0.7 : 0;
      const slowed = this.fields.some(
        (f) => f.type === "time" && distance(b.position, f.point) < 6,
      );
      if (!lifted) this.move(b, action.goal, dt * (slowed ? 0.4 : 1));
      b.gun.rotation.z = b.reloading ? -0.6 : 0;
      if (action.fire && !b.reloading && !lifted) {
        this.fire(b, action.target);
        if (slowed) b.brain.nextShot += b.brain.skill.interval;
      }
      if (this.finished) break;
    }
  }
  finish() {
    if (this.finished || !this.active) return;
    this.finished = true;
    this.world.held = false;
    const result = {
      ...this.snapshot(),
      won: this.score[0] > this.score[1],
      draw: this.score[0] === this.score[1],
      difficulty: this.skill,
    };
    this.world.events.matchEnd?.(result);
  }
  stop() {
    this.active = false;
    this.finished = false;
    if (this.map && this.map !== "nexus") this.applyMapStyle("nexus");
    for (const b of this.bots) {
      b.active = false;
      b.model.visible = false;
      b.model.userData.active = false;
    }
    for (const d of [...this.fields, ...this.decoys]) {
      (d.mesh || d.model).visible = false;
    }
    this.fields = [];
    this.decoys = [];
    this.world.colliders = this.world.colliders.filter(
      (o) => !(o.arenaMapPiece || (o.expires && o.x > 170 && o.x < 230)),
    );
    this.world.health = 100;
  }
}
