import { assetUrl } from "./assets.js";
import { mapExtent } from "./arenaMaps.js";
import { drawArenaHUD } from "./arenaHUD.js";
import { setupTouch } from "./touch.js";
import { completeMatch, objectives, dailyProgress, today } from "./missions.js";
import {
  weapons,
  skins,
  cases,
  colors,
  rarity,
  collections,
  skinById,
} from "./data.js";
import { weaponData } from "./weaponData.js";
import { RiftWorld } from "./game.js";
import { Preview } from "./previews.js";
import {
  loadSave,
  writeSave,
  levelOf,
  TEST_BALANCE,
  validateSave,
} from "./saveSystem.js";
import {
  purchase,
  openCase,
  dailyOffers,
  claimTier,
  tierReward,
  milestones,
  record,
} from "./economy.js";
import { SimulatedTrade } from "./trading.js";
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const money = (n, c = "coins") =>
  `${c === "crystals" ? "✦" : "G"} ${n.toLocaleString()}`;
const own = (id) => state.owned.includes(id),
  itemName = (id) => skinById(id)?.name || id;
let state = loadSave(),
  game,
  currentPage = "home",
  session = false,
  inventoryTab = "all",
  shopTab = "all",
  saveTimer,
  trade,
  caseBusy = false,
  drillEnd = 0,
  drillKills = 0,
  previousFocus;
