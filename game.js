/* ============================================================================
   G1331: NAUTILUS SOLENOID
   ----------------------------------------------------------------------------
   A 2D pulse-driven abyssal strategy game in pure HTML5 Canvas + vanilla JS.

   HOW TO PLAY
   - Pilot a dual-chamber solenoid rig across hydrothermal trench vents.
   - Match each vent lock's pin pattern by pulsing on the beat shown on the
     bottom rhythm bar: solid cyan '1' = Chamber 1 (Left), amber '0' =
     Chamber 2 (Right).
   - Consecutive PERFECT hits refill a small amount of Battery A (+6A).
   - In Level 2, moving crushing depth gradients drift across the route. Wait
     for them to clear or high-speed dash through them (at a hull cost).

   CONTROLS
   - Move rig         : Left/Right Arrow, A/D, or Click a vent
   - High-speed dash  : Double-tap Left/Right (or A/D), or Hold Shift + Click
   - Pulse Chamber 1  : Space or Left-click (when not clicking another vent)
   - Pulse Chamber 2  : Shift or Right-click
   - Pause / Resume   : P or Esc
   - Instant Restart  : R
   - Next Level       : N (or Enter on Level Clear)
   - Return to Menu   : M
   - Mute / Unmute    : K (or bottom-right SFX button)

   WIN / LOSE CONDITIONS
   - Win  : Unlock every vent lock before the level timer reaches 00:00.
   - Lose : Hull integrity reaches 0%, timer expires, or both batteries are
            depleted with no recharge possible.
   - Scope: Two levels, keyboard + mouse input, win/lose stats & star rating,
            instant restart.
   ============================================================================ */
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
   CONFIG (ALL TUNING VALUES)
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
  LIMITS: {
    MAX_BALLAST: 60,
    MAX_PULSES: 12,
    MAX_DASH_TRAIL: 20,
    MAX_SPARKS: 80,
    MAX_BIO: 90,
    MAX_POPUPS: 16,
  },
  VENTS: [
    { x: 240, y: 556, radius: 44, lockIndex: 0, width: 68, height: 72, pattern: [1, 0, 1] },
    { x: 480, y: 548, radius: 44, lockIndex: 1, width: 72, height: 78, pattern: [1, 1, 0] },
    { x: 720, y: 556, radius: 44, lockIndex: 2, width: 68, height: 72, pattern: [0, 1, 1] },
  ],
  RIG: {
    START_X: 480,
    START_Y: 340,
    MAX_HULL: 100,
    CHAMBER_OFFSET_X: 38,
    CHAMBER_W: 24,
    CHAMBER_H: 44,
    COIL_WINDINGS: 6,
    TRAVEL_SPEED: 420,
    TRAVEL_MIN_DURATION: 0.3,
    DASH_SPEED: 980,
    DASH_MIN_DURATION: 0.17,
    DASH_COOLDOWN: 0.75,
    DOUBLE_TAP_WINDOW: 0.3,
    ALIGN_DURATION: 0.5,
    CLICK_RADIUS: 60,
    PULSE_COOLDOWN: 0.22,
    PULSE_ACTIVE_DURATION: 0.16,
    PULSE_RECOIL: 6,
  },
  RHYTHM: {
    BPM: 72,
    BAR_WIDTH: 520,
    BAR_HEIGHT: 56,
    BAR_BOTTOM_MARGIN: 18,
    HIT_LINE_RATIO: 0.28,
    HIT_WINDOW_BEATS: 0.34,
    PERFECT_WINDOW_BEATS: 0.16,
    GOOD_WINDOW_BEATS: 0.34,
    COMBO_REFILL_STREAK: 2,
    COMBO_REFILL_AMOUNT: 6,
    VISIBLE_BEATS_AHEAD: 4,
    VISIBLE_BEATS_BEHIND: 1.2,
  },
  BATTERY: {
    MAX: 100,
    START_A: 100,
    START_B: 100,
    DRAIN_PULSE: 8,
    DRAIN_DASH: 12,
    DASH_COST_PER_PX: 0.04,
    RECHARGE_A_IDLE: 12,
    RECHARGE_A_DOCKED: 28,
    RECHARGE_B_IDLE: 11,
    RECHARGE_B_DOCKED: 26,
  },
  HUD: {
    PADDING: 16,
    TOP_PANEL_Y: 16,
    TOP_CENTER_W: 360,
    TOP_CENTER_H: 64,
    TOP_RIGHT_W: 212,
    TOP_RIGHT_H: 76,
    FONT_TITLE: "700 13px 'Segoe UI', system-ui, sans-serif",
    FONT_MONO: "600 11px 'Consolas', 'Courier New', monospace",
    FONT_SMALL: "600 9.5px 'Consolas', 'Courier New', monospace",
    FONT_HINT: "600 10px 'Consolas', 'Courier New', monospace",
    LEVEL_NAMES: {
      1: "ABYSSAL VENT ARRAY",
      2: "CRUSHING GRADIENT",
    },
    OBJECTIVE_TEXT: "Unlock all vents",
    CONTROLS_HINT: "←/→ Move · 2×←/→ Dash · Space Node 1 · Shift Node 2 · P Pause · R Restart",
  },
  LEVELS: [
    {
      id: 1,
      name: "ABYSSAL VENT ARRAY",
      objective: "Unlock all vents",
      timeLimit: 150,
      hasDepthGradients: false,
      bpm: 72,
      perfectWindow: 0.16,
      goodWindow: 0.34,
      hint: "Arrow keys to move, Space to pulse on the beat",
      battery: {
        max: 100,
        startA: 100,
        startB: 100,
        drainPulse: 8,
        drainDash: 12,
        dashCostPerPx: 0.04,
        rechargeAIdle: 12,
        rechargeADocked: 28,
        rechargeBIdle: 11,
        rechargeBDocked: 26,
      },
      vents: [
        { x: 240, y: 556, radius: 44, lockIndex: 0, width: 68, height: 72, pattern: [1, 0, 1] },
        { x: 480, y: 548, radius: 44, lockIndex: 1, width: 72, height: 78, pattern: [1, 1, 0] },
        { x: 720, y: 556, radius: 44, lockIndex: 2, width: 68, height: 72, pattern: [0, 1, 1] },
      ],
    },
    {
      id: 2,
      name: "CRUSHING GRADIENT",
      objective: "Unlock all vents",
      timeLimit: 180,
      hasDepthGradients: true,
      bpm: 92,
      perfectWindow: 0.12,
      goodWindow: 0.28,
      hint: "Double-tap ←/→ or Shift+Click to dash through pressure zones",
      battery: {
        max: 90,
        startA: 90,
        startB: 90,
        drainPulse: 11,
        drainDash: 16,
        dashCostPerPx: 0.055,
        rechargeAIdle: 9,
        rechargeADocked: 22,
        rechargeBIdle: 8,
        rechargeBDocked: 20,
      },
      vents: [
        { x: 135, y: 558, radius: 40, lockIndex: 0, width: 58, height: 64, pattern: [1, 0, 1, 0] },
        { x: 308, y: 550, radius: 40, lockIndex: 1, width: 62, height: 72, pattern: [0, 1, 1, 0, 1] },
        { x: 480, y: 546, radius: 40, lockIndex: 2, width: 64, height: 76, pattern: [1, 1, 0, 1, 0] },
        { x: 652, y: 552, radius: 40, lockIndex: 3, width: 62, height: 70, pattern: [0, 1, 0, 1, 1] },
        { x: 825, y: 558, radius: 40, lockIndex: 4, width: 58, height: 64, pattern: [1, 0, 1, 1, 0] },
      ],
      depthGradients: [
        { orientation: "vertical", thickness: 96, speed: 48, direction: 1, startPos: -140, damagePerSec: 12, phase: 0 },
        { orientation: "diagonal", thickness: 88, speed: 42, direction: -1, angle: 0.3, startPos: 1120, damagePerSec: 14, phase: 1.9 },
        { orientation: "vertical", thickness: 84, speed: 56, direction: 1, startPos: -620, damagePerSec: 12, phase: 3.4 },
      ],
    },
  ],
};

const LEVELS = CONFIG.LEVELS;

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
  elapsed: 0,
  timeRemaining: 120,
  level: 1,
  levelIndex: 0,
  unlockedLevel: 1,
  combo: 0,
  maxCombo: 0,
  perfectStreak: 0,
  loseReason: "",
  lastTimestamp: 0,
  running: false,
  ui: {
    buttons: [],
    hoveredId: null,
    showHowTo: false,
    introTimer: 0,
    introDuration: 2.8,
    stateFade: 0,
    bioParticles: [],
    bubbleTrailTimer: 0,
  },
  audio: {
    ctx: null,
    muted: false,
    noiseBuffer: null,
    creakTimer: 0,
    lowBattTimer: 0,
    timers: [],
  },
  camera: {
    x: 0,
    y: 0,
  },
  env: {
    backdrop: null,
    parallaxLayers: [],
    seabed: null,
    lightRays: [],
    marineSnow: [],
  },
  vents: [],
  rig: null,
  depthGradients: [],
  crushIntensity: 0,
  lockBanner: {
    text: "",
    subtext: "",
    timer: 0,
    duration: 1.8,
  },
  lockSparks: [],
  rhythm: {
    beat: 0,
    startMs: 0,
    pauseStartMs: 0,
    pausedAccumMs: 0,
    lastWholeBeat: -1,
    tickFlash: 0,
    hitFlash: 0,
    hitFlashColor: "#5ef8ff",
    activeVentIndex: 0,
    popups: [],
    stats: {
      perfect: 0,
      good: 0,
      miss: 0,
    },
  },
  shake: 0,
};

const rig = {
  x: CONFIG.RIG.START_X,
  y: CONFIG.RIG.START_Y,
  vx: 0,
  targetVent: 0,
  currentVent: 0,
  docked: true,
  travelling: false,
  travelStartX: 0,
  travelTargetX: 0,
  travelElapsed: 0,
  travelDuration: 0.4,
  alignTimer: 0,
  tilt: 0,
  thrusterBurst: 0,
  dashing: false,
  dashCooldown: 0,
  dashTrail: [],
  lastTapDir: 0,
  lastTapTime: 0,
  hull: CONFIG.RIG.MAX_HULL,
  chambers: [
    { side: "left", energized: false, glow: 0, plungerExt: 0, cooldown: 0, activeTimer: 0, flash: 0 },
    { side: "right", energized: false, glow: 0, plungerExt: 0, cooldown: 0, activeTimer: 0, flash: 0 },
  ],
  ballastParticles: [],
  pulseEffects: [],
  recoilY: 0,
  batteries: {
    a: CONFIG.BATTERY.START_A, // Pulse Battery
    b: CONFIG.BATTERY.START_B, // Dash Battery
    displayA: CONFIG.BATTERY.START_A,
    displayB: CONFIG.BATTERY.START_B,
    noPowerTimer: 0,
    noPowerLabel: "",
  },
};
state.rig = rig;

/* =========================================================
   PROCEDURAL AUDIO (WEB AUDIO API)
   ========================================================= */
function ensureAudio() {
  if (!state.audio.ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      state.audio.ctx = new AudioCtx();
    } catch (_) {
      return null;
    }
  }
  if (state.audio.ctx.state === "suspended") {
    state.audio.ctx.resume().catch(() => {});
  }
  return state.audio.ctx;
}

function getNoiseBuffer(ac) {
  if (state.audio.noiseBuffer) return state.audio.noiseBuffer;
  const len = ac.sampleRate * 0.6;
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  state.audio.noiseBuffer = buf;
  return buf;
}

function playTone(freq, dur, type, gainPeak, freqEnd) {
  if (state.audio.muted) return;
  const ac = ensureAudio();
  if (!ac) return;

  const now = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type || "sine";
  osc.frequency.setValueAtTime(freq, now);
  if (freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + dur);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

function sfxMetronomeTick(isDownbeat) {
  playTone(isDownbeat ? 920 : 660, 0.045, "triangle", isDownbeat ? 0.09 : 0.055, isDownbeat ? 520 : 420);
}

function sfxPulseJudgement(grade) {
  if (grade === "PERFECT") {
    playTone(220, 0.14, "sine", 0.22, 85);
    playTone(587.3, 0.16, "triangle", 0.11, 659.3);
  } else if (grade === "GOOD") {
    playTone(170, 0.13, "sine", 0.18, 75);
    playTone(440, 0.12, "triangle", 0.08, 466);
  } else {
    playTone(115, 0.2, "sawtooth", 0.14, 62);
  }
}

function scheduleAudioTimer(fn, delayMs) {
  const id = setTimeout(() => {
    const idx = state.audio.timers.indexOf(id);
    if (idx !== -1) state.audio.timers.splice(idx, 1);
    fn();
  }, delayMs);
  state.audio.timers.push(id);
}

function clearAudioTimers() {
  while (state.audio.timers.length > 0) {
    clearTimeout(state.audio.timers.pop());
  }
}

function sfxLockOpen() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, i) => {
    scheduleAudioTimer(() => playTone(n, 0.24, "triangle", 0.12), i * 65);
  });
}

function sfxDashWhoosh() {
  if (state.audio.muted) return;
  const ac = ensureAudio();
  if (!ac) return;

  const now = ac.currentTime;
  const src = ac.createBufferSource();
  src.buffer = getNoiseBuffer(ac);

  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 1.6;
  filter.frequency.setValueAtTime(280, now);
  filter.frequency.exponentialRampToValueAtTime(1400, now + 0.14);
  filter.frequency.exponentialRampToValueAtTime(320, now + 0.32);

  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.22, now + 0.06);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ac.destination);
  src.start(now);
  src.stop(now + 0.36);
}

function sfxHullCreak() {
  playTone(72, 0.36, "sawtooth", 0.08, 44);
  playTone(108, 0.28, "triangle", 0.04, 66);
}

function sfxLowBatteryBeep() {
  playTone(980, 0.08, "square", 0.045, 740);
}

function sfxWinJingle() {
  const notes = [392.0, 523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, i) => {
    scheduleAudioTimer(() => playTone(n, 0.32, "triangle", 0.13), i * 85);
  });
}

function sfxLoseJingle() {
  const notes = [293.66, 261.63, 220.0, 164.81];
  notes.forEach((n, i) => {
    scheduleAudioTimer(() => playTone(n, 0.36, "sawtooth", 0.09, n * 0.92), i * 110);
  });
}

function toggleMute() {
  state.audio.muted = !state.audio.muted;
}

function setGameState(nextState) {
  if (!Object.values(GAME_STATES).includes(nextState)) return;
  if (state.gameState === nextState) return;

  const nowMs = performance.now();
  const prevState = state.gameState;

  // Pause & resume the timestamp-based rhythm clock accurately
  if (nextState === GAME_STATES.PAUSED && prevState === GAME_STATES.PLAYING) {
    state.rhythm.pauseStartMs = nowMs;
  } else if (prevState === GAME_STATES.PAUSED && nextState === GAME_STATES.PLAYING) {
    if (state.rhythm.pauseStartMs > 0) {
      state.rhythm.pausedAccumMs += nowMs - state.rhythm.pauseStartMs;
      state.rhythm.pauseStartMs = 0;
    }
    state.lastTimestamp = nowMs;
  }

  state.gameState = nextState;
  state.stateTime = 0;
  state.ui.stateFade = 0.65;

  if (nextState === GAME_STATES.WIN) {
    sfxWinJingle();
  } else if (nextState === GAME_STATES.LOSE) {
    sfxLoseJingle();
  }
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

  // Light rays descending from above
  const rayRng = createSeededRng(4049);
  state.env.lightRays = Array.from({ length: CONFIG.ENV.LIGHT_RAY_COUNT }, (_, i) => ({
    x: 110 + i * 145 + (rayRng() - 0.5) * 60,
    topWidth: 42 + rayRng() * 54,
    bottomWidth: 120 + rayRng() * 110,
    skew: -48 + rayRng() * 96,
    alpha: 0.045 + rayRng() * 0.055,
    speed: 0.25 + rayRng() * 0.35,
    phase: rayRng() * Math.PI * 2,
    length: 390 + rayRng() * 190,
  }));

  // Drifting marine-snow particles
  const snowRng = createSeededRng(7717);
  state.env.marineSnow = Array.from({ length: CONFIG.ENV.SNOW_COUNT }, () => ({
    x: snowRng() * CONFIG.WIDTH,
    y: snowRng() * CONFIG.HEIGHT,
    radius: 0.8 + snowRng() * 2.1,
    speedY: 7 + snowRng() * 18,
    driftAmp: 6 + snowRng() * 14,
    driftFreq: 0.35 + snowRng() * 0.75,
    phase: snowRng() * Math.PI * 2,
    alpha: 0.16 + snowRng() * 0.48,
  }));
}

function updateEnvironment(dt) {
  // Subtle camera parallax easing toward mouse + gentle trench sway
  const targetX =
    ((input.mouse.x / CONFIG.WIDTH) - 0.5) * CONFIG.ENV.PARALLAX_DRIFT * 2 +
    Math.sin(state.time * 0.25) * 4;
  const targetY = ((input.mouse.y / CONFIG.HEIGHT) - 0.5) * 4;
  const ease = Math.min(dt * 3, 1);
  state.camera.x += (targetX - state.camera.x) * ease;
  state.camera.y += (targetY - state.camera.y) * ease;

  for (const p of state.env.marineSnow) {
    p.y += p.speedY * dt;
    p.x += Math.sin(state.time * p.driftFreq + p.phase) * p.driftAmp * dt;

    if (p.y > CONFIG.HEIGHT + 6) {
      p.y = -6;
      p.x = (p.x + 137) % CONFIG.WIDTH;
    }
    if (p.x < -8) p.x += CONFIG.WIDTH + 16;
    if (p.x > CONFIG.WIDTH + 8) p.x -= CONFIG.WIDTH + 16;
  }
}

