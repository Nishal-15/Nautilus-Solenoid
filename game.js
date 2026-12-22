"use strict";

/* =========================================================
   GAME STATES
   ========================================================= */
const GAME_STATES = Object.freeze({
  MENU: "MENU",
  PLAYING: "PLAYING",
  PAUSED: "PAUSED",
  WIN: "WIN",
  LOSE: "LOSE",
});

/* =========================================================
   CONFIG
   ========================================================= */
const CONFIG = {
  WIDTH: 960,
  HEIGHT: 640,
  MAX_DT: 0.05,
  COLORS: {
    bgTop: "#061830",
    bgBottom: "#020812",
    grid: "rgba(72, 168, 255, 0.06)",
    accent: "#4ce6ff",
    warn: "#ffb84d",
    danger: "#ff5c77",
    success: "#5dffb0",
    textPrimary: "#d9eeff",
    textMuted: "#6f92b8",
  },
};

/* =========================================================
   CANVAS SETUP
   ========================================================= */
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

/* =========================================================
   STATE
   ========================================================= */
const state = {
  gameState: GAME_STATES.MENU,
  stateTime: 0,
  time: 0,
  level: 1,
  lastTimestamp: 0,
  running: false,
  debug: {
    showFps: false,
    fps: 0,
    dtMs: 0,
    frameCount: 0,
    fpsTimer: 0,
  },
};

function setGameState(nextState) {
  if (!Object.values(GAME_STATES).includes(nextState)) {
    console.warn(`Invalid gameState: ${nextState}`);
    return;
  }
  if (state.gameState === nextState) return;
  state.gameState = nextState;
  state.stateTime = 0;
}

/* =========================================================
   INPUT
   ========================================================= */
const input = {
  keys: new Set(),
  mouse: {
    x: CONFIG.WIDTH / 2,
    y: CONFIG.HEIGHT / 2,
    down: false,
  },
};

function toCanvasCoords(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * CONFIG.WIDTH,
    y: ((clientY - rect.top) / rect.height) * CONFIG.HEIGHT,
  };
}

function bindInput() {
  window.addEventListener("keydown", (e) => {
    input.keys.add(e.code);
  });

  window.addEventListener("keyup", (e) => {
    input.keys.delete(e.code);
  });

  window.addEventListener("blur", () => {
    input.keys.clear();
    input.mouse.down = false;
  });

  canvas.addEventListener("mousemove", (e) => {
    const pos = toCanvasCoords(e.clientX, e.clientY);
    input.mouse.x = pos.x;
    input.mouse.y = pos.y;
  });

  canvas.addEventListener("mousedown", (e) => {
    if (e.button === 0) {
      input.mouse.down = true;
    }
  });

  window.addEventListener("mouseup", (e) => {
    if (e.button === 0) {
      input.mouse.down = false;
    }
  });
}

/* =========================================================
   UPDATE
   ========================================================= */
function update(dt) {
  state.time += dt;
}

/* =========================================================
   RENDER
   ========================================================= */
function renderBackground() {
  const grad = ctx.createLinearGradient(0, 0, 0, CONFIG.HEIGHT);
  grad.addColorStop(0, CONFIG.COLORS.bgTop);
  grad.addColorStop(1, CONFIG.COLORS.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

  ctx.strokeStyle = CONFIG.COLORS.grid;
  ctx.lineWidth = 1;
  const step = 48;
  ctx.beginPath();
  for (let x = step; x < CONFIG.WIDTH; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, CONFIG.HEIGHT);
  }
  for (let y = step; y < CONFIG.HEIGHT; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(CONFIG.WIDTH, y);
  }
  ctx.stroke();
}

function renderStatus() {
  const cx = CONFIG.WIDTH / 2;
  const cy = CONFIG.HEIGHT / 2;
  const pulse = 0.55 + 0.45 * Math.sin(state.time * 2.5);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy - 18, 52 + pulse * 8, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(76, 230, 255, ${(0.18 + pulse * 0.2).toFixed(3)})`;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = CONFIG.COLORS.textPrimary;
  ctx.font = "600 28px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText("G1331: NAUTILUS SOLENOID", cx, cy - 18);

  ctx.fillStyle = CONFIG.COLORS.textMuted;
  ctx.font = "14px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText("SYSTEM INITIALIZED  ·  960 × 640", cx, cy + 20);
  ctx.restore();
}

function render() {
  renderBackground();
  renderStatus();
}

/* =========================================================
   MAIN LOOP
   ========================================================= */
function loop(timestamp) {
  if (!state.running) return;

  if (state.lastTimestamp === 0) {
    state.lastTimestamp = timestamp;
  }

  const rawDt = (timestamp - state.lastTimestamp) / 1000;
  state.lastTimestamp = timestamp;
  const dt = Math.min(Math.max(rawDt, 0), CONFIG.MAX_DT);

  update(dt);
  render();

  requestAnimationFrame(loop);
}

function init() {
  bindInput();
  state.running = true;
  requestAnimationFrame(loop);
}

init();
