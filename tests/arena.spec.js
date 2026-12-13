import { releaseControls } from "./session.js";
import { test, expect } from "@playwright/test";

test("local 3v3 bots navigate, fight, pause, respawn and save one match reward", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.locator("#play-bots")).toBeVisible();
  await page.locator("#play-bots").click();
  await expect(page.locator("#start-bot-match")).toBeVisible();
  await page.locator("#bot-difficulty").selectOption("veteran");
  await page.locator("#arena-primary").selectOption("Photon Rifle");
  await page.locator("#start-bot-match").click();
  await expect(page.locator("body")).toHaveClass(/in-arena/);
  await expect(page.locator("body")).toHaveClass(/pointer-locked/);
  await expect(page.locator("#weapon-name-hud")).toHaveText("PHOTON RIFLE");
  const initial = await page.evaluate(async () => {
    const { game } = await import("/js/main.js");
    return {
      bots: game.arena.bots.length,
      allies: game.arena.bots.filter((b) => b.team === 0).length,
      positions: game.arena.bots.map((b) => b.position.toArray()),
      practice: game.targets.map((t) => t.position.toArray()),
    };
  });
  expect(initial.bots).toBe(5);
  expect(initial.allies).toBe(2);
  await page.keyboard.press("2");
  await expect(page.locator("#weapon-name-hud")).toHaveText("MAGNUM");
  await page.keyboard.press("1");
  const action = await page.evaluate(async () => {
    const { game } = await import("/js/main.js");
    game.arena.targetScore = 999;
    game.arena.limit = 10000;
    for (let i = 0; i < 300; i++) {
      game.elapsed += 0.1;
      game.arena.update(0.1);
    }
    return {
      positions: game.arena.bots.map((b) => b.position.toArray()),
      ammo: game.arena.bots.map((b) => b.ammo),
      feed: game.arena.killFeed.length,
      score: game.arena.score,
      practice: game.targets.map((t) => t.position.toArray()),
      time: game.arena.time,
    };
  });
  expect(action.positions).not.toEqual(initial.positions);
  expect(action.practice).toEqual(initial.practice);
  expect(action.ammo.some((n) => n < 30) || action.feed > 0).toBe(true);
  expect(action.score[0] + action.score[1]).toBeGreaterThan(0);
  await releaseControls(page);
  await expect(page.locator("#session-pause")).toBeVisible();
  const paused = await page.evaluate(async () => {
    const { game } = await import("/js/main.js");
    const before = game.arena.snapshot();
    for (let i = 0; i < 100; i++) game.arena.update(0.1);
    return { before, after: game.arena.snapshot() };
  });
  expect(paused.after).toEqual(paused.before);
  await page.locator("#resume-session").click();
  await expect(page.locator("body")).toHaveClass(/pointer-locked/);
  await page.keyboard.down("Tab");
  await expect(page.locator("#arena-board")).toBeVisible();
  await page.keyboard.up("Tab");
  await expect(page.locator("#arena-board")).toBeHidden();
  await page.evaluate(async () => {
    const { game } = await import("/js/main.js");
    game.arena.limit = 180;
    game.arena.targetScore = 15;
  });
  await page.screenshot({ path: "artifacts/bot-arena.png" });
  const combat = await page.evaluate(async () => {
    const { game } = await import("/js/main.js");
    const a = game.arena,
      b = a.bots.find((x) => x.team === 1);
    b.protectedUntil = 0;
    b.hp = 100;
    b.active = true;
    b.model.visible = true;
    b.model.userData.active = true;
    b.model.userData.hp = 100;
    const before = a.score[0];
    game.damageTarget(b.model, 110, b.position.clone().setY(1.3));
    const killed = !b.active && a.score[0] === before + 1;
    a.time = b.respawnAt + 0.01;
    a.respawnBot(b);
    const respawned = b.active && b.hp === 100 && b.model.visible;
    a.playerInvulnerable = 0;
    a.player.hp = 100;
    a.player.active = true;
    a.hurt(a.player, 150, b);
    const died = !a.player.active;
    a.time = a.playerDeadUntil + 0.01;
    a.update(0.01);
    const playerRespawn = a.player.active && game.health === 100;
    a.score = [14, 0];
    a.targetScore = 15;
    b.protectedUntil = 0;
    b.hp = 100;
    b.active = true;
    b.model.userData.active = true;
    b.model.userData.hp = 100;
    game.damageTarget(b.model, 110, b.position.clone().setY(1.3));
    return { killed, respawned, died, playerRespawn };
  });
  expect(combat).toEqual({
    killed: true,
    respawned: true,
    died: true,
    playerRespawn: true,
  });
  await expect(page.locator("#results-hub")).toBeVisible();
  await expect(page.locator("#modal-content h3")).toHaveText(
    "VICTORY. SIGNAL SECURED.",
  );
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("rift.save.v2")),
  );
  expect(saved.arenaStats.matches).toBe(1);
  expect(saved.arenaStats.wins).toBe(1);
  expect(saved.loadout.primary).toBe("Photon Rifle");
  expect(saved.botDifficulty).toBe("veteran");
  await page.locator("#results-hub").click();
  await expect(page.locator("body")).not.toHaveClass(/in-arena/);
  await page.reload();
  await expect(page.locator("#play-bots")).toBeVisible();
  const after = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("rift.save.v2")),
  );
  expect(after.arenaStats).toEqual(saved.arenaStats);
  expect(errors).toEqual([]);
});