/* =========================================================
   VENTS (SEABED CHIMNEYS + PLUMES + BUBBLES)
   ========================================================= */
function getActiveLevel() {
  return LEVELS[state.levelIndex] || LEVELS[0];
}

function getBatteryConfig() {
  const lvl = getActiveLevel();
  return (lvl && lvl.battery) || {
    max: CONFIG.BATTERY.MAX,
    startA: CONFIG.BATTERY.START_A,
    startB: CONFIG.BATTERY.START_B,
    drainPulse: CONFIG.BATTERY.DRAIN_PULSE,
    drainDash: CONFIG.BATTERY.DRAIN_DASH,
    dashCostPerPx: CONFIG.BATTERY.DASH_COST_PER_PX,
    rechargeAIdle: CONFIG.BATTERY.RECHARGE_A_IDLE,
    rechargeADocked: CONFIG.BATTERY.RECHARGE_A_DOCKED,
    rechargeBIdle: CONFIG.BATTERY.RECHARGE_B_IDLE,
    rechargeBDocked: CONFIG.BATTERY.RECHARGE_B_DOCKED,
  };
}

function initVents(ventConfigs) {
  const source = ventConfigs || getActiveLevel().vents || CONFIG.VENTS;
  const rng = createSeededRng(5521 + state.level * 97);
  state.vents = source.map((cfg) => {
    const bubbles = Array.from({ length: 9 }, () => ({
      offsetX: (rng() - 0.5) * (cfg.width * 0.42),
      offsetY: rng() * 115,
      radius: 2 + rng() * 4.5,
      speed: 30 + rng() * 38,
      wobbleFreq: 1.4 + rng() * 1.8,
      wobbleAmp: 5 + rng() * 9,
      phase: rng() * Math.PI * 2,
      alpha: 0.25 + rng() * 0.45,
    }));

    return {
      x: cfg.x,
      y: cfg.y,
      radius: cfg.radius,
      lockIndex: cfg.lockIndex,
      unlocked: false,
      width: cfg.width,
      height: cfg.height,
      pulsePhase: rng() * Math.PI * 2,
      bubbles,
      lock: {
        pattern: cfg.pattern.slice(),
        pins: cfg.pattern.map((v) => ({
          target: v,
          state: 0, // 0 = retracted, 1 = extended
          ext: 0,
          vel: 0, // spring velocity for mechanical bounce
          seatFlash: 0,
          matched: false,
        })),
        activePin: 0,
        lastScoredBeat: -1,
        unlocked: false,
        openProgress: 0,
        flash: 0,
        buzzTimer: 0,
      },
    };
  });
}

function resetVentLockProgress(vent, withBuzz) {
  const lock = vent.lock;
  if (!lock || lock.unlocked) return;
  lock.activePin = 0;
  lock.lastScoredBeat = -1;
  for (const pin of lock.pins) {
    pin.state = 0;
    pin.vel = 0;
    pin.seatFlash = 0;
    pin.matched = false;
  }
  if (withBuzz) {
    lock.buzzTimer = 0.28;
    state.shake = Math.max(state.shake, 5.5);
  }
}

function spawnLockSparks(x, y, color) {
  for (let i = 0; i < 12; i++) {
    if (state.lockSparks.length >= CONFIG.LIMITS.MAX_SPARKS) break;
    const angle = -Math.PI + Math.random() * Math.PI * 2;
    const speed = 40 + Math.random() * 95;
    state.lockSparks.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 20,
      radius: 1.5 + Math.random() * 2.2,
      color,
      life: 0,
      maxLife: 0.32 + Math.random() * 0.24,
    });
  }
}

function triggerLockOpenBanner(vent) {
  state.lockBanner.text = "LOCK OPEN";
  state.lockBanner.subtext = `VENT 0${vent.lockIndex + 1} SEAL DISENGAGED`;
  state.lockBanner.timer = state.lockBanner.duration;
}

function setVentLockUnlocked(vent, unlocked) {
  vent.unlocked = unlocked;
  vent.lock.unlocked = unlocked;
  if (unlocked) {
    vent.lock.flash = 1;
    vent.lock.activePin = vent.lock.pins.length;
    for (const pin of vent.lock.pins) {
      pin.matched = true;
      pin.state = pin.target;
      pin.seatFlash = 1;
    }
    const mouthY = vent.y - vent.height * 0.48;
    spawnLockSparks(vent.x, mouthY - 30, "#4dff9e");
    triggerLockOpenBanner(vent);
    sfxLockOpen();
  } else {
    resetVentLockProgress(vent, false);
  }
}

function updateVents(dt) {
  for (const vent of state.vents) {
    for (const b of vent.bubbles) {
      b.offsetY += b.speed * dt;
      if (b.offsetY > 135) {
        b.offsetY = 0;
        b.offsetX = Math.sin(state.time * 3.1 + b.phase + vent.lockIndex) * (vent.width * 0.16);
      }
    }

    // Animate pin extensions (damped spring for crisp mechanical slam/retract)
    const lock = vent.lock;
    if (lock) {
      if (vent.unlocked && !lock.unlocked) {
        setVentLockUnlocked(vent, true);
      }

      const openTarget = lock.unlocked ? 1 : 0;
      lock.openProgress += (openTarget - lock.openProgress) * Math.min(dt * 4.5, 1);
      lock.flash = Math.max(0, lock.flash - dt * 1.8);
      lock.buzzTimer = Math.max(0, lock.buzzTimer - dt);

      for (const pin of lock.pins) {
        const targetExt = lock.unlocked ? 0 : pin.state;
        const stiffness = 220;
        const damping = 18;
        const force = (targetExt - pin.ext) * stiffness - pin.vel * damping;
        pin.vel += force * dt;
        pin.ext += pin.vel * dt;
        pin.ext = Math.max(-0.18, Math.min(1.22, pin.ext));
        pin.seatFlash = Math.max(0, pin.seatFlash - dt * 3.8);
      }
    }
  }

  for (let i = state.lockSparks.length - 1; i >= 0; i--) {
    const s = state.lockSparks[i];
    s.life += dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vx *= 0.92;
    s.vy += 120 * dt;
    if (s.life >= s.maxLife) {
      state.lockSparks.splice(i, 1);
    }
  }

  if (state.lockBanner.timer > 0) {
    state.lockBanner.timer = Math.max(0, state.lockBanner.timer - dt);
  }

  state.shake = Math.max(0, state.shake - dt * 22);
}

/* =========================================================
   RIG (CHAMBER-BALLAST SOLENOID)
   ========================================================= */
function initRig() {
  const firstVent = state.vents[0] || getActiveLevel().vents[0] || CONFIG.VENTS[0];
  const bcfg = getBatteryConfig();
  rig.x = firstVent ? firstVent.x : CONFIG.RIG.START_X;
  rig.y = CONFIG.RIG.START_Y;
  rig.vx = 0;
  rig.targetVent = 0;
  rig.currentVent = 0;
  rig.docked = true;
  rig.travelling = false;
  rig.travelStartX = rig.x;
  rig.travelTargetX = rig.x;
  rig.travelElapsed = 0;
  rig.travelDuration = CONFIG.RIG.TRAVEL_MIN_DURATION;
  rig.alignTimer = 0;
  rig.tilt = 0;
  rig.thrusterBurst = 0;
  rig.dashing = false;
  rig.dashCooldown = 0;
  rig.dashTrail = [];
  rig.lastTapDir = 0;
  rig.lastTapTime = 0;
  rig.hull = CONFIG.RIG.MAX_HULL;
  rig.chambers = [
    { side: "left", energized: false, glow: 0, plungerExt: 0, cooldown: 0, activeTimer: 0, flash: 0 },
    { side: "right", energized: false, glow: 0, plungerExt: 0, cooldown: 0, activeTimer: 0, flash: 0 },
  ];
  rig.ballastParticles = [];
  rig.pulseEffects = [];
  rig.recoilY = 0;
  rig.batteries = {
    a: bcfg.startA,
    b: bcfg.startB,
    displayA: bcfg.startA,
    displayB: bcfg.startB,
    noPowerTimer: 0,
    noPowerLabel: "",
  };
}

function initDepthGradients(lvl) {
  const configs = (lvl && lvl.hasDepthGradients && Array.isArray(lvl.depthGradients))
    ? lvl.depthGradients
    : [];

  state.depthGradients = configs.map((cfg, i) => ({
    orientation: cfg.orientation || "vertical", // "vertical" sweeps left/right, "horizontal" sweeps top/bottom, "diagonal" sweeps angled
    thickness: cfg.thickness || 120,
    speed: cfg.speed || 90,
    pos: cfg.startPos !== undefined ? cfg.startPos : -220 - i * 320,
    direction: cfg.direction !== undefined ? cfg.direction : 1,
    angle: cfg.angle !== undefined ? cfg.angle : (cfg.orientation === "diagonal" ? 0.38 : 0),
    damagePerSec: cfg.damagePerSec || 22,
    phase: cfg.phase || i * 1.4,
    warningLead: cfg.warningLead || 38,
    minPos: cfg.minPos !== undefined ? cfg.minPos : -260,
    maxPos: cfg.maxPos !== undefined ? cfg.maxPos : (cfg.orientation === "horizontal" ? CONFIG.HEIGHT + 240 : CONFIG.WIDTH + 260),
    hitFlash: 0,
  }));
}

function isPointInGradient(px, py, band) {
  const hw = band.thickness * 0.5;
  if (band.orientation === "horizontal") {
    return Math.abs(py - band.pos) <= hw;
  }
  const cx = band.pos;
  const cy = CONFIG.HEIGHT * 0.5;
  const dx = px - cx;
  const dy = py - cy;
  const cos = Math.cos(-band.angle);
  const sin = Math.sin(-band.angle);
  const localX = dx * cos - dy * sin;
  return Math.abs(localX) <= hw;
}

function getGradientAtPoint(px, py) {
  for (const band of state.depthGradients) {
    if (isPointInGradient(px, py, band)) {
      return band;
    }
  }
  return null;
}

function isVentBlockedByGradient(ventIndex) {
  const vent = state.vents[ventIndex];
  if (!vent || state.depthGradients.length === 0) return false;
  return Boolean(getGradientAtPoint(vent.x, vent.y - 24));
}

function updateDepthGradients(dt) {
  if (state.gameState !== GAME_STATES.PLAYING) {
    state.crushIntensity = Math.max(0, state.crushIntensity - dt * 5);
    return;
  }

  for (const band of state.depthGradients) {
    band.pos += band.speed * band.direction * dt;
    if (band.direction > 0 && band.pos > band.maxPos) {
      band.pos = band.minPos;
    } else if (band.direction < 0 && band.pos < band.minPos) {
      band.pos = band.maxPos;
    }
    band.hitFlash = Math.max(0, band.hitFlash - dt * 4);
  }

  // Rig vs. depth gradient crush collision
  const hitBand = getGradientAtPoint(rig.x, rig.y);
  if (hitBand) {
    const damage = hitBand.damagePerSec * (rig.dashing ? 0.65 : 1) * dt;
    rig.hull = Math.max(0, rig.hull - damage);
    hitBand.hitFlash = 1;
    state.crushIntensity = Math.min(1, state.crushIntensity + dt * 5.5);
    state.shake = Math.max(state.shake, rig.dashing ? 6 : 4.5);

    if (Math.random() < 0.28) {
      spawnLockSparks(rig.x + (Math.random() - 0.5) * 44, rig.y + (Math.random() - 0.5) * 26, "#ff5c77");
    }

    state.audio.creakTimer -= dt;
    if (state.audio.creakTimer <= 0) {
      sfxHullCreak();
      state.audio.creakTimer = 0.65;
    }

    if (rig.hull <= 0) {
      state.loseReason = "HULL BREACH";
      setGameState(GAME_STATES.LOSE);
    }
  } else {
    state.crushIntensity = Math.max(0, state.crushIntensity - dt * 3.8);
  }
}

function spawnBioBurst(x, y, count) {
  const maxBio = 90;
  for (let i = 0; i < count; i++) {
    if (state.ui.bioParticles.length >= maxBio) break;
    const angle = Math.random() * Math.PI * 2;
    const speed = 38 + Math.random() * 125;
    state.ui.bioParticles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 18,
      radius: 2 + Math.random() * 3.8,
      life: 0,
      maxLife: 0.45 + Math.random() * 0.42,
      hue: Math.random() < 0.5 ? "#5ef8ff" : "#6effb8",
    });
  }
}

function updatePolishEffects(dt) {
  if (state.ui.stateFade > 0) {
    state.ui.stateFade = Math.max(0, state.ui.stateFade - dt * 2.2);
  }

  for (let i = state.ui.bioParticles.length - 1; i >= 0; i--) {
    const p = state.ui.bioParticles[i];
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.94;
    p.vy *= 0.94;
    p.vy -= 28 * dt; // bioluminescent buoyancy
    if (p.life >= p.maxLife) {
      state.ui.bioParticles.splice(i, 1);
    }
  }

  // Subtle bubble trail while travelling/dashing between vents
  if (state.gameState === GAME_STATES.PLAYING && rig.travelling && rig.ballastParticles.length < 48) {
    state.ui.bubbleTrailTimer -= dt;
    if (state.ui.bubbleTrailTimer <= 0) {
      state.ui.bubbleTrailTimer = rig.dashing ? 0.025 : 0.06;
      const dir = rig.vx >= 0 ? -1 : 1;
      rig.ballastParticles.push({
        x: rig.x + dir * 30 + (Math.random() - 0.5) * 8,
        y: rig.y + 12 + (Math.random() - 0.5) * 14,
        vx: dir * (18 + Math.random() * 28),
        vy: -10 + (Math.random() - 0.5) * 16,
        radius: rig.dashing ? 2.6 + Math.random() * 3.2 : 1.6 + Math.random() * 2.4,
        life: 0,
        maxLife: 0.4 + Math.random() * 0.35,
      });
    }
  }
}

function loadLevel(index) {
  const safeIdx = Math.max(0, Math.min(LEVELS.length - 1, index));
  const lvl = LEVELS[safeIdx];
  clearAudioTimers();
  state.audio.creakTimer = 0;
  state.audio.lowBattTimer = 0;
  state.levelIndex = safeIdx;
  state.level = lvl.id;
  state.elapsed = 0;
  state.timeRemaining = lvl.timeLimit;
  state.lockSparks = [];
  state.ui.bioParticles = [];
  state.ui.bubbleTrailTimer = 0;
  state.ui.introTimer = 0;
  state.lockBanner.timer = 0;
  state.shake = 0;
  state.crushIntensity = 0;
  state.loseReason = "";
  state.combo = 0;
  state.maxCombo = 0;
  state.perfectStreak = 0;

  initVents(lvl.vents);
  initDepthGradients(lvl);
  initRig();
  resetRhythm();
}

function getAccuracyPercent() {
  const s = state.rhythm.stats;
  const total = s.perfect + s.good + s.miss;
  if (total === 0) return 0;
  return Math.round(((s.perfect + s.good) / total) * 100);
}

function getStarRating() {
  const acc = getAccuracyPercent();
  const hullPct = Math.round(rig.hull);
  let stars = 1;
  if (acc >= 70 && hullPct >= 40) stars = 2;
  if (acc >= 90 && hullPct >= 75) stars = 3;
  return stars;
}

function loadUnlockedProgress() {
  try {
    const saved = Number(localStorage.getItem("g1331_unlocked_level"));
    if (Number.isFinite(saved) && saved >= 1) {
      state.unlockedLevel = Math.min(LEVELS.length, Math.floor(saved));
    }
  } catch (_) {
    // Ignore storage errors in restricted environments
  }
}

function saveUnlockedProgress() {
  try {
    localStorage.setItem("g1331_unlocked_level", String(state.unlockedLevel));
  } catch (_) {
    // Ignore storage errors
  }
}

function startLevel(index) {
  const lvl = LEVELS[index];
  if (!lvl || lvl.id > state.unlockedLevel) return;
  loadLevel(index);
  state.ui.showHowTo = false;
  state.ui.introTimer = state.ui.introDuration;
  setGameState(GAME_STATES.PLAYING);
}

function resetLevel() {
  loadLevel(state.levelIndex);
  state.ui.introTimer = 1.6;
}

function getChamberWorldPos(chamberIndex) {
  const side = chamberIndex === 0 ? -1 : 1;
  return {
    x: rig.x + side * CONFIG.RIG.CHAMBER_OFFSET_X,
    y: rig.y + 38,
  };
}

function triggerNoPowerFizzle(label, x, y) {
  rig.batteries.noPowerTimer = 0.45;
  rig.batteries.noPowerLabel = label;
  spawnLockSparks(x, y, "#ff6b7d");
  spawnJudgementPopup("NO POWER", CONFIG.COLORS.danger, x, y - 34, label);
}

