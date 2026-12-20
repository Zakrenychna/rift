import { test, expect } from "@playwright/test";

test("local squad orders, objective scoring, round resets and individual Arsenal progress", async ({ page }) => {
  await page.goto("/");
  await page.locator("#play-bots").click();
  await page.locator("#start-bot-match").click();
  await expect(page.locator("body")).toHaveClass(/pointer-locked/);
  const result = await page.evaluate(async () => {
    const { game } = await import("/js/main.js");
    const a = game.arena;
    const results = {};

    a.start({ mode: "hardpoint" });
    const issued = a.rally();
    const order = a.snapshot().rally;
    const goals = a.bots.map((bot) => a.directive(bot));
    const repeated = a.rally();
    a.time = a.warmup + 8;
    results.rally = {
      issued, repeated, duration: order.remaining, cooldown: order.cooldown,
      allies: goals.filter((goal) => goal.rally).length,
      distinct: goals[0].goal.x !== goals[1].goal.x || goals[0].goal.z !== goals[1].goal.z,
      expired: !a.directive(a.bots[0]).rally && !a.rally(),
    };
    a.time = a.warmup + 12;
    results.rally.ready = a.rally();

    a.hurt(a.bots[2], 100, a.player);
    a.player.position.set(200, 1.7, 4);
    a.updateControlPoint(1.6);
    const cyan = [...a.score];
    a.bots[3].position.set(200, 0, -4);
    a.updateControlPoint(1);
    const contested = a.snapshot().objective.contested;
    a.player.position.set(200, 1.7, 20);
    a.updateControlPoint(0.6);
    const switched = [...a.score];
    a.updateControlPoint(0.5);
    a.time = a.warmup + 20;
    a.updateControlPoint(0);
    results.control = { cyan, contested, switched, score: [...a.score], index: a.snapshot().objectiveIndex };

    a.start({ mode: "elimination" });
    a.time = 6;
    a.deploy("decoy", a.player.position, { visible: true }, 10);
    a.decoys[0].team = 1;
    for (const enemy of a.opponents(0).filter((actor) => !actor.decoy))
      a.hurt(enemy, 100, a.player);
    const pending = a.snapshot();
    a.hurt(a.player, 200, a.bots[2]);
    const protectedPlayer = a.player.active;
    a.time = 9;
    a.update(0.01);
    const reset = a.decoys.length === 0 && a.actors().every((actor) => actor.active && actor.hp === 100);
    a.player.hp = 90;
    a.time = a.roundEndsAt;
    a.update(0.01);
    results.round = {
      first: pending.score, pending: pending.roundReset, protectedPlayer, reset,
      timeout: [...a.score], nextRound: a.roundNumber === 3 && a.roundResetAt === 0 &&
        a.roundEndsAt > a.time && a.player.active && a.bots.every((bot) => bot.active),
    };

    a.start({ mode: "arsenal" });
    a.time = 6;
    a.hurt(a.bots[2], 100, a.bots[0]);
    const allyScore = [...a.score];
    a.hurt(a.bots[3], 100, a.player);
    a.hurt(a.bots[0], 100, a.bots[4]);
    a.hurt(a.bots[1], 100, a.bots[2]);
    results.arsenal = {
      allyScore, score: [...a.score],
      upgraded: game.weapon === a.arsenalWeapons[1] && a.bots[4].cfg.name === a.arsenalWeapons[1],
      leader: a.snapshot().arsenalLeader === a.bots[4].name,
    };
    return results;
  });
  expect(result.rally).toEqual({
    issued: true, repeated: false, duration: 8, cooldown: 12,
    allies: 2, distinct: true, expired: true, ready: true,
  });
  expect(result.control).toEqual({
    cyan: [1, 0], contested: true, switched: [1, 0], score: [1, 1], index: 1,
  });
  expect(result.round).toEqual({
    first: [1, 0], pending: 3, protectedPlayer: true, reset: true, timeout: [1, 1], nextRound: true,
  });
  expect(result.arsenal).toEqual({ allyScore: [0, 0], score: [1, 1], upgraded: true, leader: true });
});
