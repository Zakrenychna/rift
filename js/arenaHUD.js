const $ = (s) => document.querySelector(s);
const cyan = "#54e1ff", red = "#ff5879";
const clock = (s) => Math.floor(Math.ceil(s) / 60) + ":" + String(Math.ceil(s) % 60).padStart(2, "0");

// Draw in world units, with the home spawn to the south. The player arrow
// rotates with the camera. Only a scanner temporarily reveals hidden bots.
function drawMap(game, s) {
  const canvas = $("#radar");
  if (!canvas.clientWidth) return;
  const ctx = canvas.getContext("2d");
  const { arena, position, yaw } = game;
  const [minX,maxX,minZ,maxZ] = arena.bounds;
  const padding=14;
  const scale=Math.min((canvas.width-padding*2)/(maxX-minX),(canvas.height-padding*2)/(maxZ-minZ));
  const offsetX=(canvas.width-(maxX-minX)*scale)/2-minX*scale;
  const offsetY=(canvas.height-(maxZ-minZ)*scale)/2-minZ*scale;
  ctx.setTransform(1,0,0,1,0,0);
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle="#07101de8";ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.setTransform(scale,0,0,scale,offsetX,offsetY);
  // Keep symbols legible in screen pixels on every map size.
  const unit = 2.7 / scale;
  function circle(p, r, color, border) {
    ctx.beginPath();
    ctx.arc(p.x, p.z, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    if (border) {
      ctx.strokeStyle = border;
      ctx.lineWidth = 1.65/scale;
      ctx.stroke();
    }
  }
  ctx.fillStyle = "#c2d2e710";
  const gridStep=Math.max(5,Math.ceil(Math.max(maxX-minX,maxZ-minZ)/8/5)*5);
  for (let x=Math.ceil(minX/gridStep)*gridStep;x<=maxX;x+=gridStep) {
    ctx.fillRect(x,minZ,1/scale,maxZ-minZ);
  }
  for (let z=Math.ceil(minZ/gridStep)*gridStep;z<=maxZ;z+=gridStep) {
    ctx.fillRect(minX,z,maxX-minX,1/scale);
  }
  ctx.strokeStyle="#b8c8d54d";ctx.lineWidth=1.6/scale;
  ctx.strokeRect(minX,minZ,maxX-minX,maxZ-minZ);
  ctx.fillStyle = "#586a7c";
  for (const o of arena.mapObstacles) {
    ctx.fillRect(o.x - o.w, o.z - o.d, 2 * o.w, 2 * o.d);
  }
  ctx.fillStyle = "#b590ff";
  for (const o of arena.dynamicObstacles)
    ctx.fillRect(o.x - o.w, o.z - o.d, 2 * o.w, 2 * o.d);
  if (s.objective) {
    const color = [cyan, red][s.objective.owner] || "#ffd56e";
    circle(s.objective, 5, color + "85", color);
    circle(s.objective, 5 + 5/scale, "#00000000", color);
  }
  for (const p of arena.pickups) {
    if (!p.mesh.visible) continue;
    ctx.save();
    ctx.translate(p.x,p.z);
    ctx.scale(unit,unit);
    ctx.fillStyle = p.color;
    if (p.type === "health") {
      ctx.fillRect(-1.35, -.4, 2.7, .8);
      ctx.fillRect(-.4, -1.35, .8, 2.7);
    } else {
      for (const x of [-1, 0, 1]) ctx.fillRect(x - .32, -1.1, .64, 2.2);
    }
    ctx.restore();
  }
  if (s.rally.remaining) circle(s.rally, 3, "#7fffea55", "#9fffdc");
  const fov = Math.atan(Math.tan(game.camera.fov * Math.PI / 360) * game.camera.aspect);
  for (const bot of arena.bots) {
    if (!bot.active) continue;
    if (bot.team && game.elapsed >= game.scanUntil) {
      const dx = bot.position.x - position.x, dz = bot.position.z - position.z;
      if (s.dead || (-Math.sin(yaw)*dx - Math.cos(yaw)*dz < Math.cos(fov) * Math.hypot(dx, dz))
        || !arena.visible(position, bot.position)) continue;
    }
    circle(bot.position, 1.7*unit, bot.team ? red : cyan, "#050c1c");
  }
  if (s.dead) return;
  ctx.save();
  ctx.translate(position.x, position.z);
  ctx.rotate(-yaw);
  ctx.scale(unit,unit);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 10, -Math.PI/2 - fov, -Math.PI/2 + fov);
  ctx.closePath();
  ctx.fillStyle = "#ffffff26";
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, -3);
  ctx.lineTo(2.1, 2);
  ctx.lineTo(0, 1.2);
  ctx.lineTo(-2.1, 2);
  ctx.closePath();
  ctx.strokeStyle = "#182139";
  ctx.lineWidth = .75;
  ctx.stroke();
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.restore();
}

