import test from "node:test";
import assert from "node:assert/strict";
import {
  Navigator,
  BotBrain,
  segmentBlocked,
  difficulties,
} from "../js/botAI.js";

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
