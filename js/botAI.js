export const difficulties = {
  recruit: { reaction: 0.75, spread: 0.075, speed: 3.4, interval: 0.34 },
  operative: { reaction: 0.45, spread: 0.045, speed: 4.2, interval: 0.24 },
  veteran: { reaction: 0.25, spread: 0.025, speed: 4.8, interval: 0.18 },
};
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Movement tests include the actor radius. Vision and gunfire use the
// actual face and, for a 3D segment (height = null), the height at impact.
export function segmentBlocked(a, b, obstacles, height = 1.4, padding = 0) {
  const dx = b.x - a.x, dz = b.z - a.z;
  for (const o of obstacles) {
    const top = o.height ?? 3;
    if (height !== null && top < height) continue;
    const extra = padding - (height === 0 ? 0 : o.padding || 0);
    const w = o.w + extra, d = o.d + extra;
    const x = o.x - a.x, z = o.z - a.z;
    if (x-w > Math.max(0,dx) || x+w < Math.min(0,dx) ||
        z-d > Math.max(0,dz) || z+d < Math.min(0,dz)) continue;
    let low = 0, high = 1;
    if (dx !== 0) {
      const sign = dx > 0 ? w : -w;
      low = Math.max(low, (x - sign)/dx);
      high = Math.min(high, (x + sign)/dx);
    }
    if (dz !== 0) {
      const sign = dz > 0 ? d : -d;
      low = Math.max(low, (z - sign)/dz);
      high = Math.min(high, (z + sign)/dz);
    }
    if (low > high) continue;
    if (height === null && a.y + (b.y-a.y) * (b.y > a.y ? low : high) > top) continue;
    return true;
  }
  return false;
}

export class Navigator {
  constructor(bounds, obstacles, cell = 2, ledges = []) {
    this.bounds = bounds;
    this.ledges = ledges;
    this.cell = cell;
    this.width = Math.floor((bounds[1] - bounds[0]) / cell) + 1;
    this.depth = Math.floor((bounds[3] - bounds[2]) / cell) + 1;
    this.cost = new Int32Array(this.width * this.depth);
    this.parent = new Int32Array(this.cost.length);
    this.obstacles = obstacles;
  }
  // Rebuild the spatial index only when cover changes (e.g. a deployed wall).
  get obstacles() { return this._obstacles; }
  set obstacles(list) {
    this._obstacles = list;
    this.stride = Math.ceil((this.bounds[1]-this.bounds[0])/16) + 2;
    this.buckets = [];
    for (const o of list) {
      const left = this.col(o.x-o.w-.1), right = this.col(o.x+o.w+.1);
      const top = this.row(o.z-o.d-.1), bottom = this.row(o.z+o.d+.1);
      for (let z = top; z <= bottom; z++)
        for (let x = left; x <= right; x++)
          (this.buckets[z*this.stride+x] ??= []).push(o);
    }
  }
  col(x) { return Math.floor((x-this.bounds[0])/16); }
  row(z) { return Math.floor((z-this.bounds[2])/16); }
  blocked(a, b, height = 1.4, padding = 0) {
    const left = this.col(Math.min(a.x,b.x)), right = this.col(Math.max(a.x,b.x));
    const top = this.row(Math.min(a.z,b.z)), bottom = this.row(Math.max(a.z,b.z));
    for (let z = top; z <= bottom; z++) {
      for (let x = left; x <= right; x++) {
        const bucket = this.buckets[z*this.stride+x];
        if (bucket && segmentBlocked(a, b, bucket, height, padding)) return true;
      }
    }
    return false;
  }
  point(index) {
    return {
      x: this.bounds[0] + (index % this.width) * this.cell,
      z: this.bounds[2] + Math.floor(index / this.width) * this.cell,
    };
  }
  index(point) {
    const x = Math.round((point.x-this.bounds[0])/this.cell);
    const z = Math.round((point.z-this.bounds[2])/this.cell);
    return Math.max(0, Math.min(x, this.width-1)) +
      Math.max(0, Math.min(z, this.depth-1)) * this.width;
  }
  walkable(index) {
    return index >= 0 && index < this.cost.length && this.clear(this.point(index));
  }
  clear(a, b = a) {
    return !this.blocked(a, b, 0, .1) &&
      !(this.ledges.length && segmentBlocked(a,b,this.ledges,0));
  }
  nearest(index, from = null) {
    const cx = index % this.width, cz = Math.floor(index / this.width);
    const origin = from || this.point(index);
    let best = -1, dist = Infinity;
    // Expand local rings instead of scanning a whole city for a free doorway.
    for (let r = 0; r < Math.max(this.width, this.depth); r++) {
      for (let z = Math.max(0,cz-r); z <= Math.min(this.depth-1,cz+r); z++) {
        for (let x = Math.max(0,cx-r); x <= Math.min(this.width-1,cx+r); x++) {
          if (Math.abs(x-cx) !== r && Math.abs(z-cz) !== r) continue;
          const i = z*this.width+x, p = this.point(i), d = distance(origin, p);
          if (d < dist && this.clear(from || p, p)) {
            best = i;
            dist = d;
          }
        }
      }
      if (dist <= (r+.5)*this.cell) break;
    }
    return best;
  }
  path(from, to) {
    const start = this.nearest(this.index(from), this.clear(from) ? from : null);
    const goal = this.nearest(this.index(to));
    if (start < 0 || goal < 0) return [];
    const {width, depth, cost, parent} = this;
    const gx = goal % width, gz = Math.floor(goal / width);
    const heuristic = (i) => Math.abs(i % width - gx) + Math.abs(Math.floor(i / width) - gz);
    cost.fill(-1);
    cost[start] = 0;
    // A* on a four-neighbor grid. A unit move changes Manhattan distance by
    // exactly +/-1, so the only possible new priorities are f and f + 2.
    let open = [start], later = [], closest = start;
    const directions = [1,-1,width,-width];
    while (open.length || later.length) {
      if (!open.length) [open,later] = [later,open];
      const current = open.pop();
      if (cost[current] === -2) continue;
      const h = heuristic(current);
      if (h < heuristic(closest)) closest = current;
      if (current === goal) break;
      const x = current % width, p = this.point(current), g = cost[current]+1;
      cost[current] = -2;
      for (const delta of directions) {
        const next = current+delta;
        if (next < 0 || next >= width*depth || (delta === 1 && x === width-1) ||
            (delta === -1 && x === 0) || (cost[next] !== -1 && cost[next] <= g)) continue;
        if (!this.clear(p, this.point(next))) continue;
        cost[next] = g;
        parent[next] = current;
        (heuristic(next) < h ? open : later).push(next);
      }
    }
    // A temporary barrier may seal off a sector. Approach its reachable edge.
    const result = [this.point(closest)];
    while (closest !== start) {
      closest = parent[closest];
      result.push(this.point(closest));
    }
    return result.reverse();
  }
}

