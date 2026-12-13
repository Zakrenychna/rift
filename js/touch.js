// Multi-touch play shares the keyboard action handlers and game timers.
// Pointer capture keeps movement and looking independent of the action buttons.
const controls = [
  ["pause", "Pause", "M8 5v14M16 5v14"],
  ["board", "Hold for scoreboard", "M3 4h18v16H3zM3 9h18M9 9v11M15 9v11"],
  ["armory", "Armory", "M3 7l9-4 9 4v11l-9 4-9-4zM3 7l9 4 9-4M12 11v11"],
  ["jump", "Jump", "M5 12l7-8 7 8M12 4v12M5 20h14"],
  ["duck", "Crouch or slide", "M5 7l7 7 7-7M5 20h14"],
  ["use", "Interact", "M12 3h9v18h-9M3 12h12M10 7l5 5-5 5"],
  ["rally", "Rally allies", "M5 22V3l6-1 6 3 4-1v10l-4 1-6-3-6 1"],
  ["heal", "Medkit", "M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"],
  ["fire", "Fire or deploy", "M12 2a10 10 0 1 0 .01 0M12 8a4 4 0 1 0 .01 0"],
  ["aim", "Toggle zoom", "M12 4a8 8 0 1 0 .01 0M12 1v6m0 10v6M1 12h6m10 0h6"],
  ["reload", "Reload", "M21 11a9 9 0 1 1-3-6l2 2M20 2v6h-6"],
  ["cycle", "Switch slot", "M3 7h17l-4-4M21 17H4l4 4"],
  ["inspect", "Inspect", "M3 12Q12-2 21 12Q12 26 3 12M12 9a3 3 0 1 0 .01 0"],
];
const keys = {
  board: "Tab", armory: "KeyQ", use: "KeyE", jump: "Space",
  duck: "ControlLeft", heal: "KeyF", rally: "KeyG", reload: "KeyR", inspect: "KeyI",
};

function sendKey(code, down) {
  document.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", {
    code, bubbles: true, cancelable: true,
  }));
}

export function setupTouch(game) {
  if (!navigator.maxTouchPoints || !matchMedia("(pointer: coarse)").matches) return;
  game.touch = true;
  const pad = document.createElement("div");
  pad.id = "touch-controls";
  pad.innerHTML = '<div id="touch-stick"><span></span></div>' +
    controls.map(([action, label, path]) =>
      `<button type="button" data-touch="${action}" aria-label="${label}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg></button>`
    ).join("");
  document.body.append(pad);
  document.body.classList.add("touch-enabled");
  const stick = pad.querySelector("#touch-stick");
  const knob = stick.firstElementChild;
  const fingers = new Map();
  const aim = pad.querySelector('[data-touch="aim"]');

  function steer(x, y, radius) {
    const length = Math.hypot(x, y);
    const scale = Math.min(1, radius / (length || 1));
    knob.style.transform = `translate(${x * scale}px,${y * scale}px)`;
    // Dead zone and eight-way movement match the desktop input axes.
    const threshold = Math.max(6, length * 0.38);
    game.keys.KeyW = y < -threshold;
    game.keys.KeyS = y > threshold;
    game.keys.KeyA = x < -threshold;
    game.keys.KeyD = x > threshold;
    game.keys.ShiftLeft = length >= radius * 1.08 && !game.aiming;
    stick.classList.toggle("sprint", game.keys.ShiftLeft);
  }
  function setMode() {
    pad.dataset.mode = game.inArena ? "arena" : game.inRange ? "range" : "hub";
    pad.classList.toggle("arsenal", game.inArena && game.arena.mode === "arsenal");
  }
  function release(e) {
    const finger = fingers.get(e.pointerId);
    if (!finger) return;
    fingers.delete(e.pointerId);
    const { action, button } = finger;
    button?.classList.remove("pressed");
    if (action === "move") {
      steer(0, 0, 1);
      stick.removeAttribute("style");
    }
    if (action === "fire") game.held = false;
    if (action === "heal" && e.type !== "pointerup") game.medkitStarted = null;
    if (keys[action]) sendKey(keys[action], false);
  }
  function reset() {
    for (const pointerId of fingers.keys()) release({ pointerId });
    game.aiming = false;
    aim.setAttribute("aria-pressed", "false");
  }
  const sync = () => {
    if (game.locked) setMode();
    else reset();
  };
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  sync();
  window.addEventListener("resize", reset);
  pad.addEventListener("contextmenu", (e) => e.preventDefault());
  pad.addEventListener("pointerdown", (e) => {
    if (!game.locked || e.button !== 0) return;
    e.preventDefault();
    const button = e.target.closest("button");
    const action = button?.dataset.touch || (e.clientX < innerWidth * 0.38 ? "move" : "look");
    if (action === "pause") return game.unlock();
    if (Array.from(fingers.values()).some((f) => f.action === action)) return;
    const finger = { action, button, x: e.clientX, y: e.clientY };
    fingers.set(e.pointerId, finger);
    pad.setPointerCapture(e.pointerId);
    button?.classList.add("pressed");
    if (action === "move") {
      const rect = stick.getBoundingClientRect();
      finger.radius = rect.width * 0.36;
      if (e.target.closest("#touch-stick")) {
        finger.x = rect.left + rect.width / 2;
        finger.y = rect.top + rect.height / 2;
        steer(e.clientX - finger.x, e.clientY - finger.y, finger.radius);
      } else {
        stick.style.left = (finger.x - rect.width / 2) + "px";
        stick.style.top = (finger.y - rect.height / 2) + "px";
      }
    } else if (action === "fire" && game.canAct()) {
      game.held = true;
      game.shoot();
    } else if (action === "aim" && game.canAct()) {
      game.aiming = !game.aiming;
      aim.setAttribute("aria-pressed", String(game.aiming));
    } else if (action === "cycle" && game.canAct()) {
      const current = ["primary", "secondary", "melee", "utility"].indexOf(game.cfg.type);
      const code = "Digit" + ((current + 1) % 4 + 1);
      sendKey(code, true);
      sendKey(code, false);
    } else if (keys[action]) {
      sendKey(keys[action], true);
      if (action === "use") setMode();
    }
  });
  pad.addEventListener("pointermove", (e) => {
    const finger = fingers.get(e.pointerId);
    if (!game.locked || !finger) return;
    const dx = e.clientX - finger.x, dy = e.clientY - finger.y;
    if (finger.action === "move") {
      steer(dx, dy, finger.radius);
    } else if (finger.action === "look" || finger.action === "fire") {
      const scale = game.sensitivity * (game.aiming ? 0.0029 : 0.0055);
      game.yaw -= dx * scale;
      game.pitch = Math.max(-1.48, Math.min(1.48, game.pitch - dy * scale));
      finger.x = e.clientX;
      finger.y = e.clientY;
    }
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
    pad.addEventListener(event, release);
}
