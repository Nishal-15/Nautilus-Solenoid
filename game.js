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

function handleKeyDown(e) {
  if (e.code === "F3") {
    e.preventDefault();
    state.debug.showFps = !state.debug.showFps;
    return;
  }

  if (!e.repeat) {
    if (
      state.gameState === GAME_STATES.MENU &&
      (e.code === "Enter" || e.code === "Space")
    ) {
      e.preventDefault();
      setGameState(GAME_STATES.PLAYING);
    } else if (e.code === "Escape" || e.code === "KeyP") {
      if (state.gameState === GAME_STATES.PLAYING) {
        setGameState(GAME_STATES.PAUSED);
      } else if (state.gameState === GAME_STATES.PAUSED) {
        setGameState(GAME_STATES.PLAYING);
      }
    } else if (
      e.code === "KeyR" &&
      (state.gameState === GAME_STATES.WIN ||
        state.gameState === GAME_STATES.LOSE ||
        state.gameState === GAME_STATES.PAUSED)
    ) {
      setGameState(GAME_STATES.PLAYING);
    }
  }

  input.keys.add(e.code);
}

function bindInput() {
  window.addEventListener("keydown", handleKeyDown);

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
function updateDebugFps(rawDt) {
  state.debug.dtMs = Math.min(rawDt, CONFIG.MAX_DT) * 1000;
  state.debug.frameCount += 1;
  state.debug.fpsTimer += rawDt;

  if (state.debug.fpsTimer >= 0.25) {
    state.debug.fps = Math.round(state.debug.frameCount / state.debug.fpsTimer);
    state.debug.frameCount = 0;
    state.debug.fpsTimer = 0;
  }
}

function update(dt) {
  state.stateTime += dt;

  if (state.gameState === GAME_STATES.PAUSED) {
    return;
  }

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

function renderStateView() {
  const cx = CONFIG.WIDTH / 2;
  const cy = CONFIG.HEIGHT / 2;
  const pulse = 0.55 + 0.45 * Math.sin(state.time * 2.5);

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  if (state.gameState === GAME_STATES.MENU) {
    ctx.beginPath();
    ctx.arc(cx, cy - 28, 56 + pulse * 8, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(76, 230, 255, ${(0.18 + pulse * 0.2).toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = CONFIG.COLORS.textPrimary;
    ctx.font = "600 32px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("G1331: NAUTILUS SOLENOID", cx, cy - 28);

    ctx.fillStyle = CONFIG.COLORS.accent;
    ctx.font = "500 15px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("PRESS ENTER OR SPACE TO DIVE", cx, cy + 20);

    ctx.fillStyle = CONFIG.COLORS.textMuted;
    ctx.font = "12px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("F3: TOGGLE FPS  ·  P / ESC: PAUSE  ·  R: RESTART", cx, cy + 52);
  } else if (state.gameState === GAME_STATES.PLAYING) {
    ctx.fillStyle = CONFIG.COLORS.textMuted;
    ctx.font = "13px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(`STATE: ${state.gameState}  ·  LEVEL ${state.level}`, cx, cy);
  } else if (state.gameState === GAME_STATES.PAUSED) {
    ctx.fillStyle = "rgba(2, 8, 18, 0.65)";
    ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

    ctx.fillStyle = CONFIG.COLORS.warn;
    ctx.font = "700 34px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("PAUSED", cx, cy - 16);

    ctx.fillStyle = CONFIG.COLORS.textPrimary;
    ctx.font = "14px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("PRESS P / ESC TO RESUME  ·  R TO RESTART", cx, cy + 24);
  } else if (state.gameState === GAME_STATES.WIN) {
    ctx.fillStyle = "rgba(2, 16, 18, 0.72)";
    ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

    ctx.fillStyle = CONFIG.COLORS.success;
    ctx.font = "700 34px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("LOCK SEQUENCE COMPLETE", cx, cy - 16);

    ctx.fillStyle = CONFIG.COLORS.textPrimary;
    ctx.font = "14px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("PRESS R TO RESTART", cx, cy + 24);
  } else if (state.gameState === GAME_STATES.LOSE) {
    ctx.fillStyle = "rgba(20, 4, 10, 0.72)";
    ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

    ctx.fillStyle = CONFIG.COLORS.danger;
    ctx.font = "700 34px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("HULL BREACH", cx, cy - 16);

    ctx.fillStyle = CONFIG.COLORS.textPrimary;
    ctx.font = "14px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("PRESS R TO RESTART", cx, cy + 24);
  }

  ctx.restore();
}

function renderDebugOverlay() {
  if (!state.debug.showFps) return;

  ctx.save();
  ctx.fillStyle = "rgba(2, 10, 22, 0.82)";
  ctx.strokeStyle = "rgba(76, 230, 255, 0.45)";
  ctx.lineWidth = 1;
  ctx.fillRect(12, 12, 178, 64);
  ctx.strokeRect(12, 12, 178, 64);

  ctx.fillStyle = CONFIG.COLORS.accent;
  ctx.font = "600 12px 'Consolas', 'Courier New', monospace";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(`FPS   : ${state.debug.fps}`, 22, 20);
  ctx.fillText(`DT    : ${state.debug.dtMs.toFixed(1)} ms`, 22, 37);
  ctx.fillText(`STATE : ${state.gameState}`, 22, 54);
  ctx.restore();
}

function render() {
  renderBackground();
  renderStateView();
  renderDebugOverlay();
}

/* =========================================================
   MAIN LOOP
   ========================================================= */
function loop(timestamp) {
  if (!state.running) return;

  if (state.lastTimestamp === 0) {
    state.lastTimestamp = timestamp;
  }

  const rawDt = Math.max((timestamp - state.lastTimestamp) / 1000, 0);
  state.lastTimestamp = timestamp;
  const dt = Math.min(rawDt, CONFIG.MAX_DT);

  updateDebugFps(rawDt);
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
