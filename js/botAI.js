export const difficulties = {
  recruit: { reaction: 0.75, spread: 0.075, speed: 3.4, interval: 0.34 },
  operative: { reaction: 0.45, spread: 0.045, speed: 4.2, interval: 0.24 },
  veteran: { reaction: 0.25, spread: 0.025, speed: 4.8, interval: 0.18 },
};
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function segmentBlocked(a, b, obstacles, height = 1.4) {
  return obstacles.some((o) => {
    if ((o.height ?? 3) < height) return false;
    let low = 0,
      high = 1;
    for (const [axis, size] of [
      ["x", "w"],
      ["z", "d"],
    ]) {
      const delta = b[axis] - a[axis];
      if (Math.abs(delta) < 1e-8) {
        if (a[axis] < o[axis] - o[size] || a[axis] > o[axis] + o[size])
          return false;
      } else {
        let t1 = (o[axis] - o[size] - a[axis]) / delta;
        let t2 = (o[axis] + o[size] - a[axis]) / delta;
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
    const p = this.point(index);
    return !this.obstacles.some(
      (o) =>
        Math.abs(p.x - o.x) <= o.w + 0.25 && Math.abs(p.z - o.z) <= o.d + 0.25,
    );
  }
  nearest(index) {
    if (this.walkable(index)) return index;
    const origin = this.point(index);
    let best = -1,
      dist = Infinity;
    for (let i = 0; i < this.width * this.depth; i++)
      if (this.walkable(i)) {
        const d = distance(origin, this.point(i));
        if (d < dist) {
          dist = d;
          best = i;
        }
      }
    return best;
  }
  path(from, to) {
    const start = this.nearest(this.index(from)),
      goal = this.nearest(this.index(to));
    if (start < 0 || goal < 0) return [];
    const open = new Set([start]),
      closed = new Set(),
      parent = new Map(),
      cost = new Map([[start, 0]]);
    const heuristic = (i) => distance(this.point(i), this.point(goal));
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
      if (current === goal) {
        const result = [this.point(goal)];
        let cursor = goal;
        while (parent.has(cursor)) {
          cursor = parent.get(cursor);
          result.unshift(this.point(cursor));
        }
        return result;
      }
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
        if (
          segmentBlocked(this.point(current), this.point(next), this.obstacles)
        )
          continue;
        const g = cost.get(current) + this.cell;
        if (g < (cost.get(next) ?? Infinity)) {
          cost.set(next, g);
          parent.set(next, current);
          open.add(next);
        }
      }
    }
    return [];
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
  }
  hear(point, now) {
    if (now - this.seenAt > 0.5) {
      this.memory = { x: point.x, z: point.z };
      this.heardAt = now;
    }
  }
  decide(self, enemies, now, visible, covers, patrol) {
    const detected = enemies
      .filter((e) => e.active && visible(self.position, e.position))
      .sort(
        (a, b) =>
          distance(self.position, a.position) -
          distance(self.position, b.position),
      );
    const target = detected.find((e) => e.id === this.targetId) || detected[0];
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
    if (self.hp < 35 || reloading) {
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
        fire: false,
        reload: self.ammo < self.magazine,
      };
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
      else if (distance(self.position, target.position) < 20)
        goal = {
          x: self.position.x + Math.sin(now * 0.9 + self.id) * 3,
          z: self.position.z + Math.cos(now * 0.7 + self.id) * 2,
        };
      return {
        state: this.state,
        goal,
        target,
        fire:
          now >= this.nextShot && now - this.acquiredAt >= this.skill.reaction,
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
  fired(now) {
    this.burst++;
    this.nextShot =
      now + this.skill.interval + (this.burst % 3 === 0 ? 0.45 : 0);
  }
}
