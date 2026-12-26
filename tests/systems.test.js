import test from "node:test";
import assert from "node:assert/strict";
import {
  weapons,
  weaponSkins,
  skins,
  cases,
  rarity,
  collections,
} from "../js/data.js";
import { weaponData } from "../js/weaponData.js";
import { freshSave, validateSave } from "../js/saveSystem.js";
import {
  purchase,
  chooseReward,
  openCase,
  claimTier,
  tierReward,
  dailyOffers,
  milestones,
} from "../js/economy.js";
import { SimulatedTrade } from "../js/trading.js";

test("complete weapon and named cosmetic catalog, no duplicate identifiers", () => {
  assert.equal(weaponData.length, 48);
  assert.equal(new Set(weaponData.map((w) => w.name)).size, weaponData.length);
  assert.equal(new Set(skins.map((s) => s.id)).size, skins.length);
  assert.ok(skins.length >= 400);
  for (const [weapon, names] of Object.entries(weaponSkins))
    for (const name of names)
      assert.ok(
        skins.some((s) => s.weapon === weapon && s.name === name),
        name,
      );
  for (const category of Object.keys(weapons))
    for (const c of collections)
      assert.ok(
        skins.some((s) => s.type === category && s.collection === c.name),
      );
  for (const w of weaponData) {
    assert.ok(w.magazine > 0 && w.rpm > 0 && w.reload > 0);
    assert.ok(skins.some((s) => s.weapon === w.name));
  }
});
test("all case odds total 100%, every rarity has an actual pool, boundaries return correct items", () => {
  for (const c of cases) {
    assert.ok(Math.abs(c.odds.reduce((a, b) => a + b, 0) - 100) < 1e-8);
    let start = 0;
    for (let i = 0; i < c.odds.length; i++) {
      const roll = (start + c.odds[i] / 2) / 100;
      assert.equal(chooseReward(c, roll, 0).rarity, rarity[i]);
      start += c.odds[i];
    }
    assert.equal(chooseReward(c, 0.99999999, 0.999).rarity, "Contraband");
  }
  assert.throws(() => chooseReward(cases[0], 1, 0));
});
test("purchase is atomic and repeated or unaffordable purchases cannot deduct money", () => {
  const s = freshSave(),
    item = skins.find((x) => x.rarity === "Rare");
  const initial = s.coins;
  purchase(s, item.id);
  assert.equal(s.coins, initial - item.price);
  assert.ok(s.owned.includes(item.id));
  assert.throws(() => purchase(s, item.id));
  assert.equal(s.coins, initial - item.price);
  s.coins = 0;
  assert.throws(() => purchase(s, skins.find((x) => x.rarity === "Epic").id));
  assert.equal(s.coins, 0);
  assert.throws(() =>
    purchase(s, skins.find((x) => x.rarity === "Unobtainable").id),
  );
});
test("cases retain duplicates and always grant advertised contraband", () => {
  const s = freshSave();
  const a = openCase(s, cases[0], () => 0.999999);
  assert.equal(a.item.rarity, "Contraband");
  openCase(s, cases[0], () => 0.999999);
  assert.equal(s.duplicates[a.item.id], 1);
  assert.equal(s.owned.length, 1);
  assert.equal(s.coins, 15000 - 600);
});
test("save validation repairs corrupt values, protects equipped ownership and migrates v1", () => {
  const s = validateSave({
    version: 1,
    coins: -30,
    crystals: "x",
    xp: Infinity,
    name: "<script>",
    owned: ["bad", skins[0].id, skins[0].id],
    equipped: { Railgun: skins[0].id },
    settings: { quality: "boom", volume: 900 },
    claimed: [0, 1, 1, 101],
  });
  assert.equal(s.coins, 15000);
  assert.equal(s.xp, 0);
  assert.equal(s.owned.length, 1);
  assert.deepEqual(s.equipped, {});
  assert.deepEqual(s.claimed, [1]);
  assert.equal(s.settings.volume, 1);
  assert.equal(s.name, "script");
  assert.equal(s.version, 2);
});
test("100 tiers enforce xp and premium checks, claim once, reward real items", () => {
  const s = freshSave();
  assert.throws(() => claimTier(s, 1));
  s.xp = 100000;
  assert.throws(() => claimTier(s, 5));
  s.premium = true;
  for (let t = 1; t <= 100; t++) claimTier(s, t);
  assert.equal(s.claimed.length, 100);
  assert.ok(s.owned.includes("Plasma AR:AFTERLIGHT SOVEREIGN"));
  assert.throws(() => claimTier(s, 100));
  assert.ok(s.titles.length > 1);
  assert.ok(s.backgrounds.length > 1);
  assert.ok(s.charms.length > 0);
});
test("shop rotation is stable for same epoch and changes with the day", () => {
  assert.deepEqual(dailyOffers(100), dailyOffers(100));
  assert.notDeepEqual(dailyOffers(100), dailyOffers(101));
});
test("trades enforce invitation, lock and ownership; cancellation preserves items", () => {
  const s = freshSave();
  s.owned = [skins[0].id];
  s.equipped[skins[0].weapon] = skins[0].id;
  const t = new SimulatedTrade(s, skins[0].id, skins[1].id);
  assert.throws(() => t.confirm());
  t.accept();
  t.lock();
  assert.throws(() => t.select(skins[2].id));
  t.confirm();
  assert.ok(!s.owned.includes(skins[0].id));
  assert.ok(s.owned.includes(skins[1].id));
  assert.deepEqual(s.equipped, {});
  assert.equal(s.tradeHistory.length, 1);
  assert.throws(() => t.confirm());
  const c = new SimulatedTrade(s, skins[1].id, skins[2].id);
  c.accept();
  c.lock();
  c.cancel();
  assert.throws(() => c.confirm());
  assert.ok(s.owned.includes(skins[1].id));
});
test("milestone grants are idempotent", () => {
  const s = freshSave();
  s.owned = [skins[0].id];
  assert.deepEqual(milestones(s), ["BREACH INITIATE"]);
  assert.deepEqual(milestones(s), []);
});

test("daily challenges pay once per goal, survive save repair and reset on the UTC day", async () => {
  const { completeMatch, dailyProgress, today } = await import("../js/missions.js");
  const save = freshSave();
  const day = today();
  const match = { kills: 5, won: true };
  assert.deepEqual(completeMatch(save, match, day), []);
  const second = validateSave(save);
  assert.deepEqual(completeMatch(second, match, day).map((g) => g.key), ["kills", "wins"]);
  assert.equal(second.xp, 700);
  assert.deepEqual(completeMatch(second, match, day).map((g) => g.key), ["matches"]);
  assert.equal(second.xp, 900);
  assert.deepEqual(completeMatch(second, match, day), []);
  assert.equal(second.xp, 900);
  assert.deepEqual(dailyProgress(second.daily, day+1), { day: day+1, kills: 0, wins: 0, matches: 0 });
  const corrupt = { day, matches: -2, kills: 17, wins: "bad" };
  assert.deepEqual(dailyProgress(corrupt, day), { day, matches: 0, kills: 10, wins: 0 });
});