export class BotBrain {
  constructor(role, skill = "operative", random = Math.random) {
    this.role = role;
    this.skill = difficulties[skill] || difficulties.operative;
    this.random = random;
    this.targetId = null;
    this.memory = null;
    this.seenAt = -Infinity;
    this.acquiredAt = Infinity;
    this.nextShot = 0;
    this.burst = 0;
    this.state = "patrol";
    this.retreatUntil = 0;
    this.nextRetreat = 0;
  }
  hear(point, now) {
    if (now - this.seenAt > 0.5) {
      this.memory = { x: point.x, z: point.z };
      this.heardAt = now;
    }
  }
  decide(self, enemies, now, visible, covers, patrol, objective = null) {
    const priority = (actor) => {
      const d = distance(self.position, actor.position);
      if (d <= 5) return d;
      return objective && distance(objective.point, actor.position) <= 5
        ? d * 0.65
        : d;
    };
    const detected = enemies
      .filter((e) => e.active && visible(self.position, e.position))
      .sort((a, b) => priority(a) - priority(b));
    const tracked = detected.find((e) => e.id === this.targetId);
    const target = tracked && priority(tracked) <= priority(detected[0]) + 3
      ? tracked
      : detected[0];
    if (target) {
      if (this.targetId !== target.id) this.acquiredAt = now;
      this.targetId = target.id;
      this.memory = { x: target.position.x, z: target.position.z };
      this.seenAt = now;
    } else {
      this.targetId = null;
      this.acquiredAt = Infinity;
    }
    const reloading = self.ammo === 0 || self.reloading;
    const fire = !!target && !reloading &&
      now >= this.nextShot && now - this.acquiredAt >= this.skill.reaction;
    // Disengage briefly, then rejoin the squad even if no healing is available.
    if (self.hp < 35 && now >= this.nextRetreat) {
      this.retreatUntil = now + 2.5;
      this.nextRetreat = now + 10;
    }
    if ((self.hp < 35 && now < this.retreatUntil) || reloading) {
      this.state = reloading ? "reload" : "retreat";
      let goal, fallback = patrol, nearest = Infinity, closest = Infinity;
      // Do not sort or ray-test every piece of cover in distant districts.
      for (const p of typeof covers === "function" ? covers() : covers) {
        const d = distance(self.position,p);
        if (d < closest) { closest = d; fallback = p; }
        if (d < nearest && (!target || !visible(p, target.position))) {
          goal = p;
          nearest = d;
        }
      }
      return {
        state: this.state,
        goal: goal || fallback,
        target,
        fire,
        reload: self.ammo < self.magazine,
      };
    }
    if (objective) {
      if (objective.rally)
        this.state = distance(self.position, objective.goal) < 1.4 ? "guard" : "rally";
      else
        this.state = distance(self.position, objective.point) <= 5 ? "hold" : "capture";
      return { state: this.state, goal: objective.goal, target, fire, reload: false };
    }
    if (target) {
      this.state =
        this.role === "flanker" && distance(self.position, target.position) > 15
          ? "flank"
          : "engage";
      let goal = target.position;
      if (this.state === "flank")
        goal = {
          x: target.position.x + (self.id % 2 ? 13 : -13),
          z: target.position.z + (self.team ? 5 : -5),
        };
      else if (self.cfg?.type !== "melee" && distance(self.position, target.position) < 20)
        goal = {
          x: self.position.x + Math.sin(now * 0.9 + self.id) * 3,
          z: self.position.z + Math.cos(now * 0.7 + self.id) * 2,
        };
      return {
        state: this.state,
        goal,
        target,
        fire,
        reload: false,
      };
    }
    const remembered =
      now - Math.max(this.seenAt, this.heardAt ?? -Infinity) < 4;
    this.state = remembered ? "investigate" : "patrol";
    return {
      state: this.state,
      goal: remembered ? this.memory : patrol,
      target: null,
      fire: false,
      reload: false,
    };
  }
  fired(now, recovery = 0) {
    this.burst++;
    this.nextShot =
      now + Math.max(recovery, this.skill.interval + (this.burst % 3 === 0 ? 0.45 : 0));
  }
}
