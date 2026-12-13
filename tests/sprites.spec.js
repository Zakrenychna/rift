import { releaseControls } from "./session.js";
import { test, expect } from "@playwright/test";

test("generated atlas loads, all effects are batched into one draw call, pool is bounded and recycled", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto("/");
  await expect(page.locator("#play-bots")).toBeVisible();
  await page.waitForFunction(async () => {
    const { game } = await import("/js/main.js");
    return game?.spriteFX.ready;
  });
  const result = await page.evaluate(async () => {
    const { game } = await import("/js/main.js"),
      { SpriteFX } = await import("/js/spriteFX.js"),
      { THREE } = await import("/js/models.js");
    const scene = new THREE.Scene(),
      camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    camera.position.set(0, 0, 5);
    camera.lookAt(0, 0, 0);
    const fx = new SpriteFX(scene, camera);
    fx.setQuality("low");
    window.testFX = fx;
    window.testFXScene = scene;
    window.testFXCamera = camera;
    return {
      ready: game.spriteFX.ready,
      source: game.spriteFX.material.uniforms.atlas.value.image.src,
    };
  });
  expect(result.ready).toBe(true);
  expect(result.source).toContain("rift-fx-1024-v1.webp");
  await page.waitForFunction(() => window.testFX.ready);
  const metrics = await page.evaluate(async () => {
    const { game } = await import("/js/main.js");
    const fx = window.testFX,
      renderer = game.renderer,
      scene = window.testFXScene,
      camera = window.testFXCamera;
    const objectCount = scene.children.length,
      geometry = fx.geometry,
      material = fx.material;
    for (let i = 0; i < 1000; i++)
      fx.emit("spark", { x: 0, y: 0, z: 0 }, "#88ddff", 0.4, 1);
    fx.update(0.01);
    renderer.info.reset();
    renderer.render(scene, camera);
    const active = fx.count,
      calls = renderer.info.render.calls,
      triangles = renderer.info.render.triangles,
      dropped = fx.dropped;
    const noGeometryGrowth =
      geometry === fx.geometry &&
      material === fx.material &&
      scene.children.length === objectCount;
    fx.update(2);
    const recycled = fx.count === 0 && fx.geometry.instanceCount === 0;
    fx.emit("impact", { x: 0, y: 0, z: 0 }, "#ffc28a", 1, 0.3);
    fx.update(0.01);
    const tileStart = fx.tiles[0];
    fx.update(0.1);
    const tileNext = fx.tiles[0];
    fx.clear();
    fx.muzzle({ x: 0, y: 0, z: 0 }, "#aabbff");
    fx.impact({ x: 0, y: 0, z: 0 }, "#aabbff");
    fx.burst({ x: 0, y: 0, z: 0 }, "#aabbff");
    fx.elimination({ x: 0, y: 0, z: 0 }, "Divine");
    fx.beam({ x: -1, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, "#88ddff");
    fx.update(0.01);
    renderer.render(scene, camera);
    const shaderRunnable = renderer.info.programs.every(
      (p) => p.diagnostics?.runnable !== false,
    );
    fx.dispose();
    return {
      active,
      calls,
      triangles,
      dropped,
      noGeometryGrowth,
      recycled,
      tileStart,
      tileNext,
      shaderRunnable,
    };
  });
  expect(metrics.active).toBe(80);
  expect(metrics.calls).toBe(1);
  expect(metrics.triangles).toBe(160);
  expect(metrics.dropped).toBe(920);
  expect(metrics.noGeometryGrowth).toBe(true);
  expect(metrics.recycled).toBe(true);
  expect(metrics.tileStart).toBe(4);
  expect(metrics.tileNext).toBeGreaterThan(metrics.tileStart);
  expect(metrics.shaderRunnable).toBe(true);
  expect(errors).toEqual([]);
});

test("game shooting uses atlas sprites, settings change budgets and textures and gameplay stays correct", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto("/");
  await expect(page.locator("#enter-range")).toBeVisible();
  await page.waitForFunction(async () => {
    const { game } = await import("/js/main.js");
    return game.spriteFX.ready;
  });
  await page.locator("#enter-range").click();
  await expect(page.locator("body")).toHaveClass(/pointer-locked/);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.locator("#ammo-count")).toHaveText("29");
  const shot = await page.evaluate(async () => {
    const { game } = await import("/js/main.js");
    return {
      shots: game.session.shots,
      hits: game.session.hits,
      geometricParticles: game.effects.some(
        (e) => e.mesh.geometry?.type === "OctahedronGeometry",
      ),
      atlas: game.spriteFX.material.uniforms.atlas.value.image.src,
    };
  });
  expect(shot.shots).toBe(1);
  expect(shot.hits).toBe(1);
  expect(shot.geometricParticles).toBe(false);
  await releaseControls(page);
  await page.locator("#pause-hub").click();
  await page.locator("#settings-button").click();
  await page.locator("#quality").selectOption("low");
  await page.locator("#save-settings").click();
  await page.waitForFunction(async () => {
    const { game } = await import("/js/main.js");
    return game.spriteFX.ready && game.spriteFX.resolution === 512;
  });
  const quality = await page.evaluate(async () => {
    const { game } = await import("/js/main.js");
    return {
      budget: game.spriteFX.budget,
      source: game.spriteFX.material.uniforms.atlas.value.image.src,
    };
  });
  expect(quality.budget).toBe(80);
  expect(quality.source).toContain("rift-fx-512-v1.webp");
  expect(errors).toEqual([]);
});
