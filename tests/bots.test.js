import test from "node:test";
import assert from "node:assert/strict";
import {
  Navigator,
  BotBrain,
  segmentBlocked,
  difficulties,
} from "../js/botAI.js";
import { arenaLayout, arenaMaps, houseFloorHeight, houseRamp, obstaclesFor } from "../js/arenaMaps.js";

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

test("all arenas provide connected routes around their actual structures", () => {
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

test("every team size has exactly 24 times the playable area, with reachable outer districts and supplies", () => {
  for (const map of Object.keys(arenaMaps)) {
    for (const teamSize of [1,2,3,4,5]) {
      const original = 52 * (map === "ruins" ? 1.9 : 1.3) * (teamSize < 3 ? .8 : teamSize > 3 ? 1.22 : 1);
      const {bounds:[left,right,top,bottom],half,centers,obstacles,pickups} = arenaLayout(map,teamSize);
      const label = map + " " + teamSize;
      assert.ok(Math.abs((right-left)*(bottom-top) / original**2 - 24) < 1e-10, label);
      assert.ok(centers.length >= 24 && pickups.length > 4, label);
      for (const o of obstacles)
        assert.ok(o.x-o.w>left && o.x+o.w<right && o.z-o.d>top && o.z+o.d<bottom,label);
      const extent = Math.floor(half/2)*2;
      const nav = new Navigator([200-extent,200+extent,-extent,extent],obstacles);
      const center = {x:200,z:0};
      for (const p of [center,...pickups,...centers]) {
        assert.equal(segmentBlocked(p,p,obstacles,0,.1),false,label + JSON.stringify(p));
        assert.ok(nav.clear(p),label);
      }
      for (const goal of [centers[0],centers.at(-1),pickups.at(-1)]) {
        const path = nav.path(center,goal);
        assert.equal(nav.index(path.at(-1)),nav.nearest(nav.index(goal)),label);
        for (let i=1;i<path.length;i++)
          assert.equal(segmentBlocked(path[i-1],path[i],obstacles,0,.1),false,label);
      }
    }
  }
});

test("ruined house doors clear the player, ramps meet their landing and 3D shots respect low cover", () => {
  const {obstacles,ledges} = arenaLayout("ruins");
  const nav = new Navigator([170,230,-30,30],obstacles,2,ledges);
  for (const house of arenaMaps.ruins.houses) {
    const ramp = houseRamp(house);
    const door = {x:200+house.x,z:house.z-ramp.dir*house.d/2};
    assert.equal(segmentBlocked(door,door,obstacles,0,.4),false);
    assert.equal(houseFloorHeight("ruins",ramp.x,ramp.start),0);
    assert.ok(Math.abs(houseFloorHeight("ruins",ramp.x,(ramp.start+ramp.end)/2)-1.6) < 1e-9);
    assert.equal(houseFloorHeight("ruins",ramp.x,ramp.end),3.2);
    const upper = {x:door.x, z:house.z+ramp.dir*4};
    assert.equal(nav.clear(door,upper),false);
    const path = nav.path(door,upper);
    assert.equal(nav.index(path.at(-1)),nav.index(upper));
    assert.ok(path.some(({x,z}) => {
      const elevation = houseFloorHeight("ruins",x,z);
      return elevation>0 && elevation<ramp.height;
    }));
  }
  const block = [{x:4,z:0,w:1.4,d:1.4,height:2,padding:.4}];
  const origin = {x:0,y:4,z:0};
  assert.equal(segmentBlocked(origin,{x:10,y:1,z:0},block,null),false);
  assert.equal(segmentBlocked(origin,{x:6,y:1,z:0},block,null),true);
  assert.equal(segmentBlocked({x:0,y:1,z:1.2},{x:7,y:1,z:1.2},block,null),false);
});
