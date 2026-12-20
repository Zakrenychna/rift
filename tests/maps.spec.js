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
      for (const mode of ["tdm", "elimination", "control", "hardpoint", "arsenal"]) {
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
        for (let tick = 0; tick < 10 * arena.limit + 5 && !arena.finished; tick++) {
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
  expect(results).toHaveLength(50);
  await test.info().attach("arena simulation", {body: JSON.stringify(results, null, 2), contentType:"application/json"});
});
