import test from "node:test";
import assert from "node:assert/strict";
import {
  Navigator,
  BotBrain,
  segmentBlocked,
  difficulties,
} from "../js/botAI.js";
import { arenaMaps, obstaclesFor } from "../js/arenaMaps.js";

test("A* routes around cover, avoids solid walls along edges and handles blocked destinations", () => {
  const walls = [{ x: 0, z: 0, w: 1, d: 6, height: 3 }],
    nav = new Navigator([-10, 10, -10, 10], walls, 2);
  const route = nav.path({ x: -8, z: 0 }, { x: 8, z: 0 });
  assert.ok(route.length > 8);
  assert.ok(route.some((p) => Math.abs(p.z) > 6));
  for (let i = 1; i < route.length; i++)
    assert.equal(segmentBlocked(route[i - 1], route[i], walls), false);
  assert.ok(nav.path({ x: 0, z: 0 }, { x: 8, z: 0 }).length);
  const sealed = new Navigator([-2, 2, -2, 2], [{ x: 0, z: 0, w: 5, d: 5 }]);
  assert.deepEqual(sealed.path({ x: 0, z: 0 }, { x: 2, z: 2 }), []);
});
test("visibility is obstructed by walls with correct height and parallel edge handling", () => {
  const o = [{ x: 0, z: 0, w: 1, d: 1, height: 2 }];
  assert.equal(segmentBlocked({ x: -4, z: 0 }, { x: 4, z: 0 }, o), true);
  assert.equal(segmentBlocked({ x: -4, z: 3 }, { x: 4, z: 3 }, o), false);
  assert.equal(segmentBlocked({ x: -4, z: 0 }, { x: 4, z: 0 }, o, 3), false);
});
test("bots respect reaction time, burst cooldown, memory, hearing and loss of sight", () => {
  const brain = new BotBrain("aggressor", "operative", () => 0.5),
    self = {
      id: 0,
      team: 0,
      position: { x: 0, z: 0 },
      hp: 100,
      ammo: 30,
      magazine: 30,
      reloading: false,
    },
    enemy = { id: 1, position: { x: 10, z: 0 }, active: true };
  assert.equal(
    brain.decide(self, [enemy], 0, () => true, [], { x: 0, z: 10 }).fire,
    false,
  );
  assert.equal(
    brain.decide(self, [enemy], 1, () => true, [], { x: 0, z: 10 }).fire,
    true,
  );
  brain.fired(1);
  assert.equal(
    brain.decide(self, [enemy], 1.01, () => true, [], { x: 0, z: 10 }).fire,
    false,
  );
  enemy.position.x = 99;
  const lost = brain.decide(self, [enemy], 2, () => false, [], { x: 0, z: 10 });
  assert.equal(lost.state, "investigate");
  assert.equal(lost.goal.x, 10);
  assert.equal(lost.fire, false);
  assert.equal(
    brain.decide(self, [enemy], 8, () => false, [], { x: 0, z: 10 }).state,
    "patrol",
  );
  brain.hear({ x: 6, z: 4 }, 8);
  assert.equal(
    brain.decide(self, [], 8.1, () => false, [], {}).state,
    "investigate",
  );
});
test("bots take cover for reload or low health, flank and have ordered difficulty", () => {
  const self = {
      id: 1,
      team: 1,
      position: { x: 0, z: 0 },
      hp: 100,
      ammo: 0,
      magazine: 30,
      reloading: false,
    },
    enemy = { id: 2, position: { x: 22, z: 0 }, active: true },
    cover = [{ x: -4, z: 4 }];
  const b = new BotBrain("flanker");
  const reload = b.decide(self, [enemy], 0, () => true, cover, {});
  assert.equal(reload.state, "reload");
  assert.equal(reload.reload, true);
  assert.equal(reload.fire, false);
  assert.deepEqual(reload.goal, cover[0]);
  self.ammo = 30;
  self.hp = 20;
  assert.equal(
    b.decide(self, [enemy], 1, () => true, cover, {}).state,
    "retreat",
  );
  self.hp = 100;
  assert.equal(
    b.decide(self, [enemy], 2, () => true, cover, {}).state,
    "flank",
  );
  assert.ok(difficulties.recruit.reaction > difficulties.veteran.reaction);
  assert.ok(difficulties.recruit.spread > difficulties.veteran.spread);
});

test("low barriers block movement between cells and closed sectors have a reachable fallback", () => {
  const barrier = { x: 1, z: 0, w: 0.1, d: 5, height: 0.8 };
  const nav = new Navigator([-4, 4, -4, 4], [barrier]);
  const start = { x: -4, z: 0 }, goal = { x: 4, z: 0 };
  assert.equal(segmentBlocked(start, goal, [barrier]), false);
  assert.equal(nav.clear(start, goal), false);
  const route = nav.path(start, goal);
  assert.deepEqual(route.at(-1), { x: 0, z: 0 });
  nav.obstacles = [];
  assert.deepEqual(nav.path(start, goal).at(-1), goal);
});

test("all six arenas provide connected routes around their actual structures", () => {
  for (const name of Object.keys(arenaMaps)) {
    const nav = new Navigator([176, 224, -24, 24], obstaclesFor(name));
    const from = { x: 200, z: 23 };
    for (const goal of [{ x: 200, z: -24 }, { x: 178, z: -20 }, { x: 222, z: 20 }]) {
      const route = nav.path(from, goal);
      assert.deepEqual(route.at(-1), goal, name);
      for (let i = 1; i < route.length; i++)
        assert.ok(nav.clear(route[i - 1], route[i]), name);
    }
  }
});

test("a damaged bot resumes the objective and respects rally orders while engaged", () => {
  const brain = new BotBrain("flanker");
  const self = {
    id: 1, team: 0, hp: 22, ammo: 5, magazine: 5,
    position: { x: 15, z: 15 },
  };
  const enemy = { id: 4, active: true, position: { x: 20, z: 10 } };
  const order = { point: { x: 0, z: 0 }, goal: { x: 2, z: 0 } };
  const act = (now) => brain.decide(self, [enemy], now, () => true, [], {}, order);
  assert.equal(act(0).state, "retreat");
  assert.equal(act(3).state, "capture");
  assert.equal(act(3).fire, true);
  order.rally = true;
  assert.equal(act(4).state, "rally");
  assert.deepEqual(act(4).goal, order.goal);
  self.position = order.goal;
  assert.equal(act(5).state, "guard");
  order.rally = false;
  assert.equal(act(6).state, "hold");
});
