import { weapons } from "./data.js";
// damage, magazine, rounds/min, reload seconds, recoil, spread, model family
const specs = [
  [28, 30, 660, 1.8, 0.018, 0.008, "rifle"],
  [110, 5, 55, 2.5, 0.09, 0.001, "rail"],
  [100, 5, 48, 2.6, 0.1, 0.001, "rail"],
  [23, 28, 510, 2, 0.016, 0.006, "rifle"],
  [18, 2, 95, 2.1, 0.12, 0.09, "shotgun"],
  [65, 6, 100, 2.4, 0.08, 0.04, "cannon"],
  [38, 18, 360, 1.9, 0.03, 0.01, "coil"],
  [20, 80, 900, 3.4, 0.025, 0.023, "heavy"],
  [65, 3, 85, 1.8, 0.02, 0.013, "boomerang"],
  [80, 4, 65, 2.6, 0.08, 0.018, "orb"],
  [32, 24, 570, 1.7, 0.019, 0.004, "rail"],
  [34, 24, 720, 1.7, 0.025, 0.012, "coil"],
  [72, 6, 90, 2.2, 0.08, 0.025, "cannon"],
  [62, 6, 180, 1.9, 0.07, 0.009, "revolver"],
  [16, 24, 960, 1.5, 0.025, 0.025, "pistol"],
  [35, 12, 300, 1.6, 0.03, 0.012, "coil"],
  [42, 8, 220, 1.8, 0.04, 0.01, "portal"],
  [90, 4, 100, 2.3, 0.11, 0.012, "cannon"],
  [22, 24, 720, 1.8, 0.025, 0.018, "dual"],
  [48, 8, 240, 2, 0.05, 0.015, "revolver"],
  [24, 18, 630, 1.7, 0.025, 0.012, "pistol"],
  [85, 1, 110, 0.6, 0.02, 0, "dagger"],
  [78, 1, 75, 1.2, 0.025, 0.002, "crossbow"],
  [50, 1, 170, 0.5, 0.02, 0, "blades"],
  [95, 1, 70, 0.8, 0.07, 0, "scythe"],
  [140, 1, 45, 1, 0.12, 0, "hammer"],
  [45, 1, 150, 0.6, 0.025, 0, "whip"],
  [65, 1, 120, 0.5, 0.04, 0, "fists"],
  [100, 1, 80, 0.7, 0.05, 0, "lance"],
  [80, 1, 100, 0.6, 0.03, 0, "blade"],
  [60, 1, 140, 0.6, 0.03, 0, "hatchets"],
  [100, 1, 110, 0.65, 0.04, 0, "butterfly"],
  ...Array.from({ length: 12 }, (_, i) => [
    i === 6 ? 90 : 0,
    1,
    30,
    2,
    0,
    0,
    [
      "decoy",
      "gravity",
      "wall",
      "beacon",
      "scanner",
      "drone",
      "mine",
      "time",
      "echo",
      "rift",
      "magnet",
      "barrier",
    ][i],
  ]),
];
// Extra primary weapons sit between the original primary and sidearm records.
specs.splice(13, 0,
  [21, 36, 900, 2, 0.018, 0.014, "coil"],
  [105, 4, 55, 3, 0.09, 0.018, "cannon"],
  [13, 8, 120, 2.4, 0.08, 0.07, "shotgun"],
  [23, 90, 750, 4, 0.035, 0.025, "heavy"],
);
export const weaponData = Object.entries(weapons)
  .flatMap(([type, names]) => names.map((name) => ({ name, type })))
  .map((w, i) => {
    const [damage, magazine, rpm, reload, recoil, spread, model] = specs[i];
    return {
      ...w,
      id: i,
      damage,
      magazine,
      rpm,
      reload,
      recoil,
      spread,
      model,
      automatic: [
        "Plasma AR",
        "Cryo Rifle",
        "Thunderbolt",
        "Annihilator",
        "Photon Rifle",
        "Machine Pistol",
        "Twin Blasters",
        "Burst Sidearm",
        "Pulse SMG",
        "Plasma LMG",
      ].includes(w.name),
      pellets: w.name === "Double Barrel" ? 8 : w.name === "Arc Shotgun" ? 9 : 1,
      explosionRadius: w.name === "Bunker Buster" ? 7 : 0,
      range:
        w.type === "melee" || w.name === "Void Dagger"
          ? w.name === "Energy Whip"
            ? 8
            : 4.5
          : 140,
      color: ["#65efff", "#ae8aff", "#b1f3ff", "#ffb86c", "#65ffc6"][i % 5],
    };
  });
export const getWeapon = (name) =>
  weaponData.find((w) => w.name === name) || weaponData[0];
