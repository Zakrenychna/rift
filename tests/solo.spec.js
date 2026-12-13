import { test, expect } from "@playwright/test";

test("touch controls play a local match, pause, finish, change setup and replay", async ({ browser }) => {
  const page = await browser.newPage({ hasTouch: true, isMobile: true, viewport: {width:844, height:390} });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.goto("/");
    await page.locator("#missions").tap();
    await expect(page.locator(".mission-row")).toHaveCount(3);
    await page.locator("#mission-play").tap();
    await page.locator("#arena-mode").selectOption("hardpoint");
    await page.locator(".next-map").tap();
    await expect(page.locator("#map-thumb")).toHaveAttribute("src", /crossfire.webp$/);
    await page.locator("#start-bot-match").tap();
    const touch = (name) => page.locator('[data-touch="' + name + '"]');
    await expect(touch("rally")).toBeVisible();
    await touch("rally").tap();
    await expect(page.locator(".squad-actions")).toContainText("Regroup");
    await touch("cycle").tap();
    await expect(page.locator("#weapon-name-hud")).toHaveText("MAGNUM");
    await page.screenshot({path:"artifacts/touch-match.png"});
    await touch("pause").tap();
    await expect(page.locator("#session-pause")).toBeVisible();
    await page.locator("#resume-session").tap();
    await page.evaluate(async () => {
      const {game} = await import("/js/main.js");
      game.arena.time = 7;
      game.arena.playerInvulnerable = 100;
      game.arena.player.hp = game.health = 42;
    });
    await touch("heal").tap();
    await touch("fire").tap();
    await expect(page.locator("#arena-health")).toContainText("77 HP");
    await page.evaluate(async () => {
      const {game} = await import("/js/main.js");
      if (game.session.shots !== 1) throw Error("Expected one touch shot");
      game.arena.score = [6, 4];
      game.arena.limit = game.arena.time;
    });
    await expect(page.locator("#change-match")).toBeVisible();
    await page.locator("#change-match").tap();
    await page.locator("#arena-mode").selectOption("arsenal");
    await expect(page.locator(".arena-loadout")).toBeHidden();
    await page.locator("#start-bot-match").tap();
    await expect(touch("fire")).toBeVisible();
    await expect(touch("cycle")).toBeHidden();
    expect(await page.evaluate(() => {
      const save = JSON.parse(localStorage.getItem("rift.save.v2"));
      return [save.daily.matches, save.daily.wins, save.arenaMode, save.arenaMap];
    })).toEqual([1, 1, "arsenal", "crossfire"]);
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
});

test("mouse capture fallback supports turning, healing cooldowns and pausing", async ({page}) => {
  await page.addInitScript(() => {
    Element.prototype.requestPointerLock = () => Promise.reject(new DOMException("Unavailable"));
  });
  await page.goto("/");
  await page.click("#play-bots");
  await page.click("#start-bot-match");
  await expect(page.locator("body")).toHaveClass(/drag-look/);
  const result = await page.evaluate(async () => {
    const {game} = await import("/js/main.js");
    const a = game.arena;
    a.time = 6;
    a.playerInvulnerable = 100;
    const key = (name, down) => document.dispatchEvent(new KeyboardEvent(
      down ? "keydown" : "keyup", { code:name, bubbles:true }));
    key("ArrowLeft", true);
    game.update(.025);
    key("ArrowLeft", false);
    game.health = a.player.hp = 25;
    key("KeyF", true); key("KeyF", false);
    const quick = game.health;
    key("KeyF", true); key("KeyF", false);
    const repeated = game.health;
    game.elapsed = game.medkitReadyAt + 0.1;
    key("KeyF", true);
    game.elapsed += 3.1;
    game.update(.01);
    key("KeyF", false);
    return [game.yaw > 0, quick, repeated, game.health];
  });
  expect(result).toEqual([true, 60, 60, 100]);
  await page.keyboard.press("Escape");
  await page.click("#pause-controls");
  await expect(page.locator(".keys-list")).toContainText("Rally");
  await page.click(".modal-close");
  await page.click("#resume-session");
  await expect(page.locator("body")).toHaveClass(/drag-look/);
});
