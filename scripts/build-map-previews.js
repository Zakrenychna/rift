// With the development server running, render clean menu shots from the game.
import { chromium } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import config from "../playwright.config.js";
import { arenaMaps } from "../js/arenaMaps.js";

// Eye, target (both relative to the arena center), vertical field of view.
const views = {
  nexus: [[-5, 6, 30], [1, 7, 0], 52],
  crossfire: [[-7, 5, 28], [4, 5, -6], 46],
  pillars: [[-13, 5.5, 12], [0, 6.6, -6], 49],
  arena: [[19, 6, 23], [2, 4, -3], 49],
  foundry: [[-10, 6, 24], [0, 7, -6], 46],
  dunes: [[-9, 6, 28], [0, 5.5, 0], 45],
  ruins: [[-16, 4.5, 4], [2, 4, -9], 49],
  relay: [[11, 6, 28], [1, 7, 0], 45],
  frontline: [[2, 5, 36], [0, 6, 7], 52],
  canopy: [[-19, 4, 27], [-6, 4, -4], 50],
};
const browser = await chromium.launch(config.use.launchOptions);
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 480 } });
  await page.goto(config.use.baseURL);
  const selected = process.argv.slice(2);
  for (const name of selected.length ? selected : Object.keys(arenaMaps)) {
    if (!Object.hasOwn(views, name)) throw new Error("Unknown map " + name);
    const data = await page.evaluate(
      async ({ name, view }) => {
        const { game } = await import("/js/main.js");
        const { CENTER_X } = await import("/js/arenaMaps.js");
        const { renderer, camera, arena } = game;
        const [[x, y, z], [tx, ty, tz], fov] = view;
        game.startArena({ map: name, teamSize: 3 });
        game.rooms.hub.visible = false;
        game.gun.visible = false;
        for (const bot of arena.bots) bot.model.visible = false;
        for (const pickup of arena.pickups) pickup.mesh.visible = false;
        game.position.set(CENTER_X + x, y, z);
        arena.stage.tick(0.06);
        camera.position.copy(game.position);
        camera.lookAt(CENTER_X + tx, ty, tz);
        camera.fov = fov;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(1);
        renderer.shadowMap.enabled = true;
        renderer.render(game.scene, camera);
        return renderer.domElement.toDataURL("image/webp", 0.91);
      },
      { name, view: views[name] },
    );
    await writeFile("assets/maps/" + name + ".webp", Buffer.from(data.split(",")[1], "base64"));
    console.log(name);
  }
} finally {
  await browser.close();
}
