// Some Chromium builds and embedded browsers only support drag look.
export async function releaseControls(page) {
  if (await page.evaluate(() => !!document.pointerLockElement)) {
    await page.evaluate(() => document.exitPointerLock());
  } else {
    await page.keyboard.press("Escape");
  }
}