function firePulse(chamberIndex) {
  if (!canInteract()) return false;
  const ch = rig.chambers[chamberIndex];
  if (!ch || ch.cooldown > 0) return false;

  // Block pulsing while a crushing gradient sits on the current vent
  if (isVentBlockedByGradient(rig.currentVent)) {
    ch.cooldown = 0.22;
    state.shake = Math.max(state.shake, 3.5);
    spawnJudgementPopup("ROUTE BLOCKED", CONFIG.COLORS.danger, rig.x, rig.y - 42, "WAIT OR DASH");
    return false;
  }

  const bcfg = getBatteryConfig();
  // Block pulses when Pulse Battery (A) is insufficient
  if (rig.batteries.a < bcfg.drainPulse) {
    const pos = getChamberWorldPos(chamberIndex);
    ch.cooldown = 0.2;
    triggerNoPowerFizzle("BATT A EMPTY", pos.x, pos.y);
    return false;
  }

  rig.batteries.a = Math.max(0, rig.batteries.a - bcfg.drainPulse);

  ch.cooldown = CONFIG.RIG.PULSE_COOLDOWN;
  ch.activeTimer = CONFIG.RIG.PULSE_ACTIVE_DURATION;
  ch.energized = true;
  ch.glow = 1;
  ch.plungerExt = 1; // instant slam
  ch.flash = 1;
  rig.recoilY = -CONFIG.RIG.PULSE_RECOIL;

  const pos = getChamberWorldPos(chamberIndex);
  const color = chamberIndex === 0 ? "#5ef8ff" : "#ffb85c";
  const bolts = Array.from({ length: 5 }, () => {
    const baseAngle = Math.random() * Math.PI * 2;
    return {
      angle: baseAngle,
      len: 20 + Math.random() * 18,
      jitter: (Math.random() - 0.5) * 14,
    };
  });

  if (rig.pulseEffects.length >= CONFIG.LIMITS.MAX_PULSES) {
    rig.pulseEffects.shift();
  }
  rig.pulseEffects.push({
    x: pos.x,
    y: pos.y,
    chamberIndex,
    color,
    life: 0,
    maxLife: 0.36,
    maxRadius: 68,
    bolts,
  });

  judgePulse(chamberIndex);

  return true;
}

