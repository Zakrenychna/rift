import { test, expect } from "@playwright/test";

test("all map and rule combinations finish once with a single local player", async ({ page }) => {
  test.setTimeout(120000);
  await page.goto("/");
  await page.locator("#play-bots").click();
  await page.locator("#start-bot-match").click();
  await expect(page.locator("body")).toHaveClass(/pointer-locked/);
  const results = await page.evaluate(async () => {
    const {game} = await import("/js/main.js");
    const {arenaMaps} = await import("/js/arenaMaps.js");
    const {segmentBlocked} = await import("/js/botAI.js");
    const arena = game.arena;
    const results = [];
    game.sound.volume = 0;
    let seed = 125;
    Math.random = () => {
      seed = Math.imul(1664525, seed) + 1013904223 >>> 0;
      return seed / 4294967296;
    };
    for (const map of Object.keys(arenaMaps)) {
      for (const mode of ["tdm", "elimination", "elimination7", "control", "hardpoint", "arsenal"]) {
        const finished = [];
        game.events.matchEnd = (result) => finished.push(result);
        game.startArena({mode, map, difficulty: "operative"});
        if (arena.player.position !== game.position || arena.bots.length !== 5 ||
            arena.bots.filter((b) => !b.team).length !== 2) throw Error("Wrong team composition");
        const spawns = [arena.player, ...arena.bots].map((a) => a.position);
        for (const p of spawns) {
          if (segmentBlocked(p, p, arena.mapObstacles, 0)) throw Error("Invalid spawn on " + map);
        }
        // Step the real simulation without waiting for wall-clock time or rendering.
        for (let tick = 0; tick < 10 * Math.min(arena.limit, 900) + 5 && !arena.finished; tick++) {
          game.elapsed += .1;
          game.update(.1);
          const bounds=arena.bounds;
          if (arena.bots.some(({position:p}) => !Number.isFinite(p.x + p.z) ||
              p.x < bounds[0] || p.x > bounds[1] || p.z < bounds[2] || p.z > bounds[3]))
            throw Error("Bot out of bounds on " + map);
        }
        if (!arena.finished || finished.length !== 1)
          throw Error("Match did not finish naturally " + mode + " " + map);
        // Late frames or another call must never award a second result.
        arena.update(.1);
        arena.finish();
        if (finished.length !== 1) throw Error("Missing or repeated finish " + mode + " " + map);
        const [result] = finished;
        if (!result.score.every(Number.isFinite) || result.time <= arena.warmup ||
            (result.time < arena.limit && Math.max(...result.score) < arena.targetScore))
          throw Error("Invalid ending " + mode + " " + map);
        results.push({map, mode, score: result.score, seconds: Math.round(result.time)});
      }
    }
    return results;
  });
  expect(results).toHaveLength(60);
  await test.info().attach("arena simulation", {body: JSON.stringify(results, null, 2), contentType:"application/json"});
});

test("5v5 supports outer supplies, distinct hardpoint assignments and arena changes", async ({page}) => {
  await page.goto("/");
  await page.click("#play-bots");
  await page.selectOption("#arena-map","ruins");
  await page.selectOption("#arena-team-size","5");
  await page.selectOption("#arena-mode","hardpoint");
  await expect(page.locator("#map-size")).toHaveText("591 × 591 m");
  await page.click("#start-bot-match");
  await expect(page.locator("body")).toHaveClass(/pointer-locked/);
  const checks = await page.evaluate(async () => {
    const {game} = await import("/js/main.js");
    const a = game.arena;
    const zones = a.zoneSlots.every((phases,index) => phases.every((slots) => {
      const goals = a.bots.map(b=>slots[b.id]);
      const point = a.hardpoints[index];
      return new Set(goals).size === 9 && goals.every(p=>p && a.navigator.clear(p)
        && Math.hypot(p.x-point.x,p.z-point.z)<=5);
    }));
    const spawns = new Set(a.actors().map(b=>b.position.x+","+b.position.z)).size;
    const supplies = a.pickups.filter(p=>Math.abs(p.x-200)>90);
    const aligned = supplies.every(p=>p.x===p.mesh.position.x && p.z===p.mesh.position.z);
    const health = supplies.find(p=>p.type==="health");
    a.player.hp = game.health = 42;
    game.position.copy(health.mesh.position).setY(1.7);
    a.updatePickups();
    const healed = game.health===77 && !health.mesh.visible;
    const ammo = supplies.find(p=>p.type==="ammo");
    game.ammo = 0;
    game.position.copy(ammo.mesh.position).setY(1.7);
    a.updatePickups();
    const filled = game.ammo===game.cfg.magazine && !ammo.mesh.visible;
    a.time+=13;
    a.updatePickups();
    const returned = health.mesh.visible && ammo.mesh.visible;
    const oldHalf = a.layout.half;
    game.startArena({map:"ruins",teamSize:1});
    const rebuilt = a.stage.half<oldHalf && a.stage.half===a.layout.half && a.bots.length===1;
    const suppliesHidden = Object.values(a.pickupPool).filter(m=>m.visible).length===a.pickups.length;
    game.setRange(false);
    const cleanup = !a.stage.root.visible && !game.canMove(4,-8) && !Object.values(a.pickupPool).some(m=>m.visible);
    return {zones,spawns,aligned,healed,filled,returned,rebuilt,suppliesHidden,cleanup};
  });
  expect(checks).toEqual({zones:true,spawns:10,aligned:true,healed:true,filled:true,returned:true,rebuilt:true,suppliesHidden:true,cleanup:true});
});
