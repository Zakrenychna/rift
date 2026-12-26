import { weapons } from "../js/data.js";
import { test, expect } from "@playwright/test";

test("lobby, purchases, 3D inspection, inventory, cases, pass, profile, trade and save round trip", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.locator("#artifact-thumb")).toHaveAttribute(
    "src",
    /^data:image/,
  );
  await expect(page.locator(".boot-error")).toHaveCount(0);
  await page.screenshot({ path: "artifacts/lobby.png" });
  await page.locator('.nav-item[data-page="shop"]').click();
  await expect(page.locator("#case-grid .product-card")).toHaveCount(10);
  const first = page.locator("#shop-grid .product-card").first();
  await first.locator('[data-action="preview"]').click();
  await expect(page.locator("#live-preview canvas")).toBeVisible();
  await page.locator(".modal-close").click();
  await first.locator('[data-action="buy"]').click();
  await page.locator("#confirm-buy").click();
  await expect(page.locator("#crystals")).toHaveText("2,600");
  await page.locator('.nav-item[data-page="inventory"]').click();
  await expect(page.locator("#inventory-grid .product-card")).toHaveCount(1);
  await page.locator('#inventory-grid [data-action="equip"]').click();
  await expect(
    page.locator('#inventory-grid [data-action="unequip"]'),
  ).toHaveCount(1);
  await page.locator('.nav-item[data-page="shop"]').click();
  await page.locator('[data-case="0"]').click();
  await expect(page.locator(".odds-total b")).toHaveText("100%");
  await page.locator("#case-confirm").click();
  await expect(page.locator("#reward-preview canvas")).toBeVisible({
    timeout: 15000,
  });
  await page.locator("#continue-drop").click();
  await page.locator('.nav-item[data-page="collection"]').click();
  await page.locator("#skin-search").fill("THE LAST ARTIFACT");
  await expect(page.locator("#archive-grid .skin-row")).toHaveCount(1);
  await page.locator("#archive-grid .skin-row").click();
  await expect(page.locator("#live-preview canvas")).toBeVisible();
  await page.locator(".modal-close").click();
  await page.locator('.nav-item[data-page="pass"]').click();
  await expect(page.locator(".tier-card")).toHaveCount(100);
  await page.locator("#premium-pass").click();
  await page.locator("#confirm-premium").click();
  await expect(page.locator("#premium-pass")).toHaveText("PREMIUM ACTIVE");
  await page.locator(".avatar").click();
  await page.locator("#edit-name").click();
  await page.locator("#name-input").fill("NEXUS TEST");
  await page.locator("#save-name").click();
  await expect(page.locator("#profile-name")).toHaveText("NEXUS TEST");
  await page.locator('.nav-item[data-page="trade"]').click();
  await page.locator("#trade-invite").click();
  await page.locator("#accept-trade").click();
  await page.locator("#trade-lock").click();
  await expect(page.locator("#trade-item")).toHaveCount(0);
  await page.locator("#trade-confirm").click();
  await expect(page.locator("#trade-content")).toContainText("SIMULATED ·");
  const before = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("rift.save.v2")),
  );
  await page.reload();
  await expect(page.locator("#artifact-thumb")).toHaveAttribute(
    "src",
    /^data:image/,
  );
  const after = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("rift.save.v2")),
  );
  expect(after).toEqual(before);
  expect(errors).toEqual([]);
});

test("practice: pointer lock, movement, damage, ammo, reload, every weapon and locked skin testing", async ({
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
  await page.waitForTimeout(900);
  await page.screenshot({ path: "artifacts/practice.png" });
  await page.mouse.click(720, 450);
  await expect(page.locator("#ammo-count")).toHaveText("29");
  const shot = await page.evaluate(async () => {
    const { game } = await import("/js/main.js");
    return { ...game.session };
  });
  expect(shot.shots).toBe(1);
  expect(shot.hits).toBe(1);
  expect(shot.damage).toBeGreaterThan(0);
  await page.keyboard.press("r");
  await expect(page.locator("#ammo-count")).toHaveText("…");
  await expect(page.locator("#ammo-count")).toHaveText("30", { timeout: 8000 });
  const before = await page.evaluate(async () => {
    const { game } = await import("/js/main.js");
    return game.position.z;
  });
  await page.keyboard.down("w");
  await page.waitForTimeout(500);
  await page.keyboard.up("w");
  const after = await page.evaluate(async () => {
    const { game } = await import("/js/main.js");
    return game.position.z;
  });
  expect(after).toBeLessThan(before);
  await page.keyboard.press("q");
  await expect(page.locator("#weapon-picker")).toBeVisible();
  let total = 0;
  for (const category of ["primary", "secondary", "melee", "utility"]) {
    await page.locator(`[data-class="${category}"]`).click();
    const buttons = page.locator("[data-weapon]");
    const count = await buttons.count();
    total += count;
    for (let i = 0; i < count; i++) {
      const name = await buttons.nth(i).getAttribute("data-weapon");
      await buttons.nth(i).click();
      await expect(page.locator("#weapon-name-hud")).toHaveText(
        name.toUpperCase(),
      );
    }
  }
  expect(total).toBe(Object.values(weapons).flat().length);
  await page.locator('[data-class="primary"]').click();
  await page.locator('[data-weapon="Plasma AR"]').click();
  await page
    .locator("#practice-skin")
    .selectOption("Plasma AR:THE LAST ARTIFACT");
  const equipped = await page.evaluate(async () => {
    const { game } = await import("/js/main.js");
    return {
      skin: game.skin.id,
      owned: JSON.parse(localStorage.getItem("rift.save.v2"))?.owned || [],
    };
  });
  expect(equipped.skin).toBe("Plasma AR:THE LAST ARTIFACT");
  expect(equipped.owned).toHaveLength(0);
  await page.locator("#close-picker").click();
  await expect(page.locator("body")).toHaveClass(/pointer-locked/);
  await page.keyboard.press("i");
  expect(errors).toEqual([]);
});
