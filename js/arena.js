import { botNameplate, captureZone, makeArenaBot, pickupModel } from "./arenaActors.js";
import { arenaLayout, arenaMaps, CENTER_X } from "./arenaMaps.js";
import { ArenaStage } from "./arenaStage.js";
import { THREE, buildWeapon, disposeModel } from "./models.js";
import {
  BotBrain,
  Navigator,
  segmentBlocked,
  distance,
  difficulties,
} from "./botAI.js";
import { getWeapon } from "./weaponData.js";
import { skins, weapons } from "./data.js";

const ROTATION = 20;
const ROUND_TIME = 45;
const RALLY_DURATION = 8;
const RALLY_COOLDOWN = 12;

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
    this.pickups = [];
    this.pickupPool = {};
    this.dynamicObstacles = [];
    this.stage = new ArenaStage(world);
    this.controlAccumulator = 0;
    this.build();
    for (let i = 0; i < 9; i++) this.createBot(i, i < 4 ? 0 : 1);
    this.botPool = this.bots;
    this.bots = this.botPool.filter((b) => b.team === 0 ? b.id < 2 : b.id < 7);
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
    return this.navigator.obstacles;
  }
  refreshObstacles() {
    const list = this.dynamicObstacles.length
      ? this.mapObstacles.concat(this.dynamicObstacles) : this.mapObstacles;
    this.navigator.obstacles = list;
    for (const bot of this.bots) bot.nextPath = 0;
  }
  floorHeightAt(x,z) {
    return this.map === "ruins" ? this.stage.floorHeightAt(x,z) : 0;
  }
  buildPickups() {
    const counts = {health:0, ammo:0};
    this.pickups = this.layout.pickups.map(({x,z,type}) => {
      const color = type === "health" ? "#62deac" : "#edbd67";
      const key = type + counts[type]++;
      let mesh = this.pickupPool[key];
      if (!mesh) {
        mesh = this.pickupPool[key] = pickupModel({type,color});
        this.world.scene.add(mesh);
      }
      mesh.position.set(x, 0, z);
      mesh.visible = true;
      return {x,z,type,color,mesh,availableAt:0};
    });
  }
  objectiveIndex() {
    if (this.mode !== "hardpoint") return 0;
    const elapsed = Math.max(0, this.time - this.warmup);
    return Math.floor(elapsed / ROTATION) % this.hardpoints.length;
  }
  objectivePoint() {
    return this.hardpoints[this.objectiveIndex()];
  }
  slotsNear(point, radius) {
    const nav = this.navigator;
    const slots = [];
    const first = nav.index({x:point.x-radius,z:point.z-radius});
    const last = nav.index({x:point.x+radius,z:point.z+radius});
    for (let row = Math.floor(first/nav.width); row <= Math.floor(last/nav.width); row++)
      for (let col = first%nav.width; col <= last%nav.width; col++) {
        const i = row*nav.width+col, p = nav.point(i);
        if (distance(point, p) < radius && nav.walkable(i)) slots.push(p);
      }
    return slots;
  }
  takeSlot(slots, preferred, fallback) {
    slots.sort((a, b) => distance(a, preferred) - distance(b, preferred));
    return slots.shift() || fallback;
  }
  // Scan only nearby cover when a bot needs to retreat.
  nearbyCover(origin) {
    const nav = this.navigator;
    const covers = [];
    for (let row = nav.row(origin.z)-1; row <= nav.row(origin.z)+1; row++)
      for (let col = nav.col(origin.x)-1; col <= nav.col(origin.x)+1; col++)
        for (const o of nav.buckets[row*nav.stride+col] || []) {
          for (const sign of [-1,1]) {
            const x = o.x + sign*(o.w+1), z = o.z + sign*(o.d+1);
            for (const p of [{x,z:o.z}, {x:o.x,z}])
              if (nav.clear(p) && this.inside(p)) covers.push(p);
          }
        }
    return covers;
  }
  inside(p) {
    const [left,right,top,bottom] = this.bounds;
    return p.x >= left && p.x <= right && p.z >= top && p.z <= bottom;
  }
  planRoutes() {
    // A 20-second rotation crosses one district at a time.
    const {pitch} = this.layout;
    this.hardpoints = [[0,0],[-1,0],[-1,-1],[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1]]
      .map(([x,z]) => ({x:CENTER_X+x*pitch,z:z*pitch}));
    // Separate assignments keep teammates from piling up on a blocked center.
    // Plan on the same walkable grid used by A*, inside the scoring radius.
    this.zoneSlots = this.hardpoints.map((point) => {
      const slots = this.slotsNear(point, 4.8);
      // Anchors hold the near side while flankers sweep around the center.
      return [1, -1].map((direction) => {
        const available = slots.slice();
        const goals = [];
        for (const bot of this.bots) {
          const side = bot.team ? -1 : 1;
          const preferred = {
            x: point.x + (bot.role === "flanker" ? side * 4 * direction : 0),
            z: point.z + (bot.role === "anchor" ? side * 4 : bot.role === "aggressor" ? 3 * direction : 0),
          };
          goals[bot.id] = this.takeSlot(available, preferred, point);
        }
        return goals;
      });
    });
  }
  rally() {
    if (!this.active || this.finished || !this.world.locked || !this.player.active ||
        this.roundResetAt || this.time < this.order?.readyAt) return false;
    const { x, z } = this.player.position;
    const point = { x, z };
    const slots = this.slotsNear(point, 4.8).filter((p) =>
      distance(point, p) > 0.9 && !segmentBlocked(point, p, this.navigator.obstacles, 0));
    const start = Math.max(this.time, this.warmup);
    this.order = {
      point,
      until: start + RALLY_DURATION,
      readyAt: start + RALLY_COOLDOWN,
      goals: [],
    };
    for (const bot of this.bots) {
      if (bot.team !== this.player.team) continue;
      const offset = bot.role === "anchor" ? -2 : 2;
      const preferred = {
        x: x + Math.cos(this.world.yaw) * offset,
        z: z - Math.sin(this.world.yaw) * offset,
      };
      this.order.goals[bot.id] = this.takeSlot(slots, preferred, point);
      bot.nextPath = 0;
    }
    return true;
  }
  directive(bot) {
    if (!bot.team && this.order && this.time < this.order.until)
      return { point: this.order.point, goal: this.order.goals[bot.id], rally: true };
    if (!this.controlRing.visible) return null;
    const phase = Math.floor(Math.max(0, this.time - this.warmup) / 5) % 2;
    return {
      point: this.objectivePoint(),
      goal: this.zoneSlots[this.zoneIndex][phase][bot.id],
    };
  }
  visible(a, b) {
    if (distance(a,b) >= 60) return false;
    const eye = (p) => ({x:p.x,z:p.z,y:p === this.player.position ? p.y : (p.y ?? this.floorHeightAt(p.x,p.z)) + 1.48});
    return !this.navigator.blocked(eye(a),eye(b),null);
  }
  build() {
    const scene = this.world.scene;
    this.controlRing = captureZone();
    scene.add(this.controlRing);
    this.world.stations.push({
      label: "BOT ARENA / TEAM DEATHMATCH",
      page: "arena",
      x: 17,
      z: 22,
    });
    this.world.rooms.hub.add(this.world.text("BOT ARENA", 17, 4, 22, 1.4, "#ffbc86"));
  }
  createBot(id, team) {
    const { group, legs } = makeArenaBot(team);
    const names = ["NOVA", "VECTOR", "EMBER", "GHOST", "KITE", "VEX", "ORBIT", "ASH", "FLUX"],
      cfg = getWeapon(
        [
          "Plasma AR", "Photon Rifle", "Cryo Rifle", "Machine Pistol",
          "Plasma AR", "Photon Rifle", "Cryo Rifle", "Machine Pistol", "Plasma AR",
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
    const tag = botNameplate(names[id], team);
    group.add(tag);
    group.userData = { bot: true, hp: 100, active: false };
    group.visible = false;
    this.world.scene.add(group);
    this.bots.push({
      id,
      team,
      name: names[id],
      tag,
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
      role: ["anchor", "flanker", "aggressor", "flanker"][id % 4],
      currentCategory: "primary",
      loadout: null,
      switchAt: 0,
      utilityReadyAt: 0,
    });
  }
  equipBot(bot, category) {
    const name = bot.loadout?.[category];
    if (!name || (bot.currentCategory === category && bot.cfg.name === name)) return;
    if (bot.currentCategory) bot.reserve[bot.cfg.name] = bot.ammo;
    bot.model.remove(bot.gun);
    disposeModel(bot.gun);
    bot.cfg = getWeapon(name);
    bot.gun = buildWeapon(
      bot.cfg.name,
      skins.find(
        (skin) =>
          skin.weapon === bot.cfg.name &&
          skin.collection === (bot.team ? "HELLBOUND" : "OVERDRIVE"),
      ),
    );
    bot.gun.scale.setScalar(0.48);
    bot.gun.position.set(0.22, 1.25, 0.4);
    bot.gun.rotation.y = Math.PI;
    bot.model.add(bot.gun);
    bot.currentCategory = category;
    bot.ammo = bot.reserve[name] ?? bot.cfg.magazine;
    bot.magazine = bot.cfg.magazine;
    bot.reloading = false;
    bot.switchAt = this.time + 1.2;
  }
  chooseBotWeapon(bot, target) {
    if (this.mode === "arsenal" || bot.reloading || this.time < bot.switchAt) return;
    const targetDistance = target ? distance(bot.position, target.position) : Infinity;
    const utility = getWeapon(bot.loadout.utility),
      needsHealing = this.actors().some((actor) =>
        actor.team === bot.team && actor.active && !actor.decoy && actor.hp < 65 &&
        distance(actor.position, bot.position) < 7),
      wantsUtility =
        this.time >= bot.utilityReadyAt &&
        (utility.model === "drone"
          ? needsHealing
          : utility.model === "beacon" || utility.model === "rift"
            ? bot.hp < 45 && !!target
            : !!target && targetDistance < (utility.model === "scanner" ? 28 : 12));
    if (wantsUtility) return this.equipBot(bot, "utility");
    if (targetDistance < 4.5) return this.equipBot(bot, "melee");
    if (targetDistance < Math.min(13, getWeapon(bot.loadout.secondary).range))
      return this.equipBot(bot, "secondary");
    this.equipBot(bot, "primary");
  }
  start(options = {}) {
    if (this.active) this.stop();
    this.mode = ["tdm", "elimination", "elimination7", "control", "hardpoint", "arsenal"].includes(options.mode)
      ? options.mode
      : "tdm";
    this.map = Object.hasOwn(arenaMaps, options.map) ? options.map : "nexus";
    this.teamSize = Math.max(1, Math.min(5, Math.trunc(Number(options.teamSize)) || 3));
    for (const b of this.botPool) {
      b.active = false;
      b.model.visible = false;
      b.model.userData.active = false;
    }
    this.bots = this.botPool.filter((b) =>
      b.team === 0 ? b.id < this.teamSize - 1 : b.id < 4 + this.teamSize,
    );
    this.layout = arenaLayout(this.map, this.teamSize);
    this.stage.show(this.layout);
    this.mapObstacles = this.layout.obstacles;
    this.bounds = this.layout.bounds;
    // Keep the origin on a grid node for every team size.
    const extent = Math.floor(this.layout.half / 2) * 2;
    this.navigator = new Navigator(
      [CENTER_X-extent, CENTER_X+extent, -extent, extent], this.mapObstacles, 2, this.layout.ledges);
    this.buildPickups();
    this.planRoutes();
    this.skill = Object.hasOwn(difficulties, options.difficulty)
      ? options.difficulty
      : "operative";
    this.score = [0, 0];
    this.time = 0;
    this.limit = this.mode === "elimination7" ? Infinity : this.mode === "elimination" ? 260 : ["control", "hardpoint"].includes(this.mode) ? 150 : 180;
    this.targetScore = this.mode === "elimination7" ? 7 : this.mode === "elimination" ? 3 : ["control", "hardpoint"].includes(this.mode) ? 60 : this.mode === "arsenal" ? 8 : 15;
    this.roundNumber = 1;
    this.arsenalKills = 0;
    this.arsenalLeader = null;
    this.order = null;
    this.arsenalWeapons = weapons.primary.slice(0, 8);
    this.roundResetAt = 0;
    this.warmup = 3;
    this.roundEndsAt = this.warmup + ROUND_TIME;
    this.roundWinner = null;
    this.zoneOwner = -1;
    this.zoneCounts = [0, 0];
    this.zoneIndex = 0;
    this.controlAccumulator = 0;
    this.controlRing.visible = ["control", "hardpoint"].includes(this.mode);
    this.setSpawns();
    this.active = true;
    this.finished = false;
    this.playerKills = this.playerDamage = 0;
    this.deaths = 0;
    this.killFeed = [];
    this.fields = [];
    this.decoys = [];
    this.dynamicObstacles = [];
    this.player.active = false;
    this.respawnPlayer(true);
    const roleKits = new Map();
    for (const b of this.bots) {
      b.inMatch = true;
      b.model.visible = true;
      // Mirror role kits so random equipment doesn't favor one side.
      if (!roleKits.has(b.role)) {
        const kit = {};
        for (const [category, names] of Object.entries(weapons)) {
          const choices = this.skill === "recruit" && category === "primary"
            ? names.filter((name) => getWeapon(name).damage < 100)
            : names;
          kit[category] = choices[Math.floor(Math.random() * choices.length)];
        }
        roleKits.set(b.role, kit);
      }
      b.loadout = { ...roleKits.get(b.role) };
      if (this.mode === "arsenal") b.loadout.primary = this.arsenalWeapons[0];
      b.currentCategory = null;
      b.kills = 0;
      b.deaths = 0;
      this.respawnBot(b, true);
    }
    if (this.mode === "arsenal")
      this.arsenalLeader = this.bots.find((b) => b.team === 1).name;
    if (this.controlRing.visible) this.updateControlPoint(0);
    this.world.events.arena?.(this.snapshot());
  }
  respawnPlayer(opening = false) {
    const world = this.world;
    const alley = this.map === "ruins" && this.front === this.hardpoints[0];
    const spawn = this.safeSpawn(0, alley ? 3 : 0, opening);
    this.player.position.set(spawn.x, 1.7, spawn.z);
    this.player.active = true;
    this.player.hp = world.health = 100;
    this.playerDeadUntil = 0;
    this.playerInvulnerable = Math.max(this.time, this.warmup) + 2;
    world.velocity.set(0, 0, 0);
    world.velocityY = world.yaw = world.pitch = world.slideEnd = 0;
    world.height = 1.7;
    world.onGround = true;
    world.held = world.aiming = false;
    world.gun.visible = true;
    world.matchAmmo = {};
    world.ammo = world.cfg.magazine;
    world.reloadEnd = world.inspectEnd = 0;
    world.burstLeft = undefined;
    world.resetMedkit?.();
    world.events.ammo?.(world.ammo, false);
  }
  respawnBot(bot, opening = false) {
    const index = bot.team ? bot.id - 4 : bot.id + 1,
      p = this.safeSpawn(bot.team, index, opening);
    bot.position.set(p.x, 0, p.z);
    bot.model.rotation.y = bot.team ? 0 : Math.PI;
    bot.hp = 100;
    bot.active = true;
    bot.reserve ??= {};
    this.equipBot(bot, "primary");
    bot.reserve = {};
    bot.aimBoostUntil = 0;
    bot.utilityReadyAt = this.time + 3 + Math.random() * 3;
    bot.ammo = bot.cfg.magazine;
    bot.reloading = false;
    bot.path = [];
    bot.knockback = bot.routeGoal = null;
    bot.nextPath = 0;
    bot.protectedUntil = Math.max(this.time, this.warmup) + 1.5;
    bot.model.userData.hp = 100;
    bot.model.userData.active = true;
    bot.model.userData.liftEnd = 0;
    bot.model.visible = true;
    bot.brain = new BotBrain(bot.role, this.skill);
    bot.brain.nextShot = this.time + 1;
  }
  setSpawns() {
    // Keep the opening fight within running distance. Subsequent elimination
    // rounds use a different courtyard, with both squads equally far from it.
    const { centers, pitch } = this.layout;
    this.front = this.mode === "hardpoint" ? this.objectivePoint()
      : this.isEliminationMode() && this.roundNumber > 1
        ? centers[((this.roundNumber-2)*7 + Math.floor(centers.length/3)) % centers.length]
        : this.hardpoints[0];
    const { x,z } = this.front;
    this.spawns = [1,-1].map((sign) => {
      const line = z + sign*Math.min(30, pitch/2-.8);
      return [0,-6,6,-13,13,-21,21].map((offset) => ({x:x+offset,z:line}));
    });
  }
  safeSpawn(team, index = 0, opening = false) {
    const side = team ? -1 : 1;
    const active = this.actors().filter((a) => !a.decoy && a.active);
    const enemies = opening ? [] : active.filter((a) => a.team !== team);
    const candidates = this.spawns[team];
    let best, bestScore = -Infinity;
    for (const [i, p] of candidates.entries()) {
      if (!this.inside(p) || !this.navigator.clear(p)) continue;
      let score = i === index ? 3 : i < 3 ? 1 : 0;
      if (!this.navigator.clear(p, { x: p.x, z: p.z - side * 4 })) score -= 6;
      if (active.some((actor) => distance(p, actor.position) < 1.5)) score -= 100;
      if (enemies.length) {
        score += Math.min(...enemies.map((e) => distance(p, e.position)));
        if (enemies.some((e) => this.visible(p, e.position))) score -= 10;
      }
      if (score > bestScore) {
        best = p;
        bestScore = score;
      }
    }
    if (best) return best;
    const nearest = this.navigator.nearest(this.navigator.index(candidates[index]));
    return nearest >= 0 ? this.navigator.point(nearest) : candidates[index];
  }
  actors() {
    return [this.player, ...this.bots, ...this.decoys].filter(Boolean);
  }
  opponents(team) {
    return this.actors().filter((a) => a.team !== team && a.active);
  }
  isEliminationMode() {
    return this.mode === "elimination" || this.mode === "elimination7";
  }
  targets() {
    return this.active
      ? this.bots.filter((b) => b.team === 1 && b.active).map((b) => b.model)
      : [];
  }
  snapshot() {
    return {
      mode: this.mode || "tdm",
      map: this.map,
      teamSize: this.teamSize || 3,
      roundNumber: this.roundNumber || 1,
      rally: {
        x: this.order?.point.x ?? 0,
        z: this.order?.point.z ?? 0,
        remaining: this.order ? Math.max(0, this.order.until - Math.max(this.time, this.warmup)) : 0,
        cooldown: this.order ? Math.max(0, this.order.readyAt - Math.max(this.time, this.warmup)) : 0,
      },
      arsenalKills: this.arsenalKills || 0,
      arsenalLeader: this.arsenalLeader,
      objectiveIndex: this.objectiveIndex(),
      objective: this.controlRing.visible ? {
        ...this.objectivePoint(),
        owner: this.zoneOwner,
        counts: [...this.zoneCounts],
        contested: this.zoneOwner === -1 && this.zoneCounts[0] > 0,
        rotatesIn: this.mode === "hardpoint"
          ? ROTATION - (Math.max(0, this.time - this.warmup) % ROTATION)
          : null,
      } : null,
      active: this.active,
      finished: this.finished,
      time: this.time,
      remaining: this.mode === "elimination7"
        ? Math.max(0, this.roundEndsAt - Math.max(this.time, this.warmup))
        : Math.max(0, this.limit - this.time),
      score: [...this.score],
      target: this.targetScore,
      health: this.world.health,
      shield: this.player.active ? Math.max(0, this.playerInvulnerable - this.time) : 0,
      dead: !this.player.active,
      respawn:
        this.isEliminationMode()
          ? Math.max(0, (this.roundResetAt || this.time) - this.time)
          : Math.max(0, this.playerDeadUntil - this.time),
      roundReset: Math.max(0, (this.roundResetAt || this.time) - this.time),
      roundRemaining: this.isEliminationMode() && !this.roundResetAt
        ? Math.max(0, Math.min(this.limit, this.roundEndsAt) - Math.max(this.time, this.warmup))
        : 0,
      roundWinner: this.roundWinner,
      kills: this.playerKills,
      damage: this.playerDamage,
      deaths: this.deaths,
      feed: this.killFeed.slice(-4),
      bots: this.bots.filter((b) => b.inMatch !== false).map((b) => ({
        name: b.name,
        inMatch: b.inMatch !== false,
        team: b.team,
        role: b.role,
        weapon: b.cfg.name,
        slot: { primary: 1, secondary: 2, melee: 3, utility: 4 }[b.currentCategory],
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
    if (!bot || !bot.active || !bot.team || this.time < bot.protectedUntil ||
        this.finished || this.roundResetAt || !this.active)
      return { applied: 0, killed: false };
    const killed = this.hurt(bot, damage, this.player);
    return { applied: damage, killed };
  }
  applyBlast(point,cfg) {
    const radius=cfg.explosionRadius;
    for (const bot of this.bots) {
      if (!bot.active || !bot.team) continue;
      const dx=bot.position.x-point.x,dz=bot.position.z-point.z;
      const d=Math.hypot(dx,dz);
      if (d>radius) continue;
      const strength=1-d/radius;
      this.hurt(bot,cfg.damage*.62*strength,this.player);
      bot.knockback={x:(dx/(d||1))*11*strength,z:(dz/(d||1))*11*strength,force:1};
    }
    const dx=this.world.position.x-point.x,dz=this.world.position.z-point.z;
    const d=Math.hypot(dx,dz);
    if (d<radius) {
      const strength=1-d/radius;
      this.world.velocity.x+=(dx/(d||1))*10*strength;
      this.world.velocity.z+=(dz/(d||1))*10*strength;
      this.world.velocityY=Math.max(this.world.velocityY,4.5*strength);
      this.world.onGround=false;
    }
  }
  hurt(actor, damage, attacker) {
    if (!this.active || this.finished || this.roundResetAt ||
        !actor.active || actor.team === attacker.team)
      return false;
    if (actor === this.player && this.time < this.playerInvulnerable)
      return false;
    if (actor !== this.player && this.time < actor.protectedUntil) return false;
    if (attacker === this.player && !actor.decoy) this.playerDamage += Math.min(actor.hp, damage);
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
      this.world.events.hurt?.(damage, attacker.position);
    } else actor.model.userData.hp = actor.hp;
    if (actor.hp > 0) return false;
    actor.active = false;
    if (attacker === this.player) this.playerKills++;
    else attacker.kills++;
    if (this.mode === "tdm") this.score[attacker.team]++;
    if (this.mode === "arsenal") this.advanceArsenal(attacker);
    if (actor === this.player) {
      this.deaths++;
      this.playerDeadUntil = this.isEliminationMode() ? Infinity : this.time + 3;
      this.world.held = false;
      this.world.gun.visible = false;
    } else {
      actor.deaths++;
      actor.respawnAt = this.isEliminationMode() ? Infinity : this.time + 3;
      actor.model.visible = false;
      actor.model.userData.active = false;
    }
    this.killFeed.push({
      time: this.time,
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
    if (this.isEliminationMode()) this.checkEliminationRound();
    else if (Math.max(...this.score) >= this.targetScore) this.finish();
    return true;
  }
  advanceArsenal(attacker) {
    const player = attacker === this.player;
    const kills = player ? this.playerKills : attacker.kills;
    if (player) this.arsenalKills = this.score[0] = kills;
    else if (attacker.team === 1 && kills > this.score[1]) {
      this.arsenalLeader = attacker.name;
      this.score[1] = kills;
    }
    const next = this.arsenalWeapons[kills];
    if (!next || kills >= this.targetScore) return;
    if (player) {
      if (this.world.events.upgrade) this.world.events.upgrade(next);
      else this.world.setWeapon(next);
      this.world.events.message?.(
        `Arsenal upgrade · ${next} (${kills}/${this.targetScore})`,
      );
    } else {
      attacker.loadout.primary = next;
      this.equipBot(attacker, "primary");
    }
  }
  checkEliminationRound(timeout = false) {
    if (this.roundResetAt || this.finished) return;
    const alive = [0, 0], hp = [0, 0];
    for (const actor of [this.player, ...this.bots]) {
      if (!actor.active) continue;
      alive[actor.team]++;
      hp[actor.team] += actor.hp;
    }
    if (!timeout && alive[0] && alive[1]) return;
    const margin = alive[0] - alive[1] || Math.round(hp[0]) - Math.round(hp[1]);
    this.roundWinner = margin > 0 ? 0 : margin < 0 ? 1 : -1;
    if (this.roundWinner >= 0) this.score[this.roundWinner]++;
    const roundsComplete = this.roundNumber;
    this.roundNumber++;
    this.world.held = false;
    if (Math.max(...this.score) >= this.targetScore || (this.mode === "elimination" && roundsComplete >= 5)) this.finish();
    else if (timeout) this.resetEliminationRound();
    else this.roundResetAt = this.time + 3;
  }
  resetEliminationRound() {
    this.order = null;
    this.roundResetAt = 0;
    this.roundWinner = null;
    this.roundEndsAt = this.time + ROUND_TIME;
    this.setSpawns();
    this.clearDeployments();
    for (const actor of this.actors()) actor.active = false;
    for (const pickup of this.pickups) pickup.mesh.visible = true;
    this.respawnPlayer(true);
    for (const bot of this.bots) if (bot.inMatch) this.respawnBot(bot, true);
  }
  updateControlPoint(dt) {
    const point = this.objectivePoint();
    this.controlRing.position.set(point.x, 0.12, point.z);
    const count = [0, 0];
    for (const actor of this.actors())
      if (
        actor.active &&
        !actor.decoy &&
        distance(actor.position, point) <= 5
      )
        count[actor.team]++;
    const owner = count[0] > count[1] ? 0 : count[1] > count[0] ? 1 : -1;
    const index = this.objectiveIndex();
    if (owner !== this.zoneOwner || index !== this.zoneIndex)
      this.controlAccumulator = 0;
    this.zoneOwner = owner;
    this.zoneCounts = count;
    if (this.zoneIndex !== index) this.setSpawns();
    this.zoneIndex = index;
    const color = owner === 1 ? "#ff587a" : owner === 0 ? "#52dfff" :
      count[0] ? "#ffd36a" : "#dce6ff";
    this.controlRing.material.color.set(color);
    this.controlRing.material.emissive.set(color);
    if (owner < 0 || this.time < this.warmup) return;
    this.controlAccumulator += dt;
    while (this.controlAccumulator >= 1) {
      this.controlAccumulator -= 1;
      this.score[owner]++;
      if (this.score[owner] >= this.targetScore) {
        this.finish();
        return;
      }
    }
  }
  updatePickups() {
    for (const pickup of this.pickups) {
      if (!pickup.mesh.visible || !this.player.active || distance(this.player.position, pickup) > 1.5)
        continue;
      if (pickup.type === "health") {
        if (this.player.hp >= 100) continue;
        this.healPlayer(35);
        this.world.events.message?.("Health pickup · +35 HP");
      } else {
        if (this.world.ammo >= this.world.cfg.magazine) continue;
        this.world.ammo = this.world.cfg.magazine;
        this.world.matchAmmo[this.world.weapon] = this.world.ammo;
        this.world.reloadEnd = 0;
        this.world.events.ammo?.(this.world.ammo, false);
        this.world.events.message?.("Ammo pickup · magazine refilled");
      }
      pickup.mesh.visible = false;
      pickup.availableAt = this.time + 12;
    }
    for (const pickup of this.pickups)
      if (!pickup.mesh.visible && this.time >= pickup.availableAt)
        pickup.mesh.visible = true;
  }
  healPlayer(amount) {
    if (this.player.active) {
      this.player.hp = Math.min(100, this.player.hp + amount);
      this.world.health = this.player.hp;
    }
  }
  deploy(type, point, mesh, duration, collider = null) {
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
        team: 0,
        owner: this.player,
        expires: this.time + duration,
      });
    if (["wall", "barrier"].includes(type) && collider) {
      if (this.wallOverlapsActor(collider)) {
        this.world.colliders = this.world.colliders.filter((o) => o !== collider);
        mesh.visible = false;
        return;
      }
      this.dynamicObstacles.push(collider);
      this.refreshObstacles();
      this.fields.push({
        type,
        point: point.clone(),
        mesh,
        collider,
        team: 0,
        owner: this.player,
        expires: this.time + duration,
      });
    }
  }
  wallOverlapsActor(collider) {
    return this.actors().some((a) =>
      a.active && !a.decoy && segmentBlocked(a.position, a.position, [collider], 0, 0.1));
  }
  move(bot, goal, dt) {
    if (!goal || dt <= 0) return;
    const dest = {
      x: Math.max(this.navigator.bounds[0], Math.min(this.navigator.bounds[1], goal.x)),
      z: Math.max(this.navigator.bounds[2], Math.min(this.navigator.bounds[3], goal.z)),
    };
    const nav = this.navigator;
    if (bot.knockback) {
      const k=bot.knockback;
      const nx=bot.position.x+k.x*k.force*dt,nz=bot.position.z+k.z*k.force*dt;
      if (this.inside({x:nx,z:nz}) && nav.clear(bot.position,{x:nx,z:nz})) bot.position.set(nx,bot.position.y,nz);
      k.force*=Math.exp(-5*dt);
      if (k.force<.08) bot.knockback=null;
    }
    if (this.time >= bot.nextPath || !bot.routeGoal || distance(dest, bot.routeGoal) > 5) {
      bot.path = nav.clear(bot.position, dest)
        ? [dest]
        : nav.path(bot.position, dest);
      bot.routeGoal = dest;
      bot.nextPath = this.time + 0.45 + bot.id * 0.04;
    }
    // Follow the furthest visible waypoint. Replanning between grid cells
    // should never force a turn back to the start of the previous cell.
    while (bot.path.length > 1 && nav.clear(bot.position, bot.path[1]))
      bot.path.shift();
    if (bot.path.length && distance(bot.position, bot.path[0]) < 0.04)
      bot.path.shift();
    const next = bot.path[0];
    if (!next) {
      for (const leg of bot.legs) leg.rotation.x = 0;
      return;
    }
    const dx = next.x - bot.position.x,
      dz = next.z - bot.position.z,
      len = Math.hypot(dx, dz),
      sprint = !bot.brain.targetId && distance(bot.position,dest) > 16,
      speed = bot.brain.skill.speed * (bot.reloading ? .75 : sprint ? 1.8 : 1) * dt;
    const step = Math.min(speed, len),
      nx = bot.position.x + (dx / len) * step,
      nz = bot.position.z + (dz / len) * step;
    const origin = { x: bot.position.x, z: bot.position.z };
    const actors = this.actors().filter((a) => a !== bot && !a.decoy && a.active);
    const free = (p, radius) =>
      this.inside(p) && nav.clear(origin, p) &&
      !actors.some((a) => distance(p, a.position) < radius);
    if (free({ x: nx, z: nz }, 0.8)) {
      bot.position.x = nx;
      bot.position.z = nz;
    } else {
      // Yield consistently to the same side until the route is clear.
      for (const side of [1, -1]) {
        const candidate = {
          x: origin.x - (dz / len) * speed * side,
          z: origin.z + (dx / len) * speed * side,
        };
        if (!free(candidate, 0.65)) continue;
        bot.position.x = candidate.x;
        bot.position.z = candidate.z;
        break;
      }
    }
    for (let i = 0; i < bot.legs.length; i++)
      bot.legs[i].rotation.x =
        Math.sin(this.time * 10 + bot.id + i * Math.PI) * 0.35;
  }
  deployBotUtility(bot, target) {
    const model = bot.cfg.model,
      point = target?.position || bot.position,
      team = bot.team,
      enemies = this.actors().filter((other) => other.active && other.team !== team),
      makeField = (type, position, radius, duration) => {
        const color = team ? "#ff587a" : "#52dfff";
        const mesh = new THREE.Mesh(
          new THREE.SphereGeometry(radius, 16, 10),
          new THREE.MeshBasicMaterial({
            color,
            transparent: true,
            opacity: 0.16,
            wireframe: true,
            depthWrite: false,
          }),
        );
        mesh.position.copy(position).setY(1);
        this.world.scene.add(mesh);
        this.fields.push({
          type,
          point: position.clone(),
          mesh,
          team,
          owner: bot,
          botOwned: true,
          expires: this.time + duration,
        });
      };
    if (model === "drone") {
      for (const ally of this.bots.filter((other) => other.active && other.team === team))
        if (distance(ally.position, bot.position) < 7) {
          ally.hp = Math.min(100, ally.hp + 30);
          ally.model.userData.hp = ally.hp;
        }
      if (team === 0 && distance(this.player.position, bot.position) < 7)
        this.healPlayer(30);
      makeField("drone", bot.position, 3, 5);
    } else if (model === "beacon" || model === "rift") {
      const spawn = this.safeSpawn(team);
      bot.position.set(spawn.x, 0, spawn.z);
      bot.nextPath = 0;
    } else if (model === "wall" || model === "barrier") {
      if (!target) return;
      const yaw = Math.atan2(target.position.x - bot.position.x, bot.position.z - target.position.z),
        position = bot.position.clone().lerp(target.position, 0.42).setY(1.5),
        halfX = Math.abs(Math.cos(yaw)) * 3 + Math.abs(Math.sin(yaw)) * 0.125,
        halfZ = Math.abs(Math.sin(yaw)) * 3 + Math.abs(Math.cos(yaw)) * 0.125,
        collider = {
          x: position.x,
          z: position.z,
          w: halfX + 0.4,
          d: halfZ + 0.4,
          height: 3, padding:.4,
          expires: this.world.elapsed + 6,
          arenaMapPiece: true,
        };
      if (this.wallOverlapsActor(collider)) return;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(6, 3, 0.25),
        new THREE.MeshBasicMaterial({
          color: bot.team ? "#ff587a" : "#52dfff",
          transparent: true,
          opacity: 0.35,
        }),
      );
      mesh.position.copy(position);
      mesh.rotation.y = yaw;
      this.world.scene.add(mesh);
      this.world.colliders.push(collider);
      this.dynamicObstacles.push(collider);
      this.refreshObstacles();
      this.fields.push({ type: "wall", point: position, mesh, collider, team, botOwned: true, expires: this.time + 6 });
    } else if (model === "mine") {
      makeField("mine", bot.position.clone().lerp(point, 0.55), 2.2, 12);
    } else if (model === "time") {
      makeField("time", target?.position || bot.position, 6, 7);
    } else if (["echo", "gravity", "magnet"].includes(model)) {
      const radius = model === "echo" ? 12 : 7;
      for (const enemy of enemies)
        if (distance(enemy.position, point) < radius) {
          this.hurt(enemy, model === "echo" ? 30 : 20, bot);
          if ((model === "gravity" || model === "magnet") && enemy.model?.userData)
            enemy.model.userData.liftEnd = this.world.elapsed + 2;
        }
      makeField(model, point, radius, 2);
    } else if (model === "scanner") {
      bot.aimBoostUntil = this.time + 5;
      makeField("scanner", bot.position, 8, 5);
    } else if (model === "decoy") {
      const mesh = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.3, 1, 4, 8),
        new THREE.MeshStandardMaterial({
          color: team ? "#ff587a" : "#52dfff",
          emissive: team ? "#ff587a" : "#52dfff",
          emissiveIntensity: 0.8,
        }),
      );
      mesh.position.copy(bot.position).setY(1);
      this.world.scene.add(mesh);
      this.decoys.push({
        id: `bot-decoy-${bot.id}-${this.time}`,
        team,
        name: "DECOY",
        decoy: true,
        hp: 40,
        active: true,
        position: mesh.position,
        model: mesh,
        botDecoy: true,
        expires: this.time + 6,
      });
    }
  }
  fire(bot, target) {
    if (bot.cfg.type === "utility") {
      if (this.time < bot.utilityReadyAt) return;
      this.deployBotUtility(bot, target);
      bot.utilityReadyAt = this.time + 12;
      bot.brain.fired(this.time);
      return;
    }
    if (
      !target?.active ||
      !bot.ammo ||
      distance(bot.position, target.position) > bot.cfg.range ||
      !this.visible(bot.position, target.position)
    )
      return;
    if (bot.cfg.type !== "melee") bot.ammo--;
    bot.brain.fired(this.time, 60 / bot.cfg.rpm);
    this.hearShot(bot.team, bot.position);
    const origin = bot.position.clone().setY(bot.position.y + 1.45),
      aim = target.position
        .clone()
        .setY(
          target === this.player
            ? Math.max(0.55, this.world.position.y - 0.35)
            : target.position.y + 1.3,
        ),
      spread = bot.brain.skill.spread * distance(bot.position, target.position) *
        (bot.aimBoostUntil > this.time ? 0.4 : 1);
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
          y: enemy === this.player ? this.world.position.y - 0.45 : enemy.position.y + 1.3,
          r: 0.43,
          head: false,
        },
        {
          y: enemy === this.player ? this.world.position.y : enemy.position.y + 1.98,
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
          !this.navigator.blocked(origin,p,null)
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
    if (!this.active || this.finished || !this.world.locked) return;
    this.stage.tick(dt);
    this.time += dt;
    if (this.time >= this.limit) {
      if (this.isEliminationMode()) this.checkEliminationRound(true);
      this.finish();
      return;
    }
    if (this.isEliminationMode()) {
      if (this.roundResetAt) {
        if (this.time >= this.roundResetAt) this.resetEliminationRound();
        return;
      }
      if (this.time >= this.roundEndsAt) {
        this.checkEliminationRound(true);
        return;
      }
    }
    if (this.controlRing.visible) this.updateControlPoint(dt);
    if (this.finished) return;
    this.updatePickups();
    if (!this.player.active && this.time >= this.playerDeadUntil)
      this.respawnPlayer();
    this.decoys = this.decoys.filter((d) => {
      if (this.time >= d.expires) {
        d.active = false;
        d.model.visible = false;
        if (d.botDecoy) {
          this.world.scene.remove(d.model);
          d.model.geometry?.dispose();
          d.model.material?.dispose();
        }
        return false;
      }
      if (!d.active && d.botDecoy) {
        this.world.scene.remove(d.model);
        d.model.geometry?.dispose();
        d.model.material?.dispose();
      }
      return d.active;
    });
    this.fields = this.fields.filter((f) => {
      if (this.time >= f.expires) {
        f.mesh.visible = false;
        if (f.botOwned) {
          this.world.scene.remove(f.mesh);
          f.mesh.geometry?.dispose();
          f.mesh.material?.dispose();
        }
        if (f.collider) {
          this.dynamicObstacles = this.dynamicObstacles.filter(
            (obstacle) => obstacle !== f.collider,
          );
          this.world.colliders = this.world.colliders.filter((o) => o !== f.collider);
          this.refreshObstacles();
        }
        return false;
      }
      if (
        f.type === "mine" &&
        this.actors().some(
          (actor) => actor.team !== f.team && actor.active && distance(actor.position, f.point) < 3,
        )
      ) {
        for (const actor of this.actors().filter(
          (actor) => actor.team !== f.team && actor.active && distance(actor.position, f.point) < 5,
        ))
          this.hurt(actor, 90, f.owner || this.player);
        this.world.explosion(f.point, "#8ddfff", 12);
        f.mesh.visible = false;
        if (f.botOwned) {
          this.world.scene.remove(f.mesh);
          f.mesh.geometry?.dispose();
          f.mesh.material?.dispose();
        }
        return false;
      }
      if (f.type === "drone") {
        if (f.team === 0 && distance(this.player.position, f.point) < 6)
          this.healPlayer(dt * 8);
        for (const b of this.bots.filter(
          (b) => b.team === f.team && b.active && distance(b.position, f.point) < 6,
        )) {
          b.hp = Math.min(100, b.hp + dt * 8);
          b.model.userData.hp = b.hp;
        }
      }
      return true;
    });
    if (this.finished || this.roundResetAt) return;
    for (const b of this.bots) {
      if (!b.active) {
        if (this.time >= b.respawnAt) this.respawnBot(b);
        continue;
      }
      const range = distance(this.player.position,b.position);
      const tagRange = b.team ? 36 : 65;
      b.tag.visible = range < tagRange && (!b.team || this.visible(this.player.position,b.position));
      b.tag.material.opacity = THREE.MathUtils.clamp((tagRange-range)/10, 0, 1);
      if (this.time < this.warmup) continue;
      if (b.reloading && this.time >= b.reloadUntil) {
        b.ammo = b.magazine;
        b.reloading = false;
      }
      // Search along the front, then sweep towards the opposing squad.
      // A player taking a long flank can still draw the fight out of town.
      const opponents = this.opponents(b.team);
      const sweep = Math.floor(this.time/9);
      const focus = sweep%2 && opponents.length
        ? opponents[(sweep+b.id)%opponents.length].position : this.front;
      const patrol = {
        x: focus.x + (sweep%2 ? 0 : [-11,0,11][(sweep+b.id)%3]),
        z: focus.z + (b.team ? 1 : -1) * (sweep%2 ? 0 : 7),
      };
      const action = b.brain.decide(
        b,
        opponents,
        this.time,
        (a, p) => this.visible(a, p),
        () => this.nearbyCover(b.position),
        patrol,
        this.directive(b),
      );
      if (!action.reload) this.chooseBotWeapon(b, action.target);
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
      const slowed = this.fields.some(
        (f) => f.type === "time" && b.team !== f.team && distance(b.position, f.point) < 6,
      );
      if (!lifted) this.move(b, action.goal, dt * (slowed ? 0.4 : 1));
      b.position.y = this.floorHeightAt(b.position.x,b.position.z) + (lifted ? .7 : 0);
      b.gun.rotation.z = b.reloading ? -0.6 : 0;
      if ((action.fire || b.cfg.model === "drone") && !b.reloading && !lifted) {
        this.fire(b, action.target);
        if (slowed) b.brain.nextShot += b.brain.skill.interval;
      }
      if (this.finished || this.roundResetAt) break;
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
    this.stage.hide();
    if (this.controlRing) this.controlRing.visible = false;
    for (const pickup of this.pickups || []) pickup.mesh.visible = false;
    for (const b of this.botPool) {
      b.active = false;
      b.model.visible = false;
      b.model.userData.active = false;
    }
    this.clearDeployments();
    this.world.colliders = this.world.colliders.filter(
      (o) => !o.arenaMapPiece,
    );
    this.world.health = 100;
  }
  clearDeployments() {
    for (const d of [...this.fields, ...this.decoys]) {
      (d.mesh || d.model).visible = false;
      if (d.botOwned || d.botDecoy) {
        const mesh = d.mesh || d.model;
        this.world.scene.remove(mesh);
        mesh.geometry?.dispose();
        mesh.material?.dispose();
      }
    }
    this.fields = [];
    this.world.colliders = this.world.colliders.filter(
      (o) => !this.dynamicObstacles.includes(o),
    );
    this.dynamicObstacles = [];
    if (this.navigator) this.navigator.obstacles = this.mapObstacles;
    this.decoys = [];
  }
}
