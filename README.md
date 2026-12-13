# RIFT // Nexus Arena

A playable, local single-player FPS and cosmetic collection game built with HTML, CSS, JavaScript and Three.js. The explorable Nexus contains an animated rift, a cosmetic shop wing, collection and loadout terminals, fictional NPC concierges, a connected practice range and a separate 3v3 bot arena. One human plays with two allied bots against three enemy bots; all participants run locally.

## Run

```sh
npm install
npm start
```

Open **http://localhost:8000** in a desktop browser with WebGL. On Windows PowerShell, use `npm.cmd` if the local execution policy blocks `npm.ps1`. The Three.js module is served from the installed local dependency. Google Fonts is optional; system fonts are used if unavailable.

## Play

- **Play vs Bots** opens match setup: choose Team Deathmatch, squad Elimination, Control Point, rotating Hardpoint or Arsenal, plus a map, difficulty and four weapon slots. Glowing pickups restore health or refill ammo. **Tab** shows the scoreboard. Matches award saved XP and gold, with a bonus for wins; spend gold on skins in the Exchange. Career wins/kills/deaths appear in Profile.
- **Enter Practice** opens the range; **Explore Hub** enters first-person lobby exploration.
- **WASD** move, **Shift** sprint, **Space** jump, **Ctrl/C** crouch. Press **Ctrl while sprinting** to slide.
- **Left mouse** fire or deploy equipment, **right mouse** aim, **R** reload, **I** inspect.
- **Q** opens the practice armory. Select any of the **41 weapons**, including the new Sniper Rifle, and test any skin immediately. Click **ESC / close** to resume.
- **1–4** switch categories, **mouse wheel** cycles weapons, **E** interacts with a nearby terminal or range gate.
- **Escape** releases the mouse and opens pause controls. Movement and firing require mouse capture.
- Range dummies stay stationary, have 100 health, accept double headshot damage and respawn. The nearest dummy is five meters ahead; step closer for melee. Accuracy, damage and eliminations are tracked. Start the optional 60-second drill from the armory.

## Connected systems

- All named base skins, six cross-weapon collections, six exclusive collections, THE LAST ARTIFACT, and a retired preview-only cosmetic. The archive contains 471 unique entries.
- Procedural weapon families with individual configurations, seeded textures, geometry attachments, animated cores, floating fragments and color-shifting Prismatic materials. The same model builder drives gameplay, previews and display pedestals. Cosmetics never affect combat configurations.
- Different weapon stats, magazines, automatic fire, burst fire, recoil, spread, shotgun pellets, melee reach, headshots, reload/equip/inspection animations, tracers and synthesized audio.
- Utility deployments include holographic decoys, gravity lift, collidable temporary walls, teleport beacons, scanning, healing drones, area shocks, time fields that delay dummy respawns, echo pulses, magnetic fields and barriers. Dummies remain passive.
- Rotating daily shop with a UTC daily epoch, fictional coins/crystals, purchase confirmation, inventory, duplicate tracking, equipping/unequipping and purchase history.
- Ten cases with 3D inspection, animated lids, roulette and equippable rewards. Published rarity odds total 100%; every rarity has a nonempty pool. Items are uniform within their rarity. Selection uses `crypto.getRandomValues`; exact rarity/pool samples are recorded. Duplicates are retained. Retired and Battle Pass exclusive items never drop.
- 100 XP-gated pass tiers, free and premium rewards, skin rewards, titles, charms and backgrounds. AFTERLIGHT SOVEREIGN is an exclusive tier-100 Contraband reward. The premium pass costs fictional crystals. Target hits and eliminations earn XP; practice skin selection never grants ownership. Collection milestones grant profile titles/badges and a master inspection sequence.
- Protected, explicitly labeled fictional trading with invitations, item selection, locked final confirmation, cancellation and history. No real multiplayer or marketplace is connected.
- Profile callsign/title/background/favorite weapon, statistics and owned Contraband showcase.
- Low/medium/high/ultra graphics, sound volume and mouse sensitivity. Versioned validated local saves, v1 migration, export/import and configurable test currency. Use Settings to add development currency. Real-money payments are disabled.

## Architecture

`js/data.js` is the cosmetic catalog; `weaponData.js` contains combat stats. `models.js`, `environment.js`, `game.js`, `audio.js` and `previews.js` handle graphics and play. `botAI.js` provides A* navigation, cover choices, line-of-sight tests, reaction delays, burst timing and visual/sound memory. `arena.js` handles bot squads, shooting, friendly-fire protection, spawn shields, respawns, utility fields and match rules. Bots flank, investigate last seen/heard positions and retreat to reload. `saveSystem.js`, `economy.js` and `trading.js` hold independently testable progression rules. `main.js` connects those systems to the interface. Static environment geometry is instanced by material; previews share reusable renderers.

## Verify

```sh
npm test
npx playwright install chromium
npm run test:browser
```

Node tests cover catalog integrity, odds and boundaries, purchases, duplicates, pass rewards, save repair/migration, shop rotation, milestones and trade protection. Chromium tests exercise purchase/equip/case/profile/trade/save flows, actual WebGL rendering, shooting/damage/ammo/reload, movement, all weapon selections and firing, collision, skin-stat separation, pause behavior and compact layouts. Arena checks simulate actual bot combat, test player ray hits and cover, death/respawn, ammunition across weapon changes, utility interactions and exactly-once match rewards. Screenshots are written to `artifacts/`.

## Scope

RIFT is intentionally a single-player browser game: the player is human, arena teammates and opponents are AI bots, and the trader is fictional. Bot AI runs locally without a model API or network connection. The art is procedural and sound is synthesized. The local HTTP server only serves files; there is no online game server, matchmaking, real commerce or account authentication. Local saves can be edited by the player. The supplied brief contained no reference-image attachments, so the hub uses an original design rather than a reference reconstruction. Per-item rarities were not specified for the five named base skins of each weapon; those use ascending Common-to-Legendary tiers.

## Generated sprite VFX

The combat VFX atlas was generated with the built-in ImageGen tool. Production artwork, exact generation prompt and export metadata live under `assets/sprites/`; the original PNG is preserved under `assets/sprites/source/`. The black background is intentionally invisible under additive blending; these WebP files are not alpha cutouts.

- **16 atlas frames:** four muzzle-flash frames, four impact frames, four void-elimination frames, a crystal shard, spark, halo and wisp.
- **Low/medium:** 512 x 512 WebP, 23,578 bytes, particle budgets 80 / 160.
- **High/ultra:** 1024 x 1024 WebP, 59,634 bytes, particle budgets 320 / 512.
- Sprite particles, flashes, impacts and beam tracers share one instanced quad batch and material, with one draw call when visible. Buffers and particle slots are reused; no geometry or material is created per emitted particle. Excess decorative effects are dropped at the quality limit without changing combat. Emissions beyond 80 meters are skipped. Depth testing prevents sprites from drawing over walls; depth writes are disabled, and additive blending avoids sorting.
- Effects animate through atlas frames, grow/fade and face the camera. Team and skin effects can tint the same texture. The loaded texture is replaced and disposed when changing resolution. Arena pause also pauses sprite animation.

Rebuild optimized variants from the generated source:

```sh
npm run assets:sprites
```

`sharp` is used only by this build script, not by the browser. The runtime does not download the source PNG. `tests/sprites.spec.js` checks atlas loading, one draw call, pool capacity/recycling, animation frames, successful shader compilation and graphics-quality switching. Hardware FPS is not asserted; the visual tests run in Chromium with software WebGL.
