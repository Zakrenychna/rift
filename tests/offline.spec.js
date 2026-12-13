import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { releaseControls } from "./session.js";

test("standalone HTML opens without network or adjacent game files", async ({ page, context }) => {
  execFileSync(process.execPath, ["scripts/build-offline.js"]);
  await context.setOffline(true);
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text().slice(0, 180));
  });
  const file = pathToFileURL(resolve("dist/RIFT.html")).href;
  page.on("request", (request) => {
    if (!request.url().startsWith("data:") && request.url() !== file)
      errors.push(request.url().slice(0, 130));
  });
  await page.goto(file);
  await page.evaluate(async () => {
    await document.fonts.ready;
    const url = getComputedStyle(document.documentElement).getPropertyValue("--key-art").trim();
    const image = new Image();
    image.src = url.slice(4, -1).replace(/^["']|["']$/g, "");
    if (!image.src.startsWith("data:image/webp")) throw Error("Missing offline menu artwork");
    await image.decode();
  });
  await page.screenshot({ path: "artifacts/standalone.jpg", quality: 88 });
  await page.locator("#play-bots").click();
  await page.locator("#arena-map").selectOption("dunes");
  await page.locator("#map-thumb").evaluate((img) => img.decode());
  await expect(page.locator("#map-thumb")).toHaveAttribute("src", /^data:image\/webp/);
  await page.locator("#start-bot-match").click();
  await expect(page.locator("body")).toHaveClass(/pointer-locked/);
  await expect(page.locator("#arena-death")).toBeHidden({timeout: 25000});
  await page.keyboard.down("Tab");
  await expect(page.locator(".scoreboard-row")).toHaveCount(6);
  await page.keyboard.up("Tab");
  await releaseControls(page);
  await page.locator("#pause-hub").click();
  await expect(page.locator("#missions")).toBeVisible();
  expect(errors).toEqual([]);
});