function objectiveStatus(s, game) {
  const p = s.objective;
  if (p) {
    const label = p.contested ? "Contested" : ["Defend", "Retake"][p.owner] || "Capture";
    const distance = Math.round(Math.hypot(p.x - game.position.x, p.z - game.position.z));
    const rotation = p.rotatesIn ? " · Moves in " + Math.ceil(p.rotatesIn) + "s" : "";
    return label + (distance <= 5 ? " · In zone" : " · " + distance + "m") + rotation;
  }
  if (s.mode === "elimination" || s.mode === "elimination7") {
    const live = (team) => s.bots.filter((b) => b.active && b.team === team).length;
    const rounds = s.mode === "elimination7" ? `Round ${s.roundNumber} · first to 7` : `Round ${s.roundNumber}/5`;
    return `Alive ${live(0) + Number(!s.dead)} vs ${live(1)} · ${rounds} · ${clock(s.roundRemaining)}`;
  }
  if (s.mode === "arsenal") return "Stage " + Math.min(s.kills + 1, s.target) + " / " + s.target;
  return "";
}

function setMarkup(selector, html) {
  const el = $(selector);
  if (el.previousMarkup !== html) {
    el.innerHTML = html;
    el.previousMarkup = html;
  }
}

export function drawArenaHUD(game, modeName) {
  const s = game.arena.snapshot();
  const individual = s.mode === "arsenal";
  drawMap(game, s);
  const status = objectiveStatus(s, game);
  setMarkup("#arena-score", `
    <span class="cyan-team">${individual ? "You" : "Cyan"} <b>${s.score[0]}</b></span>
    <span class="clock"><small>${modeName} · ${s.target}</small>${clock(s.remaining)}</span>
    <span class="ember-team"><b>${s.score[1]}</b> ${individual ? s.arsenalLeader : "Ember"}</span>
    ${status ? `<span class="objective-status">${status}</span>` : ""}`);
  const medkit = game.medkitStarted !== null
    ? "Healing " + Math.min(100, Math.floor((game.elapsed - game.medkitStarted) / 3 * 100)) + "%"
    : game.elapsed < game.medkitReadyAt ? "Heal " + Math.ceil(game.medkitReadyAt - game.elapsed) + "s" : "Heal";
  const rally = s.rally.remaining ? "Regroup " + Math.ceil(s.rally.remaining) + "s" :
    s.rally.cooldown ? "Rally " + Math.ceil(s.rally.cooldown) + "s" : "Rally";
  const hp = Math.ceil(s.health);
  const protection = s.shield && !s.warmup ? "Shield " + Math.ceil(s.shield) + "s" : "";
  setMarkup("#arena-health", `
    <div class="health-numbers"><b>${hp} <i>HP</i></b><small>${protection || s.kills + " K / " + s.deaths + " D"}</small></div>
    <div class="progress"><i style="width:${hp}%"></i></div>
    <div class="squad-actions"><span><kbd>F</kbd> ${medkit}</span><span><kbd>G</kbd> ${rally}</span></div>`);
  $("#arena-health").classList.toggle("critical", hp <= 30);
  setMarkup("#arena-feed", s.feed.filter((f) => s.time - f.time < 6)
    .map((f) => `<p class="${f.team ? "ember-team" : "cyan-team"}">${f.killer} <span>›</span> ${f.victim}</p>`).join(""));
  const message = $("#arena-death");
  message.hidden = !(s.warmup > 0 || s.dead || s.roundReset > 0) || s.finished;
  if (!message.hidden) {
    const allies = s.teamSize > 1 ? ` + ${s.teamSize - 1} allied ${s.teamSize === 2 ? "bot" : "bots"}` : "";
    const teamDescription = `You${allies} / ${s.teamSize} enemy ${s.teamSize === 1 ? "bot" : "bots"}`;
    const [label, count, hint] = s.warmup > 0 ? ["Get ready", s.warmup, teamDescription] :
      s.roundReset > 0 ? [["Round won", "Round lost"][s.roundWinner] || "Draw", s.roundReset, `Round ${s.roundNumber}${s.mode === "elimination" ? "/5" : ""} next`] :
      ["elimination", "elimination7"].includes(s.mode) ? ["Eliminated", null, "Waiting for your squad · " + clock(s.roundRemaining)] :
      ["Eliminated", s.respawn, "Respawning"];
    setMarkup("#arena-death", `<small>${label}</small><b>${count === null ? "" : Math.ceil(count)}</b><p>${hint}</p>`);
  }
  const board = $("#arena-board");
  if (!board.classList.contains("hidden")) {
    const row = (b) => `<div class="scoreboard-row">
      <b class="${b.team ? "ember-team" : "cyan-team"}">${b.name} <small>${b.role}</small></b>
      <span>${b.kills} K / ${b.deaths} D</span>
      <small>${b.active ? Math.ceil(b.hp) + " HP · " + b.state : ["elimination", "elimination7"].includes(s.mode) ? "OUT" : "RESPAWNING"}</small></div>`;
    const player = { name:"YOU", role:"human", kills:s.kills, deaths:s.deaths, hp, state:game.weapon, active:!s.dead };
    setMarkup("#arena-board", `<p class="eyebrow">SINGLE PLAYER / ${s.bots.length} ${s.bots.length === 1 ? "BOT" : "BOTS"} / ${game.arena.skill.toUpperCase()}</p>
      <h3>${modeName}</h3>${[player, ...s.bots].map(row).join("")}`);
  }
}
