import { dailyProgress } from "./missions.js";
import { skins, skinById, weapons } from "./data.js";
export const SAVE_KEY = "rift.save.v2";
export const TEST_BALANCE = { coins: 15000, crystals: 5000 };
export const freshSave = () => ({
  version: 2,
  ...TEST_BALANCE,
  xp: 0,
  daily: dailyProgress(),
  kills: 0,
  shots: 0,
  hits: 0,
  owned: [],
  duplicates: {},
  equipped: {},
  weaponColors: {},
  claimed: [],
  premium: false,
  name: "PLAYER ONE",
  title: "RIFT OPERATIVE",
  background: "nexus",
  charm: "",
  charms: [],
  titles: ["RIFT OPERATIVE"],
  backgrounds: ["nexus"],
  history: [],
  tradeHistory: [],
  milestones: [],
  shopEpoch: Math.floor(Date.now() / 86400000),
  settings: { quality: "high", volume: 0.35, sensitivity: 1, fov: 72, adaptive: true },
  favorites: { weapon: "Plasma AR", skin: "" },
  loadout: {
    primary: "Plasma AR",
    secondary: "Magnum",
    melee: "Phase Blade",
    utility: "Healing Drone",
  },
  arenaStats: { matches: 0, wins: 0, kills: 0, deaths: 0 },
  botDifficulty: "operative",
  arenaMap: "nexus",
  arenaMode: "tdm",
  arenaTeamSize: 3,
});
const number = (v, def = 0) =>
  Number.isFinite(v) && v >= 0 ? Math.min(Math.floor(v), 1e9) : def;
const validNames = new Set(Object.values(weapons).flat());
export function validateSave(input) {
  const d = freshSave();
  if (!input || typeof input !== "object" || ![1, 2].includes(input.version))
    return d;
  for (const k of ["coins", "crystals", "xp", "kills", "shots", "hits"])
    d[k] = number(input[k], d[k]);
  d.daily = dailyProgress(input.daily);
  d.hits = Math.min(d.shots, d.hits);
  for (const [category, names] of Object.entries(weapons))
    if (names.includes(input.loadout?.[category]))
      d.loadout[category] = input.loadout[category];
  for (const key of Object.keys(d.arenaStats))
    d.arenaStats[key] = number(input.arenaStats?.[key]);
  d.arenaStats.wins = Math.min(d.arenaStats.wins, d.arenaStats.matches);
  if (["recruit", "operative", "veteran"].includes(input.botDifficulty))
    d.botDifficulty = input.botDifficulty;
  if (["nexus", "crossfire", "pillars", "arena", "foundry", "dunes", "ruins", "relay", "frontline", "canopy"].includes(input.arenaMap))
    d.arenaMap = input.arenaMap;
  if (["tdm", "elimination", "elimination7", "control", "hardpoint", "arsenal"].includes(input.arenaMode))
    d.arenaMode = input.arenaMode;
  if ([1, 2, 3, 4, 5].includes(Number(input.arenaTeamSize)))
    d.arenaTeamSize = Number(input.arenaTeamSize);
  d.owned = [
    ...new Set(
      Array.isArray(input.owned)
        ? input.owned.filter((id) => skinById(id))
        : [],
    ),
  ];
  d.claimed = [
    ...new Set(
      Array.isArray(input.claimed)
        ? input.claimed.filter((n) => Number.isInteger(n) && n >= 1 && n <= 100)
        : [],
    ),
  ];
  for (const [w, id] of Object.entries(input.equipped || {}))
    if (validNames.has(w) && d.owned.includes(id) && skinById(id).weapon === w)
      d.equipped[w] = id;
  for (const [w, color] of Object.entries(input.weaponColors || {}))
    if (validNames.has(w) && typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color))
      d.weaponColors[w] = color;
  for (const [id, n] of Object.entries(input.duplicates || {}))
    if (d.owned.includes(id)) d.duplicates[id] = number(n);
  d.name =
    typeof input.name === "string"
      ? input.name.replace(/[^a-z0-9 _-]/gi, "").slice(0, 16) || d.name
      : d.name;
  for (const k of ["charms", "titles", "backgrounds", "milestones"])
    if (Array.isArray(input[k]))
      d[k] = [
        ...new Set([
          ...d[k],
          ...input[k].filter((v) => typeof v === "string" && v.length < 80),
        ]),
      ];
  if (d.charms.includes(input.charm)) d.charm = input.charm;
  if (d.titles.includes(input.title)) d.title = input.title;
  if (d.backgrounds.includes(input.background)) d.background = input.background;
  d.premium = input.premium === true;
  for (const k of ["history", "tradeHistory"])
    d[k] = Array.isArray(input[k])
      ? input[k].filter((x) => x && typeof x.text === "string").slice(-100)
      : [];
  if (["low", "medium", "high", "ultra"].includes(input.settings?.quality))
    d.settings.quality = input.settings.quality;
  if (Number.isFinite(input.settings?.fov))
    d.settings.fov = Math.max(60, Math.min(95, Math.round(input.settings.fov)));
  d.settings.adaptive = input.settings?.adaptive !== false;
  for (const k of ["volume", "sensitivity"]) {
    const n = input.settings?.[k];
    if (Number.isFinite(n))
      d.settings[k] = Math.max(
        k === "sensitivity" ? 0.2 : 0,
        Math.min(k === "sensitivity" ? 3 : 1, n),
      );
  }
  d.shopEpoch = number(input.shopEpoch, number(input.shopSeed, d.shopEpoch));
  if (validNames.has(input.favorites?.weapon))
    d.favorites.weapon = input.favorites.weapon;
  if (d.owned.includes(input.favorites?.skin))
    d.favorites.skin = input.favorites.skin;
  return d;
}
export function loadSave() {
  try {
    return validateSave(
      JSON.parse(
        localStorage.getItem(SAVE_KEY) ||
          localStorage.getItem("rift.save.v1") ||
          "null",
      ),
    );
  } catch {
    return freshSave();
  }
}
export function writeSave(state) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
export function levelOf(state) {
  return Math.min(100, Math.floor(state.xp / 1000) + 1);
}
