import { skins, rarity, skinById, hash } from "./data.js";
export function record(state, text, kind = "economy") {
  state.history.push({ text, kind, time: Date.now() });
  state.history = state.history.slice(-100);
}
export function grant(state, item) {
  if (state.owned.includes(item.id))
    state.duplicates[item.id] = (state.duplicates[item.id] || 0) + 1;
  else state.owned.push(item.id);
}
export function purchase(state, id) {
  const item = skinById(id);
  if (!item || item.rarity === "Unobtainable")
    throw Error("This cosmetic is retired.");
  if (item.passOnly)
    throw Error("Earn this exclusive through the Battle Pass.");
  if (state.owned.includes(id)) throw Error("Already owned.");
  if (state[item.currency] < item.price)
    throw Error(
      item.currency === "coins"
        ? "Insufficient gold."
        : "Insufficient crystals.",
    );
  state[item.currency] -= item.price;
  grant(state, item);
  record(
    state,
    `Purchased ${item.name} · ${item.price} ${item.currency === "coins" ? "gold" : "crystals"}`,
  );
  return item;
}
export function chooseReward(c, roll, itemRoll) {
  if (![roll, itemRoll].every((n) => Number.isFinite(n) && n >= 0 && n < 1))
    throw Error("Invalid random sample.");
  if (Math.abs(c.odds.reduce((a, b) => a + b, 0) - 100) > 0.000001)
    throw Error("Case odds must total 100%.");
  let cumulative = 0,
    index = 0;
  for (; index < c.odds.length; index++) {
    cumulative += c.odds[index];
    if (roll * 100 < cumulative) break;
  }
  const pool = skins.filter((s) => s.rarity === rarity[index] && !s.passOnly);
  if (!pool.length) throw Error("Empty rarity pool.");
  return pool[Math.floor(itemRoll * pool.length)];
}
export function randomUnit() {
  const v = new Uint32Array(1);
  crypto.getRandomValues(v);
  return v[0] / 4294967296;
}
export function openCase(state, c, rng = randomUnit) {
  if (state.coins < c.price) throw Error("Insufficient gold.");
  const roll = rng(),
    sample = rng(),
    item = chooseReward(c, roll, sample);
  state.coins -= c.price;
  grant(state, item);
  record(
    state,
    `${c.name} → ${item.name} · roll ${(roll * 100).toFixed(6)} · pool sample ${sample.toFixed(6)}`,
    "case",
  );
  return { item, roll, sample };
}
export function dailyOffers(epoch) {
  return skins
    .filter((s) => s.rarity !== "Unobtainable" && !s.passOnly)
    .sort((a, b) => hash(a.id + epoch) - hash(b.id + epoch))
    .slice(0, 8);
}
export function tierReward(tier) {
  if (tier === 100)
    return {
      kind: "skin",
      value: "Plasma AR:AFTERLIGHT SOVEREIGN",
      label: "AFTERLIGHT SOVEREIGN",
    };
  if (tier % 10 === 0) {
    const item = skins.filter((s) => s.rarity === "Legendary")[tier / 10 - 1];
    return { kind: "skin", value: item.id, label: item.name };
  }
  if (tier % 5 === 0)
    return {
      kind:
        Math.floor(tier / 5) % 3 === 0
          ? "background"
          : Math.floor(tier / 5) % 3 === 1
            ? "title"
            : "charm",
      value: `AFTERLIGHT ${tier}`,
      label: `AFTERLIGHT ${tier}`,
    };
  return { kind: "coins", value: 100, label: "100 GOLD" };
}
export function claimTier(state, tier) {
  if (
    !Number.isInteger(tier) ||
    tier < 1 ||
    tier > 100 ||
    state.claimed.includes(tier) ||
    state.xp < tier * 1000
  )
    throw Error("Tier is locked or already claimed.");
  if (tier % 5 === 0 && !state.premium)
    throw Error("Premium pass required for this tier.");
  const r = tierReward(tier);
  if (r.kind === "skin") grant(state, skinById(r.value));
  else if (r.kind === "coins") state.coins += r.value;
  else
    state[
      r.kind === "background"
        ? "backgrounds"
        : r.kind === "title"
          ? "titles"
          : "charms"
    ].push(r.value);
  state.claimed.push(tier);
  record(state, `Pass tier ${tier}: ${r.label}`, "pass");
  return r;
}
export function milestones(state) {
  const rewards = [];
  const add = (id, test, title) => {
    if (test && !state.milestones.includes(id)) {
      state.milestones.push(id);
      state.titles.push(title);
      rewards.push(title);
    }
  };
  const own = skins.filter((s) => state.owned.includes(s.id));
  add(
    "galaxy",
    own.filter((s) => s.collection === "GALAXY").length >= 10,
    "GALAXY",
  );
  add(
    "mythical",
    own.filter((s) => s.rarity === "Mythical").length >= 25,
    "MYTHICAL COLLECTOR",
  );
  add("first", own.length >= 1, "BREACH INITIATE");
  add("hundred", own.length >= 100, "ARCHIVIST");
  add(
    "weapon",
    Object.values(
      Object.groupBy(
        own.filter((s) => s.rarity !== "Unobtainable"),
        (s) => s.weapon,
      ),
    ).some(
      (g) =>
        g.length ===
        skins.filter(
          (s) => s.weapon === g[0].weapon && s.rarity !== "Unobtainable",
        ).length,
    ),
    "MASTER INSPECTOR",
  );
  const contraband = skins.filter((s) => s.rarity === "Contraband");
  add(
    "contraband",
    contraband.every((s) => state.owned.includes(s.id)),
    "CONTRABAND CURATOR",
  );
  return rewards;
}
