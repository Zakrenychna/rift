import { weapons } from "../js/data.js";
import { releaseControls } from "./session.js";
import { test, expect } from "@playwright/test";

test("weapon firing roster, collision, sliding, cosmetics and pause invariants", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.locator("#artifact-thumb")).toHaveAttribute(
    "src",
    /^data:image/,
  );
  await page.locator("#enter-range").click();
  await expect(page.locator("body")).toHaveClass(/pointer-locked/);
  const results = await page.evaluate(async () => {
    const { game } = await import("/js/main.js"),
      { weaponData } = await import("/js/weaponData.js"),
      { skins } = await import("/js/data.js");
    const results = [];
    for (const w of weaponData) {
      game.setWeapon(w.name);
      game.lastShot = game.elapsed - 10;
      const before = game.session.shots;
      game.shoot();
      results.push({
        name: w.name,
        fired: game.session.shots === before + 1,
        ammo: game.ammo,
        mag: w.magazine,
        type: w.type,
      });
    }
    game.setRange(false);
    const blocked = !game.canMove(4, -8) && !game.canMove(44, 0),
      clear = game.canMove(10, 18);
    game.setRange(true);
    game.setWeapon("Plasma AR");
    const stats = JSON.stringify(game.cfg);
    game.setSkin(skins.find((s) => s.name === "THE LAST ARTIFACT"));
    const sameStats = stats === JSON.stringify(game.cfg);
    return { results, blocked, clear, sameStats };
  });
  expect(results.results.map((w) => w.name)).toEqual(Object.values(weapons).flat());
  expect(results.results.some((weapon) => weapon.name === "Butterfly Knife")).toBe(true);
  for (const r of results.results) {
    expect(r.fired, r.name).toBe(true);
    expect(r.ammo, r.name).toBe(r.type === "melee" ? r.mag : r.mag - 1);
  }
  expect(results.blocked).toBe(true);
  expect(results.clear).toBe(true);
  expect(results.sameStats).toBe(true);
  await page.keyboard.down("Shift");
  await page.keyboard.down("w");
  await page.keyboard.press("Control");
  await page.keyboard.up("w");
  await page.keyboard.up("Shift");
  const slide = await page.evaluate(async () => {
    const { game } = await import("/js/main.js");
    return game.slideEnd > 0;
  });
  expect(slide).toBe(true);
  await releaseControls(page);
  await expect(page.locator("#session-pause")).toBeVisible();
  const before = await page.evaluate(async () => {
    const { game } = await import("/js/main.js");
    return game.position.toArray();
  });
  await page.keyboard.down("w");
  await page.waitForTimeout(200);
  await page.keyboard.up("w");
  const after = await page.evaluate(async () => {
    const { game } = await import("/js/main.js");
    return game.position.toArray();
  });
  expect(after).toEqual(before);
  expect(errors).toEqual([]);
});

test("small-screen menus stay usable and corrupt saves recover", async ({
  page,
}) => {
  await page.setViewportSize({ width: 600, height: 850 });
  await page.addInitScript(() =>
    localStorage.setItem("rift.save.v2", "{invalid json"),
  );
  await page.goto("/");
  await expect(page.locator("#artifact-thumb")).toHaveAttribute(
    "src",
    /^data:image/,
  );
  await page.locator('.nav-item[data-page="collection"]').click();
  await expect(page.locator("#skin-search")).toBeVisible();
  await page.locator("#skin-search").fill("THE LAST ARTIFACT");
  await expect(page.locator("#archive-grid .skin-row")).toHaveCount(1);
  await page.screenshot({ path: "artifacts/compact-collection.png" });
});
