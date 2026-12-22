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
  ENV: {
    SNOW_COUNT: 70,
    LIGHT_RAY_COUNT: 6,
    PARALLAX_DRIFT: 10,
    SEABED_HEIGHT: 84,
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
  camera: {
    x: 0,
    y: 0,
  },
  debug: {
    showFps: false,
    fps: 0,
    dtMs: 0,
    frameCount: 0,
    fpsTimer: 0,
  },
  env: {
    backdrop: null,
    parallaxLayers: [],
    seabed: null,
    lightRays: [],
    marineSnow: [],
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
   ENVIRONMENT (OFFSCREEN PRE-RENDER + PARTICLES)
   ========================================================= */
function createSeededRng(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createOffscreenCanvas(width, height) {
  const off = document.createElement("canvas");
  off.width = width;
  off.height = height;
  return off;
}

function buildBackdropCanvas() {
  const off = createOffscreenCanvas(CONFIG.WIDTH, CONFIG.HEIGHT);
  const octx = off.getContext("2d");

  const bgGrad = octx.createLinearGradient(0, 0, 0, CONFIG.HEIGHT);
  bgGrad.addColorStop(0, "#0b2e59");
  bgGrad.addColorStop(0.28, "#072041");
  bgGrad.addColorStop(0.62, "#041227");
  bgGrad.addColorStop(1, "#010710");
  octx.fillStyle = bgGrad;
  octx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

  const glow = octx.createRadialGradient(
    CONFIG.WIDTH * 0.5,
    -60,
    40,
    CONFIG.WIDTH * 0.5,
    120,
    560
  );
  glow.addColorStop(0, "rgba(86, 195, 255, 0.22)");
  glow.addColorStop(0.45, "rgba(32, 118, 190, 0.08)");
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  octx.fillStyle = glow;
  octx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

  // Faint sonar/bathymetric depth lines
  octx.strokeStyle = "rgba(86, 178, 255, 0.045)";
  octx.lineWidth = 1;
  octx.beginPath();
  for (let y = 80; y < CONFIG.HEIGHT; y += 80) {
    octx.moveTo(0, y);
    octx.lineTo(CONFIG.WIDTH, y);
  }
  octx.stroke();

  return off;
}

function buildParallaxLayerCanvas(spec) {
  const width = CONFIG.WIDTH;
  const height = CONFIG.HEIGHT;
  const off = createOffscreenCanvas(width, height);
  const octx = off.getContext("2d");
  const rng = createSeededRng(spec.seed);

  // Left & right abyssal trench wall silhouettes framing the chamber
  const wallGrad = octx.createLinearGradient(0, 0, 0, height);
  wallGrad.addColorStop(0, spec.topColor);
  wallGrad.addColorStop(1, spec.bottomColor);
  octx.fillStyle = wallGrad;

  // Left wall
  octx.beginPath();
  octx.moveTo(0, 0);
  octx.lineTo(spec.wallWidth + rng() * 24, 0);
  for (let y = 40; y < height; y += spec.stepY) {
    const jag = (rng() - 0.5) * spec.jaggedness;
    const taper = (y / height) * spec.taper;
    octx.lineTo(Math.max(18, spec.wallWidth + jag - taper), y);
  }
  octx.lineTo(spec.wallWidth - spec.taper * 0.5, height);
  octx.lineTo(0, height);
  octx.closePath();
  octx.fill();

  // Right wall
  octx.beginPath();
  octx.moveTo(width, 0);
  octx.lineTo(width - (spec.wallWidth + rng() * 24), 0);
  for (let y = 40; y < height; y += spec.stepY) {
    const jag = (rng() - 0.5) * spec.jaggedness;
    const taper = (y / height) * spec.taper;
    octx.lineTo(width - Math.max(18, spec.wallWidth + jag - taper), y);
  }
  octx.lineTo(width - (spec.wallWidth - spec.taper * 0.5), height);
  octx.lineTo(width, height);
  octx.closePath();
  octx.fill();

  // Ridge silhouettes along the lower trench
  const ridgeGrad = octx.createLinearGradient(0, spec.ridgeBaseY - spec.ridgeAmp, 0, height);
  ridgeGrad.addColorStop(0, spec.ridgeTopColor);
  ridgeGrad.addColorStop(1, spec.bottomColor);
  octx.fillStyle = ridgeGrad;

  octx.beginPath();
  octx.moveTo(0, height);
  const segs = spec.ridgeSegments;
  const segW = width / segs;
  for (let i = 0; i <= segs; i++) {
    const x = i * segW;
    const wave = Math.sin((i / segs) * Math.PI * 2 + spec.phase) * 0.45;
    const noise = (rng() - 0.5) * 0.9;
    const y = spec.ridgeBaseY + (wave + noise) * spec.ridgeAmp;
    octx.lineTo(x, y);
  }
  octx.lineTo(width, height);
  octx.closePath();
  octx.fill();

  // Subtle rim highlight along rock ridge
  octx.strokeStyle = spec.rimColor;
  octx.lineWidth = 1.5;
  octx.beginPath();
  const rngRim = createSeededRng(spec.seed + 77);
  for (let i = 0; i <= segs; i++) {
    const x = i * segW;
    const wave = Math.sin((i / segs) * Math.PI * 2 + spec.phase) * 0.45;
    const noise = (rngRim() - 0.5) * 0.9;
    const y = spec.ridgeBaseY + (wave + noise) * spec.ridgeAmp;
    if (i === 0) octx.moveTo(x, y);
    else octx.lineTo(x, y);
  }
  octx.stroke();

  return off;
}

function buildSeabedCanvas() {
  const width = CONFIG.WIDTH;
  const height = CONFIG.ENV.SEABED_HEIGHT + 28;
  const off = createOffscreenCanvas(width, height);
  const octx = off.getContext("2d");
  const rng = createSeededRng(9137);

  const floorGrad = octx.createLinearGradient(0, 0, 0, height);
  floorGrad.addColorStop(0, "#0b1e33");
  floorGrad.addColorStop(0.35, "#061221");
  floorGrad.addColorStop(1, "#02060c");

  const topPoints = [];
  const segs = 24;
  const segW = width / segs;
  for (let i = 0; i <= segs; i++) {
    const x = i * segW;
    const y = 26 + Math.sin(i * 0.55) * 8 + (rng() - 0.5) * 14;
    topPoints.push({ x, y });
  }

  octx.fillStyle = floorGrad;
  octx.beginPath();
  octx.moveTo(0, height);
  for (const p of topPoints) {
    octx.lineTo(p.x, p.y);
  }
  octx.lineTo(width, height);
  octx.closePath();
  octx.fill();

  // Sediment rim highlight
  octx.strokeStyle = "rgba(88, 178, 224, 0.22)";
  octx.lineWidth = 2;
  octx.beginPath();
  topPoints.forEach((p, i) => {
    if (i === 0) octx.moveTo(p.x, p.y);
    else octx.lineTo(p.x, p.y);
  });
  octx.stroke();

  // Scattered basalt rocks along the seabed
  for (let i = 0; i < 14; i++) {
    const rx = rng() * width;
    const ry = 36 + rng() * 34;
    const rw = 18 + rng() * 36;
    const rh = 10 + rng() * 18;

    const rockGrad = octx.createLinearGradient(rx, ry - rh, rx, ry + rh * 0.6);
    rockGrad.addColorStop(0, "#102842");
    rockGrad.addColorStop(1, "#030912");

    octx.fillStyle = rockGrad;
    octx.beginPath();
    octx.ellipse(rx, ry, rw * 0.5, rh * 0.5, (rng() - 0.5) * 0.25, 0, Math.PI * 2);
    octx.fill();
  }

  return off;
}

function initEnvironment() {
  state.env.backdrop = buildBackdropCanvas();

  const layerSpecs = [
    {
      seed: 101,
      parallaxFactor: 0.2,
      wallWidth: 132,
      taper: 26,
      stepY: 48,
      jaggedness: 38,
      ridgeBaseY: 445,
      ridgeAmp: 46,
      ridgeSegments: 16,
      phase: 0.4,
      topColor: "rgba(9, 32, 60, 0.62)",
      ridgeTopColor: "rgba(8, 28, 52, 0.78)",
      bottomColor: "rgba(2, 10, 20, 0.92)",
      rimColor: "rgba(76, 172, 230, 0.14)",
    },
    {
      seed: 202,
      parallaxFactor: 0.45,
      wallWidth: 96,
      taper: 20,
      stepY: 42,
      jaggedness: 44,
      ridgeBaseY: 495,
      ridgeAmp: 36,
      ridgeSegments: 18,
      phase: 1.7,
      topColor: "rgba(6, 22, 42, 0.76)",
      ridgeTopColor: "rgba(6, 20, 38, 0.88)",
      bottomColor: "rgba(2, 7, 15, 0.96)",
      rimColor: "rgba(72, 162, 214, 0.16)",
    },
    {
      seed: 303,
      parallaxFactor: 0.75,
      wallWidth: 62,
      taper: 14,
      stepY: 36,
      jaggedness: 40,
      ridgeBaseY: 540,
      ridgeAmp: 24,
      ridgeSegments: 22,
      phase: 3.1,
      topColor: "rgba(4, 14, 28, 0.88)",
      ridgeTopColor: "rgba(4, 14, 28, 0.95)",
      bottomColor: "rgba(1, 4, 10, 0.98)",
      rimColor: "rgba(64, 150, 198, 0.18)",
    },
  ];

  state.env.parallaxLayers = layerSpecs.map((spec) => ({
    canvas: buildParallaxLayerCanvas(spec),
    factor: spec.parallaxFactor,
  }));

  state.env.seabed = buildSeabedCanvas();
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
