export const difficulties = {
  recruit: { reaction: 0.75, spread: 0.075, speed: 3.4, interval: 0.34 },
  operative: { reaction: 0.45, spread: 0.045, speed: 4.2, interval: 0.24 },
  veteran: { reaction: 0.25, spread: 0.025, speed: 4.8, interval: 0.18 },
};
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function segmentBlocked(a, b, obstacles, height = 1.4, padding = 0) {
  return obstacles.some((o) => {
    if ((o.height ?? 3) < height) return false;
    let low = 0,
      high = 1;
    for (const [axis, size] of [
      ["x", "w"],
      ["z", "d"],
    ]) {
      const delta = b[axis] - a[axis];
      const half = o[size] + padding;
      if (Math.abs(delta) < 1e-8) {
        if (a[axis] < o[axis] - half || a[axis] > o[axis] + half)
          return false;
      } else {
        let t1 = (o[axis] - half - a[axis]) / delta;
        let t2 = (o[axis] + half - a[axis]) / delta;
        if (t1 > t2) [t1, t2] = [t2, t1];
        low = Math.max(low, t1);
        high = Math.min(high, t2);
        if (low > high) return false;
      }
    }
    return high >= 0 && low <= 1;
  });
}

export class Navigator {
  constructor(bounds, obstacles, cell = 2) {
    this.bounds = bounds;
    this.obstacles = obstacles;
    this.cell = cell;
    this.width = Math.floor((bounds[1] - bounds[0]) / cell) + 1;
    this.depth = Math.floor((bounds[3] - bounds[2]) / cell) + 1;
  }
  point(index) {
    return {
      x: this.bounds[0] + (index % this.width) * this.cell,
      z: this.bounds[2] + Math.floor(index / this.width) * this.cell,
    };
  }
  index(point) {
    return (
      Math.max(
        0,
        Math.min(
          this.width - 1,
          Math.round((point.x - this.bounds[0]) / this.cell),
        ),
      ) +
      Math.max(
        0,
        Math.min(
          this.depth - 1,
          Math.round((point.z - this.bounds[2]) / this.cell),
        ),
      ) *
        this.width
    );
  }
  walkable(index) {
    if (index < 0 || index >= this.width * this.depth) return false;
    return this.clear(this.point(index));
  }
  clear(a, b = a) {
    // Even low cover blocks movement. The colliders already include actor radius.
    return !segmentBlocked(a, b, this.obstacles, 0, 0.1);
  }
  nearest(index, from = null) {
    const canReach = (i) =>
      this.walkable(i) && (!from || this.clear(from, this.point(i)));
    if (canReach(index)) return index;
    const origin = from || this.point(index);
    let best = -1,
      dist = Infinity;
    for (let i = 0; i < this.width * this.depth; i++) {
      const d = distance(origin, this.point(i));
      if (d < dist && canReach(i)) {
        dist = d;
        best = i;
      }
    }
    return best;
  }
  path(from, to) {
    const start = this.nearest(this.index(from), this.clear(from) ? from : null),
      goal = this.nearest(this.index(to));
    if (start < 0 || goal < 0) return [];
    const open = new Set([start]),
      closed = new Set(),
      parent = new Map(),
      cost = new Map([[start, 0]]);
    const end = this.point(goal);
    const heuristic = (i) => distance(this.point(i), end);
    let closest = start;
    while (open.size) {
      let current = -1,
        score = Infinity;
      for (const i of open) {
        const s = cost.get(i) + heuristic(i);
        if (s < score) {
          score = s;
          current = i;
        }
      }
      if (heuristic(current) < heuristic(closest)) closest = current;
      if (current === goal) break;
      open.delete(current);
      closed.add(current);
      const x = current % this.width,
        z = Math.floor(current / this.width);
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        if (
          x + dx < 0 ||
          x + dx >= this.width ||
          z + dz < 0 ||
          z + dz >= this.depth
        )
          continue;
        const next = current + dx + dz * this.width;
        if (closed.has(next) || !this.walkable(next)) continue;
        // Check the whole edge so narrow walls cannot disappear between grid nodes.
        if (!this.clear(this.point(current), this.point(next)))
          continue;
        const g = cost.get(current) + this.cell;
        if (g < (cost.get(next) ?? Infinity)) {
          cost.set(next, g);
          parent.set(next, current);
          open.add(next);
        }
      }
    }
    // A temporary barrier may seal off a sector. Approach its reachable edge.
    const result = [this.point(closest)];
    while (parent.has(closest)) {
      closest = parent.get(closest);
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
      const safe = covers.filter(
        (p) => !target || !visible(p, target.position),
      );
      const candidates = safe.length ? safe : covers;
      const goal =
        candidates
          .slice()
          .sort(
            (a, b) => distance(self.position, a) - distance(self.position, b),
          )[0] || patrol;
      return {
        state: this.state,
        goal,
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