let preview, iconRenderer;
function toast(text) {
  $("#toast").textContent = text;
  $("#toast").classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => $("#toast").classList.remove("show"), 3200);
}
function persist(immediate = true) {
  clearTimeout(saveTimer);
  if (immediate) {
    if (!writeSave(state))
      toast("Save storage unavailable. Export a backup in Settings.");
  } else saveTimer = setTimeout(() => writeSave(state), 500);
  if (immediate || !session) header();
}
function commit() {
  const rewards = milestones(state);
  if (game) game.masterInspect = state.milestones.includes("weapon");
  persist();
  if (rewards.length) toast("Milestone unlocked: " + rewards.join(", "));
  renderCurrent();
}
function guard(fn) {
  try {
    return fn();
  } catch (e) {
    toast(e.message);
    return null;
  }
}
function modal(html) {
  previousFocus = document.activeElement;
  game.unlock();
  preview.stop();
  $("#modal-content").innerHTML =
    `<button class="modal-close" aria-label="Close dialog" ${caseBusy ? "disabled" : ""}>×</button>` +
    html;
  $("#modal").classList.remove("hidden");
  $("#modal-content").scrollTop = 0;
  $("#modal .modal-close").onclick = closeModal;
  setTimeout(
    () =>
      $("#modal-content button:not([disabled],[hidden]), #modal-content input")?.focus({ preventScroll: true }),
    30,
  );
}
function closeModal() {
  if (caseBusy || (game?.inArena && game.arena.finished)) return;
  preview.stop();
  $("#modal").classList.add("hidden");
  previousFocus?.focus?.();
}
function missionSummary() {
  const open = objectives.filter((g) => state.daily[g.key] < g.target);
  const next = open[0];
  $("#mission-count").textContent = (objectives.length - open.length) + " / " + objectives.length;
  $("#mission-name").textContent = next?.label ?? "All missions completed";
  $("#mission-progress").textContent = next ? state.daily[next.key] + " / " + next.target : "✓";
  $("#mission-bar").style.width = (next ? state.daily[next.key] / next.target * 100 : 100) + "%";
}
function missions() {
  modal(`<p class="eyebrow">ARENA // SINGLE PLAYER</p><h3>DAILY MISSIONS</h3>
    ${objectives.map(({key, target, label, xp}) => `<div class="mission-row">
      <b>${label}</b><span>${state.daily[key]} / ${target}</span>
      <strong>${state.daily[key] >= target ? "✓ " : ""}+${xp} XP</strong>
      <span class="mission-track"><i style="width:${state.daily[key]/target*100}%"></i></span>
    </div>`).join("")}
    <p>Finish bot matches to earn progress. Rewards are added automatically. Missions reset at midnight UTC.</p>
    <button class="button primary" id="mission-play">PLAY VS BOTS</button>`);
  $("#mission-play").onclick = () => { closeModal(); arenaSetup(); };
}
function header() {
  $("#play-bots .team-size").textContent = state.arenaTeamSize + "v" + state.arenaTeamSize;
  $("#callsign").textContent = state.name;
  $("#account-xp").style.setProperty("--xp", (levelOf(state) === 100 ? 100 : state.xp % 1000 / 10) + "%");
  missionSummary();
  $("#coins").textContent = state.coins.toLocaleString();
  $("#crystals").textContent = state.crystals.toLocaleString();
  $("#level").textContent = String(levelOf(state)).padStart(2, "0");
  $("#owned-count").textContent = state.owned.length;
  $("#completion-text").textContent =
    `${Math.floor((state.owned.length / skins.length) * 100)}%`;
  $("#completion-bar").style.width =
    `${(state.owned.length / skins.length) * 100}%`;
}
function addUI() {
  $(".collection-aside").insertAdjacentHTML(
    "beforeend",
    '<label class="select-wrap"><span>UNLOCK SOURCE</span><select id="source-filter"><option value="all">All sources</option><option value="case">Case reward pool</option><option value="pass">Battle Pass exclusives</option><option value="retired">Retired</option></select></label>',
  );
  $("#page-inventory .tabs").insertAdjacentHTML(
    "beforeend",
    '<button class="tab" data-filter="charms">CHARMS</button><button class="tab" data-filter="titles">TITLES</button><button class="tab" data-filter="backgrounds">BACKGROUNDS</button>',
  );
  $("#page-inventory .tabs").insertAdjacentHTML(
    "afterend",
    '<div class="filter-row"><input id="inventory-search" placeholder="Search your armory" aria-label="Search inventory"><select id="inventory-rarity" aria-label="Inventory rarity"><option value="all">All rarities</option>' +
      rarity.map((r) => `<option>${r}</option>`).join("") +
      '</select><select id="inventory-sort" aria-label="Sort inventory"><option value="recent">Recently acquired</option><option value="alpha">Alphabetical</option><option value="duplicates">Duplicates</option></select></div>',
  );
  $(".collection-aside").insertAdjacentHTML(
    "beforeend",
    '<label class="select-wrap"><span>COLLECTION</span><select id="collection-filter"><option value="all">All collections</option>' +
      [...new Set(skins.map((s) => s.collection))]
        .map((c) => `<option>${c}</option>`)
        .join("") +
      '</select></label><label class="select-wrap"><span>SORT</span><select id="archive-sort"><option value="weapon">Weapon</option><option value="rarity">Rarity</option><option value="name">Name</option></select></label><div id="milestone-list"></div>',
  );
  $("#weapon-filter").insertAdjacentHTML(
    "beforeend",
    Object.values(weapons)
      .flat()
      .map((w) => `<option value="${w}">${w}</option>`)
      .join(""),
  );
  $("#shop-tabs").insertAdjacentHTML(
    "beforeend",
    '<button class="tab" data-filter="seasonal">SEASONAL</button>',
  );
  $("#page-pass .page-heading").insertAdjacentHTML(
    "afterend",
    '<div class="premium-row"><span>Free rewards each ordinary tier. Premium track at every fifth tier.</span><button id="premium-pass" class="card-button">UNLOCK PREMIUM · ✦ 1,500</button></div>',
  );
  $("#page-profile").insertAdjacentHTML(
    "beforeend",
    '<div id="profile-custom" class="profile-custom"></div><div id="profile-history"></div>',
  );
  $(".shell").insertAdjacentHTML(
    "beforeend",
    '<section class="page content-page" id="page-trade"><div class="page-heading"><div><p class="eyebrow">LOCAL SIMULATION // FICTIONAL PLAYERS</p><h2>RIFT <span>TRADING</span></h2></div></div><p>Practice a protected exchange with a fictional operator. No online players or real marketplace are connected.</p><div id="trade-content"></div></section>',
  );
  $("#weapon-picker .picker-tabs").insertAdjacentHTML(
    "afterend",
    '<label class="practice-skins">TEST COSMETIC <select id="practice-skin"></select></label><div class="practice-tools"><button id="start-drill" class="card-button">START 60s ACCURACY DRILL</button><button id="reset-stats" class="card-button">RESET SESSION STATS</button></div>',
  );
  $("#weapon-picker .picker-foot").innerHTML =
    '<div class="weapon-customizer"><label for="weapon-color">WEAPON COLOR</label><input id="weapon-color" type="color" aria-label="Weapon color"><button id="reset-weapon-color" class="card-button">RESET</button></div><span>Q / ESC CLOSE · R RELOAD · I INSPECT · CTRL CROUCH / SLIDE · TEST SKINS LEAVE OWNERSHIP UNCHANGED</span>';
  $("#artifact-thumb").src = iconRenderer.icon(
    skinById("Plasma AR:THE LAST ARTIFACT"),
  );
}
function image(item) {
  return `<img class="model-thumb" loading="lazy" src="${iconRenderer.icon(item)}" alt="${esc(item.name)} 3D model">`;
}
function card(item) {
  const owned = own(item.id),
    equipped = state.equipped[item.weapon] === item.id;
  return `<article class="product-card rarity-card-${item.rarity.toLowerCase()}" style="--art:${colors[item.rarity]}"><button class="product-art preview-button" data-action="preview" data-id="${esc(item.id)}" aria-label="Preview ${esc(item.name)}">${image(item)}<span class="art-class">${esc(item.weapon)}</span><span class="art-index">${item.rarity.toUpperCase()}</span></button><div class="card-copy"><div class="card-kicker"><span>${item.collection}</span><b style="color:${colors[item.rarity]}">${item.rarity.toUpperCase()}</b></div><h3>${esc(item.name)}</h3><div class="card-sub">${esc(item.weapon)} // ${item.type.toUpperCase()} ${state.duplicates[item.id] ? `· +${state.duplicates[item.id]} DUPLICATES` : ""}</div><div class="card-foot"><span class="price">${owned ? "OWNED" : money(item.price, item.currency)}</span><button class="card-button" data-action="${owned ? (equipped ? "unequip" : "equip") : "buy"}" data-id="${esc(item.id)}">${owned ? (equipped ? "UNEQUIP" : "EQUIP") : "ACQUIRE"}</button></div></div></article>`;
}
function bindCards(host) {
  host.onclick = (e) => {
    const b = e.target.closest("[data-action]");
    if (!b) return;
    const item = skinById(b.dataset.id);
    if (!item) return;
    if (b.dataset.action === "preview") showSkin(item);
    if (b.dataset.action === "buy") confirmBuy(item);
    if (b.dataset.action === "equip") equip(item);
    if (b.dataset.action === "unequip") {
      delete state.equipped[item.weapon];
      if (game.weapon === item.weapon) game.setSkin();
      commit();
      toast("Stock appearance equipped.");
    }
  };
}
function confirmBuy(item) {
  if (item.rarity === "Unobtainable")
    return toast("This retired skin is preview-only.");
  modal(
    `<p class="eyebrow">PURCHASE CONFIRMATION // TEST CURRENCY</p><h3>${esc(item.name)}</h3><p>${item.rarity} · ${esc(item.weapon)}<br>Cost: ${money(item.price, item.currency)}<br>Balance after purchase: ${money(Math.max(0, state[item.currency] - item.price), item.currency)}</p><button class="button primary" id="confirm-buy">CONFIRM ACQUISITION</button><button class="button ghost" id="cancel-modal">CANCEL</button>`,
  );
  $("#cancel-modal").onclick = closeModal;
  $("#confirm-buy").onclick = () => {
    if (guard(() => purchase(state, item.id))) {
      commit();
      closeModal();
      toast(item.name + " added to your armory.");
    }
  };
}
function equip(item) {
  if (!own(item.id))
    return toast("Acquire this skin to equip it outside practice.");
  state.equipped[item.weapon] = item.id;
  state.favorites.skin = item.id;
  if (game.weapon === item.weapon) game.setSkin(item);
  commit();
  toast(item.name + " equipped.");
}
function showSkin(item) {
  modal(
    `<p class="eyebrow">${item.collection} // ${item.rarity.toUpperCase()}</p><h3>${esc(item.name)}</h3><div id="live-preview" class="live-preview" style="--art:${colors[item.rarity]}"></div><p>${esc(item.weapon)} · ${item.type.toUpperCase()}<br>${collections.find((c) => c.name === item.collection)?.description || (item.name === "THE LAST ARTIFACT" ? "An ancient core assembles its orbiting fragments around a weapon from before the first breach." : item.unlock)}<br><small>Drag to rotate. Cosmetic effects never change weapon stats.</small></p><div class="modal-actions"><button id="inspect-preview" class="button ghost">INSPECT</button><button id="test-skin" class="button primary">TEST IN RANGE</button>${own(item.id) ? '<button id="equip-preview" class="button ghost">EQUIP</button>' : ""}</div>`,
  );
  preview.mount($("#live-preview"), item);
  $("#inspect-preview").onclick = () => preview.inspect();
  $("#test-skin").onclick = () => {
    closeModal();
    startSession(true);
    selectWeapon(item.weapon, item);
  };
  if ($("#equip-preview")) $("#equip-preview").onclick = () => equip(item);
}
function renderShop() {
  let items;
  if (shopTab === "all")
    items = [
      skinById("Plasma AR:THE LAST ARTIFACT"),
      ...dailyOffers(state.shopEpoch).slice(0, 7),
    ];
  else if (shopTab === "daily") items = dailyOffers(state.shopEpoch);
  else if (shopTab === "seasonal")
    items = skins.filter((s) => s.collection === "ASCENSION").slice(0, 12);
  else
    items = skins
      .filter((s) => s.rarity.toLowerCase() === shopTab && !s.passOnly)
      .slice(0, 16);
  $("#shop-grid").innerHTML = items.map(card).join("");
  bindCards($("#shop-grid"));
  if (!$("#cases-section")) renderCases();
}
function renderInventory() {
  if (["charms", "titles", "backgrounds"].includes(inventoryTab)) {
    $("#inventory-grid").innerHTML = state[inventoryTab].length
      ? state[inventoryTab]
          .map(
            (item) =>
              `<article class="cosmetic-card"><span>✧</span><h3>${esc(item)}</h3><button class="card-button" data-cosmetic="${esc(item)}">${(inventoryTab === "titles" ? state.title : inventoryTab === "backgrounds" ? state.background : state.charm) === item ? "EQUIPPED" : "EQUIP"}</button></article>`,
          )
          .join("")
      : '<div class="empty-state">Earn these cosmetics through the RIFT Pass.</div>';
    $$("[data-cosmetic]").forEach(
      (b) =>
        (b.onclick = () => {
          state[
            inventoryTab === "titles"
              ? "title"
              : inventoryTab === "backgrounds"
                ? "background"
                : "charm"
          ] = b.dataset.cosmetic;
          game.setCharm(state.charm);
          commit();
        }),
    );
    return;
  }
  const q = $("#inventory-search").value.toLowerCase(),
    r = $("#inventory-rarity").value,
    sort = $("#inventory-sort").value;
  let items = state.owned
    .slice()
    .reverse()
    .map(skinById)
    .filter(Boolean)
    .filter(
      (s) =>
        (inventoryTab === "all" || s.type === inventoryTab) &&
        (r === "all" || s.rarity === r) &&
        `${s.name} ${s.weapon}`.toLowerCase().includes(q),
    );
  if (sort === "alpha") items.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "duplicates")
    items = items.filter((s) => state.duplicates[s.id] > 0);
  $("#inventory-grid").innerHTML = items.length
    ? items.map(card).join("")
    : '<div class="empty-state"><p class="eyebrow">YOUR PERSONAL ARMORY</p><h3>YOUR NEXT FIND IS OUT THERE.</h3><p>Acquire a cosmetic in the Exchange, or claim earned Pass rewards.</p><button class="button primary" data-page="shop">VISIT THE EXCHANGE ↗</button></div>';
  bindCards($("#inventory-grid"));
}
function renderArchive() {
  const q = $("#skin-search").value.toLowerCase(),
    w = $("#weapon-filter").value,
    r = $("#rarity-filter").value,
    c = $("#collection-filter").value,
    sort = $("#archive-sort").value;
  const source = $("#source-filter").value;
  const items = skins.filter(
    (s) =>
      (source === "all" ||
        (source === "case" && s.rarity !== "Unobtainable" && !s.passOnly) ||
        (source === "pass" && s.passOnly) ||
        (source === "retired" && s.rarity === "Unobtainable")) &&
      `${s.name} ${s.weapon} ${s.collection}`.toLowerCase().includes(q) &&
      (w === "all" || s.type === w || s.weapon === w) &&
      (r === "all" || s.rarity === r) &&
      (c === "all" || s.collection === c),
  );
  items.sort((a, b) =>
    sort === "rarity"
      ? rarity.indexOf(b.rarity) - rarity.indexOf(a.rarity)
      : sort === "weapon"
        ? a.weapon.localeCompare(b.weapon)
        : a.name.localeCompare(b.name),
  );
  $("#archive-grid").innerHTML = items
    .map(
      (s) =>
        `<button class="skin-row" data-skin="${esc(s.id)}" style="--art:${colors[s.rarity]}"><span class="skin-glyph">${collections.find((c) => c.name === s.collection)?.symbol || "◇"}</span><span class="skin-row-copy"><small>${esc(s.weapon)} · ${s.collection}</small><b>${esc(s.name)}${own(s.id) ? " ✓" : ""}</b><i style="color:${colors[s.rarity]}">${s.rarity.toUpperCase()} // ${own(s.id) ? "OWNED" : "LOCKED"}</i></span></button>`,
    )
    .join("");
  $$("[data-skin]").forEach(
    (b) => (b.onclick = () => showSkin(skinById(b.dataset.skin))),
  );
  $("#milestone-list").innerHTML =
    "<small>COLLECTION MILESTONES</small>" +
    [
      ["first", "First skin"],
      ["galaxy", "10 Galaxy skins · Galaxy title"],
      ["mythical", "25 Mythicals · Collector badge"],
      ["weapon", "Complete a weapon · Master inspection"],
      ["contraband", "All Contraband · Profile showcase"],
      ["hundred", "100 skins · Archivist"],
    ]
      .map(
        ([id, t]) => `<p>${state.milestones.includes(id) ? "✓" : "◇"} ${t}</p>`,
      )
      .join("");
}
function renderPass() {
  const tier = Math.min(100, Math.floor(state.xp / 1000));
  $("#pass-level").textContent = String(tier).padStart(2, "0");
  $("#xp-text").textContent = `${state.xp % 1000} / 1,000 XP`;
  $("#pass-bar").style.width = `${(state.xp % 1000) / 10}%`;
  $("#premium-pass").textContent = state.premium
    ? "PREMIUM ACTIVE"
    : "UNLOCK PREMIUM · ✦ 1,500";
  $("#premium-pass").disabled = state.premium;
  $("#tier-track").innerHTML = Array.from({ length: 100 }, (_, i) => {
    const t = i + 1,
      r = tierReward(t),
      claimed = state.claimed.includes(t),
      premium = t % 5 === 0,
      ready = state.xp >= t * 1000 && (!premium || state.premium);
    return `<article class="tier-card ${premium ? "premium" : ""} ${ready && !claimed ? "claimable" : ""}"><small>${String(t).padStart(2, "0")} // ${premium ? "✦ PREMIUM" : "FREE"}</small><span class="tier-icon">${r.kind === "skin" ? "⌁" : r.kind === "coins" ? "◈" : "✧"}</span><b>${esc(r.label)}</b><button class="card-button" data-tier="${t}" ${claimed || !ready ? "disabled" : ""}>${claimed ? "CLAIMED" : ready ? "CLAIM" : premium && !state.premium ? "PREMIUM LOCK" : "EARN XP"}</button></article>`;
  }).join("");
  $$("[data-tier]").forEach(
    (b) =>
      (b.onclick = () => {
        if (guard(() => claimTier(state, +b.dataset.tier))) {
          commit();
          toast("Pass reward claimed.");
        }
      }),
  );
}
function renderProfile() {
  let career = $("#arena-career");
  if (!career) {
    career = document.createElement("div");
    career.id = "arena-career";
    career.className = "arena-career";
    $("#profile-custom").before(career);
  }
  const stats = state.arenaStats;
  career.innerHTML = `BOT ARENA // <b>${stats.matches} MATCHES</b><b>${stats.wins} WINS</b><b>${stats.kills} K / ${stats.deaths} D</b>`;
  $("#profile-name").textContent = state.name;
  $("#profile-level").textContent = String(levelOf(state)).padStart(2, "0");
  $("#profile-xp").style.width = `${(state.xp % 1000) / 10}%`;
  $("#stat-kills").textContent = String(state.kills).padStart(3, "0");
  $("#stat-accuracy").textContent =
    (state.shots ? Math.round((state.hits / state.shots) * 100) : 0) + "%";
  $("#stat-skins").textContent = state.owned.length;
  $("#stat-total").textContent = skins.length;
  $("#fav-weapon").textContent = state.favorites.weapon;
  $("#career-xp").textContent = state.xp;
  $(".profile-card>small").textContent = state.title;
  $(".profile-art").style.background =
    state.background === "nexus"
      ? ""
      : `radial-gradient(ellipse,#8a5dbe,#14283c)`;
  $("#profile-custom").innerHTML =
    `<h3>OPERATOR CUSTOMIZATION</h3><label>Title <select id="profile-title">${state.titles.map((t) => `<option ${state.title === t ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label><label>Background <select id="profile-background">${state.backgrounds.map((t) => `<option ${state.background === t ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label><label>Favorite weapon <select id="profile-favorite">${weaponData.map((w) => `<option ${state.favorites.weapon === w.name ? "selected" : ""}>${w.name}</option>`).join("")}</select></label><p>Favorite skin: ${esc(itemName(state.favorites.skin) || "None")}<br>Collection: ${((state.owned.length / skins.length) * 100).toFixed(1)}% · Equipped charm: ${esc(state.charm || "None")}</p>${state.milestones.includes("contraband") ? '<div class="collector-badge">✧ CONTRABAND CURATOR // COMPLETE SHOWCASE</div>' : ""}<div class="showcase-row">${state.owned
      .map(skinById)
      .filter((s) => s.rarity === "Contraband")
      .slice(0, 4)
      .map(
        (s) =>
          `<button class="showcase-item" data-showcase="${esc(s.id)}">${image(s)}${esc(s.name)}</button>`,
      )
      .join("")}</div>`;
  $("#profile-title").onchange = (e) => {
    state.title = e.target.value;
    commit();
  };
  $("#profile-background").onchange = (e) => {
    state.background = e.target.value;
    commit();
  };
  $("#profile-favorite").onchange = (e) => {
    state.favorites.weapon = e.target.value;
    commit();
  };
  $$("[data-showcase]").forEach(
    (b) => (b.onclick = () => showSkin(skinById(b.dataset.showcase))),
  );
  $("#profile-history").innerHTML =
    '<h3>TRANSACTION & REWARD HISTORY</h3><div class="history-list">' +
    state.history
      .slice()
      .reverse()
      .slice(0, 30)
      .map(
        (h) =>
          `<p><small>${new Date(h.time).toLocaleString()}</small> ${esc(h.text)}</p>`,
      )
      .join("") +
    "</div>";
}
function renderTrade() {
  const eligible = state.owned
    .map(skinById)
    .filter((s) => s.rarity !== "Unobtainable");
  $("#trade-content").innerHTML =
    `<div class="trade-banner"><span class="sim-avatar">N</span><div><p class="eyebrow">FICTIONAL OPERATOR // NOVA-07</p><h3>EXCHANGE A NEW SIGNAL.</h3><p>Items lock before final confirmation. Retired rewards are protected.</p></div><button id="trade-invite" class="button primary" ${eligible.length ? "" : "disabled"}>SIMULATED INVITATION</button></div>${eligible.length ? "" : "<p>Acquire a tradable skin in the shop to begin.</p>"}<h3>SIMULATED TRADE HISTORY</h3>${state.tradeHistory
      .slice()
      .reverse()
      .map((h) => `<p>${esc(h.text)}</p>`)
      .join("")}`;
  $("#trade-invite").onclick = () => {
    const offered = eligible[0],
      requested =
        skins.find((s) => s.rarity === offered.rarity && !own(s.id)) ||
        skins.find((s) => s.rarity === "Rare");
    trade = new SimulatedTrade(state, offered.id, requested.id);
    modal(
      `<p class="eyebrow">SIMULATED INVITATION // NOVA-07</p><h3>NOVA WANTS TO TRADE.</h3><p>This fictional operator offers ${esc(requested.name)}. Review and select your item before locking the trade.</p><button class="button primary" id="accept-trade">ACCEPT INVITATION</button><button class="button ghost" id="cancel-trade">DECLINE</button>`,
    );
    $("#accept-trade").onclick = () => {
      trade.accept();
      tradeSelect();
    };
    $("#cancel-trade").onclick = cancelTrade;
  };
}
function cancelTrade() {
  trade?.cancel();
  closeModal();
  toast("Simulated trade cancelled.");
}
function tradeSelect() {
  const offered = skinById(trade.offered),
    requested = skinById(trade.requested);
  modal(
    `<p class="eyebrow">SIMULATED TRADE // SELECT ITEMS</p><h3>REVIEW YOUR EXCHANGE.</h3><div class="trade-previews"><div>${image(offered)}<b>YOU GIVE: ${esc(offered.name)}</b></div><div>${image(requested)}<b>YOU RECEIVE: ${esc(requested.name)}</b></div></div><select id="trade-item">${state.owned
      .map(skinById)
      .filter((s) => s.rarity !== "Unobtainable")
      .map(
        (s) =>
          `<option value="${esc(s.id)}" ${s.id === trade.offered ? "selected" : ""}>${esc(s.weapon)} / ${esc(s.name)}</option>`,
      )
      .join(
        "",
      )}</select><button id="trade-lock" class="button primary">LOCK ITEMS & REVIEW</button><button id="cancel-trade" class="button ghost">CANCEL</button>`,
  );
  $("#trade-item").onchange = (e) => {
    trade.select(e.target.value);
    tradeSelect();
  };
  $("#cancel-trade").onclick = cancelTrade;
  $("#trade-lock").onclick = () => {
    if (
      guard(() => {
        trade.lock();
        return true;
      })
    )
      tradeFinal();
  };
}
function tradeFinal() {
  modal(
    `<p class="eyebrow">SIMULATED TRADE // ITEMS LOCKED</p><h3>FINAL CONFIRMATION.</h3><p>Give: <b>${esc(itemName(trade.offered))}</b><br>Receive: <b>${esc(itemName(trade.requested))}</b><br>Items cannot change during this confirmation.</p><button id="trade-confirm" class="button primary">CONFIRM SIMULATED TRADE</button><button id="cancel-trade" class="button ghost">CANCEL</button>`,
  );
  $("#cancel-trade").onclick = cancelTrade;
  $("#trade-confirm").onclick = () => {
    if (
      guard(() => {
        trade.confirm();
        return true;
      })
    ) {
      game.setSkin(skinById(state.equipped[game.weapon]));
      commit();
      closeModal();
      toast("Simulated trade completed.");
    }
  };
}
function renderCurrent() {
  header();
  if (currentPage === "shop") renderShop();
  if (currentPage === "inventory") renderInventory();
  if (currentPage === "collection") renderArchive();
  if (currentPage === "pass") renderPass();
  if (currentPage === "profile") renderProfile();
  if (currentPage === "trade") renderTrade();
}
function navigate(page) {
  if (page === "arena") {
    arenaSetup();
    return;
  }
  if (page === "practice") {
    startSession(true);
    return;
  }
  if (page === "armory") {
    picker();
    return;
  }
  if (!$("#page-" + page)) return;
  if (session) endSession();
  currentPage = page;
  $$(".page").forEach((p) =>
    p.classList.toggle("active", p.id === "page-" + page),
  );
  $$(".nav-item").forEach((b) =>
    b.classList.toggle("active", b.dataset.page === page),
  );
  renderCurrent();
}
function startSession(range) {
  closeModal();
  document.body.classList.remove("in-arena");
  $("#arena-hud").classList.add("hidden");
  session = true;
  game.setRange(range);
  if (range) resetStats();
  document.body.classList.add("in-session");
  $("#game-hud").classList.remove("hidden");
  $("#game-hud .hud-top .eyebrow").textContent = range
    ? "PRACTICE // NEXUS RANGE"
    : "NEXUS // EXPLORATION";
  $(".hud-bottom").classList.toggle("hidden", !range);
  updateWeaponHUD();
  $("#pause-armory").classList.toggle("hidden", !range);
  game.lock();
  toast(
    game.touch ? "Left stick to move · Swipe to look" : range
      ? "WASD move · R reload · Q armory · ESC pause"
      : "Explore the Nexus. Press E at terminals to interact.",
  );
}
function endSession() {
  session = false;
  header();
  game.unlock();
  game.setRange(false);
  game.setSkin(skinById(state.equipped[game.weapon]));
  game.exploring = false;
  document.body.classList.remove("in-session");
  document.body.classList.remove("in-arena");
  $("#arena-hud").classList.add("hidden");
  $("#game-hud").classList.add("hidden");
  $("#session-pause").classList.add("hidden");
  $("#weapon-picker").classList.add("hidden");
  $("#toast").classList.remove("show");
  drillEnd = 0;
}
function updateWeaponHUD() {
  const w = game.cfg;
  $("#weapon-name-hud").textContent = w.name.toUpperCase();
  $(".weapon-icon").textContent = Object.keys(weapons).indexOf(w.type) + 1;
  $("#weapon-class-label").textContent = w.type.toUpperCase();
  $(".ammo i").textContent = w.type === "melee" ? "" : "/ " + w.magazine;
  $("#ammo-count").textContent =
    w.type === "melee" ? "∞" : String(game.ammo).padStart(2, "0");
}
function selectWeapon(name, skin) {
  game.setWeapon(name, skin || skinById(state.equipped[name]), state.weaponColors[name] || null);
  game.setCharm(state.charm);
  updateWeaponHUD();
  if (game.inRange) renderPracticeSkins();
  renderWeaponColor();
}
function defaultWeaponColor(name) {
  return name === "Butterfly Knife" ? "#b855ff" : weaponData.find((w) => w.name === name)?.color || "#65efff";
}
function renderWeaponColor() {
  const input = $("#weapon-color");
  if (!input) return;
  input.value = state.weaponColors[game.weapon] || defaultWeaponColor(game.weapon);
}
function picker(type = game.cfg.type) {
  if (!game.inRange) return toast("The full armory is available in practice.");
  game.unlock();
  $("#weapon-picker").classList.remove("hidden");
  renderWeapons(type);
  renderPracticeSkins();
  renderWeaponColor();
}
function renderWeapons(type) {
  $$(".picker-tabs button").forEach((b) =>
    b.classList.toggle("active", b.dataset.class === type),
  );
  $("#weapon-list").innerHTML = weaponData
    .filter((w) => w.type === type)
    .map(
      (w) =>
        `<button class="weapon-option ${w.name === game.weapon ? "selected" : ""}" data-weapon="${w.name}"><img class="weapon-photo" loading="lazy" src="${iconRenderer.icon({ weapon: w.name, id: `weapon-${w.name}` })}" alt="${esc(w.name)} weapon image"><small>${w.type.toUpperCase()} // ${w.model.toUpperCase()}</small><b>${w.name.toUpperCase()}</b><em>${w.damage} DMG · ${w.rpm} RPM<br>${w.reload}s RELOAD · ${w.magazine} MAG</em></button>`,
    )
    .join("");
  $$("[data-weapon]").forEach(
    (b) =>
      (b.onclick = () => {
        selectWeapon(b.dataset.weapon);
        renderWeapons(type);
      }),
  );
}
function renderPracticeSkins() {
  $("#practice-skin").innerHTML =
    '<option value="">STOCK / FIELD ISSUE</option>' +
    skins
      .filter((s) => s.weapon === game.weapon)
      .map(
        (s) =>
          `<option value="${esc(s.id)}" ${game.skin?.id === s.id ? "selected" : ""}>${esc(s.name)} · ${s.rarity}${own(s.id) ? " · OWNED" : " · TEST ONLY"}</option>`,
      )
      .join("");
}
function closePicker() {
  $("#weapon-picker").classList.add("hidden");
  game.lock();
}
function resetStats() {
  game.session = { shots: 0, hits: 0, kills: 0, damage: 0 };
  renderStats();
}
function renderStats() {
  const s = game.session;
  $("#target-count").textContent = String(s.kills).padStart(3, "0");
  $("#hud-accuracy").textContent =
    (s.shots ? Math.round((s.hits / s.shots) * 100) : 0) + "%";
  $("#damage-count").textContent = Math.round(s.damage);
}
const modeNames = {
  tdm: "Team Deathmatch", elimination: "5-Round Elimination",
  elimination7: "First to 7 Rounds",
  control: "Control Point", hardpoint: "Hardpoint", arsenal: "Arsenal",
};
const modeRules = {
  tdm: "Your squad wins with 15 eliminations. Respawn after 3 seconds.",
  elimination: "Best of 5 rounds. Eliminate every player on the other team to win a round. First to 3 round wins takes the match.",
  elimination7: "One life per round. Eliminate the whole other team to win a round. First to 7 round wins takes the match.",
  control: "Hold the center to score each second. A tie in the zone stops scoring. First to 60 wins.",
  hardpoint: "Hold the marked zone to reach 60 points. The zone moves every 20 seconds.",
  arsenal: "Race the leading enemy bot to 8 eliminations. Each elimination advances your weapon.",
};
const mapNames = {
  nexus: "Nexus // Futuristic Orbital Warzone", crossfire: "Meridian // Earth War City",
  pillars: "Whiteout // Arctic Military Outpost", arena: "Tidebreak // Tropical Warzone",
  foundry: "Cinderworks // Futuristic Weapons Foundry", dunes: "Redglass // Desert War Ruins",
  ruins: "Ashen Vale // Earth Wartorn Village",
  relay: "Farpoint // Orbital Shipyard", frontline: "No Man's Land // Frontline",
  canopy: "Greenline // Jungle Outpost",
};
function options(choices, selection) {
  return Object.entries(choices).map(([key, label]) =>
    `<option value="${key}" ${selection === key ? "selected" : ""}>${label}</option>`).join("");
}
function arenaSetup() {
  if (session) endSession();
  modal(`<div class="match-setup">
    <p class="eyebrow">SINGLE PLAYER &nbsp; / &nbsp; TEAM MATCH</p>
    <h3>PLAY VS BOTS</h3>
    <div class="match-config">
      <div class="arena-picker">
        <div class="map-preview">
          <img id="map-thumb" alt="">
          <span id="map-size"></span>
          <button class="prev-map" aria-label="Previous map">‹</button>
          <button class="next-map" aria-label="Next map">›</button>
        </div>
        <label>Map <select id="arena-map">${options(mapNames, state.arenaMap)}</select></label>
      </div>
      <div class="match-rules">
        <label>Game mode <select id="arena-mode">${options(modeNames, state.arenaMode)}</select></label>
        <label>Team size <select id="arena-team-size">${[1,2,3,4,5].map((n) => `<option value="${n}" ${state.arenaTeamSize === n ? "selected" : ""}>${n}v${n}</option>`).join("")}</select></label>
        <p id="mode-rules"></p>
        <label>Bot difficulty <select id="bot-difficulty">${options({
          recruit: "Recruit", operative: "Operative", veteran: "Veteran",
        }, state.botDifficulty)}</select></label>
      </div>
    </div>
    <div class="arena-loadout">${Object.entries(weapons).map(([category, names], i) =>
      `<label><span><b>0${i+1}</b> ${category}</span>
        <select id="arena-${category}">${names.map((name) =>
          `<option ${state.loadout[category] === name ? "selected" : ""}>${name}</option>`).join("")}</select>
      </label>`).join("")}
    </div>
    <div class="arsenal-kit" hidden>${weapons.primary.slice(0, 8).map((name, i) =>
      `<span>${i + 1} &nbsp; ${name}</span>`).join("")}</div>
    <div class="launch-row">
      <p id="team-size-summary"><strong class="cyan-team">You + 2 allied bots</strong> vs <strong class="ember-team">3 enemy bots</strong></p>
      <button class="button primary" id="start-bot-match">START MATCH <b>→</b></button>
    </div></div>`);
  const maps = $("#arena-map"), mode = $("#arena-mode"), teamSize = $("#arena-team-size");
  function showDimensions() {
    const side = Math.round(mapExtent(maps.value,Number(teamSize.value))*2);
    $("#map-size").textContent = side + " × " + side + " m";
  }
  maps.onchange = () => {
    showDimensions();
    $("#map-thumb").src = assetUrl("maps/" + maps.value + ".webp");
    $("#map-thumb").alt = mapNames[maps.value] + " arena";
  };
  for (const [selector, step] of [[".prev-map", -1], [".next-map", 1]]) {
    $(selector).onclick = () => {
      maps.selectedIndex = (maps.selectedIndex + maps.length + step) % maps.length;
      maps.onchange();
    };
  }
  mode.onchange = () => {
    $("#mode-rules").textContent = modeRules[mode.value];
    $(".arena-loadout").hidden = mode.value === "arsenal";
    $(".arsenal-kit").hidden = mode.value !== "arsenal";
  };
  teamSize.onchange = () => {
    showDimensions();
    const n = Number(teamSize.value);
    const allies = n > 1 ? ` + ${n - 1} allied ${n === 2 ? "bot" : "bots"}` : "";
    $("#team-size-summary").innerHTML = `<strong class="cyan-team">You${allies}</strong> vs <strong class="ember-team">${n} enemy ${n === 1 ? "bot" : "bots"}</strong>`;
  };
  maps.onchange();
  mode.onchange();
  teamSize.onchange();
  $("#start-bot-match").onclick = () => {
    state.arenaMode = mode.value;
    state.botDifficulty = $("#bot-difficulty").value;
    state.arenaMap = maps.value;
    state.arenaTeamSize = Number(teamSize.value);
    for (const category of Object.keys(weapons))
      state.loadout[category] = $("#arena-" + category).value;
    persist();
    startBotMatch();
  };
}
function startBotMatch() {
  if (game.inArena) endSession();
  closeModal();
  session = true;
  drillEnd = 0;
  resetStats();
  game.startArena({ difficulty: state.botDifficulty, map: state.arenaMap, mode: state.arenaMode, teamSize: state.arenaTeamSize });
  selectWeapon(game.arena.mode === "arsenal" ? weapons.primary[0] : state.loadout.primary);
  document.body.classList.add("in-session", "in-arena");
  $("#game-hud").classList.remove("hidden");
  $("#arena-hud").classList.remove("hidden");
  $(".hud-bottom").classList.remove("hidden");
  $("#pause-armory").classList.add("hidden");
  $("#arena-board").classList.add("hidden");
  $("#game-hud .hud-top .eyebrow").textContent = mapNames[state.arenaMap];
  $("#toast").classList.remove("show");
  renderArenaHUD();
  game.lock();
}
function renderArenaHUD() {
  if (game.inArena && !game.arena.finished)
    drawArenaHUD(game, modeNames[game.arena.mode]);
}
function matchFinished(result) {
  state.arenaStats.matches++;
  if (result.won) state.arenaStats.wins++;
  state.arenaStats.kills += result.kills;
  state.arenaStats.deaths += result.deaths;
  const xp = 100 + result.kills * 30 + (result.won ? 150 : 0),
    coins = 100 + result.kills * 15 + (result.won ? 300 : 0);
  state.xp += xp;
  state.coins += coins;
  const completed = completeMatch(state, result);
  const bonus = completed.reduce((n, goal) => n + goal.xp, 0);
  const individual = result.mode === "arsenal";
  record(state,
    `${modeNames[result.mode]} · ${mapNames[result.map]} · ${result.draw ? "Draw" : result.won ? "Won" : "Lost"} · ${result.score[0]}–${result.score[1]} · ${result.kills} K / ${result.deaths} D · +${xp + bonus} XP · +${coins} gold`,
    "match",
  );
  commit();
  game.sound.tone(result.won ? 330 : 420, .7, "triangle", result.won ? 880 : 175);
  $("#toast").classList.remove("show");
  modal(
    `<p class="eyebrow">${mapNames[result.map].toUpperCase()} / ${modeNames[result.mode].toUpperCase()} / ${result.difficulty.toUpperCase()}</p>
    <h3>${result.draw ? "DRAW" : result.won ? "VICTORY. SIGNAL SECURED." : "DEFEAT. REENTER THE RIFT."}</h3>
    <div class="match-final-score">
      <span class="cyan-team">${individual ? "YOU" : "CYAN"} ${result.score[0]}</span>
      <span class="ember-team">${result.score[1]} ${individual ? result.arsenalLeader : "EMBER"}</span>
    </div>
    <p>${result.kills} eliminations &nbsp; / &nbsp; ${result.deaths} deaths &nbsp; / &nbsp; ${Math.round(result.damage)} damage</p>
    <div class="earned">+${xp + bonus} XP &nbsp; · &nbsp; +${coins} GOLD</div>
    ${completed.map((g) => `<p>✓ ${g.label} &nbsp; · &nbsp; +${g.xp} XP included</p>`).join("")}
    <div class="result-actions"><button id="rematch-bots" class="button primary">PLAY AGAIN</button>
    <button id="change-match" class="button ghost">CHANGE MATCH</button>
    <button id="results-hub" class="button ghost">RETURN TO LOBBY</button></div>`,
  );
  $("#modal .modal-close").hidden = true;
  $("#rematch-bots").onclick = startBotMatch;
  $("#change-match").onclick = () => {
    endSession();
    closeModal();
    arenaSetup();
  };
  $("#results-hub").onclick = () => {
    endSession();
    closeModal();
    navigate("home");
  };
}
function renderCases() {
  const sec = document.createElement("section");
  sec.id = "cases-section";
  sec.innerHTML =
    '<div class="page-heading"><div><p class="eyebrow">PUBLISHED ODDS // FICTIONAL CURRENCY</p><h2>SKIN <span>CASES</span></h2></div></div><div class="product-grid" id="case-grid"></div>';
  $("#page-shop").appendChild(sec);
  $("#case-grid").innerHTML = cases
    .map(
      (c) =>
        `<article class="product-card"><div class="product-art" style="--art:${c.color}">${image(c)}</div><div class="card-copy"><h3>${c.name}</h3><div class="card-foot"><span class="price">${money(c.price)}</span><button class="card-button" data-case="${c.id}">VIEW ODDS</button></div></div></article>`,
    )
    .join("");
  $$("[data-case]").forEach(
    (b) => (b.onclick = () => caseDialog(cases[+b.dataset.case])),
  );
}
function caseDialog(c) {
  modal(
    `<p class="eyebrow">${c.name.toUpperCase()} // PUBLISHED ODDS</p><h3>ANOTHER WORLD AWAITS.</h3><div id="case-preview" class="live-preview compact"></div><div class="odds-list">${c.odds.map((n, i) => `<div><span style="color:${colors[rarity[i]]}">${rarity[i]}</span><b>${n}%</b></div>`).join("")}<div class="odds-total"><span>TOTAL</span><b>100%</b></div></div><p>Each item within a rarity is equally likely. Duplicates are retained. Retired and Battle Pass exclusive items are excluded. Browser crypto randomness selects rewards; exact samples are saved in history.</p><button id="case-confirm" class="button primary">OPEN · ${money(c.price)}</button><button id="case-pool" class="button ghost">VIEW REWARD POOL</button>`,
  );
  preview.mount($("#case-preview"), c);
  $("#case-pool").onclick = () => {
    closeModal();
    navigate("collection");
    $("#rarity-filter").value = "all";
    $("#skin-search").value = "";
    $("#collection-filter").value = "all";
    $("#weapon-filter").value = "all";
    $("#source-filter").value = "case";
    renderArchive();
    toast("Showing the exact eligible case pool, grouped by published rarity.");
  };
  $("#case-confirm").onclick = () => {
    const result = guard(() => openCase(state, c));
    if (!result) return;
    caseBusy = true;
    persist();
    $("#case-confirm").disabled = true;
    $("#case-pool").disabled = true;
    $("#modal .modal-close").disabled = true;
    preview.openCase();
    $("#case-confirm").textContent = "BREACHING THE SIGNAL…";
    const roulette = document.createElement("div");
    roulette.className = "roulette";
    roulette.innerHTML =
      '<div class="roulette-track">' +
      Array.from({ length: 32 }, (_, i) => {
        const s =
          i === 29
            ? result.item
            : skins[(result.item.seed + i * 37) % skins.length];
        return `<span style="color:${colors[s.rarity]}">${esc(s.name)}</span>`;
      }).join("") +
      "</div>";
    $("#case-preview").after(roulette);
    requestAnimationFrame(
      () =>
        (roulette.querySelector(".roulette-track").style.transform =
          `translateX(${roulette.clientWidth / 2 - 4425}px)`),
    );
    setTimeout(() => {
      caseBusy = false;
      modal(
        `<div class="case-reveal"><p class="eyebrow">SIGNAL REVEALED // ${c.name.toUpperCase()}</p><div id="reward-preview" class="live-preview" style="--art:${colors[result.item.rarity]}"></div><p style="color:${colors[result.item.rarity]}">${result.item.rarity.toUpperCase()}</p><h3>${esc(result.item.name)}</h3><p>${esc(result.item.weapon)} // ${result.item.collection}<br>Roll: ${(result.roll * 100).toFixed(6)} / 100<br>${state.duplicates[result.item.id] ? "Duplicate retained in your inventory." : "Added to your collection."}</p><button class="button primary" id="equip-drop">EQUIP REWARD</button><button class="button ghost" id="continue-drop">CONTINUE</button></div>`,
      );
      preview.mount($("#reward-preview"), result.item);
      $("#equip-drop").onclick = () => {
        equip(result.item);
        closeModal();
      };
      $("#continue-drop").onclick = closeModal;
      commit();
    }, 3800);
  };
}
function controls() {
  if (game.touch) {
    modal(`<p class="eyebrow">TOUCH</p><h3>CONTROLS</h3><p>Move with the left stick. Push all the way to sprint. Swipe the right side to look. Drag on the fire button to aim while firing.</p><p>Tap the medkit for 35 HP or hold it for 3 seconds for a full heal. Rally calls allied bots to your position for 8 seconds.</p>`);
    return;
  }
  const pairs = [
    ["W A S D", "Move"], ["Shift", "Sprint"], ["Space", "Jump"],
    ["Look", game.dragLook ? "Drag with the right mouse button or use arrow keys" : "Move the mouse"],
    ["C / Ctrl", "Crouch"], ["Shift + Ctrl", "Slide while sprinting"],
    ["Mouse 1 / 2", "Fire or deploy / aim"], ["R", "Reload"], ["I", "Inspect"],
    ["1–4 / Wheel", "Change slot"], ["F", "Tap to heal 35 HP, hold 3s for full health"],
    ["E", "Interact in the hub or range"], ["Q", "Practice armory and drill"],
    ["G", "Rally allied bots at your location for 8s"], ["Tab", "Hold for scoreboard"], ["Esc", "Pause or release mouse"],
  ];
  modal(`<p class="eyebrow">KEYBOARD & MOUSE</p><h3>CONTROLS</h3>
    <div class="keys-list">${pairs.map(([key, action]) => `<kbd>${key}</kbd><span>${action}</span>`).join("")}</div>`);
}
function settings(paused = false) {
  const { quality, sensitivity, volume, fov, adaptive } = state.settings;
  const slider = (key, title, value, min, max, step) =>
    `<label class="setting-control">${title}
      <input id="${key}" type="range" min="${min}" max="${max}" step="${step}" value="${value}">
      <output for="${key}"></output>
    </label>`;
  modal(`<p class="eyebrow">RIFT / SYSTEM</p><h3>SETTINGS</h3>
    <div class="settings-group">
      <label class="setting-control">Graphics
        <select id="quality">${options({low:"Low", medium:"Medium", high:"High", ultra:"Ultra"}, quality)}</select>
      </label>
      <label class="setting-control">Adaptive resolution <input id="adaptive" type="checkbox" ${adaptive ? "checked" : ""}></label>
      ${slider("fov", "Field of view", fov, 60, 95, 1)}
      ${slider("sensitivity", game.touch ? "Look sensitivity" : "Mouse sensitivity", sensitivity, .2, 3, .1)}
      ${slider("volume", "Volume", volume, 0, 1, .05)}
    </div>
    <button id="save-settings" class="button primary">SAVE SETTINGS</button>
    <details class="save-options" ${paused ? "hidden" : ""}>
      <summary>Local save &amp; test currency</summary>
      <p>Your progress is saved in this browser. Importing replaces your current save.</p>
      <div class="modal-actions"><button id="export-save" class="button ghost">EXPORT SAVE</button>
      <button id="import-save" class="button ghost">IMPORT SAVE</button>
      <button id="test-currency" class="button ghost">ADD TEST CURRENCY</button></div>
      <input id="save-file" class="hidden" type="file" accept="application/json">
      <p><small>All currency is fictional. Test grants appear in your history.</small></p>
    </details>`);
  for (const input of $$('.setting-control input[type="range"]')) {
    input.oninput = () => {
      const n = Number(input.value);
      input.nextElementSibling.value = input.id === "volume" ? Math.round(n * 100) + "%"
        : input.id === "fov" ? n + "°" : n.toFixed(1) + "×";
    };
    input.oninput();
  }
  $("#save-settings").onclick = () => {
    state.settings = {
      quality: $("#quality").value,
      fov: Number($("#fov").value),
      adaptive: $("#adaptive").checked,
      volume: +$("#volume").value,
      sensitivity: +$("#sensitivity").value,
    };
    game.applySettings(state.settings);
    persist();
    closeModal();
    toast("Settings saved.");
  };
  $("#test-currency").onclick = () => {
    state.coins += TEST_BALANCE.coins;
    state.crystals += TEST_BALANCE.crystals;
    record(state, "Development test currency grant");
    persist();
    toast("Test currency added.");
  };
  $("#export-save").onclick = () => {
    const a = document.createElement("a"),
      url = URL.createObjectURL(
        new Blob([JSON.stringify(state, null, 2)], {
          type: "application/json",
        }),
      );
    a.href = url;
    a.download = "rift-save-v2.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  $("#import-save").onclick = () => $("#save-file").click();
  $("#save-file").onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > 2e6) return toast("Save file is too large.");
    try {
      const data = JSON.parse(await f.text());
      if (data.version !== 2) throw Error("Unsupported save version.");
      state = validateSave(data);
      game.masterInspect = state.milestones.includes("weapon");
      game.applySettings(state.settings);
      game.setCharm(state.charm);
      game.setSkin(skinById(state.equipped[game.weapon]));
      commit();
      closeModal();
      toast("Save imported.");
    } catch (e) {
      toast("Could not import: " + e.message);
    }
  };
}
function wire() {
  $("#play-bots").onclick = arenaSetup;
  $("#featured-preview").onclick = () => showSkin(skinById("Plasma AR:THE LAST ARTIFACT"));
  $("#missions").onclick = missions;
  $("#controls-button").onclick = controls;
  $("#pause-controls").onclick = controls;
  $("#pause-settings").onclick = () => settings(true);
  const full = $("#fullscreen-button");
  full.hidden = !document.fullscreenEnabled;
  full.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { toast("Fullscreen unavailable in this browser."); }
  };
  document.addEventListener("fullscreenchange", () => {
    full.querySelector("span").textContent = document.fullscreenElement ? "Exit fullscreen" : "Fullscreen";
  });
  $("#embers").innerHTML = Array.from({ length: 42 }, (_, i) =>
    `<i style="left:${(i*13.2)%100}%;bottom:${(i*23)%78}%;animation-delay:-${i*0.41}s;animation-duration:${4+i%6}s"></i>`
  ).join("");
  document.body.addEventListener("click", (e) => {
    const b = e.target.closest("[data-page]");
    if (b) {
      e.preventDefault();
      navigate(b.dataset.page);
    }
  });
  $(".brand").onclick = (e) => {
    e.preventDefault();
    navigate("home");
  };
  $("#enter-range").onclick = () => startSession(true);
  $("#explore").onclick = () => startSession(false);
  $("#exit-range").onclick = () => {
    endSession();
    navigate("home");
  };
  $("#settings-button").onclick = () => settings();
  $("#resume-session").onclick = () => game.lock();
  $("#pause-hub").onclick = () => {
    endSession();
    navigate("home");
  };
  $("#pause-armory").onclick = () => picker();
  $("#close-picker").onclick = closePicker;
  $("#weapon-color").oninput = (e) => {
    state.weaponColors[game.weapon] = e.target.value;
    game.setWeaponColor(e.target.value);
    persist(false);
  };
  $("#reset-weapon-color").onclick = () => {
    delete state.weaponColors[game.weapon];
    game.setWeaponColor(null);
    renderWeaponColor();
    persist();
    toast("Default weapon color restored.");
  };
  $$(".picker-tabs button").forEach(
    (b) => (b.onclick = () => renderWeapons(b.dataset.class)),
  );
  $("#practice-skin").onchange = (e) => {
    game.setSkin(skinById(e.target.value));
    updateWeaponHUD();
  };
  $("#reset-stats").onclick = () => {
    resetStats();
    toast("Session stats reset.");
  };
  $("#start-drill").onclick = () => {
    resetStats();
    drillEnd = game.playTime + 60;
    drillKills = 0;
    closePicker();
  };
  for (const id of [
    "skin-search",
    "weapon-filter",
    "rarity-filter",
    "collection-filter",
    "archive-sort",
    "source-filter",
  ])
    $("#" + id).addEventListener(
      id === "skin-search" ? "input" : "change",
      renderArchive,
    );
  for (const id of ["inventory-search", "inventory-rarity", "inventory-sort"])
    $("#" + id).addEventListener(
      id === "inventory-search" ? "input" : "change",
      renderInventory,
    );
  $("#shop-tabs").onclick = (e) => {
    const b = e.target.closest(".tab");
    if (!b) return;
    shopTab = b.dataset.filter;
    $$("#shop-tabs .tab").forEach((t) => t.classList.toggle("active", t === b));
    renderShop();
  };
  $("#inventory-tabs").onclick = (e) => {
    const b = e.target.closest(".tab");
    if (!b) return;
    inventoryTab = b.dataset.filter;
    $$("#inventory-tabs .tab").forEach((t) =>
      t.classList.toggle("active", t === b),
    );
    renderInventory();
  };
  $("#claim-pass").onclick = () => {
    let count = 0;
    for (let t = 1; t <= 100; t++)
      if (
        state.xp >= t * 1000 &&
        !state.claimed.includes(t) &&
        (t % 5 || state.premium)
      ) {
        claimTier(state, t);
        count++;
      }
    commit();
    toast(
      count
        ? `${count} rewards claimed.`
        : "Earn XP by hitting targets in practice.",
    );
  };
  $("#earn-xp").onclick = () => startSession(true);
  $("#premium-pass").onclick = () => {
    if (state.premium) return;
    modal(
      '<p class="eyebrow">RIFT PASS // PREMIUM CONFIRMATION</p><h3>CHASE THE AFTERLIGHT.</h3><p>Unlock premium reward claiming for 1,500 Rift Crystals. XP requirements still apply.</p><button class="button primary" id="confirm-premium">UNLOCK · ✦ 1,500</button>',
    );
    $("#confirm-premium").onclick = () => {
      if (state.crystals < 1500) return toast("Insufficient Rift Crystals.");
      state.crystals -= 1500;
      state.premium = true;
      record(state, "Premium pass unlocked · 1500 crystals");
      commit();
      closeModal();
    };
  };
  $("#edit-name").onclick = () => {
    modal(
      `<p class="eyebrow">OPERATOR // IDENTITY</p><h3>EDIT CALLSIGN</h3><input id="name-input" maxlength="16" value="${esc(state.name)}"><button class="button primary" id="save-name">SAVE CALLSIGN</button>`,
    );
    $("#save-name").onclick = () => {
      state.name =
        $("#name-input")
          .value.replace(/[^a-z0-9 _-]/gi, "")
          .trim()
          .toUpperCase() || "PLAYER ONE";
      commit();
      closeModal();
    };
  };
  $("#modal").onclick = (e) => {
    if (e.target.classList.contains("modal-backdrop")) closeModal();
  };
  document.addEventListener("keydown", (e) => {
    if (e.code === "Tab" && game.inArena && game.locked) {
      e.preventDefault();
      $("#arena-board").classList.remove("hidden");
      renderArenaHUD();
    }
    if (e.code === "Tab" && !$("#modal").classList.contains("hidden")) {
      const f = [
        ...$("#modal").querySelectorAll("button:not([disabled]),input,select"),
      ].filter((el) => el.getClientRects().length);
      if (f.length) {
        if (e.shiftKey && document.activeElement === f[0]) {
          e.preventDefault();
          f.at(-1).focus();
        } else if (!e.shiftKey && document.activeElement === f.at(-1)) {
          e.preventDefault();
          f[0].focus();
        }
      }
    }
    if (e.code === "Escape") {
      if (!$("#modal").classList.contains("hidden")) closeModal();
      else if (!$("#weapon-picker").classList.contains("hidden")) {
        e.stopPropagation();
        closePicker();
      }
      return;
    }
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || !session) return;
    if (e.code === "KeyQ" && game.inRange && !e.repeat && $("#modal").classList.contains("hidden")) {
      e.preventDefault();
      if ($("#weapon-picker").classList.contains("hidden")) picker();
      else closePicker();
    }
    if (game.locked && /^Digit[1-4]$/.test(e.code)) {
      if (!game.canAct() || e.repeat || !game.inArena && !game.inRange) return;
      if (game.inArena && game.arena.mode === "arsenal") {
        if (e.code === "Digit1" && game.weapon !== game.arena.arsenalWeapons[game.arena.arsenalKills])
          selectWeapon(
            game.arena.arsenalWeapons[
              Math.min(game.arena.arsenalKills, game.arena.targetScore - 1)
            ],
          );
        return;
      }
      const category = Object.keys(weapons)[+e.code.at(-1) - 1];
      selectWeapon(
        game.inArena ? state.loadout[category] : weapons[category][0],
      );
    }
  });
  window.addEventListener(
    "wheel",
    (e) => {
      if (!game.canAct()) return;
      if (game.locked && game.inArena && game.arena.mode === "arsenal") {
        return;
      } else if (game.locked && game.inArena) {
        const list = Object.values(state.loadout),
          i = list.indexOf(game.weapon);
        selectWeapon(
          list[(i + (e.deltaY > 0 ? 1 : -1) + list.length) % list.length],
        );
      } else if (game.locked && game.inRange) {
        const i = weaponData.findIndex((w) => w.name === game.weapon);
        selectWeapon(
          weaponData[
            (i + (e.deltaY > 0 ? 1 : -1) + weaponData.length) %
              weaponData.length
          ].name,
        );
      }
    },
    { passive: true },
  );
  window.addEventListener("pagehide", () => writeSave(state));
  window.addEventListener("keyup", (e) => {
    if (e.code === "Tab") $("#arena-board").classList.add("hidden");
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      game.unlock();
      game.keys = {};
      game.held = false;
      writeSave(state);
    }
  });
}
try {
  preview = new Preview();
  iconRenderer = new Preview();
  game = new RiftWorld({
    matchEnd: matchFinished,
    upgrade: (name) => selectWeapon(name),
    hurt: (damage, source) => {
      if (source) {
        const angle = Math.atan2(source.x - game.position.x, game.position.z - source.z) + game.yaw;
        $("#damage-direction").style.transform = "rotate(" + angle + "rad)";
      }
      const vignette = $("#damage-vignette");
      vignette?.classList.remove("hurt");
      if (vignette) {
        void vignette.offsetWidth;
        vignette.classList.add("hurt");
      }
    },
    message: toast,
    interact: navigate,
    prompt: (text) => {
      const prompt = game?.touch ? text.replace("[E]", "USE") : text;
      if ($("#use-prompt").textContent !== prompt) $("#use-prompt").textContent = prompt;
    },
    lock: (locked) => {
      $("#session-pause").classList.toggle("hidden", locked || !session || game.arena.finished);
      $("#session-pause p:not(.eyebrow)").textContent = game.dragLook
        ? "Right-drag or use the arrow keys to look. Escape pauses the game."
        : game.touch ? "Tap Resume to continue." : "Resume to capture the mouse.";
      if (!locked) $("#arena-board").classList.add("hidden");
    },
    ammo: (n, reloading) => {
      if (game)
        $("#ammo-count").textContent = reloading
          ? "…"
          : game.cfg.type === "melee"
            ? "∞"
            : String(n).padStart(2, "0");
    },
    shot: () => {
      state.shots++;
      persist(false);
      renderStats();
    },
    hitShot: () => {
      state.hits++;
      persist(false);
      renderStats();
    },
    hit: ({ killed }) => {
      if (game.inRange) state.xp += 3;
      if (killed && game.inRange) {
        state.kills++;
        state.xp += 25;
        if (drillEnd) drillKills++;
        toast("TARGET ELIMINATED · +25 XP");
      }
      persist(false);
      renderStats();
      $(".hit-marker").classList.remove("show");
      void $(".hit-marker").offsetWidth;
      $(".hit-marker").classList.add("show");
    },
  });
  game.masterInspect = state.milestones.includes("weapon");
  game.applySettings(state.settings);
  game.setCharm(state.charm);
  game.setWeapon(game.weapon, skinById(state.equipped[game.weapon]), state.weaponColors[game.weapon] || null);
  addUI();
  wire();
  setupTouch(game);
  header();
  setInterval(() => { if (game.locked && game.inArena) renderArenaHUD(); }, 100);
  setInterval(() => {
    const epoch = today();
    if (state.daily.day !== epoch) {
      state.daily = dailyProgress();
      missionSummary();
      if ($("#mission-play") && !$("#modal").classList.contains("hidden")) missions();
    }
    if (state.shopEpoch !== epoch) {
      state.shopEpoch = epoch;
      persist();
      if (currentPage === "shop") renderShop();
    }
    const secs = Math.ceil(((epoch + 1) * 86400000 - Date.now()) / 1000);
    $("#shop-timer").textContent =
      `${String(Math.floor(secs / 3600)).padStart(2, "0")}:${String(Math.floor((secs % 3600) / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
    if (drillEnd) {
      const remaining = Math.max(0, Math.ceil(drillEnd - game.playTime));
      $("#drill-hud").textContent =
        `ACCURACY DRILL // ${remaining}s // ${drillKills} ELIMINATIONS`;
      if (!remaining) {
        drillEnd = 0;
        const bonus = drillKills * 10;
        state.xp += bonus;
        state.coins += drillKills * 5;
        persist();
        toast(
          `Drill complete: ${drillKills} eliminations · +${bonus} XP · +${drillKills * 5} coins`,
        );
      }
    } else $("#drill-hud").textContent = "";
  }, 250);
} catch (e) {
  console.error(e);
  document.body.innerHTML = `<div class="boot-error" role="alert">
    <h2>RIFT COULD NOT START</h2><p>${esc(e.message)}</p>
    <p>Open RIFT in a browser with WebGL and hardware acceleration enabled. Close other 3D apps, then try again.</p>
    <button type="button" class="button primary">RETRY</button></div>`;
  $(".boot-error button").onclick = () => location.reload();
}
export { game };