function canInteract() {
  return state.gameState === GAME_STATES.PLAYING && !rig.travelling && rig.docked;
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function getDashCost(dist) {
  const bcfg = getBatteryConfig();
  return Math.max(bcfg.drainDash, Math.round(dist * bcfg.dashCostPerPx));
}

function isShiftHeld() {
  return input.keys.has("ShiftLeft") || input.keys.has("ShiftRight");
}

function startTravelToVent(ventIndex, isDash) {
  if (!canInteract()) return false;
  if (ventIndex < 0 || ventIndex >= state.vents.length) return false;
  if (ventIndex === rig.currentVent) return false;

  const target = state.vents[ventIndex];
  const dist = Math.abs(target.x - rig.x);
  const dash = Boolean(isDash);
  const blocked = isVentBlockedByGradient(ventIndex);

  if (!dash && blocked) {
    state.shake = Math.max(state.shake, 3);
    spawnJudgementPopup("ROUTE BLOCKED", CONFIG.COLORS.danger, target.x, target.y - 98, "WAIT OR DASH");
    return false;
  }

  if (dash) {
    if (rig.dashCooldown > 0) {
      triggerNoPowerFizzle("DASH COOLING", rig.x, rig.y + 18);
      return false;
    }
    const cost = getDashCost(dist);
    if (rig.batteries.b < cost) {
      triggerNoPowerFizzle(`NEED ${cost}% B`, rig.x, rig.y + 18);
      return false;
    }
    rig.batteries.b = Math.max(0, rig.batteries.b - cost);
    rig.dashCooldown = CONFIG.RIG.DASH_COOLDOWN;
    rig.dashing = true;
    rig.dashTrail = [];
    state.shake = Math.max(state.shake, 4);
    sfxDashWhoosh();
  } else {
    const bcfg = getBatteryConfig();
    // Normal step uses flat Battery B drain
    if (rig.batteries.b < bcfg.drainDash) {
      triggerNoPowerFizzle("BATT B EMPTY", rig.x, rig.y + 18);
      return false;
    }
    rig.batteries.b = Math.max(0, rig.batteries.b - bcfg.drainDash);
    rig.dashing = false;
  }

  rig.targetVent = ventIndex;
  rig.docked = false;
  rig.travelling = true;
  rig.travelStartX = rig.x;
  rig.travelTargetX = target.x;
  rig.travelElapsed = 0;
  rig.travelDuration = Math.max(
    dash ? CONFIG.RIG.DASH_MIN_DURATION : CONFIG.RIG.TRAVEL_MIN_DURATION,
    dist / (dash ? CONFIG.RIG.DASH_SPEED : CONFIG.RIG.TRAVEL_SPEED)
  );
  rig.alignTimer = 0;
  return true;
}

function stepVent(delta, isDash) {
  if (isDash) {
    // Skip intermediate vents: jump 2 steps or to the end vent in that direction
    const target = delta > 0
      ? Math.min(state.vents.length - 1, rig.currentVent + 2)
      : Math.max(0, rig.currentVent - 2);
    return startTravelToVent(target, true);
  }
  return startTravelToVent(rig.currentVent + delta, false);
}

function findVentAt(x, y) {
  for (let i = 0; i < state.vents.length; i++) {
    const v = state.vents[i];
    const dx = x - v.x;
    const dy = y - (v.y - v.height * 0.2);
    if (Math.hypot(dx, dy) <= Math.max(v.radius, CONFIG.RIG.CLICK_RADIUS)) {
      return i;
    }
  }
  return -1;
}

function spawnBallastBurst(x, y) {
  for (let i = 0; i < 18; i++) {
    if (rig.ballastParticles.length >= CONFIG.LIMITS.MAX_BALLAST) break;
    const angle = Math.PI * 0.15 + Math.random() * Math.PI * 0.7;
    const speed = 35 + Math.random() * 85;
    rig.ballastParticles.push({
      x: x + (Math.random() - 0.5) * 44,
      y: y + 38 + (Math.random() - 0.5) * 6,
      vx: Math.cos(angle) * speed * (Math.random() < 0.5 ? -1 : 1) * 0.6,
      vy: Math.sin(angle) * speed * 0.45 - 12,
      radius: 2 + Math.random() * 4.2,
      life: 0,
      maxLife: 0.45 + Math.random() * 0.4,
    });
  }
}

function updateRig(dt) {
  const ease = Math.min(dt * 10, 1);
  for (const ch of rig.chambers) {
    if (ch.cooldown > 0) {
      ch.cooldown = Math.max(0, ch.cooldown - dt);
    }
    if (ch.activeTimer > 0) {
      ch.activeTimer = Math.max(0, ch.activeTimer - dt);
      ch.energized = true;
    } else {
      ch.energized = false;
    }
    ch.flash = Math.max(0, ch.flash - dt * 5.2);

    const targetGlow = ch.energized ? 1 : 0;
    ch.glow += (targetGlow - ch.glow) * ease;
    ch.plungerExt += (targetGlow - ch.plungerExt) * (ch.energized ? Math.min(dt * 28, 1) : ease);
  }

  rig.recoilY += (0 - rig.recoilY) * Math.min(dt * 16, 1);

  for (let i = rig.pulseEffects.length - 1; i >= 0; i--) {
    const fx = rig.pulseEffects[i];
    fx.life += dt;
    if (fx.life >= fx.maxLife) {
      rig.pulseEffects.splice(i, 1);
    }
  }

  if (rig.dashCooldown > 0) {
    rig.dashCooldown = Math.max(0, rig.dashCooldown - dt);
  }

  if (rig.travelling) {
    const prevX = rig.x;
    rig.travelElapsed += dt;
    const t = Math.min(rig.travelElapsed / rig.travelDuration, 1);
    const eased = easeInOutCubic(t);
    rig.x = rig.travelStartX + (rig.travelTargetX - rig.travelStartX) * eased;
    rig.vx = dt > 0 ? (rig.x - prevX) / dt : 0;

    // Slight banking tilt proportional to velocity
    const targetTilt = Math.max(-0.22, Math.min(0.22, rig.vx / 2400));
    rig.tilt += (targetTilt - rig.tilt) * Math.min(dt * 14, 1);
    rig.thrusterBurst = rig.dashing ? 1.45 : 0.65;

    if (rig.dashing) {
      if (rig.dashTrail.length >= CONFIG.LIMITS.MAX_DASH_TRAIL) {
        rig.dashTrail.shift();
      }
      rig.dashTrail.push({
        x: rig.x,
        y: rig.y + Math.sin(state.time * 2.4) * 5,
        tilt: rig.tilt,
        life: 0,
        maxLife: 0.24,
      });
    }

    if (t >= 1) {
      rig.x = rig.travelTargetX;
      rig.vx = 0;
      rig.travelling = false;
      rig.dashing = false;
      rig.docked = true;
      rig.currentVent = rig.targetVent;
      rig.alignTimer = CONFIG.RIG.ALIGN_DURATION;
      rig.thrusterBurst = 1;
      spawnBallastBurst(rig.x, rig.y);
    }
  } else {
    rig.vx = 0;
    rig.dashing = false;
    rig.tilt += (0 - rig.tilt) * Math.min(dt * 10, 1);
    if (rig.alignTimer > 0) {
      rig.alignTimer = Math.max(0, rig.alignTimer - dt);
      rig.thrusterBurst = rig.alignTimer / CONFIG.RIG.ALIGN_DURATION;
    } else {
      rig.thrusterBurst = 0;
    }
  }

  for (let i = rig.dashTrail.length - 1; i >= 0; i--) {
    const tr = rig.dashTrail[i];
    tr.life += dt;
    if (tr.life >= tr.maxLife) {
      rig.dashTrail.splice(i, 1);
    }
  }

  // Update ballast burst bubbles
  for (let i = rig.ballastParticles.length - 1; i >= 0; i--) {
    const p = rig.ballastParticles[i];
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.94;
    p.vy -= 42 * dt; // buoyancy lift
    if (p.life >= p.maxLife) {
      rig.ballastParticles.splice(i, 1);
    }
  }

  // Dual-battery recharge (slower when idle/travelling, faster when docked)
  if (state.gameState === GAME_STATES.PLAYING) {
    const bcfg = getBatteryConfig();
    const rateA = rig.docked ? bcfg.rechargeADocked : bcfg.rechargeAIdle;
    const rateB = rig.docked ? bcfg.rechargeBDocked : bcfg.rechargeBIdle;
    rig.batteries.a = Math.min(bcfg.max, rig.batteries.a + rateA * dt);
    rig.batteries.b = Math.min(bcfg.max, rig.batteries.b + rateB * dt);

    if (rig.batteries.a / bcfg.max < 0.2 || rig.batteries.b / bcfg.max < 0.2) {
      state.audio.lowBattTimer -= dt;
      if (state.audio.lowBattTimer <= 0) {
        sfxLowBatteryBeep();
        state.audio.lowBattTimer = 1.1;
      }
    } else {
      state.audio.lowBattTimer = 0.2;
    }

    // Lose if both batteries are empty and no recharge is possible
    if (
      rig.batteries.a <= 0 &&
      rig.batteries.b <= 0 &&
      rateA <= 0 &&
      rateB <= 0
    ) {
      state.loseReason = "POWER DEPLETED";
      setGameState(GAME_STATES.LOSE);
    }
  }

  // Smooth visual drain/charge animation values
  const battEase = Math.min(dt * 8.5, 1);
  rig.batteries.displayA += (rig.batteries.a - rig.batteries.displayA) * battEase;
  rig.batteries.displayB += (rig.batteries.b - rig.batteries.displayB) * battEase;

  if (rig.batteries.noPowerTimer > 0) {
    rig.batteries.noPowerTimer = Math.max(0, rig.batteries.noPowerTimer - dt);
  }
}

/* =========================================================
   RHYTHM BAR (BPM + BEAT TIMING + METRONOME)
   ========================================================= */
function getBeatsPerSecond() {
  const bpm = getActiveLevel().bpm || CONFIG.RHYTHM.BPM;
  return bpm / 60;
}

function getTimingWindows() {
  const lvl = getActiveLevel();
  return {
    perfect: lvl.perfectWindow || CONFIG.RHYTHM.PERFECT_WINDOW_BEATS,
    good: lvl.goodWindow || CONFIG.RHYTHM.GOOD_WINDOW_BEATS,
  };
}

function resetRhythm() {
  state.rhythm.beat = 0;
  state.rhythm.startMs = performance.now();
  state.rhythm.pauseStartMs = 0;
  state.rhythm.pausedAccumMs = 0;
  state.rhythm.lastWholeBeat = -1;
  state.rhythm.tickFlash = 1;
  state.rhythm.hitFlash = 0;
  state.rhythm.activeVentIndex = rig.currentVent;
  state.rhythm.popups = [];
  state.rhythm.stats = { perfect: 0, good: 0, miss: 0 };
  state.combo = 0;
  state.maxCombo = 0;
  state.elapsed = 0;
  state.shake = 0;
}

function spawnJudgementPopup(label, color, x, y, subtext) {
  if (state.rhythm.popups.length >= CONFIG.LIMITS.MAX_POPUPS) {
    state.rhythm.popups.shift();
  }
  state.rhythm.popups.push({
    label,
    subtext: subtext || "",
    color,
    x,
    y,
    life: 0,
    maxLife: 0.72,
  });
}

function judgePulse(chamberIndex) {
  const vent = state.vents[rig.currentVent];
  if (!vent || !vent.lock || vent.lock.unlocked) return;

  const lock = vent.lock;
  const pattern = lock.pattern;
  const beat = state.rhythm.beat;
  const nearestBeat = Math.round(beat);
  const diff = beat - nearestBeat;
  const absDiff = Math.abs(diff);

  const popupX = vent.x;
  const popupY = vent.y - vent.height * 0.48 - 64;

  const windows = getTimingWindows();
  // Prevent double-scoring the same beat
  if (nearestBeat === lock.lastScoredBeat && absDiff <= windows.good) {
    state.rhythm.stats.miss += 1;
    state.combo = 0;
    state.perfectStreak = 0;
    state.rhythm.hitFlash = 1;
    state.rhythm.hitFlashColor = CONFIG.COLORS.danger;
    resetVentLockProgress(vent, true);
    sfxPulseJudgement("MISS");
    spawnJudgementPopup("MISS", CONFIG.COLORS.danger, popupX, popupY, "DOUBLE HIT");
    return;
  }

  let timingGrade = "MISS";
  if (absDiff <= windows.perfect) {
    timingGrade = "PERFECT";
  } else if (absDiff <= windows.good) {
    timingGrade = "GOOD";
  }

  if (timingGrade === "MISS") {
    state.rhythm.stats.miss += 1;
    state.combo = 0;
    state.perfectStreak = 0;
    state.rhythm.hitFlash = 1;
    state.rhythm.hitFlashColor = CONFIG.COLORS.danger;
    resetVentLockProgress(vent, true);
    sfxPulseJudgement("MISS");
    spawnJudgementPopup(
      "MISS",
      CONFIG.COLORS.danger,
      popupX,
      popupY,
      diff < 0 ? "EARLY" : "LATE"
    );
    return;
  }

  // Expected beat value from pattern at nearestBeat
  const patternIdx = ((nearestBeat % pattern.length) + pattern.length) % pattern.length;
  const expectedVal = pattern[patternIdx];
  const expectedChamber = expectedVal === 1 ? 0 : 1; // 1 -> Chamber 1 (left), 0 -> Chamber 2 (right)

  if (chamberIndex !== expectedChamber) {
    state.rhythm.stats.miss += 1;
    state.combo = 0;
    state.perfectStreak = 0;
    state.rhythm.hitFlash = 1;
    state.rhythm.hitFlashColor = CONFIG.COLORS.danger;
    resetVentLockProgress(vent, true);
    sfxPulseJudgement("MISS");
    spawnJudgementPopup("MISS", CONFIG.COLORS.danger, popupX, popupY, "WRONG NODE");
    return;
  }

  // Valid hit matching both beat window and chamber node
  lock.lastScoredBeat = nearestBeat;
  sfxPulseJudgement(timingGrade);
  state.combo += 1;
  if (state.combo > state.maxCombo) {
    state.maxCombo = state.combo;
  }

  // Consecutive PERFECT combo bonus refills a little Battery A
  let bonusText = "";
  if (timingGrade === "PERFECT") {
    state.perfectStreak += 1;
    const chPos = getChamberWorldPos(chamberIndex);
    spawnBioBurst(chPos.x, chPos.y, 16);
    if (state.perfectStreak >= CONFIG.RHYTHM.COMBO_REFILL_STREAK) {
      const bcfg = getBatteryConfig();
      const bonus = CONFIG.RHYTHM.COMBO_REFILL_AMOUNT;
      rig.batteries.a = Math.min(bcfg.max, rig.batteries.a + bonus);
      bonusText = ` +${bonus}A`;
    }
  } else {
    state.perfectStreak = 0;
  }
  const color = timingGrade === "PERFECT" ? "#6effcc" : "#5ef8ff";
  state.rhythm.hitFlash = 1;
  state.rhythm.hitFlashColor = color;
  state.rhythm.stats[timingGrade === "PERFECT" ? "perfect" : "good"] += 1;

  // Advance pin-lock sequence with mechanical spring kick & spark
  const pinIdx = lock.activePin;
  const pin = lock.pins[pinIdx];
  if (pin) {
    pin.state = pin.target;
    pin.vel = pin.target === 1 ? 8.5 : -6.5; // crisp mechanical kick
    pin.seatFlash = 1;
    pin.matched = true;
    lock.activePin += 1;

    const pinCount = lock.pins.length;
    const pinSpacing = 14;
    const startX = vent.x - ((pinCount - 1) * pinSpacing) * 0.5;
    const mouthY = vent.y - vent.height * 0.48;
    spawnLockSparks(startX + pinIdx * pinSpacing, mouthY - 30, pin.target === 1 ? "#5ef8ff" : "#ffb85c");
  }

  spawnJudgementPopup(
    timingGrade,
    color,
    popupX,
    popupY,
    `PIN ${lock.activePin}/${pattern.length}${bonusText}`
  );

  if (lock.activePin >= pattern.length) {
    setVentLockUnlocked(vent, true);
    spawnJudgementPopup("UNLOCKED", "#7affd8", popupX, popupY - 26, `VENT 0${vent.lockIndex + 1}`);
    if (state.vents.every((v) => v.unlocked)) {
      if (state.level < LEVELS.length && state.unlockedLevel <= state.level) {
        state.unlockedLevel = state.level + 1;
        saveUnlockedProgress();
      }
      setGameState(GAME_STATES.WIN);
    }
  }
}

function updateRhythm(dt) {
  if (state.gameState !== GAME_STATES.PLAYING) {
    return;
  }

  // Track which vent's lock pattern is displayed
  const targetIdx = rig.travelling ? rig.targetVent : rig.currentVent;
  if (targetIdx !== state.rhythm.activeVentIndex) {
    state.rhythm.activeVentIndex = targetIdx;
  }

  // Timestamp-based beat calculation prevents drift when tab is hidden
  const nowMs = performance.now();
  const elapsedSec = Math.max(0, (nowMs - state.rhythm.startMs - state.rhythm.pausedAccumMs) / 1000);
  state.rhythm.beat = elapsedSec * getBeatsPerSecond();

  const wholeBeat = Math.floor(state.rhythm.beat);
  if (wholeBeat !== state.rhythm.lastWholeBeat) {
    state.rhythm.lastWholeBeat = wholeBeat;
    state.rhythm.tickFlash = 1; // visual metronome tick pulse
    const vent = state.vents[state.rhythm.activeVentIndex];
    const patLen = vent && vent.lock ? vent.lock.pattern.length : 4;
    sfxMetronomeTick(wholeBeat % patLen === 0);
  } else {
    state.rhythm.tickFlash = Math.max(0, state.rhythm.tickFlash - dt * 4.5);
  }

  state.rhythm.hitFlash = Math.max(0, state.rhythm.hitFlash - dt * 5);

  for (let i = state.rhythm.popups.length - 1; i >= 0; i--) {
    const p = state.rhythm.popups[i];
    p.life += dt;
    p.y -= 36 * dt;
    if (p.life >= p.maxLife) {
      state.rhythm.popups.splice(i, 1);
    }
  }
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
  const rw = rect.width || CONFIG.WIDTH;
  const rh = rect.height || CONFIG.HEIGHT;
  return {
    x: ((clientX - rect.left) / rw) * CONFIG.WIDTH,
    y: ((clientY - rect.top) / rh) * CONFIG.HEIGHT,
  };
}

function handleKeyDown(e) {
  ensureAudio();
  if (e.code === "KeyK" && !e.repeat) {
    toggleMute();
    return;
  }

  if (!e.repeat) {
    if (state.gameState === GAME_STATES.MENU) {
      if (e.code === "Enter" || e.code === "Space") {
        e.preventDefault();
        if (state.ui.showHowTo) {
          state.ui.showHowTo = false;
        } else {
          startLevel(state.levelIndex);
        }
      } else if (e.code === "Escape" && state.ui.showHowTo) {
        state.ui.showHowTo = false;
      } else if (e.code === "KeyH") {
        state.ui.showHowTo = !state.ui.showHowTo;
      }
    } else if (e.code === "Escape" || e.code === "KeyP") {
      if (state.gameState === GAME_STATES.PLAYING) {
        setGameState(GAME_STATES.PAUSED);
      } else if (state.gameState === GAME_STATES.PAUSED) {
        setGameState(GAME_STATES.PLAYING);
      }
    } else if (
      (e.code === "Enter" || e.code === "KeyN") &&
      state.gameState === GAME_STATES.WIN &&
      state.levelIndex < LEVELS.length - 1
    ) {
      startLevel(state.levelIndex + 1);
    } else if (
      e.code === "KeyR" &&
      (state.gameState === GAME_STATES.WIN ||
        state.gameState === GAME_STATES.LOSE ||
        state.gameState === GAME_STATES.PAUSED)
    ) {
      resetLevel();
      state.ui.introTimer = 0; // instant restart
      setGameState(GAME_STATES.PLAYING);
    } else if (
      e.code === "KeyM" &&
      (state.gameState === GAME_STATES.WIN ||
        state.gameState === GAME_STATES.LOSE ||
        state.gameState === GAME_STATES.PAUSED)
    ) {
      state.ui.showHowTo = false;
      setGameState(GAME_STATES.MENU);
    } else if (state.gameState === GAME_STATES.PLAYING) {
      if (state.ui.introTimer > 0) {
        state.ui.introTimer = 0;
      }
      if (e.code === "ArrowLeft" || e.code === "KeyA" || e.code === "ArrowRight" || e.code === "KeyD") {
        e.preventDefault();
        const dir = e.code === "ArrowRight" || e.code === "KeyD" ? 1 : -1;
        const now = state.time;
        const isDoubleTap =
          rig.lastTapDir === dir && now - rig.lastTapTime <= CONFIG.RIG.DOUBLE_TAP_WINDOW;
        rig.lastTapDir = dir;
        rig.lastTapTime = now;
        stepVent(dir, isDoubleTap || isShiftHeld());
      } else if (e.code === "Space") {
        e.preventDefault();
        firePulse(0);
      } else if (e.code === "ShiftLeft" || e.code === "ShiftRight") {
        e.preventDefault();
        firePulse(1);
      }
    }
  }

  input.keys.add(e.code);
}

function bindInput() {
  window.addEventListener("keydown", handleKeyDown);

  window.addEventListener("keyup", (e) => {
    input.keys.delete(e.code);
  });

  const clearHeldInputs = () => {
    input.keys.clear();
    input.mouse.down = false;
    rig.lastTapDir = 0;
  };

  window.addEventListener("blur", clearHeldInputs);
  document.addEventListener("visibilitychange", () => {
    clearHeldInputs();
    if (document.hidden && state.gameState === GAME_STATES.PLAYING) {
      setGameState(GAME_STATES.PAUSED);
    }
  });

  canvas.addEventListener("mousemove", (e) => {
    const pos = toCanvasCoords(e.clientX, e.clientY);
    input.mouse.x = pos.x;
    input.mouse.y = pos.y;

    let hitId = null;
    for (const btn of state.ui.buttons) {
      if (
        !btn.disabled &&
        pos.x >= btn.x &&
        pos.x <= btn.x + btn.w &&
        pos.y >= btn.y &&
        pos.y <= btn.y + btn.h
      ) {
        hitId = btn.id;
        break;
      }
    }
    state.ui.hoveredId = hitId;
    canvas.style.cursor = hitId ? "pointer" : "crosshair";
  });

  canvas.addEventListener("contextmenu", (e) => {
    e.preventDefault();
  });

  canvas.addEventListener("mousedown", (e) => {
    ensureAudio();
    const pos = toCanvasCoords(e.clientX, e.clientY);
    input.mouse.x = pos.x;
    input.mouse.y = pos.y;

    // Handle UI overlay button clicks first
    if (e.button === 0 && state.ui.buttons.length > 0) {
      for (const btn of state.ui.buttons) {
        if (
          !btn.disabled &&
          pos.x >= btn.x &&
          pos.x <= btn.x + btn.w &&
          pos.y >= btn.y &&
          pos.y <= btn.y + btn.h
        ) {
          btn.onClick();
          return;
        }
      }
    }

    if (e.button === 0 && state.gameState === GAME_STATES.PLAYING && state.ui.introTimer > 0) {
      state.ui.introTimer = 0;
    }

    if (e.button === 0) {
      input.mouse.down = true;
      if (state.gameState === GAME_STATES.PLAYING && !rig.travelling) {
        const ventIdx = findVentAt(pos.x, pos.y);
        if (ventIdx !== -1 && ventIdx !== rig.currentVent) {
          startTravelToVent(ventIdx, isShiftHeld());
        } else {
          firePulse(0);
        }
      }
    } else if (e.button === 2) {
      if (state.gameState === GAME_STATES.PLAYING && !rig.travelling) {
        firePulse(1);
      }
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
  state.stateTime += dt;

  if (state.gameState === GAME_STATES.PAUSED) {
    return;
  }

  state.time += dt;
  if (state.gameState === GAME_STATES.PLAYING) {
    if (state.ui.introTimer > 0) {
      state.ui.introTimer = Math.max(0, state.ui.introTimer - dt);
    } else {
      state.elapsed += dt;
      state.timeRemaining = Math.max(0, state.timeRemaining - dt);
      if (state.timeRemaining <= 0) {
        state.loseReason = "TIME EXPIRED";
        setGameState(GAME_STATES.LOSE);
        return;
      }
    }
  }
  updateEnvironment(dt);
  updateVents(dt);
  updateDepthGradients(dt);
  updateRig(dt);
  updateRhythm(dt);
  updatePolishEffects(dt);
}

/* =========================================================
   RENDER
   ========================================================= */
function renderLightRays() {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  for (const ray of state.env.lightRays) {
    const sway = Math.sin(state.time * ray.speed + ray.phase) * 28;
    const shimmer = 0.72 + 0.28 * Math.sin(state.time * ray.speed * 1.4 + ray.phase);
    const xTop = ray.x + sway - state.camera.x * 0.15;
    const xBot = xTop + ray.skew;

    const grad = ctx.createLinearGradient(xTop, 0, xBot, ray.length);
    grad.addColorStop(0, `rgba(110, 215, 255, ${(ray.alpha * shimmer).toFixed(4)})`);
    grad.addColorStop(0.55, `rgba(58, 152, 220, ${(ray.alpha * shimmer * 0.38).toFixed(4)})`);
    grad.addColorStop(1, "rgba(20, 80, 140, 0)");

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(xTop - ray.topWidth * 0.5, 0);
    ctx.lineTo(xTop + ray.topWidth * 0.5, 0);
    ctx.lineTo(xBot + ray.bottomWidth * 0.5, ray.length);
    ctx.lineTo(xBot - ray.bottomWidth * 0.5, ray.length);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function renderMarineSnow() {
  ctx.save();
  for (const p of state.env.marineSnow) {
    const px = p.x - state.camera.x * (p.radius * 0.18);
    ctx.fillStyle = `rgba(195, 232, 255, ${p.alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(px, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function renderBackground() {
  if (state.env.backdrop) {
    ctx.drawImage(state.env.backdrop, 0, 0);
  }

  renderLightRays();

  // 3 pre-rendered parallax layers of trench walls & rock silhouettes
  for (const layer of state.env.parallaxLayers) {
    const ox = -state.camera.x * layer.factor;
    const oy = -state.camera.y * layer.factor * 0.5;
    ctx.drawImage(layer.canvas, ox, oy);
  }

  // Seabed floor anchored along the bottom
  if (state.env.seabed) {
    const sx = -state.camera.x * 0.9;
    const sy = CONFIG.HEIGHT - state.env.seabed.height + 6;
    ctx.drawImage(state.env.seabed, sx, sy);
  }

  renderMarineSnow();
}

function drawUiButton(id, label, x, y, w, h, opts, onClick) {
  const disabled = Boolean(opts && opts.disabled);
  const active = Boolean(opts && opts.active);
  const primary = Boolean(opts && opts.primary);
  const hovered = !disabled && state.ui.hoveredId === id;

  state.ui.buttons.push({ id, x, y, w, h, disabled, onClick });

  ctx.save();
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  if (disabled) {
    grad.addColorStop(0, "rgba(18, 28, 40, 0.72)");
    grad.addColorStop(1, "rgba(10, 16, 26, 0.82)");
  } else if (primary) {
    grad.addColorStop(0, hovered ? "rgba(76, 230, 255, 0.42)" : "rgba(42, 188, 224, 0.34)");
    grad.addColorStop(1, hovered ? "rgba(22, 128, 175, 0.6)" : "rgba(14, 88, 128, 0.56)");
  } else if (active) {
    grad.addColorStop(0, "rgba(88, 255, 198, 0.28)");
    grad.addColorStop(1, "rgba(24, 118, 92, 0.42)");
  } else {
    grad.addColorStop(0, hovered ? "rgba(42, 92, 134, 0.72)" : "rgba(18, 44, 72, 0.72)");
    grad.addColorStop(1, hovered ? "rgba(22, 58, 92, 0.86)" : "rgba(10, 24, 42, 0.86)");
  }

  ctx.fillStyle = grad;
  ctx.strokeStyle = disabled
    ? "rgba(96, 124, 152, 0.3)"
    : primary
      ? (hovered ? "#b8fcff" : "#4ce6ff")
      : active
        ? "#6effcc"
        : (hovered ? "#9ad6f7" : "rgba(92, 168, 224, 0.45)");
  ctx.lineWidth = hovered || primary ? 1.8 : 1.3;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = disabled ? "#647e96" : primary ? "#eaffff" : active ? "#a8ffe0" : "#d9eeff";
  ctx.font = primary ? "700 14px 'Segoe UI', system-ui, sans-serif" : "600 12px 'Consolas', 'Courier New', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + w * 0.5, y + h * 0.5 + 0.5);
  ctx.restore();
}

function renderLevelIntroCard() {
  if (state.gameState !== GAME_STATES.PLAYING || state.ui.introTimer <= 0) return;

  const lvl = getActiveLevel();
  const elapsedIntro = state.ui.introDuration - state.ui.introTimer;
  const enterT = Math.min(1, elapsedIntro / 0.25);
  const exitT = Math.min(1, state.ui.introTimer / 0.4);
  const easeOut = 1 - Math.pow(1 - enterT, 3);
  const alpha = Math.min(easeOut, exitT);
  const slideY = (1 - easeOut) * -22 + (1 - exitT) * 14;
  const cx = CONFIG.WIDTH * 0.5;
  const cy = CONFIG.HEIGHT * 0.42 + slideY;
  const w = 440;
  const h = 156;

  ctx.save();
  ctx.globalAlpha = alpha;

  const grad = ctx.createLinearGradient(0, cy - h * 0.5, 0, cy + h * 0.5);
  grad.addColorStop(0, "rgba(6, 22, 42, 0.92)");
  grad.addColorStop(1, "rgba(2, 10, 22, 0.96)");
  ctx.fillStyle = grad;
  ctx.strokeStyle = "rgba(76, 230, 255, 0.72)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(cx - w * 0.5, cy - h * 0.5, w, h, 10);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#4ce6ff";
  ctx.font = "700 11px 'Consolas', 'Courier New', monospace";
  ctx.fillText(`SECTOR ${lvl.id}  ·  ${lvl.vents.length} VENTS  ·  ${lvl.bpm} BPM  ·  ${lvl.timeLimit}s`, cx, cy - 48);

  ctx.fillStyle = "#e8f6ff";
  ctx.font = "800 26px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(lvl.name, cx, cy - 18);

  ctx.fillStyle = "#7affc6";
  ctx.font = "600 13px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(`OBJECTIVE: ${lvl.objective}`, cx, cy + 14);

  ctx.fillStyle = "#b8dcf7";
  ctx.font = "12px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(lvl.hint || "Match the rhythm bar to unlock every vent", cx, cy + 40);

  ctx.fillStyle = "rgba(140, 185, 220, 0.75)";
  ctx.font = "600 10px 'Consolas', 'Courier New', monospace";
  ctx.fillText("PRESS ANY KEY OR CLICK TO BEGIN", cx, cy + 62);

  ctx.restore();
}

function drawStarShape(cx, cy, outerR, innerR, filled) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  if (filled) {
    ctx.fillStyle = "#ffd15c";
    ctx.fill();
    ctx.strokeStyle = "#fff1b8";
    ctx.lineWidth = 1.4;
    ctx.stroke();
  } else {
    ctx.fillStyle = "rgba(18, 36, 54, 0.7)";
    ctx.fill();
    ctx.strokeStyle = "rgba(120, 165, 200, 0.45)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();
}

function renderEndStatsPanel(cx, cy, isWin) {
  const acc = getAccuracyPercent();
  const hullPct = Math.round(rig.hull);
  const stars = isWin ? getStarRating() : 0;

  if (isWin) {
    for (let i = 0; i < 3; i++) {
      drawStarShape(cx + (i - 1) * 42, cy - 52, 16, 7.5, i < stars);
    }
  }

  const pw = 360;
  const ph = 72;
  const px = cx - pw * 0.5;
  const py = cy - 26;
  ctx.fillStyle = "rgba(4, 14, 28, 0.88)";
  ctx.strokeStyle = isWin ? "rgba(92, 255, 168, 0.45)" : "rgba(255, 92, 119, 0.45)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, 8);
  ctx.fill();
  ctx.stroke();

  const items = [
    { label: "TIME", value: formatTimer(state.elapsed) },
    { label: "ACCURACY", value: `${acc}%` },
    { label: "BEST COMBO", value: `×${state.maxCombo}` },
    { label: "HULL LEFT", value: `${hullPct}%` },
  ];

  const colW = pw / items.length;
  items.forEach((item, i) => {
    const ix = px + colW * i + colW * 0.5;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.font = "600 9px 'Consolas', 'Courier New', monospace";
    ctx.fillStyle = "#8cb4d6";
    ctx.fillText(item.label, ix, py + 16);

    ctx.font = "700 15px 'Consolas', 'Courier New', monospace";
    ctx.fillStyle = "#e8f6ff";
    ctx.fillText(item.value, ix, py + 34);
  });
}

function renderStateView() {
  state.ui.buttons = [];
  const cx = CONFIG.WIDTH / 2;
  const cy = CONFIG.HEIGHT / 2;
  const pulse = 0.55 + 0.45 * Math.sin(state.time * 2.5);

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  if (state.gameState === GAME_STATES.MENU) {
    ctx.fillStyle = "rgba(2, 10, 22, 0.42)";
    ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

    // Subtle animated sonar ring behind title
    ctx.beginPath();
    ctx.arc(cx, cy - 118, 52 + pulse * 8, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(76, 230, 255, ${(0.18 + pulse * 0.22).toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = CONFIG.COLORS.textPrimary;
    ctx.font = "800 36px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("G1331: NAUTILUS SOLENOID", cx, cy - 118);

    ctx.fillStyle = "#8ce9ff";
    ctx.font = "600 13px 'Consolas', 'Courier New', monospace";
    ctx.fillText("ABYSSAL CHAMBER-BALLAST PULSE STRATEGY", cx, cy - 82);

    if (state.ui.showHowTo) {
      const pw = 520;
      const ph = 248;
      const px = cx - pw * 0.5;
      const py = cy - 42;

      ctx.fillStyle = "rgba(4, 16, 32, 0.94)";
      ctx.strokeStyle = "rgba(76, 230, 255, 0.55)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#4ce6ff";
      ctx.font = "700 16px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("HOW TO PLAY", cx, py + 28);

      const lines = [
        "← / → (or A / D / Click vent) : Move rig between vents",
        "Double-tap ←/→ or Shift+Click : High-speed dash (drains Batt B)",
        "Space / Left-click : Fire Chamber 1 (matches beat '1')",
        "Shift / Right-click : Fire Chamber 2 (matches beat '0')",
        "Consecutive PERFECT hits refill Battery A (+6A)",
        "Level 2 depth gradients crush hull — wait or dash through!",
        "P / Esc : Pause   ·   R : Restart   ·   M : Menu   ·   K : Mute",
      ];

      ctx.textAlign = "left";
      ctx.font = "12px 'Consolas', 'Courier New', monospace";
      ctx.fillStyle = "#d4ecff";
      lines.forEach((line, i) => {
        ctx.fillText(line, px + 34, py + 62 + i * 21);
      });

      drawUiButton("btn_close_howto", "BACK TO MENU", cx - 90, py + ph - 44, 180, 32, { primary: true }, () => {
        state.ui.showHowTo = false;
      });
    } else {
      // Level select row (Level 2 unlocks after clearing Level 1)
      ctx.fillStyle = "rgba(170, 214, 245, 0.78)";
      ctx.font = "600 11px 'Consolas', 'Courier New', monospace";
      ctx.fillText("SELECT SECTOR", cx, cy - 34);

      const lvlBtnW = 190;
      const lvlBtnH = 44;
      const gap = 18;
      const startX = cx - lvlBtnW - gap * 0.5;
      LEVELS.forEach((lvl, idx) => {
        const locked = lvl.id > state.unlockedLevel;
        const selected = state.levelIndex === idx;
        const label = locked ? `LVL ${lvl.id} · LOCKED` : `LVL ${lvl.id} · ${lvl.name.split(" ")[0]}`;
        drawUiButton(
          `btn_lvl_${lvl.id}`,
          label,
          startX + idx * (lvlBtnW + gap),
          cy - 18,
          lvlBtnW,
          lvlBtnH,
          { disabled: locked, active: selected },
          () => {
            state.levelIndex = idx;
            loadLevel(idx);
          }
        );
      });

      // Primary Start & How-to-Play buttons
      drawUiButton("btn_start", "START MISSION", cx - 120, cy + 52, 240, 44, { primary: true }, () => {
        startLevel(state.levelIndex);
      });

      drawUiButton("btn_howto", "HOW TO PLAY", cx - 95, cy + 108, 190, 34, {}, () => {
        state.ui.showHowTo = true;
      });

      ctx.fillStyle = CONFIG.COLORS.textMuted;
      ctx.font = "11px 'Consolas', 'Courier New', monospace";
      ctx.fillText("ENTER: START  ·  H: HOW TO PLAY  ·  K: MUTE", cx, cy + 166);
    }
  } else if (state.gameState === GAME_STATES.PAUSED) {
    ctx.fillStyle = "rgba(2, 8, 18, 0.72)";
    ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

    ctx.fillStyle = CONFIG.COLORS.warn;
    ctx.font = "800 34px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("PAUSED", cx, cy - 66);

    drawUiButton("btn_resume", "RESUME (P)", cx - 110, cy - 18, 220, 40, { primary: true }, () => {
      setGameState(GAME_STATES.PLAYING);
    });
    drawUiButton("btn_restart", "RESTART (R)", cx - 110, cy + 34, 220, 36, {}, () => {
      resetLevel();
      setGameState(GAME_STATES.PLAYING);
    });
    drawUiButton("btn_menu", "TITLE MENU", cx - 110, cy + 80, 220, 36, {}, () => {
      state.ui.showHowTo = false;
      setGameState(GAME_STATES.MENU);
    });
  } else if (state.gameState === GAME_STATES.WIN) {
    ctx.fillStyle = "rgba(2, 16, 18, 0.8)";
    ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

    const hasNext = state.levelIndex < LEVELS.length - 1;
    ctx.fillStyle = CONFIG.COLORS.success;
    ctx.font = "800 34px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(hasNext ? `LEVEL ${state.level} CLEARED` : "LOCK SEQUENCE COMPLETE", cx, cy - 108);

    renderEndStatsPanel(cx, cy - 4, true);

    if (hasNext) {
      drawUiButton("btn_next", "NEXT LEVEL (N)", cx - 120, cy + 56, 240, 40, { primary: true }, () => {
        startLevel(state.levelIndex + 1);
      });
    }
    drawUiButton("btn_win_restart", "REPLAY (R)", cx - 110, cy + (hasNext ? 106 : 60), 220, 34, {}, () => {
      resetLevel();
      state.ui.introTimer = 0;
      setGameState(GAME_STATES.PLAYING);
    });
    drawUiButton("btn_win_menu", "TITLE MENU (M)", cx - 110, cy + (hasNext ? 148 : 102), 220, 34, {}, () => {
      state.ui.showHowTo = false;
      setGameState(GAME_STATES.MENU);
    });
  } else if (state.gameState === GAME_STATES.LOSE) {
    ctx.fillStyle = "rgba(20, 4, 10, 0.8)";
    ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

    ctx.fillStyle = CONFIG.COLORS.danger;
    ctx.font = "800 34px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(state.loseReason || (state.timeRemaining <= 0 ? "TIME EXPIRED" : "HULL BREACH"), cx, cy - 92);

    renderEndStatsPanel(cx, cy - 4, false);

    drawUiButton("btn_lose_retry", "RETRY (R)", cx - 110, cy + 62, 220, 40, { primary: true }, () => {
      resetLevel();
      state.ui.introTimer = 0;
      setGameState(GAME_STATES.PLAYING);
    });
    drawUiButton("btn_lose_menu", "TITLE MENU (M)", cx - 110, cy + 112, 220, 34, {}, () => {
      state.ui.showHowTo = false;
      setGameState(GAME_STATES.MENU);
    });
  }

  // Always-accessible bottom-right mute toggle button
  drawUiButton(
    "btn_mute",
    state.audio.muted ? "MUTE [K]" : "SFX [K]",
    CONFIG.WIDTH - 92,
    CONFIG.HEIGHT - 34,
    80,
    24,
    { active: !state.audio.muted },
    () => {
      toggleMute();
    }
  );

  ctx.restore();
}

function formatTimer(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function renderGameHud() {
  if (state.gameState !== GAME_STATES.PLAYING && state.gameState !== GAME_STATES.PAUSED) {
    return;
  }

  const hcfg = CONFIG.HUD;
  const lvl = getActiveLevel();
  const totalLocks = state.vents.length;
  const openLocks = state.vents.filter((v) => v.unlocked).length;
  const levelName = lvl.name || hcfg.LEVEL_NAMES[state.level] || `SECTOR ${state.level}`;

  ctx.save();

  // Top-center mission & objective panel
  const cw = hcfg.TOP_CENTER_W;
  const ch = hcfg.TOP_CENTER_H;
  const cx = (CONFIG.WIDTH - cw) * 0.5;
  const cy = hcfg.TOP_PANEL_Y;

  const cGrad = ctx.createLinearGradient(0, cy, 0, cy + ch);
  cGrad.addColorStop(0, "rgba(6, 20, 38, 0.88)");
  cGrad.addColorStop(1, "rgba(2, 9, 18, 0.94)");
  ctx.fillStyle = cGrad;
  ctx.strokeStyle = "rgba(76, 230, 255, 0.34)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(cx, cy, cw, ch, 8);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#e4f4ff";
  ctx.font = hcfg.FONT_TITLE;
  ctx.fillText(`LVL ${state.level} · ${levelName}`, cx + cw * 0.5, cy + 9);

  ctx.fillStyle = "rgba(130, 218, 255, 0.82)";
  ctx.font = hcfg.FONT_SMALL;
  ctx.fillText(`OBJECTIVE: ${hcfg.OBJECTIVE_TEXT.toUpperCase()}`, cx + cw * 0.5, cy + 27);

  ctx.fillStyle = openLocks === totalLocks ? "#6effa0" : state.timeRemaining < 20 ? "#ff6b7d" : "#ffd38a";
  ctx.font = hcfg.FONT_MONO;
  ctx.fillText(
    `LOCKS ${openLocks}/${totalLocks}   ·   TIME ${formatTimer(state.timeRemaining)}`,
    cx + cw * 0.5,
    cy + 43
  );

  // On-screen level hint banner (e.g. Level 1 tutorial prompt)
  if (lvl.hint && state.gameState === GAME_STATES.PLAYING) {
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.font = "600 11px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = "rgba(182, 236, 255, 0.85)";
    ctx.fillText(lvl.hint, cx + cw * 0.5, cy + ch + 10);
  }

  // Top-right telemetry panel (Hull Integrity + Beat/Combo)
  const rw = hcfg.TOP_RIGHT_W;
  const rh = hcfg.TOP_RIGHT_H;
  const rx = CONFIG.WIDTH - rw - hcfg.PADDING;
  const ry = hcfg.TOP_PANEL_Y;

  const rGrad = ctx.createLinearGradient(0, ry, 0, ry + rh);
  rGrad.addColorStop(0, "rgba(6, 20, 38, 0.88)");
  rGrad.addColorStop(1, "rgba(2, 9, 18, 0.94)");
  ctx.fillStyle = rGrad;
  ctx.strokeStyle = "rgba(76, 230, 255, 0.34)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(rx, ry, rw, rh, 8);
  ctx.fill();
  ctx.stroke();

  // Hull integrity bar
  const hullRatio = Math.max(0, Math.min(1, rig.hull / CONFIG.RIG.MAX_HULL));
  const barX = rx + 14;
  const barW = rw - 28;
  const barY = ry + 26;
  const barH = 10;

  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.font = hcfg.FONT_SMALL;
  ctx.fillStyle = "#b8dcf7";
  ctx.fillText("HULL INTEGRITY", barX, barY - 4);

  ctx.textAlign = "right";
  ctx.fillStyle = hullRatio < 0.3 ? "#ff6b7d" : "#d9eeff";
  ctx.fillText(`${Math.round(rig.hull)}%`, barX + barW, barY - 4);

  ctx.fillStyle = "rgba(3, 10, 20, 0.92)";
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 3);
  ctx.fill();

  if (hullRatio > 0.01) {
    ctx.fillStyle = getBatteryColor(hullRatio);
    ctx.beginPath();
    ctx.roundRect(barX + 1, barY + 1, (barW - 2) * hullRatio, barH - 2, 2);
    ctx.fill();
  }

  ctx.strokeStyle = "rgba(92, 168, 224, 0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 3);
  ctx.stroke();

  // Current beat & combo readout
  const beatNum = Math.floor(Math.max(0, state.rhythm.beat)) + 1;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = hcfg.FONT_MONO;
  ctx.fillStyle = "#8ce9ff";
  ctx.fillText(`BEAT ${beatNum}`, barX, ry + 48);

  ctx.textAlign = "right";
  ctx.fillStyle = state.combo >= 4 ? "#6effa0" : state.combo > 0 ? "#ffd38a" : "#8cb4d6";
  ctx.fillText(`COMBO ×${state.combo}`, barX + barW, ry + 48);

  // Bottom control hints strip
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.font = hcfg.FONT_HINT;
  ctx.fillStyle = "rgba(182, 220, 248, 0.58)";
  ctx.fillText(hcfg.CONTROLS_HINT, CONFIG.WIDTH * 0.5, CONFIG.HEIGHT - 3);

  ctx.restore();
}

function getBatteryColor(ratio) {
  // Smooth color shift: green (>=0.6) -> amber (0.35) -> red (<=0.15)
  const r = Math.max(0, Math.min(1, ratio));
  if (r >= 0.55) {
    const t = (r - 0.55) / 0.45;
    const red = Math.round(255 + (78 - 255) * t);
    const green = Math.round(188 + (242 - 188) * t);
    const blue = Math.round(64 + (142 - 64) * t);
    return `rgb(${red}, ${green}, ${blue})`;
  }
  const t = Math.max(0, (r - 0.15) / 0.4);
  const red = 255;
  const green = Math.round(78 + (188 - 78) * t);
  const blue = Math.round(92 + (64 - 92) * t);
  return `rgb(${red}, ${green}, ${blue})`;
}

function renderChargeArrow(cx, cy, color, phase) {
  const drift = ((state.time * 2.2 + phase) % 1) * 5;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(cx - 4, cy + 2 - drift * 0.6);
  ctx.lineTo(cx, cy - 2.5 - drift * 0.6);
  ctx.lineTo(cx + 4, cy + 2 - drift * 0.6);
  ctx.stroke();
  ctx.restore();
}

function renderBatteryHud() {
  if (state.gameState !== GAME_STATES.PLAYING && state.gameState !== GAME_STATES.PAUSED) {
    return;
  }

  const panelX = 16;
  const panelY = 16;
  const panelW = 148;
  const panelH = 152;

  ctx.save();

  const panelGrad = ctx.createLinearGradient(0, panelY, 0, panelY + panelH);
  panelGrad.addColorStop(0, "rgba(6, 20, 38, 0.88)");
  panelGrad.addColorStop(1, "rgba(2, 9, 18, 0.94)");
  ctx.fillStyle = panelGrad;
  ctx.strokeStyle = "rgba(76, 230, 255, 0.36)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(panelX, panelY, panelW, panelH, 8);
  ctx.fill();
  ctx.stroke();

  // Header label
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = "rgba(170, 214, 245, 0.72)";
  ctx.font = "700 9px 'Consolas', 'Courier New', monospace";
  ctx.fillText("DUAL CELL ARRAY", panelX + panelW * 0.5, panelY + 8);

  const cellCount = 8;
  const cellW = 36;
  const cellH = 7;
  const cellGap = 3;
  const stackH = cellCount * cellH + (cellCount - 1) * cellGap;
  const stackTop = panelY + 34;

  const stacks = [
    {
      tag: "A",
      sub: "PULSE",
      actual: rig.batteries.a,
      display: rig.batteries.displayA,
      cx: panelX + 42,
      phase: 0,
    },
    {
      tag: "B",
      sub: "DASH",
      actual: rig.batteries.b,
      display: rig.batteries.displayB,
      cx: panelX + 106,
      phase: 0.45,
    },
  ];

  // Irregular flicker when below 20%
  const lowFlicker =
    Math.sin(state.time * 28) * Math.sin(state.time * 13) > -0.15 ? 1 : 0.28;

  const bcfg = getBatteryConfig();
  for (const s of stacks) {
    const actualRatio = Math.max(0, Math.min(1, s.actual / bcfg.max));
    const displayRatio = Math.max(0, Math.min(1, s.display / bcfg.max));
    const isCritical = actualRatio < 0.2;
    const isCharging = s.actual < bcfg.max && state.gameState === GAME_STATES.PLAYING;
    const fillColor = getBatteryColor(displayRatio);
    const flickerAlpha = isCritical ? lowFlicker : 1;

    // Battery cap nub
    ctx.fillStyle = isCritical ? `rgba(255, 92, 119, ${flickerAlpha})` : "rgba(120, 178, 220, 0.5)";
    ctx.fillRect(s.cx - 8, stackTop - 6, 16, 4);

    // Outer cell housing frame
    ctx.fillStyle = "rgba(3, 10, 20, 0.9)";
    ctx.strokeStyle = isCritical
      ? `rgba(255, 92, 119, ${(0.45 + 0.5 * flickerAlpha).toFixed(3)})`
      : "rgba(92, 168, 224, 0.35)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(s.cx - cellW * 0.5 - 3, stackTop - 2, cellW + 6, stackH + 4, 4);
    ctx.fill();
    ctx.stroke();

    // Vertical cell stack (bottom-up)
    for (let i = 0; i < cellCount; i++) {
      const cellMin = i / cellCount;
      const cellMax = (i + 1) / cellCount;
      const cy = stackTop + stackH - (i + 1) * cellH - i * cellGap;
      const cx = s.cx - cellW * 0.5;

      // Empty cell slot
      ctx.fillStyle = "rgba(16, 36, 56, 0.55)";
      ctx.beginPath();
      ctx.roundRect(cx, cy, cellW, cellH, 1.5);
      ctx.fill();

      // Smoothly drained trailing cell fraction
      const displayFill = Math.max(0, Math.min(1, (displayRatio - cellMin) / (cellMax - cellMin)));
      const actualFill = Math.max(0, Math.min(1, (actualRatio - cellMin) / (cellMax - cellMin)));

      if (displayFill > actualFill + 0.02) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
        ctx.beginPath();
        ctx.roundRect(cx, cy, cellW, cellH, 1.5);
        ctx.fill();
      }

      if (actualFill > 0.02 || displayFill > 0.02) {
        const level = Math.max(actualFill, displayFill);
        ctx.save();
        ctx.globalAlpha = flickerAlpha * (0.45 + 0.55 * level);
        ctx.fillStyle = fillColor;
        ctx.beginPath();
        ctx.roundRect(cx, cy, cellW, cellH, 1.5);
        ctx.fill();
        ctx.restore();
      }
    }

    // Charge arrow when recharging
    if (isCharging && rig.docked) {
      renderChargeArrow(s.cx, stackTop - 10, "#7affc6", s.phase);
    } else if (isCharging) {
      renderChargeArrow(s.cx, stackTop - 10, "rgba(122, 255, 198, 0.55)", s.phase);
    }

    // Numeric percent label
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.font = "700 11px 'Consolas', 'Courier New', monospace";
    ctx.fillStyle = isCritical
      ? `rgba(255, 92, 119, ${flickerAlpha})`
      : "#e2f3ff";
    ctx.fillText(`${Math.round(s.display)}%`, s.cx, stackTop + stackH + 5);

    ctx.font = "600 9px 'Consolas', 'Courier New', monospace";
    ctx.fillStyle = "#8cb4d6";
    ctx.fillText(`${s.tag}·${s.sub}`, s.cx, stackTop + stackH + 18);
  }

  // Dash-ready / cooldown indicator pill
  const dashReady = rig.dashCooldown <= 0 && rig.batteries.b >= bcfg.drainDash;
  const cdRatio = Math.max(0, Math.min(1, rig.dashCooldown / CONFIG.RIG.DASH_COOLDOWN));
  const indX = panelX + 10;
  const indW = panelW - 20;
  const indY = panelY + panelH - 20;
  ctx.fillStyle = dashReady ? "rgba(92, 255, 198, 0.22)" : "rgba(40, 22, 28, 0.65)";
  ctx.strokeStyle = dashReady ? "rgba(92, 255, 198, 0.65)" : "rgba(255, 152, 92, 0.45)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(indX, indY, indW, 13, 3);
  ctx.fill();
  ctx.stroke();

  if (cdRatio > 0.01) {
    ctx.fillStyle = "rgba(255, 184, 92, 0.55)";
    ctx.beginPath();
    ctx.roundRect(indX + 1, indY + 1, (indW - 2) * (1 - cdRatio), 11, 2);
    ctx.fill();
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 8.5px 'Consolas', 'Courier New', monospace";
  ctx.fillStyle = dashReady ? "#8effda" : "#ffd099";
  ctx.fillText(
    dashReady
      ? "DASH READY"
      : rig.dashCooldown > 0
        ? `COOLING ${rig.dashCooldown.toFixed(1)}s`
        : "LOW BATT B",
    indX + indW * 0.5,
    indY + 6.8
  );

  ctx.restore();
}

function renderVentPlume(vent, mouthY, shimmer) {
  const plumeHeight = 96 + shimmer * 22;

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  // Outer teal thermal plume
  const tealGrad = ctx.createRadialGradient(
    vent.x,
    mouthY - 22,
    4,
    vent.x,
    mouthY - plumeHeight * 0.55,
    vent.width * 0.92
  );
  if (vent.unlocked) {
    tealGrad.addColorStop(0, "rgba(85, 255, 210, 0.42)");
    tealGrad.addColorStop(0.45, "rgba(42, 224, 210, 0.2)");
    tealGrad.addColorStop(1, "rgba(20, 120, 140, 0)");
  } else {
    tealGrad.addColorStop(0, "rgba(48, 220, 215, 0.34)");
    tealGrad.addColorStop(0.5, "rgba(26, 150, 175, 0.14)");
    tealGrad.addColorStop(1, "rgba(12, 65, 95, 0)");
  }
  ctx.fillStyle = tealGrad;
  ctx.beginPath();
  ctx.ellipse(
    vent.x + Math.sin(state.time * 1.9 + vent.pulsePhase) * 5,
    mouthY - plumeHeight * 0.42,
    vent.width * 0.62,
    plumeHeight * 0.6,
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();

  // Inner glowing core (turns green when unlocked)
  const orangeGrad = ctx.createRadialGradient(
    vent.x,
    mouthY + 2,
    2,
    vent.x,
    mouthY - 28,
    vent.width * 0.55
  );
  if (vent.unlocked) {
    orangeGrad.addColorStop(0, `rgba(92, 255, 148, ${(0.62 + shimmer * 0.24).toFixed(3)})`);
    orangeGrad.addColorStop(0.48, "rgba(42, 210, 118, 0.28)");
    orangeGrad.addColorStop(1, "rgba(20, 140, 80, 0)");
  } else {
    orangeGrad.addColorStop(0, `rgba(255, 168, 64, ${(0.58 + shimmer * 0.24).toFixed(3)})`);
    orangeGrad.addColorStop(0.48, "rgba(255, 110, 42, 0.24)");
    orangeGrad.addColorStop(1, "rgba(40, 180, 190, 0)");
  }
  ctx.fillStyle = orangeGrad;
  ctx.beginPath();
  ctx.ellipse(
    vent.x,
    mouthY - 16,
    vent.width * 0.34,
    36 + shimmer * 8,
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();

  ctx.restore();
}

function renderVentChimney(vent, mouthY, shimmer) {
  const hw = vent.width * 0.5;
  const topW = hw * 0.62;
  const baseY = vent.y + vent.height * 0.52;

  // Chimney rock silhouette
  const rockGrad = ctx.createLinearGradient(vent.x - hw, mouthY, vent.x + hw, baseY);
  rockGrad.addColorStop(0, "#1d3145");
  rockGrad.addColorStop(0.45, "#102030");
  rockGrad.addColorStop(1, "#050b13");

  ctx.fillStyle = rockGrad;
  ctx.beginPath();
  ctx.moveTo(vent.x - hw - 10, baseY);
  ctx.lineTo(vent.x - hw * 0.88, mouthY + vent.height * 0.48);
  ctx.lineTo(vent.x - topW - 4, mouthY + 12);
  ctx.lineTo(vent.x - topW + 2, mouthY);
  ctx.lineTo(vent.x - topW * 0.25, mouthY + 4);
  ctx.lineTo(vent.x + topW * 0.28, mouthY - 2);
  ctx.lineTo(vent.x + topW, mouthY + 3);
  ctx.lineTo(vent.x + topW + 6, mouthY + 18);
  ctx.lineTo(vent.x + hw * 0.92, mouthY + vent.height * 0.56);
  ctx.lineTo(vent.x + hw + 12, baseY);
  ctx.closePath();
  ctx.fill();

  // Rim highlight
  ctx.strokeStyle = vent.unlocked
    ? "rgba(88, 255, 206, 0.48)"
    : "rgba(92, 168, 210, 0.28)";
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Cracked glowing fissures across the chimney face
  const crackGlow = vent.unlocked
    ? `rgba(92, 255, 214, ${(0.55 + shimmer * 0.35).toFixed(3)})`
    : `rgba(255, 138, 56, ${(0.45 + shimmer * 0.35).toFixed(3)})`;

  ctx.save();
  ctx.strokeStyle = crackGlow;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(vent.x - topW * 0.4, mouthY + 6);
  ctx.lineTo(vent.x - topW * 0.22, mouthY + 22);
  ctx.lineTo(vent.x - topW * 0.52, mouthY + 36);
  ctx.lineTo(vent.x - topW * 0.3, mouthY + 52);

  ctx.moveTo(vent.x + topW * 0.32, mouthY + 5);
  ctx.lineTo(vent.x + topW * 0.16, mouthY + 20);
  ctx.lineTo(vent.x + topW * 0.42, mouthY + 34);
  ctx.stroke();

  // Inner vent throat glow
  const throatGrad = ctx.createRadialGradient(vent.x, mouthY + 2, 2, vent.x, mouthY + 4, topW * 0.85);
  throatGrad.addColorStop(0, vent.unlocked ? "#6effa0" : "#ffba5a");
  throatGrad.addColorStop(0.55, vent.unlocked ? "rgba(44, 224, 118, 0.68)" : "rgba(255, 102, 34, 0.62)");
  throatGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = throatGrad;
  ctx.beginPath();
  ctx.ellipse(vent.x, mouthY + 3, topW * 0.78, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle lock index indicator
  ctx.fillStyle = vent.unlocked ? "#8affde" : "rgba(186, 224, 255, 0.75)";
  ctx.font = "600 11px 'Consolas', 'Courier New', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`0${vent.lockIndex + 1}`, vent.x, baseY - 14);
  ctx.restore();
}

function renderVentBubbles(vent, mouthY) {
  ctx.save();
  for (const b of vent.bubbles) {
    const progress = b.offsetY / 135;
    const bx =
      vent.x +
      b.offsetX +
      Math.sin(state.time * b.wobbleFreq + b.phase) * b.wobbleAmp * (0.4 + progress * 0.8);
    const by = mouthY - 4 - b.offsetY;
    const alpha = b.alpha * (1 - progress * 0.78);
    const r = b.radius * (0.75 + progress * 0.45);

    ctx.strokeStyle = vent.unlocked
      ? `rgba(128, 255, 226, ${alpha.toFixed(3)})`
      : `rgba(148, 232, 245, ${alpha.toFixed(3)})`;
    ctx.fillStyle = `rgba(210, 248, 255, ${(alpha * 0.25).toFixed(3)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Small bubble specular dot
    ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.65).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(bx - r * 0.3, by - r * 0.3, Math.max(0.7, r * 0.22), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function renderVentPinLock(vent, mouthY, shimmer) {
  const lock = vent.lock;
  if (!lock) return;

  const pinCount = lock.pins.length;
  const pinSpacing = 14;
  const houseW = Math.max(58, pinCount * pinSpacing + 20);
  const houseH = 30;
  const cx = vent.x + (lock.buzzTimer > 0 ? Math.sin(state.time * 75) * 4.5 * (lock.buzzTimer / 0.28) : 0);
  const cy = mouthY - 30;
  const open = lock.openProgress;
  const slideOut = open * (houseW * 0.28);

  ctx.save();

  // Mount struts attaching housing to chimney rim
  ctx.strokeStyle = lock.unlocked ? "#4fd8b6" : "#44627e";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - houseW * 0.28, mouthY + 2);
  ctx.lineTo(cx - houseW * 0.28 - slideOut * 0.5, cy + houseH * 0.5 - 2);
  ctx.moveTo(cx + houseW * 0.28, mouthY + 2);
  ctx.lineTo(cx + houseW * 0.28 + slideOut * 0.5, cy + houseH * 0.5 - 2);
  ctx.stroke();

  // Unlock flash bloom when completing the lock
  if (lock.flash > 0.02 || open > 0.2) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const glowAlpha = Math.max(lock.flash * 0.55, open * 0.22);
    const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, houseW * 0.85);
    glow.addColorStop(0, `rgba(92, 255, 206, ${glowAlpha.toFixed(3)})`);
    glow.addColorStop(1, "rgba(20, 120, 110, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, houseW * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Split sliding housing halves (separate on open animation)
  const halfW = houseW * 0.5;
  const leftX = cx - halfW - slideOut;
  const rightX = cx + slideOut;
  const topY = cy - houseH * 0.5;

  const bodyGrad = ctx.createLinearGradient(0, topY, 0, topY + houseH);
  if (lock.unlocked) {
    bodyGrad.addColorStop(0, "#1d524c");
    bodyGrad.addColorStop(1, "#0a2221");
  } else {
    bodyGrad.addColorStop(0, "#243b54");
    bodyGrad.addColorStop(1, "#0c1928");
  }

  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = lock.buzzTimer > 0
    ? `rgba(255, 92, 119, ${(0.75 + shimmer * 0.2).toFixed(3)})`
    : lock.unlocked
      ? `rgba(92, 255, 206, ${(0.65 + shimmer * 0.25).toFixed(3)})`
      : `rgba(255, 168, 76, ${(0.48 + shimmer * 0.22).toFixed(3)})`;
  ctx.lineWidth = lock.buzzTimer > 0 ? 2.2 : 1.6;

  // Left jaw
  ctx.beginPath();
  ctx.roundRect(leftX, topY, halfW - 1, houseH, [5, 2, 2, 5]);
  ctx.fill();
  ctx.stroke();

  // Right jaw
  ctx.beginPath();
  ctx.roundRect(rightX + 1, topY, halfW - 1, houseH, [2, 5, 5, 2]);
  ctx.fill();
  ctx.stroke();

  // Pins row (3 to 5 pins): retracted (0) or extended (1)
  const startX = cx - ((pinCount - 1) * pinSpacing) * 0.5;
  const slotBottomY = cy + 3;

  for (let i = 0; i < pinCount; i++) {
    const pin = lock.pins[i];
    const spread = (i - (pinCount - 1) * 0.5) * open * 4;
    const px = startX + i * pinSpacing + spread;
    const isTargetHigh = pin.target === 1;
    const pinH = 6 + pin.ext * 13;

    // Pin slot recess (highlight active next pin)
    const isActiveSlot = !lock.unlocked && i === lock.activePin;
    ctx.fillStyle = isActiveSlot ? "rgba(76, 230, 255, 0.24)" : "rgba(3, 9, 18, 0.85)";
    ctx.fillRect(px - 4, topY + 3, 8, 15);
    if (isActiveSlot) {
      ctx.strokeStyle = "rgba(94, 248, 255, 0.65)";
      ctx.lineWidth = 1;
      ctx.strokeRect(px - 4, topY + 3, 8, 15);
    }

    // Pin body
    const pinColor = lock.unlocked
      ? "#6effcc"
      : pin.matched
        ? "#5ceeff"
        : pin.ext > 0.5
          ? "#ffb356"
          : "#6c89a6";

    ctx.fillStyle = pinColor;
    ctx.beginPath();
    ctx.roundRect(px - 3, slotBottomY - pinH, 6, pinH, 2);
    ctx.fill();

    // Mechanical seat flash when pin snaps in
    if (pin.seatFlash > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = `rgba(190, 255, 240, ${(pin.seatFlash * 0.65).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, slotBottomY - pinH * 0.5, 9 * pin.seatFlash + 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Small pin cap highlight
    ctx.fillStyle = "rgba(255, 255, 255, 0.65)";
    ctx.fillRect(px - 2, slotBottomY - pinH + 1, 4, 2);

    // Target pattern indicator pip along bottom bezel
    const pipY = topY + houseH - 6.5;
    ctx.beginPath();
    ctx.arc(px, pipY, 3, 0, Math.PI * 2);
    if (isTargetHigh) {
      ctx.fillStyle = lock.unlocked ? "#6effcc" : "#ffb356";
      ctx.fill();
    } else {
      ctx.fillStyle = "rgba(8, 20, 34, 0.9)";
      ctx.fill();
      ctx.strokeStyle = lock.unlocked
        ? "rgba(110, 255, 204, 0.75)"
        : "rgba(140, 190, 226, 0.58)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  // Status LED dot on top-left corner of housing
  ctx.fillStyle = lock.unlocked ? "#6effcc" : "#ff8d4d";
  ctx.beginPath();
  ctx.arc(leftX + 5, topY + 5, 2.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function renderVents() {
  for (const vent of state.vents) {
    const shimmer = 0.5 + 0.5 * Math.sin(state.time * 3.1 + vent.pulsePhase);
    const mouthY = vent.y - vent.height * 0.48;

    renderVentPlume(vent, mouthY, shimmer);
    renderVentBubbles(vent, mouthY);
    renderVentChimney(vent, mouthY, shimmer);
    renderVentPinLock(vent, mouthY, shimmer);
  }
}

function renderRigChamber(ch, cx, cy) {
  const w = CONFIG.RIG.CHAMBER_W;
  const h = CONFIG.RIG.CHAMBER_H;
  const left = cx - w * 0.5;
  const top = cy - h * 0.5;
  const g = ch.glow;

  ctx.save();

  // Energized outer halo (plus subtle idle coil breath pulse)
  const breath = state.gameState === GAME_STATES.PLAYING && rig.docked
    ? 0.08 + 0.07 * Math.sin(state.time * 4.2 + (ch.side === "left" ? 0 : Math.PI))
    : 0;
  const glowAmt = Math.max(g, breath);
  if (glowAmt > 0.02) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, 42 + glowAmt * 6);
    halo.addColorStop(
      0,
      ch.side === "left"
        ? `rgba(92, 245, 255, ${(0.58 * glowAmt).toFixed(3)})`
        : `rgba(255, 196, 98, ${(0.54 * glowAmt).toFixed(3)})`
    );
    halo.addColorStop(
      0.5,
      ch.side === "left"
        ? `rgba(42, 188, 255, ${(0.28 * glowAmt).toFixed(3)})`
        : `rgba(255, 148, 62, ${(0.24 * glowAmt).toFixed(3)})`
    );
    halo.addColorStop(1, "rgba(20, 100, 180, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, 42 + glowAmt * 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Plunger rod inside chamber (extends downward when energized)
  const plungerDrop = ch.plungerExt * 16;
  const rodGrad = ctx.createLinearGradient(cx - 4, 0, cx + 4, 0);
  rodGrad.addColorStop(0, "#75899e");
  rodGrad.addColorStop(0.5, g > 0.2 ? "#b6f7ff" : "#d8e6f2");
  rodGrad.addColorStop(1, "#3b4b5c");
  ctx.fillStyle = rodGrad;
  ctx.fillRect(cx - 4, top + 6 + plungerDrop, 8, h + 6);

  // Plunger magnetic tip
  ctx.fillStyle = g > 0.2 ? "#5ef8ff" : "#c78b4b";
  ctx.beginPath();
  ctx.roundRect(cx - 7, top + h + 8 + plungerDrop, 14, 7, 2);
  ctx.fill();

  // Chamber outer housing
  const tubeGrad = ctx.createLinearGradient(left, top, left + w, top);
  tubeGrad.addColorStop(0, "#192d42");
  tubeGrad.addColorStop(0.5, g > 0.2 ? "#255873" : "#27415c");
  tubeGrad.addColorStop(1, "#0d1a28");
  ctx.fillStyle = tubeGrad;
  ctx.strokeStyle = g > 0.15 ? "#6df7ff" : "#5e89ad";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(left, top, w, h, 5);
  ctx.fill();
  ctx.stroke();

  // Inner energized core window
  ctx.fillStyle =
    g > 0.02
      ? `rgba(88, 245, 255, ${(0.18 + 0.52 * g).toFixed(3)})`
      : "rgba(18, 42, 66, 0.55)";
  ctx.fillRect(cx - 6, top + 5, 12, h - 10);

  // Copper solenoid coil with visible winding lines
  const coilTop = top + 7;
  const coilH = h - 14;
  const windings = CONFIG.RIG.COIL_WINDINGS;
  const stepY = coilH / windings;

  ctx.strokeStyle = g > 0.2 ? "#8efeff" : "#d89254";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  for (let i = 0; i < windings; i++) {
    const wy = coilTop + i * stepY + stepY * 0.5;
    ctx.moveTo(left - 2, wy - 2.2);
    ctx.lineTo(left + w + 2, wy + 2.2);
  }
  ctx.stroke();

  // Winding highlight sheen
  ctx.strokeStyle = g > 0.2 ? "rgba(255, 255, 255, 0.65)" : "rgba(255, 214, 160, 0.42)";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (let i = 0; i < windings; i++) {
    const wy = coilTop + i * stepY + stepY * 0.5;
    ctx.moveTo(left - 1, wy - 2.8);
    ctx.lineTo(left + w + 1, wy + 1.6);
  }
  ctx.stroke();

  // End caps
  ctx.fillStyle = "#3a5570";
  ctx.fillRect(left - 2, top - 3, w + 4, 6);
  ctx.fillRect(left - 2, top + h - 3, w + 4, 6);

  // Cooldown bar above chamber housing
  const cdRatio = ch.cooldown / CONFIG.RIG.PULSE_COOLDOWN;
  const barW = w + 2;
  const barX = cx - barW * 0.5;
  const barY = top - 11;
  ctx.fillStyle = "rgba(5, 14, 26, 0.8)";
  ctx.fillRect(barX, barY, barW, 4);
  if (cdRatio > 0.01) {
    ctx.fillStyle = ch.side === "left" ? "rgba(94, 248, 255, 0.85)" : "rgba(255, 184, 92, 0.85)";
    ctx.fillRect(barX, barY, barW * (1 - cdRatio), 4);
  } else {
    ctx.fillStyle = ch.side === "left" ? "rgba(94, 248, 255, 0.45)" : "rgba(255, 184, 92, 0.45)";
    ctx.fillRect(barX, barY, barW, 4);
  }

  ctx.restore();
}

function renderRigBallastTank(x, y) {
  ctx.save();

  // Support struts connecting hull to ballast tank
  ctx.strokeStyle = "#486a88";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - 22, y + 10);
  ctx.lineTo(x - 22, y + 26);
  ctx.moveTo(x + 22, y + 10);
  ctx.lineTo(x + 22, y + 26);
  ctx.stroke();

  // Ballast tank cylinder
  const tw = 64;
  const th = 22;
  const tankGrad = ctx.createLinearGradient(x, y + 22, x, y + 22 + th);
  tankGrad.addColorStop(0, "#4f708d");
  tankGrad.addColorStop(0.35, "#233c54");
  tankGrad.addColorStop(1, "#0b1622");

  ctx.fillStyle = tankGrad;
  ctx.strokeStyle = "#6993b5";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x - tw * 0.5, y + 22, tw, th, 10);
  ctx.fill();
  ctx.stroke();

  // Ballast pressure window stripe
  ctx.fillStyle = "rgba(76, 230, 255, 0.3)";
  ctx.beginPath();
  ctx.roundRect(x - 18, y + 29, 36, 8, 4);
  ctx.fill();

  const hullRatio = Math.max(0, Math.min(1, rig.hull / CONFIG.RIG.MAX_HULL));
  ctx.fillStyle = hullRatio > 0.35 ? "#4ce6ff" : "#ff6b7d";
  ctx.beginPath();
  ctx.roundRect(x - 18, y + 29, 36 * hullRatio, 8, 4);
  ctx.fill();

  // Rivets on ballast collars
  ctx.fillStyle = "#8cb4d6";
  for (const rx of [x - 24, x + 24]) {
    ctx.beginPath();
    ctx.arc(rx, y + 27, 1.5, 0, Math.PI * 2);
    ctx.arc(rx, y + 39, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function renderRigThrusters(rx, ry) {
  if (rig.thrusterBurst <= 0.02) return;

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  const intensity = rig.thrusterBurst;

  if (rig.travelling && Math.abs(rig.vx) > 20) {
    // Side propulsion thruster opposite travel direction
    const dir = rig.vx > 0 ? -1 : 1;
    const tx = rx + dir * 28;
    const ty = ry + 6;
    const flameLen = (rig.dashing ? 58 : 18) + intensity * (rig.dashing ? 42 : 26) + Math.sin(state.time * 48) * (rig.dashing ? 12 : 6);
    const halfH = rig.dashing ? 11 : 6;

    const grad = ctx.createLinearGradient(tx, ty, tx + dir * flameLen, ty);
    if (rig.dashing) {
      grad.addColorStop(0, "rgba(255, 255, 255, 0.95)");
      grad.addColorStop(0.28, "rgba(94, 248, 255, 0.85)");
      grad.addColorStop(0.65, "rgba(255, 184, 92, 0.48)");
      grad.addColorStop(1, "rgba(20, 110, 180, 0)");
    } else {
      grad.addColorStop(0, `rgba(180, 252, 255, ${(0.75 * intensity).toFixed(3)})`);
      grad.addColorStop(0.5, `rgba(60, 200, 255, ${(0.42 * intensity).toFixed(3)})`);
      grad.addColorStop(1, "rgba(20, 110, 180, 0)");
    }

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(tx, ty - halfH);
    ctx.lineTo(tx + dir * flameLen, ty);
    ctx.lineTo(tx, ty + halfH);
    ctx.closePath();
    ctx.fill();
  }

  // Dual downward alignment thrusters during docking stabilization
  if (rig.alignTimer > 0) {
    for (const side of [-1, 1]) {
      const tx = rx + side * 22;
      const ty = ry + 42;
      const len = 14 + intensity * 22 + Math.sin(state.time * 48 + side) * 4;
      const grad = ctx.createLinearGradient(tx, ty, tx, ty + len);
      grad.addColorStop(0, `rgba(190, 252, 255, ${(0.7 * intensity).toFixed(3)})`);
      grad.addColorStop(0.45, `rgba(64, 214, 255, ${(0.35 * intensity).toFixed(3)})`);
      grad.addColorStop(1, "rgba(20, 120, 180, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(tx - 5, ty);
      ctx.lineTo(tx + 5, ty);
      ctx.lineTo(tx, ty + len);
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.restore();
}

function renderBallastParticles() {
  if (rig.ballastParticles.length === 0) return;

  ctx.save();
  for (const p of rig.ballastParticles) {
    const t = p.life / p.maxLife;
    const alpha = (1 - t) * 0.72;
    ctx.strokeStyle = `rgba(155, 240, 255, ${alpha.toFixed(3)})`;
    ctx.fillStyle = `rgba(215, 250, 255, ${(alpha * 0.3).toFixed(3)})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius * (0.75 + t * 0.55), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function renderDockIndicator() {
  if (state.gameState !== GAME_STATES.PLAYING) return;
  const activeIdx = rig.travelling ? rig.targetVent : rig.currentVent;
  const vent = state.vents[activeIdx];
  if (!vent) return;

  const mouthY = vent.y - vent.height * 0.48;
  const pulse = 0.5 + 0.5 * Math.sin(state.time * 4.2);

  ctx.save();
  ctx.strokeStyle = rig.travelling
    ? `rgba(255, 200, 96, ${(0.35 + pulse * 0.3).toFixed(3)})`
    : `rgba(88, 240, 255, ${(0.35 + pulse * 0.3).toFixed(3)})`;
  ctx.lineWidth = 1.6;
  ctx.setLineDash(rig.travelling ? [5, 5] : []);
  ctx.beginPath();
  ctx.ellipse(vent.x, mouthY + 2, vent.width * 0.62 + pulse * 4, 11 + pulse * 2, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function renderPulseEffects() {
  if (rig.pulseEffects.length === 0) return;

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  for (const fx of rig.pulseEffects) {
    const t = fx.life / fx.maxLife;
    const inv = 1 - t;

    // Expanding shockwave ring
    const radius = 10 + (1 - Math.pow(inv, 2.2)) * fx.maxRadius;
    ctx.strokeStyle =
      fx.chamberIndex === 0
        ? `rgba(94, 248, 255, ${(inv * 0.9).toFixed(3)})`
        : `rgba(255, 192, 92, ${(inv * 0.9).toFixed(3)})`;
    ctx.lineWidth = Math.max(1, inv * 5);
    ctx.beginPath();
    ctx.arc(fx.x, fx.y, radius, 0, Math.PI * 2);
    ctx.stroke();

    // Inner secondary ring
    ctx.strokeStyle = `rgba(255, 255, 255, ${(inv * inv * 0.7).toFixed(3)})`;
    ctx.lineWidth = Math.max(0.8, inv * 2.2);
    ctx.beginPath();
    ctx.arc(fx.x, fx.y, radius * 0.62, 0, Math.PI * 2);
    ctx.stroke();

    // Electric flash core burst
    if (t < 0.45) {
      const flashAlpha = (1 - t / 0.45);
      const flashGrad = ctx.createRadialGradient(fx.x, fx.y, 2, fx.x, fx.y, 34);
      flashGrad.addColorStop(0, `rgba(255, 255, 255, ${(flashAlpha * 0.95).toFixed(3)})`);
      flashGrad.addColorStop(
        0.4,
        fx.chamberIndex === 0
          ? `rgba(94, 248, 255, ${(flashAlpha * 0.65).toFixed(3)})`
          : `rgba(255, 184, 88, ${(flashAlpha * 0.65).toFixed(3)})`
      );
      flashGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = flashGrad;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, 34, 0, Math.PI * 2);
      ctx.fill();

      // Jagged electric arc bolts
      ctx.strokeStyle = `rgba(230, 252, 255, ${(flashAlpha * 0.9).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      for (const bolt of fx.bolts) {
        const mx =
          fx.x + Math.cos(bolt.angle) * (bolt.len * 0.52) + Math.sin(bolt.angle) * bolt.jitter;
        const my =
          fx.y + Math.sin(bolt.angle) * (bolt.len * 0.52) - Math.cos(bolt.angle) * bolt.jitter;
        const ex = fx.x + Math.cos(bolt.angle) * bolt.len;
        const ey = fx.y + Math.sin(bolt.angle) * bolt.len;
        ctx.beginPath();
        ctx.moveTo(fx.x, fx.y);
        ctx.lineTo(mx, my);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      }
    }
  }

  ctx.restore();
}

function renderDashTrail() {
  if (rig.dashTrail.length === 0) return;

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const tr of rig.dashTrail) {
    const t = tr.life / tr.maxLife;
    const alpha = Math.max(0, (1 - t) * 0.42);

    ctx.save();
    ctx.translate(tr.x, tr.y);
    ctx.rotate(tr.tilt);
    ctx.globalAlpha = alpha;

    // Translucent hull afterimage
    ctx.fillStyle = "#4ce6ff";
    ctx.beginPath();
    ctx.moveTo(-28, -10);
    ctx.lineTo(-14, -24);
    ctx.lineTo(14, -24);
    ctx.lineTo(28, -10);
    ctx.lineTo(24, 14);
    ctx.lineTo(-24, 14);
    ctx.closePath();
    ctx.fill();

    // Horizontal motion-blur speed lines
    ctx.strokeStyle = "rgba(180, 252, 255, 0.7)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-46, -6);
    ctx.lineTo(46, -6);
    ctx.moveTo(-54, 10);
    ctx.lineTo(54, 10);
    ctx.stroke();

    ctx.restore();
  }
  ctx.restore();
}

function renderRig() {
  const bob = Math.sin(state.time * 2.4) * 5;
  const alignBounce =
    rig.alignTimer > 0
      ? Math.sin((1 - rig.alignTimer / CONFIG.RIG.ALIGN_DURATION) * Math.PI * 3) *
        (rig.alignTimer / CONFIG.RIG.ALIGN_DURATION) *
        5
      : 0;
  const rx =
    rig.x +
    (rig.batteries.noPowerTimer > 0
      ? Math.sin(state.time * 80) * 3.5 * (rig.batteries.noPowerTimer / 0.45)
      : 0);
  const ry = rig.y + bob + alignBounce + rig.recoilY;

  renderDockIndicator();
  renderDashTrail();
  renderBallastParticles();
  renderPulseEffects();

  ctx.save();
  ctx.translate(rx, ry);
  ctx.rotate(rig.tilt);

  renderRigThrusters(0, 0);

  // Ballast tank underneath the hull
  renderRigBallastTank(0, 0);

  // Connecting bridge arms to left and right solenoid chambers
  ctx.strokeStyle = "#3f5f7d";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-CONFIG.RIG.CHAMBER_OFFSET_X, 0);
  ctx.lineTo(CONFIG.RIG.CHAMBER_OFFSET_X, 0);
  ctx.stroke();

  // Main Nautilus solenoid hull
  const hullGrad = ctx.createLinearGradient(0, -26, 0, 20);
  hullGrad.addColorStop(0, "#5c86a8");
  hullGrad.addColorStop(0.35, "#284966");
  hullGrad.addColorStop(1, "#0d1f30");

  ctx.fillStyle = hullGrad;
  ctx.strokeStyle = "#7cb3db";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-28, -10);
  ctx.lineTo(-14, -24);
  ctx.lineTo(14, -24);
  ctx.lineTo(28, -10);
  ctx.lineTo(24, 14);
  ctx.lineTo(-24, 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Top stabilizer fin & antenna
  ctx.fillStyle = "#2b4f6e";
  ctx.beginPath();
  ctx.moveTo(-8, -24);
  ctx.lineTo(0, -36);
  ctx.lineTo(8, -24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Center viewport dome
  const domeGrad = ctx.createRadialGradient(-3, -6, 2, 0, -3, 12);
  domeGrad.addColorStop(0, "#d8f9ff");
  domeGrad.addColorStop(0.45, "#4ce6ff");
  domeGrad.addColorStop(1, "#0f4260");
  ctx.fillStyle = domeGrad;
  ctx.beginPath();
  ctx.arc(0, -3, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#9ad6f7";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Left and right solenoid chambers
  renderRigChamber(rig.chambers[0], -CONFIG.RIG.CHAMBER_OFFSET_X, 2);
  renderRigChamber(rig.chambers[1], CONFIG.RIG.CHAMBER_OFFSET_X, 2);

  // Hull creaking / pressure stress lines when inside a depth gradient
  if (state.crushIntensity > 0.08) {
    const ci = state.crushIntensity;
    ctx.strokeStyle = `rgba(255, 110, 128, ${(0.55 * ci).toFixed(3)})`;
    ctx.lineWidth = 1.6;
    const jit = Math.sin(state.time * 62) * 3;
    ctx.beginPath();
    ctx.moveTo(-26, -12 + jit);
    ctx.lineTo(-14, -4);
    ctx.lineTo(-20, 8 - jit);
    ctx.moveTo(26, -8 - jit);
    ctx.lineTo(15, 2);
    ctx.lineTo(22, 12 + jit);
    ctx.stroke();

    ctx.strokeStyle = `rgba(255, 92, 112, ${(0.38 * ci).toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 48 + Math.sin(state.time * 36) * 4, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function renderRhythmBar() {
  if (state.gameState !== GAME_STATES.PLAYING && state.gameState !== GAME_STATES.PAUSED) {
    return;
  }

  const vent = state.vents[state.rhythm.activeVentIndex];
  if (!vent || !vent.lock) return;

  const pattern = vent.lock.pattern;
  const barW = CONFIG.RHYTHM.BAR_WIDTH;
  const barH = CONFIG.RHYTHM.BAR_HEIGHT;
  const x = (CONFIG.WIDTH - barW) * 0.5;
  const y = CONFIG.HEIGHT - barH - CONFIG.RHYTHM.BAR_BOTTOM_MARGIN;
  const cy = y + barH * 0.5;
  const hitX = x + barW * CONFIG.RHYTHM.HIT_LINE_RATIO;
  const pixelsPerBeat = (barW * (1 - CONFIG.RHYTHM.HIT_LINE_RATIO)) / CONFIG.RHYTHM.VISIBLE_BEATS_AHEAD;
  const windows = getTimingWindows();
  const hitWindowPx = windows.good * pixelsPerBeat;
  const beat = state.rhythm.beat;
  const tick = state.rhythm.tickFlash;

  ctx.save();

  // Outer panel background
  const bgGrad = ctx.createLinearGradient(0, y, 0, y + barH);
  bgGrad.addColorStop(0, "rgba(6, 20, 38, 0.88)");
  bgGrad.addColorStop(1, "rgba(2, 9, 18, 0.94)");
  ctx.fillStyle = bgGrad;
  ctx.strokeStyle = `rgba(76, 230, 255, ${(0.32 + tick * 0.25).toFixed(3)})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, barW, barH, 8);
  ctx.fill();
  ctx.stroke();

  // Clip scrolling track inside panel
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 2, y + 2, barW - 4, barH - 4, 6);
  ctx.clip();

  // Horizontal center guide rail
  ctx.strokeStyle = "rgba(92, 168, 224, 0.22)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + 64, cy);
  ctx.lineTo(x + barW - 10, cy);
  ctx.stroke();

  // Highlighted hit window zone
  const winGrad = ctx.createLinearGradient(hitX - hitWindowPx, 0, hitX + hitWindowPx, 0);
  winGrad.addColorStop(0, "rgba(76, 230, 255, 0.04)");
  winGrad.addColorStop(0.5, `rgba(76, 230, 255, ${(0.22 + tick * 0.16).toFixed(3)})`);
  winGrad.addColorStop(1, "rgba(76, 230, 255, 0.04)");
  ctx.fillStyle = winGrad;
  ctx.fillRect(hitX - hitWindowPx, y + 3, hitWindowPx * 2, barH - 6);

  ctx.strokeStyle = "rgba(76, 230, 255, 0.35)";
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(hitX - hitWindowPx, y + 4);
  ctx.lineTo(hitX - hitWindowPx, y + barH - 4);
  ctx.moveTo(hitX + hitWindowPx, y + 4);
  ctx.lineTo(hitX + hitWindowPx, y + barH - 4);
  ctx.stroke();
  ctx.setLineDash([]);

  // Scrolling beat markers mapped to current lock's repeating pattern
  const firstBeat = Math.floor(beat - CONFIG.RHYTHM.VISIBLE_BEATS_BEHIND);
  const lastBeat = Math.ceil(beat + CONFIG.RHYTHM.VISIBLE_BEATS_AHEAD);

  for (let b = firstBeat; b <= lastBeat; b++) {
    if (b < 0) continue;
    const rel = b - beat;
    const mx = hitX + rel * pixelsPerBeat;
    if (mx < x + 64 || mx > x + barW + 24) continue;

    // Subtle vertical beat divider line
    const patternIdx = b % pattern.length;
    const isMeasureStart = patternIdx === 0;
    ctx.strokeStyle = isMeasureStart
      ? "rgba(130, 210, 255, 0.28)"
      : "rgba(92, 160, 210, 0.12)";
    ctx.lineWidth = isMeasureStart ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(mx, y + 6);
    ctx.lineTo(mx, y + barH - 6);
    ctx.stroke();

    const beatVal = pattern[patternIdx];
    const inWindow = Math.abs(rel) <= windows.good;

    if (beatVal === 1) {
      // Required Chamber 1 pulse beat (cyan glowing circle/pill)
      const r = inWindow ? 12 : 9.5;
      if (inWindow) {
        ctx.fillStyle = "rgba(94, 248, 255, 0.25)";
        ctx.beginPath();
        ctx.arc(mx, cy, r + 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = vent.unlocked ? "#6effcc" : inWindow ? "#b6fcff" : "#4ce6ff";
      ctx.strokeStyle = "#d9fbff";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#041626";
      ctx.font = "700 10px 'Consolas', 'Courier New', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("1", mx, cy + 0.5);
    } else {
      // Secondary / retracted beat marker (amber diamond outline)
      const s = inWindow ? 11 : 8.5;
      ctx.fillStyle = inWindow ? "rgba(255, 184, 92, 0.35)" : "rgba(12, 26, 42, 0.9)";
      ctx.strokeStyle = vent.unlocked ? "#6effcc" : "#ffb85c";
      ctx.lineWidth = inWindow ? 2 : 1.5;
      ctx.beginPath();
      ctx.moveTo(mx, cy - s);
      ctx.lineTo(mx + s, cy);
      ctx.lineTo(mx, cy + s);
      ctx.lineTo(mx - s, cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = vent.unlocked ? "#6effcc" : "#ffd399";
      ctx.font = "700 9px 'Consolas', 'Courier New', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("0", mx, cy + 0.5);
    }
  }

  // Primary vertical hit line (flashes judgement color on pulse)
  const hitFlash = state.rhythm.hitFlash;
  ctx.strokeStyle =
    hitFlash > 0.1
      ? state.rhythm.hitFlashColor
      : tick > 0.2
        ? "#e8fdff"
        : "#4ce6ff";
  ctx.lineWidth = hitFlash > 0.1 ? 3.5 : 2.5;
  ctx.beginPath();
  ctx.moveTo(hitX, y + 3);
  ctx.lineTo(hitX, y + barH - 3);
  ctx.stroke();

  // Hit line diamond caps
  ctx.fillStyle = tick > 0.2 ? "#ffffff" : "#4ce6ff";
  ctx.beginPath();
  ctx.moveTo(hitX, y + 1);
  ctx.lineTo(hitX + 5, y + 7);
  ctx.lineTo(hitX - 5, y + 7);
  ctx.closePath();
  ctx.fill();

  ctx.restore(); // end clip

  // Left metronome tick module (visual only)
  const metroX = x + 32;
  const metroY = cy;
  const swing = Math.sin(beat * Math.PI) * 0.48;

  ctx.strokeStyle = "rgba(92, 168, 224, 0.28)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 64, y + 8);
  ctx.lineTo(x + 64, y + barH - 8);
  ctx.stroke();

  // Metronome pulsing LED ring
  ctx.fillStyle = `rgba(94, 248, 255, ${(0.12 + tick * 0.45).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(metroX, metroY - 4, 10 + tick * 5, 0, Math.PI * 2);
  ctx.fill();

  // Metronome swinging arm
  ctx.save();
  ctx.translate(metroX, metroY + 12);
  ctx.rotate(swing);
  ctx.strokeStyle = tick > 0.35 ? "#ffffff" : "#4ce6ff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -24);
  ctx.stroke();
  ctx.fillStyle = tick > 0.35 ? "#ffb85c" : "#4ce6ff";
  ctx.beginPath();
  ctx.arc(0, -22, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // BPM readout
  ctx.fillStyle = CONFIG.COLORS.textMuted;
  ctx.font = "600 9px 'Consolas', 'Courier New', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText(`${getActiveLevel().bpm || CONFIG.RHYTHM.BPM} BPM`, metroX, y + barH - 4);

  // Small vent lock label above right edge
  ctx.fillStyle = vent.unlocked ? "#6effcc" : "rgba(186, 224, 255, 0.75)";
  ctx.font = "600 10px 'Consolas', 'Courier New', monospace";
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  const statusLabel = vent.unlocked ? "UNLOCKED" : `PATTERN [${pattern.join(" ")}]`;
  ctx.fillText(`VENT 0${vent.lockIndex + 1}  ·  ${statusLabel}`, x + barW - 8, y - 5);

  ctx.restore();
}

function renderJudgementPopups() {
  if (state.rhythm.popups.length === 0) return;

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (const p of state.rhythm.popups) {
    const t = p.life / p.maxLife;
    const alpha = Math.max(0, 1 - Math.pow(t, 1.8));
    const scale = t < 0.14 ? 0.8 + (t / 0.14) * 0.35 : 1.15 - (t - 0.14) * 0.18;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;

    ctx.font = "800 18px 'Segoe UI', system-ui, sans-serif";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(2, 10, 22, 0.85)";
    ctx.strokeText(p.label, 0, 0);
    ctx.fillStyle = p.color;
    ctx.fillText(p.label, 0, 0);

    if (p.subtext) {
      ctx.font = "600 10px 'Consolas', 'Courier New', monospace";
      ctx.strokeText(p.subtext, 0, 16);
      ctx.fillStyle = "#d9eeff";
      ctx.fillText(p.subtext, 0, 16);
    }

    ctx.restore();
  }

  ctx.restore();
}

function renderLockSparks() {
  if (state.lockSparks.length === 0) return;

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const s of state.lockSparks) {
    const t = s.life / s.maxLife;
    const alpha = Math.max(0, 1 - t);
    ctx.fillStyle = s.color;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.radius * (1 - t * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function renderLockOpenBanner() {
  const banner = state.lockBanner;
  if (banner.timer <= 0) return;

  const elapsed = banner.duration - banner.timer;
  let alpha = 1;
  let offsetY = 0;

  if (elapsed < 0.18) {
    const p = elapsed / 0.18;
    alpha = p;
    offsetY = (1 - p) * -18;
  } else if (banner.timer < 0.35) {
    const p = banner.timer / 0.35;
    alpha = p;
    offsetY = (1 - p) * -10;
  }

  const cx = CONFIG.WIDTH * 0.5;
  const cy = 112 + offsetY;
  const w = 310;
  const h = 58;

  ctx.save();
  ctx.globalAlpha = alpha;

  const grad = ctx.createLinearGradient(cx - w * 0.5, cy, cx + w * 0.5, cy);
  grad.addColorStop(0, "rgba(8, 38, 28, 0.2)");
  grad.addColorStop(0.2, "rgba(10, 48, 34, 0.92)");
  grad.addColorStop(0.8, "rgba(10, 48, 34, 0.92)");
  grad.addColorStop(1, "rgba(8, 38, 28, 0.2)");

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(cx - w * 0.5, cy - h * 0.5, w, h, 6);
  ctx.fill();

  ctx.strokeStyle = "rgba(92, 255, 168, 0.85)";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.42, cy - h * 0.5);
  ctx.lineTo(cx + w * 0.42, cy - h * 0.5);
  ctx.moveTo(cx - w * 0.42, cy + h * 0.5);
  ctx.lineTo(cx + w * 0.42, cy + h * 0.5);
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#7effb2";
  ctx.font = "800 22px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(banner.text, cx, cy - 8);

  ctx.fillStyle = "#d9ffe9";
  ctx.font = "600 11px 'Consolas', 'Courier New', monospace";
  ctx.fillText(banner.subtext, cx, cy + 14);

  ctx.restore();
}

function renderDepthGradients() {
  if (state.depthGradients.length === 0) return;

  ctx.save();
  for (const band of state.depthGradients) {
    const hw = band.thickness * 0.5;
    const pulse = 0.65 + 0.35 * Math.sin(state.time * 7 + band.phase);

    ctx.save();

    if (band.orientation === "horizontal") {
      // Horizontal band sweeping vertically across screen
      const y = band.pos;
      const grad = ctx.createLinearGradient(0, y - hw, 0, y + hw);
      grad.addColorStop(0, "rgba(110, 12, 26, 0)");
      grad.addColorStop(0.22, "rgba(145, 16, 36, 0.52)");
      grad.addColorStop(0.5, "rgba(185, 22, 46, 0.72)");
      grad.addColorStop(0.78, "rgba(145, 16, 36, 0.52)");
      grad.addColorStop(1, "rgba(110, 12, 26, 0)");

      ctx.fillStyle = grad;
      ctx.fillRect(0, y - hw, CONFIG.WIDTH, band.thickness);

      // Pressure ripple lines
      ctx.strokeStyle = `rgba(255, 108, 128, ${(0.28 + pulse * 0.2).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      for (let r = -2; r <= 2; r++) {
        const ry = y + r * (band.thickness * 0.16);
        ctx.beginPath();
        for (let x = 0; x <= CONFIG.WIDTH; x += 24) {
          const wave = Math.sin(x * 0.025 + state.time * 5 + r + band.phase) * 4;
          if (x === 0) ctx.moveTo(x, ry + wave);
          else ctx.lineTo(x, ry + wave);
        }
        ctx.stroke();
      }

      // Leading warning edge
      const leadY = y + band.direction * hw;
      ctx.strokeStyle = `rgba(255, 180, 72, ${(0.6 + pulse * 0.35).toFixed(3)})`;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.moveTo(0, leadY);
      ctx.lineTo(CONFIG.WIDTH, leadY);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      // Vertical or diagonal crushing pressure wall sweeping across screen
      const cx = band.pos;
      const cy = CONFIG.HEIGHT * 0.5;
      const spanH = CONFIG.HEIGHT * 1.65;

      ctx.translate(cx, cy);
      ctx.rotate(band.angle);

      const grad = ctx.createLinearGradient(-hw, 0, hw, 0);
      grad.addColorStop(0, "rgba(105, 10, 24, 0)");
      grad.addColorStop(0.2, "rgba(148, 16, 36, 0.52)");
      grad.addColorStop(0.5, "rgba(195, 22, 48, 0.74)");
      grad.addColorStop(0.8, "rgba(148, 16, 36, 0.52)");
      grad.addColorStop(1, "rgba(105, 10, 24, 0)");

      ctx.fillStyle = grad;
      ctx.fillRect(-hw, -spanH * 0.5, band.thickness, spanH);

      // Oscillating pressure ripple lines
      ctx.strokeStyle = `rgba(255, 112, 132, ${(0.28 + pulse * 0.22).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      for (let r = -2; r <= 2; r++) {
        const rx = r * (band.thickness * 0.16);
        ctx.beginPath();
        for (let y = -spanH * 0.5; y <= spanH * 0.5; y += 24) {
          const wave = Math.sin(y * 0.025 + state.time * 5 + r + band.phase) * 4;
          if (y === -spanH * 0.5) ctx.moveTo(rx + wave, y);
          else ctx.lineTo(rx + wave, y);
        }
        ctx.stroke();
      }

      // Leading warning edge glow before the band crosses
      const leadX = band.direction * hw;
      const warnX = leadX + band.direction * band.warningLead;
      const warnGrad = ctx.createLinearGradient(leadX, 0, warnX, 0);
      warnGrad.addColorStop(0, `rgba(255, 92, 112, ${(0.28 + pulse * 0.18).toFixed(3)})`);
      warnGrad.addColorStop(1, "rgba(255, 168, 72, 0)");
      ctx.fillStyle = warnGrad;
      ctx.fillRect(
        Math.min(leadX, warnX),
        -spanH * 0.5,
        Math.abs(band.warningLead),
        spanH
      );

      ctx.strokeStyle = `rgba(255, 184, 72, ${(0.62 + pulse * 0.35).toFixed(3)})`;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.moveTo(leadX, -spanH * 0.5);
      ctx.lineTo(leadX, spanH * 0.5);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }
  ctx.restore();

  // ROUTE BLOCKED badge above any vent currently covered by a depth gradient
  if (state.gameState === GAME_STATES.PLAYING) {
    const blink = 0.65 + 0.35 * Math.sin(state.time * 10);
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < state.vents.length; i++) {
      if (!isVentBlockedByGradient(i)) continue;
      const v = state.vents[i];
      const by = v.y - v.height * 0.48 - 72;
      ctx.fillStyle = `rgba(42, 6, 14, ${(0.84 * blink).toFixed(3)})`;
      ctx.strokeStyle = `rgba(255, 92, 119, ${(0.85 * blink).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(v.x - 54, by - 11, 108, 22, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ff8a9e";
      ctx.font = "700 10px 'Consolas', 'Courier New', monospace";
      ctx.fillText("ROUTE BLOCKED", v.x, by + 0.5);
    }
    ctx.restore();
  }
}

function renderCrushVignette() {
  if (state.crushIntensity <= 0.02) return;
  const ci = state.crushIntensity;
  const pulse = 0.8 + 0.2 * Math.sin(state.time * 24);
  ctx.save();
  const grad = ctx.createRadialGradient(
    CONFIG.WIDTH * 0.5,
    CONFIG.HEIGHT * 0.5,
    180,
    CONFIG.WIDTH * 0.5,
    CONFIG.HEIGHT * 0.5,
    560
  );
  grad.addColorStop(0, "rgba(180, 12, 32, 0)");
  grad.addColorStop(1, `rgba(195, 16, 40, ${(0.48 * ci * pulse).toFixed(3)})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);
  ctx.restore();
}

function renderBioParticles() {
  if (state.ui.bioParticles.length === 0) return;

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const p of state.ui.bioParticles) {
    const t = p.life / p.maxLife;
    const alpha = Math.max(0, 1 - t * t);
    const r = p.radius * (1 - t * 0.45);
    ctx.fillStyle = p.hue;
    ctx.globalAlpha = alpha * 0.85;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = alpha * 0.25;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 2.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function renderStateFade() {
  if (state.ui.stateFade <= 0.01) return;
  ctx.save();
  ctx.fillStyle = `rgba(2, 10, 22, ${state.ui.stateFade.toFixed(3)})`;
  ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);
  ctx.restore();
}

function render() {
  ctx.save();
  if (state.shake > 0.1) {
    const sx = (Math.random() - 0.5) * state.shake * 2;
    const sy = (Math.random() - 0.5) * state.shake * 1.4;
    ctx.translate(sx, sy);
  }
  renderBackground();
  renderVents();
  renderLockSparks();
  renderRig();
  renderBioParticles();
  renderDepthGradients();
  renderCrushVignette();
  renderJudgementPopups();
  renderRhythmBar();
  ctx.restore();
  renderLockOpenBanner();
  renderBatteryHud();
  renderGameHud();
  renderLevelIntroCard();
  renderStateView();
  renderStateFade();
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

  update(dt);
  render();

  requestAnimationFrame(loop);
}

function init() {
  loadUnlockedProgress();
  initEnvironment();
  loadLevel(0);
  bindInput();
  state.running = true;
  requestAnimationFrame(loop);
}

init();
