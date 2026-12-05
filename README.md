# RIFT // Nexus Arena

A browser based, single player sci-fi FPS arena built with Three.js.

## Run it

Serve this folder over HTTP (ES modules and WebGL imports need a local server), then open the local URL in a desktop browser. For example:

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000`.

## Controls

- **WASD** move, **Shift** sprint, **Space** jump
- **Click** to capture the mouse; click again in the practice range to fire
- **Q** opens the practice weapon picker; **1 / 2** selects the rifle / sidearm
- **F** reloads the weapon; use the on screen exit button to return to the lobby

Player currency, XP, owned skins, loadout, callsign and claims are stored in versioned local storage. Practice weapons are always available and practice does not grant cosmetic ownership. All shop and case costs use fictional in game currency; there are no real money payments.

This is the first playable slice: it includes an explorable procedural hub, practice lanes with stationary targets, a weapon catalog, cosmetic archive, rotating offers, case odds, a 100 tier sample pass, profile, inventory and local save. The art is generated from Three.js geometry and materials, so there are no external model or audio downloads.
