# RIFT // Nexus Arena

[Як почати гру · Українська пам’ятка](Грати.md)

A local sci-fi arena game for **one player**. Choose a team size from 1v1 to 5v5. In the default 3v3 match, two allied bots join you against three rival bots. The match simulation, bot decisions, progression, cosmetic shop and simulated trades all run in your browser.

## Play offline

Open **`dist/RIFT.html`** in a WebGL-capable browser. The standalone build includes Three.js, both fonts, the artwork, the maps and the effects. It works without a server or a network connection. If you have the source checkout, generate the file once with the following commands.

```sh
npm ci
npm run build
```

For development, run `npm start` after installing the dependencies and open **http://127.0.0.1:8000**. Rebuild the standalone file after source changes. The server listens on the local machine only.

Progress is stored in your browser. A file opened directly, a local server and a different browser may each have separate storage. Use **Settings → Local save & test currency → Export Save** before moving the game, then **Import Save** in the new copy.

## Start a match

Select **Play vs Bots**, then choose the mode, map, team size, difficulty and loadout. Recruit, Operative and Veteran change bot reactions, movement and aim.

Each of the ten arenas has **24 times its previous area** for the same team size. Each side is about 4.9 times as long. For 3v3, Nexus measures 331 × 331 m and Ashen Vale measures 484 × 484 m. The map picker displays the dimensions for your chosen team size. The hub and practice range keep their original sizes.

Roads connect the central battlefield to new districts with cover and supplies. Squads start close to the action. Elimination rounds move to different courtyards and Hardpoint rotates between neighboring districts. In Ashen Vale you can enter three damaged buildings and use ramps to reach the upper floors.

| Mode | Win condition |
| --- | --- |
| Team Deathmatch | Score 15 eliminations across your squad. Players return after three seconds. |
| Elimination | Win three rounds or lead after five. Each participant has one life per round. After 45 seconds, survivors and then combined health break ties. |
| First to 7 Rounds | Win seven rounds under the same one-life rule. The match has no overall time limit. |
| Control Point | Reach 60 points by keeping a numerical advantage inside the central ring. A tie stops scoring. |
| Hardpoint | Reach 60 points in the active ring. Its location changes every 20 seconds. |
| Arsenal | Reach eight personal eliminations before the leading enemy bot. Each elimination advances your equipment automatically. |

When the match clock expires, the higher score wins. Equal scores give a draw. Control Point and Hardpoint last up to 150 seconds. Team Deathmatch and Arsenal last up to 180 seconds. The minimap shows cover, pickups, active zones, your team and visible opponents. A scan reveals hidden bots for five seconds.

Completed matches award XP and gold. Daily missions grant an additional 300 XP for ten bot eliminations, 200 XP for three matches and 400 XP for two wins. Each bonus is automatic, once per UTC day. Open **Daily Missions** to see all three counters. Career statistics and reward history appear in your profile.

## Controls

- **WASD** moves, **Shift** sprints, **Space** jumps, **Ctrl** or **C** crouches. Crouch while sprinting to slide.
- **G** calls allied bots to your current position for eight seconds. The order becomes available again after twelve seconds.
- **F** heals up to 35 HP in a match. Hold it for three seconds for a full heal. The quick heal has a nine-second cooldown and the full heal has a fifteen-second cooldown. Green pickups restore health and yellow pickups refill your current slot.
- **Left mouse** fires or deploys, **right mouse** aims, **R** reloads and **I** inspects. Use **1–4** or the wheel to switch slots.
- **Tab** shows the scoreboard. **Escape** pauses the game, including the bots and timers. If mouse capture is unavailable, drag with the right mouse button or use the arrow keys to turn.
- **Explore Hub** opens the Nexus. Press **E** at a terminal, the portal or the range gate.
- **Practice Range** has five lanes and stationary targets. **Q** opens the armory with 48 weapons, cosmetic previews and a 60-second drill. Testing cosmetics leaves ownership unchanged.
- **Touch** controls appear on devices with a primary touchscreen. Use the left stick to move, push past the rim to sprint and swipe the right side to look. The flag calls your allies. Tap the cross to heal or hold it for a full heal. Landscape orientation leaves the most room.

**Settings** is available from the main menu and during pause. Choose graphics quality, optional adaptive resolution, field of view, look sensitivity and volume. Adaptive resolution scales the rendered 3D scene independently of text and controls.

## Connected systems

- All named base skins, six cross-weapon collections, six exclusive collections, THE LAST ARTIFACT, and a retired preview-only cosmetic. The archive contains 536 unique entries.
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

- `js/arenaMaps.js` supplies a single layout for each map's geometry, movement and bot navigation. `arenaStage.js` manages lighting, weather and the sky. `arenaStructures.js` batches structures and nearby details. `arenaMaterials.js` generates surface textures and contact shadows. `arenaActors.js` builds bot armor, nameplates, supply cases and the capture zone.
- `botAI.js` handles A* navigation, memory and role behavior. `arena.js` runs the match rules, squads, rally orders, respawns and interactions. `arenaHUD.js` displays the map, timers, health, objectives and scoreboard.
- `game.js` handles movement, camera, input, the simulation clock and graphics quality. `touch.js` routes touch gestures through the same actions. `environment.js`, `nexusGate.js` and `nexusMaterials.js` build the hub and practice range. Inactive rooms stay hidden and static surfaces use instanced geometry.
- `data.js`, `weaponData.js`, `models.js` and `previews.js` define the catalog, stats and model previews. `missions.js`, `saveSystem.js`, `economy.js` and `trading.js` manage progression. `main.js` connects these systems to the interface.
- `scripts/build-offline.js` generates the portable HTML. The menu artwork and original ImageGen prompt are in [assets/menu](assets/menu/PROMPT.md). Local font packages include their own licenses.

## Verify

```sh
npm test
npx playwright install chromium
npm run test:browser
```

Run `node scripts/build-map-previews.js` with the development server running to capture fresh map thumbnails. Rebuild the offline HTML after updating them.

Node tests verify map area and navigation on all ten maps across five team sizes, bot choices, mission rewards, progression, saves and trades. Browser tests cover WebGL rendering, mouse and touch controls, practice, a full match, pause and resume, map selection and the offline build. A seeded simulation runs all 60 map and mode combinations through the same game update loop and checks each match ends exactly once. Playwright writes screenshots to `artifacts/`.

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