test("arena player ray damage, cover, ammo persistence and bot utility interactions", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("#play-bots")).toBeVisible();
  await page.locator("#play-bots").click();
  await page.locator("#start-bot-match").click();
  await expect(page.locator("body")).toHaveClass(/pointer-locked/);
  const result = await page.evaluate(async () => {
    const { game } = await import("/js/main.js"),
      a = game.arena,
      b = a.bots.find((x) => x.team === 1);
    a.time = 6;
    a.playerInvulnerable = 100;
    for (const other of a.bots) {
      other.active = false;
      other.model.visible = false;
      other.model.userData.active = false;
      other.respawnAt = 999;
    }
    b.active = true;
    b.model.visible = true;
    b.hp = 100;
    b.model.userData.active = true;
    b.model.userData.hp = 100;
    b.protectedUntil = 0;
    b.position.set(200, 0, 18);
    game.position.set(200, 1.7, 23);
    game.camera.position.copy(game.position);
    game.camera.rotation.set(-0.07, 0, 0);
    game.scene.updateMatrixWorld(true);
    game.setWeapon("Railgun");
    game.lastShot = game.elapsed - 10;
    game.shoot();
    const rayKill = !b.active;
    const allyYield = a.bots.find((x) => x.team === 0);
    allyYield.active = true;
    allyYield.position.set(200, 0, 22);
    allyYield.path = [];
    allyYield.nextPath = 0;
    b.active = true;
    b.position.set(200, 0, 21.3);
    a.move(allyYield, { x: 200, z: 12 }, 0.1);
    const yielded = allyYield.position.x !== 200;
    allyYield.active = false;
    b.active = false;

    const ammo = game.ammo;
    game.setWeapon("Magnum");
    game.setWeapon("Railgun");
    const ammoPreserved = game.ammo === ammo;
    a.respawnBot(b);
    b.position.set(200, 0, -10);
    b.protectedUntil = 0;
    game.camera.rotation.set(-0.012, 0, 0);
    game.scene.updateMatrixWorld(true);
    game.lastShot = game.elapsed - 10;
    game.shoot();
    const coverProtected = b.hp === 100;
    game.setWeapon("Healing Drone");
    a.player.hp = 40;
    game.health = 40;
    game.useUtility();
    const healed = game.health > 40;
    game.setWeapon("Decoy");
    game.useUtility();
    const decoy = a.decoys.at(-1);
    b.position.set(200, 0, 17);
    b.brain.targetId = null;
    const action = b.brain.decide(
      b,
      a.opponents(1),
      a.time,
      (p, q) => a.visible(p, q),
      a.covers,
      { x: 180, z: 0 },
    );
    const distracted = action.target?.id === decoy.id;
    game.setWeapon("Shock Mine");
    game.useUtility();
    b.protectedUntil = 0;
    a.update(0.01);
    const mined = b.hp < 100;
    game.setWeapon("Time Bubble");
    game.useUtility();
    const timeField = a.fields.some((f) => f.type === "time");
    const ally = a.bots.find((x) => x.team === 0);
    ally.active = true;
    ally.hp = 100;
    a.hurt(ally, 500, a.player);
    const friendlyProtected = ally.hp === 100;
    return {
      rayKill,
      yielded,
      ammoPreserved,
      coverProtected,
      healed,
      distracted,
      mined,
      timeField,
      friendlyProtected,
    };
  });
  expect(result).toEqual({
    rayKill: true,
    yielded: true,
    ammoPreserved: true,
    coverProtected: true,
    healed: true,
    distracted: true,
    mined: true,
    timeField: true,
    friendlyProtected: true,
  });
});
