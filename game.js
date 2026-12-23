(() => {
  "use strict";

  /* =======================================================
     Constants and DOM
     ======================================================= */

  const Core = window.AsteroidXCore;
  const WIDTH_REF = Core.WIDTH;
  const HEIGHT_REF = Core.HEIGHT;
  let WIDTH = Core.WIDTH;
  let HEIGHT = Core.HEIGHT;
  let scaleX = 1;
  let scaleY = 1;
  const TAU = Math.PI * 2;
  const STATES = Object.freeze({
    MENU: "menu",
    PLAYING: "playing",
    PAUSED: "paused",
    GAMEOVER: "gameover",
  });

  const STORAGE = Object.freeze({
    high: "nebulaBreaker.highScore.v1",
    muted: "nebulaBreaker.muted.v1",
    achievements: "nebulaBreaker.achievements.v1",
  });
  const LEGACY_STORAGE = Object.freeze({
    high: "asteroidX.highScore.v1",
    muted: "asteroidX.muted.v1",
  });

  const SHIP_SPEED = 560;
  const SHIP_OFFSET_Y = 82;
  const SHIP_HIT_RADIUS = 15;
  const BULLET_SPEED = 880;
  const FIRE_COOLDOWN = 0.16;
  const MAX_DPR = 2;
  const MAX_PARTICLES = 560;
  const MAX_POPUPS = 24;
  const TOUCH_GAIN = 1.3;
  const SPREAD_OFFSETS = [-Core.SPREAD_ANGLE, 0, Core.SPREAD_ANGLE];
  const BUFF_TYPES = ["shield", "spread", "slow"];
  const DROP_INFO = Object.freeze({
    shield: { label: "SHIELD", color: "#52f7ff", glyph: "S" },
    spread: { label: "SPREAD", color: "#ffc857", glyph: "W" },
    slow: { label: "SLOW", color: "#c58bff", glyph: "T" },
  });
  const ACHIEVEMENTS = Object.freeze([
    { id: "first_blood", title: "FIRST BLOOD" },
    { id: "combo_ace", title: "COMBO ACE" },
    { id: "wave_five", title: "DEEP BELT" },
    { id: "shield_save", title: "SHIELD SAVE" },
    { id: "high_roller", title: "HIGH ROLLER" },
  ]);

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  const screenEl = document.getElementById("screen");
  const hud = document.getElementById("hud");
  const scoreValue = document.getElementById("score-value");
  const highValue = document.getElementById("high-value");
  const waveValue = document.getElementById("wave-value");
  const pauseButton = document.getElementById("pause-btn");
  const muteButton = document.getElementById("mute-btn");
  const menuOverlay = document.getElementById("menu-overlay");
  const pauseOverlay = document.getElementById("pause-overlay");
  const gameoverOverlay = document.getElementById("gameover-overlay");
  const startButton = document.getElementById("start-btn");
  const resumeButton = document.getElementById("resume-btn");
  const restartButton = document.getElementById("restart-btn");
  const menuSound = document.getElementById("menu-sound");
  const pauseSound = document.getElementById("pause-sound");
  const menuHigh = document.getElementById("menu-high");
  const finalScore = document.getElementById("final-score");
  const finalHigh = document.getElementById("final-high");
  const recordBadge = document.getElementById("record-badge");
  const waveBanner = document.getElementById("wave-banner");
  const waveKicker = waveBanner.querySelector(".wave-banner-kicker");
  const waveTitle = waveBanner.querySelector("[data-wave-title]");
  const waveSub = waveBanner.querySelector("[data-wave-sub]");
  const liveRegion = document.getElementById("sr-live");
  const comboChip = document.getElementById("combo-chip");
  const comboValue = document.getElementById("combo-value");
  const comboFill = document.getElementById("combo-fill");
  const buffChips = Array.from(document.querySelectorAll("[data-buff]"));
  const achievementToast = document.getElementById("achievement-toast");
  const finalDestroyed = document.getElementById("final-destroyed");
  const finalCombo = document.getElementById("final-combo");
  const finalPickups = document.getElementById("final-pickups");
  const finalTime = document.getElementById("final-time");
  const finalRank = document.getElementById("final-rank");
  const soundToggles = Array.from(document.querySelectorAll("[data-sound-toggle]"));
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const coarseQuery = window.matchMedia("(pointer: coarse)");
  const portraitQuery = window.matchMedia("(max-width: 620px) and (orientation: portrait)");

  let reducedMotion = motionQuery.matches;

  const WAVE_SUBS = [
    "THREAT DENSITY RISING",
    "BELT VELOCITY INCREASING",
    "SECTOR GROWING DENSE",
    "NO CLEAR FLIGHT PATH",
    "HOLD YOUR LINE",
  ];
  const EVENT_SUBS = {
    heavy: "HEAVY BELT INBOUND",
    hunter: "HUNTER ON APPROACH",
    swarm: "SWARM INBOUND",
  };

  /* =======================================================
     Preferences
     ======================================================= */

  function readStored(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function writeStored(key, value) {
    try {
      window.localStorage.setItem(key, String(value));
    } catch {
      /* Storage can be blocked; the run still works in memory. */
    }
  }

  function readLegacyOrCurrent(key, legacyKey) {
    const current = readStored(key);
    return current !== null ? current : readStored(legacyKey);
  }

  function readHighScore() {
    const parsed = Number.parseInt(readLegacyOrCurrent(STORAGE.high, LEGACY_STORAGE.high), 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }

  function readMuted() {
    return readLegacyOrCurrent(STORAGE.muted, LEGACY_STORAGE.muted) === "1";
  }

  function readAchievements() {
    try {
      const parsed = JSON.parse(readStored(STORAGE.achievements) || "[]");
      return new Set(Array.isArray(parsed) ? parsed.filter((item) => typeof item === "string") : []);
    } catch {
      return new Set();
    }
  }

  const game = {
    state: STATES.MENU,
    score: 0,
    highScore: readHighScore(),
    runStartHigh: 0,
    wave: 1,
    muted: readMuted(),
    newRecord: false,
    fireCooldown: 0,
    spawnTimer: 0,
    deathTimer: 0,
    shake: 0,
    flash: 0,
    flashX: WIDTH / 2,
    flashY: HEIGHT / 2,
    time: 0,
    combo: 0,
    comboTimer: 0,
    lastMult: 1,
    killsSinceDrop: 0,
    buffs: { shield: 0, spread: 0, slow: 0 },
    stats: { destroyed: 0, maxCombo: 0, pickups: 0, time: 0 },
  };

  const unlockedAchievements = readAchievements();
  const achievementQueue = [];
  let achievementTimeout = 0;

  const input = { left: false, right: false, fire: false, pointerFire: false };

  const pointer = {
    active: false,
    id: null,
    startX: 0,
    startShipX: WIDTH / 2,
    targetX: WIDTH / 2,
  };

  function shipBaseY() {
    // Keep the hull clear of the bottom touch hint and toast on portrait phones.
    const lift = portraitQuery.matches ? Math.round(40 * scaleY) : 0;
    return HEIGHT - SHIP_OFFSET_Y - lift;
  }

  const ship = {
    x: WIDTH / 2,
    y: shipBaseY(),
    vx: 0,
    angle: 0,
    dead: false,
    invuln: 0,
  };

  const bullets = [];
  const asteroids = [];
  const particles = [];
  const shockwaves = [];
  const popups = [];
  const drops = [];
  const hunters = [];
  const hunterShots = [];

  const ambient = {
    time: 0,
    stars: [],
    rocks: [],
    debris: [],
    backdrop: null,
  };

  const view = { dpr: 1, cssScale: 1 };

  let waveTimeout = 0;

  /* =======================================================
     Audio — synthesized only
     ======================================================= */

  const Sound = (() => {
    let audio = null;
    let master = null;
    let noiseBuffer = null;
    let muted = game.muted;

    function ensure() {
      if (!audio) {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtor) return null;
        try {
          audio = new AudioCtor();
          master = audio.createGain();
          const compressor = audio.createDynamicsCompressor();
          compressor.threshold.value = -18;
          compressor.knee.value = 20;
          compressor.ratio.value = 8;
          compressor.attack.value = 0.003;
          compressor.release.value = 0.25;
          master.gain.value = muted ? 0 : 1;
          master.connect(compressor);
          compressor.connect(audio.destination);
          noiseBuffer = createNoiseBuffer(audio);
        } catch {
          audio = null;
          return null;
        }
      }
      if (audio.state === "suspended") {
        audio.resume().catch(() => {});
      }
      return audio;
    }

    function createNoiseBuffer(context) {
      const length = Math.floor(context.sampleRate * 1.1);
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.025 * white) / 1.025;
        data[i] = white * 0.72 + last * 2.4;
      }
      return buffer;
    }

    function setMuted(value) {
      muted = Boolean(value);
      if (!audio || !master) return;
      const now = audio.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(muted ? 0 : 1, now, 0.018);
    }

    function tone({ freq, endFreq = freq, duration = 0.1, type = "triangle", volume = 0.06, when = 0, attack = 0.006 }) {
      if (muted) return;
      const context = ensure();
      if (!context || !master) return;
      const start = context.currentTime + when;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(Math.max(20, freq), start);
      if (endFreq !== freq) {
        oscillator.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), start + duration);
      }
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), start + Math.min(attack, duration * 0.45));
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(gain);
      gain.connect(master);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.025);
    }

    function noise({ duration = 0.4, volume = 0.16, cutoffStart = 1900, cutoffEnd = 140, when = 0 }) {
      if (muted) return;
      const context = ensure();
      if (!context || !master || !noiseBuffer) return;
      const start = context.currentTime + when;
      const source = context.createBufferSource();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();
      source.buffer = noiseBuffer;
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(cutoffStart, start);
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, cutoffEnd), start + duration);
      filter.Q.value = 0.7;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      source.start(start, Math.random() * 0.2);
      source.stop(start + duration + 0.03);
    }

    function shoot() {
      tone({ freq: 1180, endFreq: 260, duration: 0.075, type: "triangle", volume: 0.038 });
      tone({ freq: 2050, endFreq: 840, duration: 0.035, type: "square", volume: 0.011 });
    }

    function explode(size = 1) {
      const scale = Math.max(0.45, Math.min(1.4, size));
      noise({ duration: 0.3 + scale * 0.3, volume: 0.09 + scale * 0.08, cutoffStart: 2300, cutoffEnd: 90 });
      tone({ freq: 105 + scale * 18, endFreq: 34, duration: 0.24 + scale * 0.16, type: "sine", volume: 0.09 + scale * 0.04 });
      if (scale > 1) {
        noise({ duration: 0.82, volume: 0.15, cutoffStart: 1300, cutoffEnd: 55, when: 0.02 });
        tone({ freq: 62, endFreq: 26, duration: 0.72, type: "sawtooth", volume: 0.045, when: 0.015 });
      }
    }

    function wave() {
      tone({ freq: 392, endFreq: 392, duration: 0.1, type: "triangle", volume: 0.04 });
      tone({ freq: 523, endFreq: 523, duration: 0.1, type: "triangle", volume: 0.04, when: 0.09 });
      tone({ freq: 784, endFreq: 784, duration: 0.16, type: "triangle", volume: 0.038, when: 0.18 });
      tone({ freq: 1568, endFreq: 1568, duration: 0.07, type: "sine", volume: 0.015, when: 0.18 });
    }

    function gameOver() {
      noise({ duration: 0.9, volume: 0.11, cutoffStart: 1500, cutoffEnd: 50 });
      tone({ freq: 240, endFreq: 240, duration: 0.18, type: "sawtooth", volume: 0.045 });
      tone({ freq: 180, endFreq: 180, duration: 0.22, type: "sawtooth", volume: 0.045, when: 0.18 });
      tone({ freq: 120, endFreq: 48, duration: 0.6, type: "triangle", volume: 0.065, when: 0.39 });
    }

    function ui() {
      tone({ freq: 680, endFreq: 920, duration: 0.045, type: "square", volume: 0.018 });
      tone({ freq: 1720, endFreq: 1720, duration: 0.025, type: "sine", volume: 0.012, when: 0.012 });
    }

    function combo(level) {
      const base = 520 + level * 150;
      tone({ freq: base, endFreq: base * 1.25, duration: 0.07, type: "square", volume: 0.018 });
      tone({ freq: base * 1.5, endFreq: base * 1.9, duration: 0.09, type: "triangle", volume: 0.024, when: 0.045 });
    }

    function pickup(type) {
      const roots = { shield: 523, spread: 659, slow: 415 };
      const root = roots[type] || 523;
      tone({ freq: root, endFreq: root, duration: 0.09, type: "triangle", volume: 0.035 });
      tone({ freq: root * 1.25, endFreq: root * 1.25, duration: 0.09, type: "triangle", volume: 0.035, when: 0.07 });
      tone({ freq: root * 1.5, endFreq: root * 2, duration: 0.14, type: "triangle", volume: 0.035, when: 0.14 });
    }

    function shieldBreak() {
      noise({ duration: 0.32, volume: 0.12, cutoffStart: 3400, cutoffEnd: 220 });
      tone({ freq: 760, endFreq: 140, duration: 0.28, type: "sawtooth", volume: 0.04 });
    }

    function enemyShoot() {
      tone({ freq: 320, endFreq: 150, duration: 0.12, type: "square", volume: 0.016 });
    }

    function hit() {
      tone({ freq: 980, endFreq: 640, duration: 0.05, type: "square", volume: 0.016 });
    }

    function achievement() {
      tone({ freq: 659, endFreq: 659, duration: 0.09, type: "triangle", volume: 0.03 });
      tone({ freq: 880, endFreq: 880, duration: 0.09, type: "triangle", volume: 0.03, when: 0.08 });
      tone({ freq: 1319, endFreq: 1319, duration: 0.2, type: "triangle", volume: 0.032, when: 0.16 });
    }

    return { ensure, setMuted, shoot, explode, wave, gameOver, ui, combo, pickup, shieldBreak, enemyShoot, hit, achievement };
  })();

  Sound.setMuted(game.muted);

  /* =======================================================
     Small utilities
     ======================================================= */

  const rand = (min, max) => min + Math.random() * (max - min);
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const mod = (value, length) => ((value % length) + length) % length;
  const padScore = (value) => Math.max(0, Math.floor(value)).toString().padStart(6, "0");
  const padWave = (value) => String(value).padStart(2, "0");

  function announce(message) {
    liveRegion.textContent = "";
    window.setTimeout(() => {
      liveRegion.textContent = message;
    }, 30);
  }

  function isInteractiveTarget(target) {
    return Boolean(target && target.closest("button, a, input, select, textarea"));
  }

  function isGameSurface(target) {
    return !isInteractiveTarget(target) && !(target && target.closest(".hud, .overlay"));
  }

  function difficulty() {
    return Core.difficulty(game.wave);
  }

  function formatTime(seconds) {
    const total = Math.max(0, Math.floor(seconds));
    const minutes = Math.floor(total / 60);
    const rest = total % 60;
    return `${minutes}:${String(rest).padStart(2, "0")}`;
  }

  function showNextAchievement() {
    const next = achievementQueue.shift();
    if (!next) return;
    achievementToast.textContent = `ACHIEVEMENT // ${next}`;
    achievementToast.hidden = false;
    achievementToast.style.animation = "none";
    void achievementToast.offsetWidth;
    achievementToast.style.animation = "";
    window.clearTimeout(achievementTimeout);
    achievementTimeout = window.setTimeout(() => {
      achievementToast.hidden = true;
      showNextAchievement();
    }, 2400);
  }

  function unlockAchievement(id) {
    const entry = ACHIEVEMENTS.find((item) => item.id === id);
    if (!entry || unlockedAchievements.has(id)) return;
    unlockedAchievements.add(id);
    writeStored(STORAGE.achievements, JSON.stringify(Array.from(unlockedAchievements)));
    achievementQueue.push(entry.title);
    if (achievementToast.hidden) showNextAchievement();
    Sound.achievement();
    announce(`Achievement unlocked: ${entry.title}.`);
  }

  function createRockGeometry(radius, detailed = true) {
    const points = [];
    const pointCount = 8 + Math.floor(Math.random() * 6);
    for (let i = 0; i < pointCount; i += 1) {
      const angle = (i / pointCount) * TAU + rand(-0.085, 0.085);
      const distance = radius * rand(0.76, 1.09);
      points.push({ x: Math.cos(angle) * distance, y: Math.sin(angle) * distance });
    }

    const craters = [];
    if (detailed) {
      const craterCount = 1 + Math.floor(Math.random() * (radius > 35 ? 4 : 3));
      for (let i = 0; i < craterCount; i += 1) {
        const angle = rand(0, TAU);
        const distance = radius * rand(0.14, 0.54);
        const craterRadius = radius * rand(0.07, 0.18);
        craters.push({
          x: Math.cos(angle) * distance,
          y: Math.sin(angle) * distance,
          rx: craterRadius,
          ry: craterRadius * rand(0.68, 1.06),
          rot: rand(0, TAU),
        });
      }
    }

    const cracks = [];
    if (detailed && radius > 31) {
      const angle = rand(0, TAU);
      const start = {
        x: Math.cos(angle) * radius * 0.82,
        y: Math.sin(angle) * radius * 0.82,
      };
      const middle = {
        x: Math.cos(angle + 0.28) * radius * 0.38,
        y: Math.sin(angle + 0.28) * radius * 0.38,
      };
      const end = {
        x: Math.cos(angle + 0.1) * radius * 0.02,
        y: Math.sin(angle + 0.1) * radius * 0.02,
      };
      cracks.push([start, middle, end]);
    }

    return { points, craters, cracks };
  }

  function makeRock(x, y, radius, options = {}) {
    const geometry = createRockGeometry(radius, options.detailed !== false);
    return {
      x,
      y,
      radius,
      vx: 0,
      vy: 0,
      angle: rand(0, TAU),
      spin: 0,
      ...geometry,
      ...options,
    };
  }

  /* =======================================================
     Distant scene
     ======================================================= */

  function buildBackdrop() {
    const buffer = document.createElement("canvas");
    buffer.width = WIDTH;
    buffer.height = HEIGHT;
    const bctx = buffer.getContext("2d");
    const refX = WIDTH / WIDTH_REF;
    const refY = HEIGHT / HEIGHT_REF;
    const cloudUnit = Math.max(refX, refY * 0.5);

    const base = bctx.createLinearGradient(0, 0, 0, HEIGHT);
    base.addColorStop(0, "#020609");
    base.addColorStop(0.5, "#050d12");
    base.addColorStop(1, "#03080c");
    bctx.fillStyle = base;
    bctx.fillRect(0, 0, WIDTH, HEIGHT);

    const cloudX = WIDTH * 0.156;
    const cloudY = HEIGHT * 0.144;
    const cyanCloud = bctx.createRadialGradient(cloudX, cloudY, 4, cloudX, cloudY, 440 * cloudUnit);
    cyanCloud.addColorStop(0, "rgba(24, 182, 196, 0.15)");
    cyanCloud.addColorStop(0.45, "rgba(11, 105, 121, 0.07)");
    cyanCloud.addColorStop(1, "rgba(2, 8, 12, 0)");
    bctx.fillStyle = cyanCloud;
    bctx.fillRect(0, 0, WIDTH, HEIGHT);

    const glowX = WIDTH * 0.894;
    const glowY = HEIGHT * 0.64;
    const magentaCloud = bctx.createRadialGradient(glowX, glowY, 20, glowX, glowY, 400 * cloudUnit);
    magentaCloud.addColorStop(0, "rgba(255, 45, 141, 0.085)");
    magentaCloud.addColorStop(0.58, "rgba(130, 23, 75, 0.038)");
    magentaCloud.addColorStop(1, "rgba(2, 6, 9, 0)");
    bctx.fillStyle = magentaCloud;
    bctx.fillRect(0, 0, WIDTH, HEIGHT);

    const lowerHaze = bctx.createLinearGradient(0, HEIGHT * 0.65, 0, HEIGHT);
    lowerHaze.addColorStop(0, "rgba(11, 24, 28, 0)");
    lowerHaze.addColorStop(1, "rgba(16, 30, 31, 0.18)");
    bctx.fillStyle = lowerHaze;
    bctx.fillRect(0, 0, WIDTH, HEIGHT);

    const arcX = WIDTH * 0.885;
    const arcY = HEIGHT * 0.19;
    bctx.save();
    bctx.strokeStyle = "rgba(113, 218, 225, 0.062)";
    bctx.lineWidth = 1;
    bctx.beginPath();
    bctx.ellipse(arcX, arcY, 310 * refX, 112 * refY, -0.26, 0.38, 3.46);
    bctx.stroke();
    bctx.strokeStyle = "rgba(255, 45, 141, 0.034)";
    bctx.beginPath();
    bctx.ellipse(arcX, arcY, 336 * refX, 122 * refY, -0.26, 0.55, 3.15);
    bctx.stroke();
    bctx.restore();

    const backdropStars = Math.round(90 * clamp(refX * refY, 0.8, 1.5));
    for (let i = 0; i < backdropStars; i += 1) {
      const x = rand(0, WIDTH);
      const y = rand(0, HEIGHT);
      const radius = Math.random() < 0.08 ? rand(0.55, 0.95) : rand(0.22, 0.55);
      const dusty = Math.random() < 0.16;
      bctx.globalAlpha = rand(0.07, 0.28);
      bctx.fillStyle = dusty ? "#ffd58b" : "#c8fbff";
      bctx.beginPath();
      bctx.arc(x, y, radius, 0, TAU);
      bctx.fill();
    }
    bctx.globalAlpha = 1;

    return buffer;
  }

  function createStars() {
    const stars = [];
    const count = Math.round(142 * clamp((WIDTH * HEIGHT) / (WIDTH_REF * HEIGHT_REF), 0.85, 1.45));
    for (let i = 0; i < count; i += 1) {
      const depth = rand(0.24, 1);
      const warm = Math.random() < 0.055;
      const cyan = !warm && Math.random() < 0.22;
      stars.push({
        x: rand(0, WIDTH),
        y: rand(0, HEIGHT),
        depth,
        size: rand(0.42, 1.45) * (0.65 + depth * 0.65),
        alpha: rand(0.28, 0.92) * (0.42 + depth * 0.58),
        phase: rand(0, TAU),
        twinkle: rand(0.5, 2.1),
        drift: 7 + depth * 16,
        glint: Math.random() < 0.07,
        color: warm ? "#ffe1a3" : cyan ? "#83f5ff" : "#eaffff",
      });
    }
    return stars.sort((a, b) => a.depth - b.depth);
  }

  function initAmbientScene() {
    ambient.stars = createStars();
    ambient.backdrop = buildBackdrop();
    ambient.rocks.length = 0;
    ambient.debris.length = 0;

    const menuRocks = [
      { x: WIDTH * 0.144, y: HEIGHT * 0.372, radius: 61, vy: 4.4, vx: 2.2, spin: 0.055, alpha: 0.34 },
      { x: WIDTH * 0.858, y: HEIGHT * 0.256, radius: 43, vy: 6.7, vx: -3.1, spin: -0.08, alpha: 0.3 },
      { x: WIDTH * 0.81, y: HEIGHT * 0.769, radius: 27, vy: 8.2, vx: -1.4, spin: 0.13, alpha: 0.26 },
      { x: WIDTH * 0.16, y: HEIGHT * 0.8125, radius: 35, vy: 5.8, vx: 2.9, spin: -0.06, alpha: 0.27 },
      { x: WIDTH * 0.617, y: HEIGHT * 0.159, radius: 22, vy: 3.2, vx: 1.2, spin: 0.16, alpha: 0.24 },
    ];

    for (const preset of menuRocks) {
      const rock = makeRock(preset.x, preset.y, preset.radius, {
        vy: preset.vy * Math.max(0.75, scaleY * 0.55),
        vx: preset.vx * scaleX,
        spin: preset.spin,
      });
      rock.alpha = preset.alpha;
      ambient.rocks.push(rock);
    }

    for (let i = 0; i < 6; i += 1) {
      const radius = rand(2.6, 7.5);
      const rock = makeRock(rand(0, WIDTH), rand(0, HEIGHT), radius, {
        detailed: false,
        vx: rand(-8, 8) * scaleX,
        vy: rand(8, 22) * scaleY,
        spin: rand(-0.35, 0.35),
      });
      rock.alpha = rand(0.16, 0.32);
      ambient.debris.push(rock);
    }
  }

  function updateStars(dt, rate) {
    for (const star of ambient.stars) {
      star.y += star.drift * rate * dt;
      if (star.y > HEIGHT + 4) {
        star.y = -4;
        star.x = rand(0, WIDTH);
      }
    }
  }

  function updateDebris(dt, rate) {
    for (const rock of ambient.debris) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * rate * dt;
      rock.angle += rock.spin * dt;
      if (rock.y - rock.radius > HEIGHT + 10) {
        rock.y = -rock.radius - rand(8, 80);
        rock.x = rand(0, WIDTH);
      }
      if (rock.x < -rock.radius) rock.x = WIDTH + rock.radius;
      if (rock.x > WIDTH + rock.radius) rock.x = -rock.radius;
    }
  }

  function updateAmbientRocks(dt) {
    for (const rock of ambient.rocks) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.angle += rock.spin * dt;
      if (rock.y - rock.radius > HEIGHT + 10) {
        rock.y = -rock.radius - rand(10, 120);
        rock.x = rand(-30, WIDTH + 30);
      }
      if (rock.x < -rock.radius) rock.x = WIDTH + rock.radius;
      if (rock.x > WIDTH + rock.radius) rock.x = -rock.radius;
    }
  }

  function drawStars() {
    const parallax = -(ship.x - WIDTH / 2) * 0.038;
    for (const star of ambient.stars) {
      const x = mod(star.x + parallax * star.depth, WIDTH);
      const twinkle = reducedMotion ? 1 : 0.68 + Math.sin(ambient.time * star.twinkle + star.phase) * 0.32;
      const alpha = star.alpha * twinkle;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = star.color;
      ctx.beginPath();
      ctx.arc(x, star.y, star.size, 0, TAU);
      ctx.fill();

      if (star.glint) {
        ctx.globalAlpha = alpha * 0.34;
        ctx.strokeStyle = star.color;
        ctx.lineWidth = 0.55;
        ctx.beginPath();
        ctx.moveTo(x - star.size * 3, star.y);
        ctx.lineTo(x + star.size * 3, star.y);
        ctx.moveTo(x, star.y - star.size * 3);
        ctx.lineTo(x, star.y + star.size * 3);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawAsteroid(rock, alpha = 1) {
    const r = rock.radius;
    if (!rock.points || !rock.points.length) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(rock.x, rock.y);
    ctx.rotate(rock.angle);

    ctx.beginPath();
    ctx.moveTo(rock.points[0].x, rock.points[0].y);
    for (let i = 1; i < rock.points.length; i += 1) {
      ctx.lineTo(rock.points[i].x, rock.points[i].y);
    }
    ctx.closePath();

    const fill = ctx.createRadialGradient(-r * 0.34, -r * 0.44, r * 0.04, 0, 0, r * 1.08);
    fill.addColorStop(0, "#354d57");
    fill.addColorStop(0.38, "#1d2f37");
    fill.addColorStop(0.78, "#0f1c23");
    fill.addColorStop(1, "#050d12");
    ctx.fillStyle = fill;
    ctx.fill();

    const rim = ctx.createLinearGradient(-r, -r, r * 0.8, r);
    rim.addColorStop(0, "rgba(190, 250, 253, 0.92)");
    rim.addColorStop(0.26, "rgba(124, 190, 197, 0.46)");
    rim.addColorStop(0.7, "rgba(134, 78, 94, 0.24)");
    rim.addColorStop(1, "rgba(255, 74, 158, 0.38)");
    ctx.strokeStyle = rim;
    ctx.lineWidth = Math.max(0.75, r * 0.032);
    ctx.lineJoin = "round";
    ctx.stroke();

    if (rock.cracks) {
      ctx.strokeStyle = "rgba(2, 6, 8, 0.54)";
      ctx.lineWidth = Math.max(0.6, r * 0.026);
      for (const crack of rock.cracks) {
        ctx.beginPath();
        ctx.moveTo(crack[0].x, crack[0].y);
        for (let i = 1; i < crack.length; i += 1) {
          ctx.lineTo(crack[i].x, crack[i].y);
        }
        ctx.stroke();
      }
    }

    if (rock.craters) {
      for (const crater of rock.craters) {
        ctx.beginPath();
        ctx.ellipse(crater.x, crater.y, crater.rx, crater.ry, crater.rot, 0, TAU);
        ctx.fillStyle = "rgba(1, 5, 7, 0.52)";
        ctx.fill();
        ctx.strokeStyle = "rgba(153, 214, 219, 0.13)";
        ctx.lineWidth = 0.75;
        ctx.stroke();

        ctx.beginPath();
        ctx.ellipse(
          crater.x - crater.rx * 0.13,
          crater.y - crater.ry * 0.13,
          crater.rx * 0.7,
          crater.ry * 0.66,
          crater.rot,
          Math.PI * 1.05,
          Math.PI * 1.82
        );
        ctx.strokeStyle = "rgba(175, 226, 229, 0.08)";
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  const glowSprites = new Map();

  function rgbaFromHex(hex, alpha) {
    const match = /^#([0-9a-f]{6})$/i.exec(hex);
    if (!match) return hex;
    const value = parseInt(match[1], 16);
    return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
  }

  function glowSprite(color) {
    let sprite = glowSprites.get(color);
    if (sprite) return sprite;
    sprite = document.createElement("canvas");
    sprite.width = 64;
    sprite.height = 64;
    const g = sprite.getContext("2d");
    const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, rgbaFromHex(color, 0.95));
    gradient.addColorStop(0.32, rgbaFromHex(color, 0.42));
    gradient.addColorStop(0.68, rgbaFromHex(color, 0.12));
    gradient.addColorStop(1, rgbaFromHex(color, 0));
    g.fillStyle = gradient;
    g.fillRect(0, 0, 64, 64);
    glowSprites.set(color, sprite);
    return sprite;
  }

  function drawGlow(x, y, radius, color, alpha = 1) {
    ctx.globalAlpha = alpha;
    ctx.drawImage(glowSprite(color), x - radius, y - radius, radius * 2, radius * 2);
    ctx.globalAlpha = 1;
  }

  function drawBullets() {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const bullet of bullets) {
      const angle = Math.atan2(bullet.vy, bullet.vx) + Math.PI / 2;
      ctx.save();
      ctx.translate(bullet.x, bullet.y);
      ctx.rotate(angle);
      const trail = ctx.createLinearGradient(0, -18, 0, 7);
      trail.addColorStop(0, "rgba(82, 247, 255, 0)");
      trail.addColorStop(0.42, "rgba(82, 247, 255, 0.55)");
      trail.addColorStop(0.82, "rgba(235, 255, 255, 0.98)");
      trail.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.strokeStyle = trail;
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(0, 7);
      ctx.stroke();

      drawGlow(0, -2, 13, "#52f7ff", 0.85);
      ctx.fillStyle = "#f3ffff";
      ctx.beginPath();
      ctx.ellipse(0, -2, 1.9, 5.4, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawDrops() {
    for (const drop of drops) {
      const info = DROP_INFO[drop.type];
      const bob = Math.sin(drop.age * 5 + drop.spin) * 2;
      const radius = 17;
      ctx.save();
      ctx.translate(drop.x, drop.y + bob);
      ctx.globalCompositeOperation = "lighter";
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, radius * 2.4);
      glow.addColorStop(0, "rgba(255, 255, 255, 0.22)");
      glow.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 2.4, 0, TAU);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(drop.x, drop.y + bob);
      ctx.rotate(drop.spin);
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const angle = (i / 6) * TAU + Math.PI / 6;
        const px = Math.cos(angle) * radius;
        const py = Math.sin(angle) * radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = "rgba(3, 12, 16, 0.9)";
      ctx.fill();
      ctx.strokeStyle = info.color;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.rotate(-drop.spin);
      ctx.fillStyle = "#f4ffff";
      ctx.font = '10px "Press Start 2P", "Lucida Console", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(info.glyph, 0, 1);
      ctx.restore();
    }
  }

  function drawHunter(hunter) {
    ctx.save();
    ctx.translate(hunter.x, hunter.y);
    ctx.rotate(hunter.angle);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 46);
    glow.addColorStop(0, "rgba(255, 45, 141, 0.35)");
    glow.addColorStop(1, "rgba(255, 45, 141, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 46, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = "#1a0a14";
    ctx.strokeStyle = "rgba(255, 106, 170, 0.92)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 24);
    ctx.lineTo(-22, -8);
    ctx.lineTo(-10, -4);
    ctx.lineTo(-13, -18);
    ctx.lineTo(0, -8);
    ctx.lineTo(13, -18);
    ctx.lineTo(10, -4);
    ctx.lineTo(22, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const core = ctx.createRadialGradient(0, 2, 1, 0, 2, 10);
    core.addColorStop(0, "#fff3fa");
    core.addColorStop(0.45, "#ff4fa3");
    core.addColorStop(1, "#5a0c30");
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 2, 7, 0, TAU);
    ctx.fill();

    for (let i = 0; i < hunter.maxHp; i += 1) {
      ctx.fillStyle = i < hunter.hp ? "#ffc857" : "rgba(255, 200, 87, 0.18)";
      ctx.fillRect(-12 + i * 9, 34, 6, 2.4);
    }
    ctx.restore();
  }

  function drawHunters() {
    for (const hunter of hunters) drawHunter(hunter);
  }

  function drawHunterShots() {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const shot of hunterShots) {
      const angle = Math.atan2(shot.vy, shot.vx) + Math.PI / 2;
      ctx.save();
      ctx.translate(shot.x, shot.y);
      ctx.rotate(angle);
      const trail = ctx.createLinearGradient(0, -14, 0, 6);
      trail.addColorStop(0, "rgba(255, 45, 141, 0)");
      trail.addColorStop(1, "rgba(255, 120, 190, 0.95)");
      ctx.strokeStyle = trail;
      ctx.lineWidth = 2.4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(0, 4);
      ctx.stroke();
      drawGlow(0, 0, 16, "#ff2d8d", 0.9);
      ctx.fillStyle = "#fff1f8";
      ctx.beginPath();
      ctx.ellipse(0, 0, 3.2, 5.4, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawShip() {
    if (ship.dead) return;
    const moving = Math.abs(ship.vx) / (SHIP_SPEED * scaleX);
    const flicker = 0.84 + Math.sin(game.time * 44) * 0.1 + Math.sin(game.time * 73 + 1.4) * 0.06;
    const flameLength = 16 + moving * 8 + flicker * 5;

    const blink = ship.invuln > 0 && Math.floor(game.time * 20) % 2 === 0;
    ctx.save();
    ctx.translate(ship.x, ship.y);
    if (game.buffs.shield > 0) {
      const pulse = 0.72 + Math.sin(game.time * 5.5) * 0.16;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      drawGlow(0, 0, 60, "#52f7ff", 0.6 * pulse);
      ctx.strokeStyle = `rgba(82, 247, 255, ${0.62 * pulse})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 7]);
      ctx.lineDashOffset = -game.time * 34;
      ctx.beginPath();
      ctx.arc(0, 0, 43, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.14 * pulse;
      ctx.fillStyle = "#52f7ff";
      ctx.beginPath();
      ctx.arc(0, 0, 43, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    if (blink) ctx.globalAlpha = 0.42;
    ctx.rotate(ship.angle);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const outerFlame = ctx.createLinearGradient(0, 20, 0, 48 + flameLength);
    outerFlame.addColorStop(0, "rgba(255, 45, 141, 0.72)");
    outerFlame.addColorStop(0.45, "rgba(255, 74, 153, 0.3)");
    outerFlame.addColorStop(1, "rgba(255, 45, 141, 0)");
    ctx.fillStyle = outerFlame;
    ctx.beginPath();
    ctx.moveTo(-6.5, 22);
    ctx.bezierCurveTo(-10, 31, -6, 42, 0, 42 + flameLength);
    ctx.bezierCurveTo(6, 42, 10, 31, 6.5, 22);
    ctx.closePath();
    ctx.fill();

    const coreFlame = ctx.createLinearGradient(0, 21, 0, 25 + flameLength * 0.68);
    coreFlame.addColorStop(0, "rgba(238, 255, 255, 0.96)");
    coreFlame.addColorStop(0.32, "rgba(122, 253, 255, 0.86)");
    coreFlame.addColorStop(1, "rgba(38, 200, 214, 0)");
    ctx.fillStyle = coreFlame;
    ctx.beginPath();
    ctx.moveTo(-3.6, 22);
    ctx.quadraticCurveTo(-4.6, 33, 0, 26 + flameLength * 0.7);
    ctx.quadraticCurveTo(4.6, 33, 3.6, 22);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = "#0b1b21";
    ctx.strokeStyle = "rgba(82, 247, 255, 0.34)";
    ctx.lineWidth = 0.9;

    ctx.beginPath();
    ctx.moveTo(-8, 4);
    ctx.lineTo(-23, 20);
    ctx.lineTo(-18, 27);
    ctx.lineTo(-7.5, 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(8, 4);
    ctx.lineTo(23, 20);
    ctx.lineTo(18, 27);
    ctx.lineTo(7.5, 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 45, 141, 0.6)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-21.5, 20.6);
    ctx.lineTo(-18, 25.8);
    ctx.moveTo(21.5, 20.6);
    ctx.lineTo(18, 25.8);
    ctx.stroke();

    const hull = ctx.createLinearGradient(-12, -34, 12, 26);
    hull.addColorStop(0, "#f0feff");
    hull.addColorStop(0.28, "#b7dde1");
    hull.addColorStop(0.62, "#5b838b");
    hull.addColorStop(1, "#162d34");
    ctx.beginPath();
    ctx.moveTo(0, -38);
    ctx.bezierCurveTo(4.5, -28, 8.4, -15, 9.4, -4);
    ctx.lineTo(11.8, 17);
    ctx.lineTo(7, 24);
    ctx.lineTo(4.3, 17);
    ctx.lineTo(-4.3, 17);
    ctx.lineTo(-7, 24);
    ctx.lineTo(-11.8, 17);
    ctx.lineTo(-9.4, -4);
    ctx.bezierCurveTo(-8.4, -15, -4.5, -28, 0, -38);
    ctx.closePath();
    ctx.fillStyle = hull;
    ctx.fill();
    ctx.strokeStyle = "rgba(209, 253, 255, 0.9)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(0, -33);
    ctx.lineTo(0, -12);
    ctx.stroke();

    const cockpit = ctx.createLinearGradient(0, -22, 0, -4);
    cockpit.addColorStop(0, "#ccffff");
    cockpit.addColorStop(0.4, "#43dbe4");
    cockpit.addColorStop(1, "#073640");
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.bezierCurveTo(5.2, -18, 6, -10, 4.2, -5);
    ctx.quadraticCurveTo(0, -1.8, -4.2, -5);
    ctx.bezierCurveTo(-6, -10, -5.2, -18, 0, -22);
    ctx.closePath();
    ctx.fillStyle = cockpit;
    ctx.fill();
    ctx.strokeStyle = "rgba(219, 255, 255, 0.82)";
    ctx.lineWidth = 0.75;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-3.4, -6.4);
    ctx.lineTo(3.4, -6.4);
    ctx.lineTo(2, 14);
    ctx.lineTo(-2, 14);
    ctx.closePath();
    ctx.fillStyle = "rgba(3, 16, 20, 0.58)";
    ctx.fill();

    ctx.fillStyle = "rgba(255, 200, 87, 0.82)";
    ctx.fillRect(-7.7, 14.5, 2, 1.4);
    ctx.fillRect(5.7, 14.5, 2, 1.4);
    ctx.fillStyle = "rgba(82, 247, 255, 0.5)";
    ctx.fillRect(-3.6, 21.4, 7.2, 1.2);

    ctx.restore();
  }

  /* =======================================================
     Effects
     ======================================================= */

  function addParticle(particle) {
    if (particles.length >= MAX_PARTICLES) particles.shift();
    particles.push(particle);
  }

  function addShockwave(x, y, maxRadius, color, width) {
    shockwaves.push({
      x,
      y,
      radius: Math.max(4, maxRadius * 0.08),
      maxRadius,
      life: 0.5,
      maxLife: 0.5,
      width,
      color,
    });
  }

  function addPopup(x, y, text, color = "#ffc857") {
    if (popups.length >= MAX_POPUPS) popups.shift();
    popups.push({
      x,
      y,
      text,
      color,
      life: 0.86,
      maxLife: 0.86,
    });
  }

  function explodeAt(x, y, size, options = {}) {
    const count = options.count ?? Math.round(18 + size * 1.5);
    const speed = options.speed ?? 170;
    const palette = options.palette ?? ["#eaffff", "#52f7ff", "#7fe6ec", "#ffc857", "#719da4"];
    const shardColor = options.shardColor ?? "#46616a";

    for (let i = 0; i < count; i += 1) {
      const angle = rand(0, TAU);
      const velocity = rand(speed * 0.22, speed);
      const warm = Math.random() < 0.12;
      addParticle({
        kind: Math.random() < 0.26 ? "spark" : "dot",
        x: x + rand(-3, 3),
        y: y + rand(-3, 3),
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity,
        gravity: rand(10, 55),
        drag: rand(1.7, 4.2),
        size: rand(1, 2.6),
        life: rand(0.28, 0.8),
        maxLife: 0.8,
        color: warm ? "#ffc857" : palette[Math.floor(Math.random() * palette.length)],
      });
    }

    for (let i = 0; i < Math.floor(3 + size / 14); i += 1) {
      const angle = rand(0, TAU);
      const velocity = rand(30, 130);
      addParticle({
        kind: "shard",
        x: x + rand(-4, 4),
        y: y + rand(-4, 4),
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity,
        gravity: 80,
        drag: 1.8,
        size: rand(2.5, 6.5),
        life: rand(0.45, 0.9),
        maxLife: 0.9,
        rot: rand(0, TAU),
        spin: rand(-5, 5),
        color: shardColor,
      });
    }

    if (!reducedMotion) {
      game.shake = Math.min(24, game.shake + (options.shake ?? 4 + size * 0.1));
    }
    if (options.ring !== false) {
      addShockwave(
        x,
        y,
        options.ringSize ?? size * 2.6,
        options.ringColor ?? "#52f7ff",
        options.ringWidth ?? 1.7
      );
    }
  }

  function registerComboKill(basePoints, x, y) {
    game.combo += 1;
    game.comboTimer = Core.COMBO_WINDOW;
    const mult = Core.comboMultiplier(game.combo);
    const points = basePoints * mult;
    game.score += points;
    game.stats.destroyed += 1;
    if (game.combo > game.stats.maxCombo) game.stats.maxCombo = game.combo;
    if (game.score > game.highScore) {
      game.highScore = game.score;
      writeStored(STORAGE.high, game.highScore);
    }
    const color = mult >= 4 ? "#ff7ad1" : mult >= 3 ? "#ffc857" : mult >= 2 ? "#ffe08a" : "#8ff7ff";
    addPopup(x, y, `+${points}`, color);
    if (mult > game.lastMult) {
      Sound.combo(mult);
      game.lastMult = mult;
    }
    if (game.stats.destroyed >= 1) unlockAchievement("first_blood");
    if (mult >= 3) unlockAchievement("combo_ace");
    if (game.score >= 5000) unlockAchievement("high_roller");
    updateHud();
    return points;
  }

  function checkWaveAdvance() {
    const nextWave = Core.waveForScore(game.score);
    if (nextWave > game.wave) {
      game.wave = nextWave;
      updateHud();
      showWaveBanner(game.wave);
      Sound.wave();
      triggerWaveEvent(game.wave);
      if (game.wave >= 5) unlockAchievement("wave_five");
    }
  }

  function triggerWaveEvent(waveNumber) {
    const eventName = Core.waveEvent(waveNumber);
    if (eventName === "heavy") {
      for (let i = 0; i < 2; i += 1) {
        if (asteroids.length >= Core.MAX_ASTEROIDS) break;
        asteroids.push(spawnAsteroid(rand(120, WIDTH - 120), -rand(40, 90), rand(40, 48)));
      }
    } else if (eventName === "swarm") {
      for (let i = 0; i < 5; i += 1) {
        if (asteroids.length >= Core.MAX_ASTEROIDS) break;
        asteroids.push(
          spawnAsteroid(WIDTH * (0.12 + i * 0.19) + rand(-18, 18), -rand(30, 140), rand(18, 24))
        );
      }
    } else if (eventName === "hunter") {
      spawnHunter();
    }
  }

  function spawnSplitChildren(asteroid) {
    const radii = Core.splitRadii(asteroid.radius);
    if (!radii.length) return;
    for (let i = 0; i < radii.length; i += 1) {
      if (asteroids.length >= Core.MAX_ASTEROIDS) break;
      const radius = radii[i];
      const side = i === 0 ? -1 : 1;
      const child = makeRock(
        clamp(asteroid.x + side * radius * 0.35, radius + 6, WIDTH - radius - 6),
        asteroid.y + rand(-radius * 0.2, radius * 0.2),
        radius,
        {
          vx: asteroid.vx + side * rand(35, 75) * scaleX,
          vy: Math.max(42 * scaleY, asteroid.vy * rand(0.9, 1.15)),
          spin: rand(-1.25, 1.25),
        }
      );
      child.hitRadius = Math.max(9, radius * 0.88);
      asteroids.push(child);
    }
  }

  function maybeDrop(x, y) {
    if (drops.length >= 3) return;
    const type = Core.rollDrop(game.killsSinceDrop);
    if (!type) {
      game.killsSinceDrop += 1;
      return;
    }
    game.killsSinceDrop = 0;
    drops.push({
      x: clamp(x, 40, WIDTH - 40),
      y: clamp(y, 30, HEIGHT - 160),
      vx: rand(-18, 18) * scaleX,
      vy: 95 * scaleY,
      type,
      age: 0,
      spin: rand(-1.2, 1.2),
    });
  }

  function collectDrop(drop) {
    const info = DROP_INFO[drop.type];
    game.buffs[drop.type] = Core.POWER_DURATION[drop.type];
    game.stats.pickups += 1;
    addPopup(drop.x, drop.y - 26, info.label, info.color);
    addShockwave(drop.x, drop.y, 64, info.color, 1.6);
    Sound.pickup(drop.type);
    announce(`${info.label} power-up collected.`);
    updateHud();
  }

  function updateDrops(dt) {
    for (let i = drops.length - 1; i >= 0; i -= 1) {
      const drop = drops[i];
      drop.age += dt;
      drop.spin += dt * 1.3;
      drop.x += drop.vx * dt;
      drop.y += drop.vy * dt;
      const pad = 34;
      if (drop.x < pad) {
        drop.x = pad;
        drop.vx = Math.abs(drop.vx);
      } else if (drop.x > WIDTH - pad) {
        drop.x = WIDTH - pad;
        drop.vx = -Math.abs(drop.vx);
      }
      if (!ship.dead) {
        const dx = ship.x - drop.x;
        const dy = ship.y - drop.y;
        if (dx * dx + dy * dy <= Core.PICKUP_RADIUS * Core.PICKUP_RADIUS) {
          collectDrop(drop);
          drops.splice(i, 1);
          continue;
        }
      }
      if (drop.y - 44 > HEIGHT) drops.splice(i, 1);
    }
  }

  function updateBuffsAndTimers(dt) {
    game.stats.time += dt;
    if (game.comboTimer > 0) {
      game.comboTimer -= dt;
      if (game.comboTimer <= 0) {
        game.comboTimer = 0;
        game.combo = 0;
        game.lastMult = 1;
      }
    }
    if (ship.invuln > 0) ship.invuln = Math.max(0, ship.invuln - dt);
    for (const type of BUFF_TYPES) {
      if (game.buffs[type] > 0) game.buffs[type] = Math.max(0, game.buffs[type] - dt);
    }
  }

  function absorbWithShield(impactX, impactY) {
    game.buffs.shield = 0;
    ship.invuln = Core.SHIP_INVULN;
    game.flash = Math.max(game.flash, 0.24);
    game.flashX = ship.x;
    game.flashY = ship.y;
    addShockwave(ship.x, ship.y, 130, "#52f7ff", 2.2);
    addPopup(impactX, impactY, "SHIELD", "#52f7ff");
    explodeAt(impactX, impactY, 26, {
      ringColor: "#52f7ff",
      ringSize: 72,
      shake: 7,
      palette: ["#eaffff", "#52f7ff", "#8ff7ff"],
    });
    Sound.shieldBreak();
    unlockAchievement("shield_save");
    announce("Shield absorbed the impact.");
    updateHud();
  }

  function spawnHunter() {
    if (hunters.length > 0) return;
    hunters.push({
      x: rand(110, WIDTH - 110),
      y: -44,
      vx: (Math.random() < 0.5 ? -rand(55, 82) : rand(55, 82)) * scaleX,
      vy: 64 * scaleY,
      hp: Core.HUNTER_HP,
      maxHp: Core.HUNTER_HP,
      radius: 24,
      fireTimer: 1.5,
      age: 0,
      phase: rand(0, TAU),
      angle: 0,
    });
    announce("Hunter entering the belt.");
  }

  function updateHunters(dt) {
    for (let i = hunters.length - 1; i >= 0; i -= 1) {
      const hunter = hunters[i];
      hunter.age += dt;
      if (hunter.y < 124) {
        hunter.y += hunter.vy * dt;
        hunter.x += hunter.vx * dt * 0.5;
      } else {
        hunter.y += 14 * scaleY * dt;
        hunter.x += hunter.vx * dt;
      }
      const pad = 54;
      if (hunter.x < pad) {
        hunter.x = pad;
        hunter.vx = Math.abs(hunter.vx);
      } else if (hunter.x > WIDTH - pad) {
        hunter.x = WIDTH - pad;
        hunter.vx = -Math.abs(hunter.vx);
      }
      hunter.angle =
        clamp(hunter.vx / (80 * scaleX), -1.4, 1.4) * 0.13 + Math.sin(hunter.age * 2.6 + hunter.phase) * 0.04;
      if (hunter.y > HEIGHT + 54) {
        hunters.splice(i, 1);
        continue;
      }
      if (hunter.y > 118 && !ship.dead) {
        hunter.fireTimer -= dt;
        if (hunter.fireTimer <= 0) {
          hunter.fireTimer = 2.0;
          const aim = Core.hunterAim(ship.x, ship.y, hunter.x, hunter.y + 18, 1);
          hunterShots.push({
            x: hunter.x,
            y: hunter.y + 18,
            prevX: hunter.x,
            prevY: hunter.y + 18,
            vx: aim.vx * Core.HUNTER_SHOT_SPEED * scaleX,
            vy: aim.vy * Core.HUNTER_SHOT_SPEED * scaleY,
          });
          Sound.enemyShoot();
        }
      }
    }
  }

  function updateHunterShots(dt) {
    for (let i = hunterShots.length - 1; i >= 0; i -= 1) {
      const shot = hunterShots[i];
      shot.prevX = shot.x;
      shot.prevY = shot.y;
      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;
      if (shot.x < -30 || shot.x > WIDTH + 30 || shot.y < -30 || shot.y > HEIGHT + 30) {
        hunterShots.splice(i, 1);
      }
    }
  }

  function damageHunter(index) {
    const hunter = hunters[index];
    hunter.hp -= 1;
    addShockwave(hunter.x, hunter.y, 44, "#ff2d8d", 1.5);
    if (hunter.hp > 0) {
      Sound.hit();
      addPopup(hunter.x, hunter.y - 26, `${hunter.hp}`, "#ff7ad1");
      return;
    }
    hunters.splice(index, 1);
    registerComboKill(Core.HUNTER_POINTS, hunter.x, hunter.y - 18);
    explodeAt(hunter.x, hunter.y, 40, {
      ringColor: "#ff2d8d",
      ringSize: 120,
      count: 36,
      speed: 220,
      palette: ["#fff1f8", "#ff2d8d", "#ffc857", "#52f7ff"],
    });
    maybeDrop(hunter.x, hunter.y);
    Sound.explode(0.95);
    checkWaveAdvance();
  }

  function destroyAsteroid(asteroid) {
    const base = Core.pointsForRadius(asteroid.radius);
    explodeAt(asteroid.x, asteroid.y, asteroid.radius, {
      ringColor: "#52f7ff",
      shake: 3.8 + asteroid.radius * 0.08,
      ringSize: asteroid.radius * 3.1,
    });
    Sound.explode(asteroid.radius / 44);
    registerComboKill(base, asteroid.x, asteroid.y - asteroid.radius * 0.3);
    spawnSplitChildren(asteroid);
    maybeDrop(asteroid.x, asteroid.y);
    checkWaveAdvance();
  }

  function killShip() {
    if (ship.dead) return;
    ship.dead = true;
    releaseInput();
    bullets.length = 0;
    drops.length = 0;
    hunterShots.length = 0;
    game.buffs.shield = 0;
    game.buffs.spread = 0;
    game.buffs.slow = 0;
    game.combo = 0;
    game.comboTimer = 0;
    game.lastMult = 1;
    ship.invuln = 0;
    game.deathTimer = 1.2;
    game.flash = 0.52;
    game.flashX = ship.x;
    game.flashY = ship.y;
    if (!reducedMotion) {
      game.shake = Math.min(28, game.shake + 22);
    }
    explodeAt(ship.x, ship.y, 62, {
      count: 64,
      speed: 285,
      shake: 18,
      ring: false,
      palette: ["#eaffff", "#52f7ff", "#ff2d8d", "#ffc857"],
    });
    addShockwave(ship.x, ship.y, 126, "#ff2d8d", 2.4);
    addShockwave(ship.x, ship.y, 210, "#52f7ff", 1.2);
    Sound.explode(1.35);
    hideWaveBanner();
    announce("Ship destroyed.");
  }

  function updateEffects(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const particle = particles[i];
      particle.life -= dt;
      if (particle.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      const damping = Math.exp(-particle.drag * dt);
      particle.vx *= damping;
      particle.vy = particle.vy * damping + particle.gravity * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      if (particle.kind === "shard") particle.rot += particle.spin * dt;
    }

    for (let i = shockwaves.length - 1; i >= 0; i -= 1) {
      const wave = shockwaves[i];
      wave.life -= dt;
      if (wave.life <= 0) {
        shockwaves.splice(i, 1);
        continue;
      }
      const progress = 1 - wave.life / wave.maxLife;
      wave.radius = wave.radius + (wave.maxRadius - wave.radius) * Math.min(1, dt * 9 + progress * 0.035);
    }

    for (let i = popups.length - 1; i >= 0; i -= 1) {
      const popup = popups[i];
      popup.life -= dt;
      popup.y -= 28 * dt;
      if (popup.life <= 0) popups.splice(i, 1);
    }

    if (!reducedMotion) {
      game.shake *= Math.exp(-dt * 5.6);
      if (game.shake < 0.08) game.shake = 0;
    } else {
      game.shake = 0;
    }

    if (game.flash > 0) {
      game.flash = Math.max(0, game.flash - dt * 1.8);
    }
  }

  function drawEffects() {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    for (const wave of shockwaves) {
      const alpha = Math.max(0, wave.life / wave.maxLife);
      ctx.strokeStyle = wave.color;
      const width = Math.max(0.7, wave.width * alpha);
      ctx.globalAlpha = alpha * 0.22;
      ctx.lineWidth = width * 3.4;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.radius, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.72;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.radius, 0, TAU);
      ctx.stroke();
    }

    for (const particle of particles) {
      const alpha = Math.max(0, particle.life / particle.maxLife);
      ctx.globalAlpha = Math.min(1, alpha * 1.5);
      ctx.fillStyle = particle.color;
      ctx.strokeStyle = particle.color;
      if (particle.kind === "spark") {
        ctx.lineWidth = Math.max(0.6, particle.size * 0.7);
        ctx.beginPath();
        ctx.moveTo(particle.x, particle.y);
        ctx.lineTo(particle.x - particle.vx * 0.018, particle.y - particle.vy * 0.018);
        ctx.stroke();
      } else if (particle.kind === "shard") {
        ctx.save();
        ctx.translate(particle.x, particle.y);
        ctx.rotate(particle.rot);
        ctx.beginPath();
        ctx.moveTo(-particle.size, particle.size * 0.4);
        ctx.lineTo(particle.size * 0.7, -particle.size * 0.55);
        ctx.lineTo(particle.size * 0.25, particle.size * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        ctx.globalAlpha = Math.min(1, alpha) * 0.2;
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size * 2.8, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = Math.min(1, alpha * 1.4);
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size, 0, TAU);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function drawPopups() {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const fontScale = clamp(11 / Math.max(0.12, view.cssScale), 13, 30);
    ctx.font = `400 ${fontScale}px "Press Start 2P", "Lucida Console", monospace`;
    for (const popup of popups) {
      const alpha = clamp(popup.life / popup.maxLife, 0, 1);
      ctx.globalAlpha = Math.min(1, alpha * 1.6);
      ctx.fillStyle = popup.color;
      ctx.fillText(popup.text, popup.x, popup.y);
    }
    ctx.restore();
  }

  function drawFlash() {
    if (game.flash <= 0) return;
    const radius = (170 + (1 - game.flash) * 320) * (Math.max(WIDTH, HEIGHT * 0.75) / WIDTH_REF);
    const glow = ctx.createRadialGradient(game.flashX, game.flashY, 0, game.flashX, game.flashY, radius);
    glow.addColorStop(0, `rgba(255, 242, 247, ${game.flash * 0.72})`);
    glow.addColorStop(0.24, `rgba(255, 45, 141, ${game.flash * 0.26})`);
    glow.addColorStop(1, "rgba(82, 247, 255, 0)");
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.restore();
  }

  /* =======================================================
     Interface and state
     ======================================================= */

  function syncSoundUi() {
    for (const button of soundToggles) {
      button.setAttribute("aria-pressed", String(game.muted));
      button.setAttribute("aria-label", game.muted ? "Unmute sound" : "Mute sound");
      const use = button.querySelector("[data-sound-icon] use");
      if (use) use.setAttribute("href", game.muted ? "#icon-muted" : "#icon-sound");
      const label = button.querySelector("[data-sound-label]");
      if (label) label.textContent = game.muted ? "SOUND OFF" : "SOUND ON";
    }
  }

  function updateHud() {
    scoreValue.textContent = padScore(game.score);
    highValue.textContent = padScore(game.highScore);
    waveValue.textContent = padWave(game.wave);
    menuHigh.textContent = padScore(game.highScore);
  }

  const hudCache = { comboHidden: true, mult: 0, fill: -1, buffs: {} };

  function updateHudLive() {
    const mult = Core.comboMultiplier(game.combo);
    const comboActive = mult >= 2 && game.comboTimer > 0;
    if (comboActive) {
      if (hudCache.comboHidden) {
        comboChip.hidden = false;
        hudCache.comboHidden = false;
      }
      if (hudCache.mult !== mult) {
        comboValue.textContent = `×${mult}`;
        hudCache.mult = mult;
      }
      const fill = Math.round(clamp(game.comboTimer / Core.COMBO_WINDOW, 0, 1) * 50) / 50;
      if (hudCache.fill !== fill) {
        comboFill.style.transform = `scaleX(${fill})`;
        hudCache.fill = fill;
      }
    } else if (!hudCache.comboHidden) {
      comboChip.hidden = true;
      hudCache.comboHidden = true;
      hudCache.mult = 0;
      hudCache.fill = -1;
    }
    for (const chip of buffChips) {
      const type = chip.dataset.buff;
      const remaining = game.buffs[type] || 0;
      const active = remaining > 0;
      if (chip.hidden === active) chip.hidden = !active;
      if (active) {
        const label = remaining.toFixed(1);
        if (hudCache.buffs[type] !== label) {
          const timeEl = chip.querySelector("[data-buff-time]");
          if (timeEl) timeEl.textContent = label;
          hudCache.buffs[type] = label;
        }
      }
    }
  }

  function hideWaveBanner() {
    window.clearTimeout(waveTimeout);
    waveBanner.hidden = true;
  }

  function showWaveBanner(waveNumber) {
    window.clearTimeout(waveTimeout);
    const eventName = Core.waveEvent(waveNumber);
    waveKicker.textContent = waveNumber === 1 ? "FLIGHT DECK" : eventName === "hunter" ? "WARNING" : "INCOMING";
    waveTitle.textContent = `WAVE ${padWave(waveNumber)}`;
    waveSub.textContent = EVENT_SUBS[eventName] || WAVE_SUBS[(waveNumber - 1) % WAVE_SUBS.length];
    waveBanner.hidden = false;
    waveBanner.style.animation = "none";
    void waveBanner.offsetWidth;
    waveBanner.style.animation = "";
    waveTimeout = window.setTimeout(() => {
      waveBanner.hidden = true;
    }, 1900);
    announce(`Wave ${waveNumber}. ${waveSub.textContent}.`);
  }

  function setHudInteractive(interactive) {
    hud.inert = !interactive;
    pauseButton.tabIndex = interactive ? 0 : -1;
    muteButton.tabIndex = interactive ? 0 : -1;
  }

  function setState(next) {
    game.state = next;
    screenEl.dataset.state = next;
    document.body.dataset.state = next;
    canvas.tabIndex = next === STATES.PLAYING ? 0 : -1;
  }

  function toggleMute() {
    game.muted = !game.muted;
    Sound.setMuted(game.muted);
    writeStored(STORAGE.muted, game.muted ? "1" : "0");
    syncSoundUi();
    if (!game.muted) {
      Sound.ensure();
      Sound.ui();
    }
    announce(game.muted ? "Sound muted." : "Sound on.");
  }

  function pauseGame(shouldFocus = true) {
    if (game.state !== STATES.PLAYING || ship.dead) return;
    setState(STATES.PAUSED);
    releaseInput();
    hideWaveBanner();
    setHudInteractive(false);
    pauseOverlay.hidden = false;
    game.shake = 0;
    Sound.ui();
    if (shouldFocus) resumeButton.focus({ preventScroll: true });
    announce("Game paused. Press P or Escape to resume.");
  }

  function resumeGame() {
    if (game.state !== STATES.PAUSED) return;
    pauseOverlay.hidden = true;
    setState(STATES.PLAYING);
    setHudInteractive(true);
    canvas.focus({ preventScroll: true });
    Sound.ui();
    announce("Game resumed.");
  }

  function startGame() {
    if (game.state !== STATES.MENU && game.state !== STATES.GAMEOVER) return;
    Sound.ensure();
    Sound.ui();
    hideWaveBanner();
    menuOverlay.hidden = true;
    gameoverOverlay.hidden = true;
    pauseOverlay.hidden = true;
    recordBadge.hidden = true;
    resetRun();
    setState(STATES.PLAYING);
    hud.hidden = false;
    setHudInteractive(true);
    updateHud();
    canvas.focus({ preventScroll: true });
    showWaveBanner(1);
    Sound.wave();
    announce(
      coarseQuery.matches
        ? "Wave 1. Drag anywhere to steer. Firing is automatic."
        : "Wave 1. Move with the arrow keys. Hold space to fire."
    );
  }

  function endRun() {
    setState(STATES.GAMEOVER);
    releaseInput();
    hideWaveBanner();
    game.newRecord = game.score > game.runStartHigh && game.score > 0;
    if (game.score > game.highScore) game.highScore = game.score;
    writeStored(STORAGE.high, game.highScore);
    updateHud();
    hud.hidden = true;
    setHudInteractive(false);
    finalScore.textContent = padScore(game.score);
    finalHigh.textContent = padScore(game.highScore);
    finalDestroyed.textContent = String(game.stats.destroyed);
    finalCombo.textContent = String(game.stats.maxCombo);
    finalPickups.textContent = String(game.stats.pickups);
    finalTime.textContent = formatTime(game.stats.time);
    finalRank.textContent = Core.rankForScore(game.score);
    recordBadge.hidden = !game.newRecord;
    gameoverOverlay.hidden = false;
    restartButton.focus({ preventScroll: true });
    Sound.gameOver();
    announce(
      `Game over. Final score ${game.score}. Rank ${Core.rankForScore(game.score)}. ${
        game.newRecord ? "New record. " : ""
      }Press Enter to play again.`
    );
  }

  /* =======================================================
     Gameplay
     ======================================================= */

  function resetRun() {
    game.score = 0;
    game.wave = 1;
    game.runStartHigh = game.highScore;
    game.newRecord = false;
    game.fireCooldown = 0;
    game.spawnTimer = 0.9;
    game.deathTimer = 0;
    game.shake = 0;
    game.flash = 0;
    game.time = 0;
    game.combo = 0;
    game.comboTimer = 0;
    game.lastMult = 1;
    game.killsSinceDrop = 0;
    game.buffs.shield = 0;
    game.buffs.spread = 0;
    game.buffs.slow = 0;
    game.stats.destroyed = 0;
    game.stats.maxCombo = 0;
    game.stats.pickups = 0;
    game.stats.time = 0;
    ship.x = WIDTH / 2;
    ship.y = shipBaseY();
    ship.vx = 0;
    ship.angle = 0;
    ship.dead = false;
    ship.invuln = 0;
    releaseInput();
    bullets.length = 0;
    asteroids.length = 0;
    particles.length = 0;
    shockwaves.length = 0;
    popups.length = 0;
    drops.length = 0;
    hunters.length = 0;
    hunterShots.length = 0;
    recordBadge.hidden = true;
    updateHudLive();

    const starts = [
      { x: WIDTH * 0.2, y: HEIGHT * 0.16, radius: rand(33, 44) },
      { x: WIDTH * 0.78, y: HEIGHT * 0.27, radius: rand(25, 33) },
      { x: WIDTH * 0.52, y: HEIGHT * 0.39, radius: rand(19, 26) },
    ];
    for (const start of starts) {
      const x = clamp(start.x + rand(-42, 42), 50, WIDTH - 50);
      const asteroid = spawnAsteroid(x, start.y + rand(-16, 16), start.radius);
      asteroid.vy *= 0.86;
      asteroids.push(asteroid);
    }
  }

  function spawnAsteroid(x = null, y = null, radiusOverride = null) {
    let radius;
    if (radiusOverride !== null) {
      radius = radiusOverride;
    } else {
      const roll = Math.random();
      radius = roll < 0.29 ? rand(18, 26) : roll < 0.8 ? rand(28, 38) : rand(40, 48);
    }

    const diff = difficulty();
    const sizeFactor = 1.08 - (radius - 18) / 104;
    const asteroidX = x ?? rand(radius + 24, WIDTH - radius - 24);
    const asteroidY = y ?? -radius - rand(10, 90);
    const baseSpeed = diff.speed;
    const rock = makeRock(asteroidX, asteroidY, radius, {
      vx: rand(-1, 1) * Math.min(52, 19 + game.wave * 2.1) * scaleX,
      vy: Math.max(36, (baseSpeed + rand(-8, 20)) * sizeFactor) * scaleY,
      spin: rand(-0.85, 0.85) * (radius < 27 ? 1.35 : 1),
    });
    rock.hitRadius = Math.max(9, radius * 0.88);
    return rock;
  }

  function updateShip(dt) {
    const speedLimit = SHIP_SPEED * scaleX;
    let targetVelocity;
    if (pointer.active) {
      targetVelocity = clamp((pointer.targetX - ship.x) * 16, -speedLimit, speedLimit);
    } else {
      const direction = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      targetVelocity = direction * speedLimit;
    }
    const engaged = pointer.active || input.left || input.right;
    const response = 1 - Math.exp(-dt * (engaged ? 17 : 11));
    ship.vx += (targetVelocity - ship.vx) * response;
    if (Math.abs(ship.vx) < 0.8) ship.vx = 0;
    ship.x += ship.vx * dt;

    const margin = Core.SHIP_MARGIN;
    const maxX = WIDTH - margin;
    if (ship.x < margin) {
      ship.x = margin;
      ship.vx = Math.max(0, ship.vx * 0.2);
    } else if (ship.x > maxX) {
      ship.x = maxX;
      ship.vx = Math.min(0, ship.vx * 0.2);
    }

    const targetAngle = (ship.vx / speedLimit) * 0.165;
    ship.angle += (targetAngle - ship.angle) * (1 - Math.exp(-dt * 13));
  }

  function fireBullet() {
    const x = ship.x + Math.sin(ship.angle) * 30;
    const y = ship.y - Math.cos(ship.angle) * 36;
    const offsets = game.buffs.spread > 0 ? SPREAD_OFFSETS : [0];
    for (const offset of offsets) {
      bullets.push({
        x,
        y,
        prevX: x,
        prevY: y,
        vx: Math.sin(offset) * BULLET_SPEED * scaleX,
        vy: -Math.cos(offset) * BULLET_SPEED * scaleY,
      });
    }
    game.fireCooldown = FIRE_COOLDOWN;
    Sound.shoot();

    for (let i = 0; i < 2; i += 1) {
      addParticle({
        kind: "dot",
        x: x + rand(-2, 2),
        y: y + rand(0, 4),
        vx: rand(-22, 22),
        vy: rand(-35, -10),
        gravity: 20,
        drag: 4,
        size: rand(0.7, 1.5),
        life: rand(0.08, 0.18),
        maxLife: 0.18,
        color: i === 0 ? "#eaffff" : "#52f7ff",
      });
    }
  }

  function updateBullets(dt) {
    for (let i = bullets.length - 1; i >= 0; i -= 1) {
      const bullet = bullets[i];
      bullet.prevX = bullet.x;
      bullet.prevY = bullet.y;
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      if (bullet.y < -24 || bullet.x < -24 || bullet.x > WIDTH + 24) bullets.splice(i, 1);
    }
  }

  function updateAsteroids(dt) {
    for (let i = asteroids.length - 1; i >= 0; i -= 1) {
      const asteroid = asteroids[i];
      asteroid.x += asteroid.vx * dt;
      asteroid.y += asteroid.vy * dt;
      asteroid.angle += asteroid.spin * dt;

      const edge = asteroid.radius * 0.7;
      if (asteroid.x < edge) {
        asteroid.x = edge;
        asteroid.vx = Math.abs(asteroid.vx) * 0.6;
      } else if (asteroid.x > WIDTH - edge) {
        asteroid.x = WIDTH - edge;
        asteroid.vx = -Math.abs(asteroid.vx) * 0.6;
      }

      if (asteroid.y - asteroid.radius > HEIGHT + 22) {
        asteroids.splice(i, 1);
      }
    }
  }

  function resolveCollisions() {
    for (let i = bullets.length - 1; i >= 0; i -= 1) {
      const bullet = bullets[i];
      let consumed = false;
      for (let j = asteroids.length - 1; j >= 0; j -= 1) {
        const asteroid = asteroids[j];
        if (
          !Core.segmentHitsCircle(
            bullet.prevX,
            bullet.prevY,
            bullet.x,
            bullet.y,
            asteroid.x,
            asteroid.y,
            asteroid.hitRadius + 2.5
          )
        ) {
          continue;
        }
        bullets.splice(i, 1);
        asteroids.splice(j, 1);
        destroyAsteroid(asteroid);
        consumed = true;
        break;
      }
      if (consumed) continue;
      for (let j = hunters.length - 1; j >= 0; j -= 1) {
        const hunter = hunters[j];
        if (
          !Core.segmentHitsCircle(
            bullet.prevX,
            bullet.prevY,
            bullet.x,
            bullet.y,
            hunter.x,
            hunter.y,
            hunter.radius * 0.92
          )
        ) {
          continue;
        }
        bullets.splice(i, 1);
        damageHunter(j);
        break;
      }
    }

    if (ship.dead || ship.invuln > 0) return;

    for (let i = asteroids.length - 1; i >= 0; i -= 1) {
      const asteroid = asteroids[i];
      const dx = ship.x - asteroid.x;
      const dy = ship.y - asteroid.y - 3;
      const collisionRadius = asteroid.radius * 0.82 + SHIP_HIT_RADIUS;
      if (dx * dx + dy * dy >= collisionRadius * collisionRadius) continue;
      asteroids.splice(i, 1);
      if (game.buffs.shield > 0) {
        absorbWithShield(asteroid.x, asteroid.y);
        return;
      }
      killShip();
      return;
    }

    for (let i = hunters.length - 1; i >= 0; i -= 1) {
      const hunter = hunters[i];
      const dx = ship.x - hunter.x;
      const dy = ship.y - hunter.y;
      const collisionRadius = hunter.radius + SHIP_HIT_RADIUS;
      if (dx * dx + dy * dy >= collisionRadius * collisionRadius) continue;
      hunters.splice(i, 1);
      if (game.buffs.shield > 0) {
        absorbWithShield(hunter.x, hunter.y);
        return;
      }
      killShip();
      return;
    }

    for (let i = hunterShots.length - 1; i >= 0; i -= 1) {
      const shot = hunterShots[i];
      if (
        !Core.segmentHitsCircle(
          shot.prevX,
          shot.prevY,
          shot.x,
          shot.y,
          ship.x,
          ship.y,
          10 + SHIP_HIT_RADIUS * 0.6
        )
      ) {
        continue;
      }
      hunterShots.splice(i, 1);
      if (game.buffs.shield > 0) {
        absorbWithShield(shot.x, shot.y);
        return;
      }
      killShip();
      return;
    }
  }

  function updateSpawner(dt) {
    const diff = difficulty();
    game.spawnTimer -= dt;
    if (game.spawnTimer > 0) return;
    if (asteroids.length >= diff.cap) {
      game.spawnTimer = 0.24;
      return;
    }
    asteroids.push(spawnAsteroid());
    game.spawnTimer = diff.interval * rand(0.78, 1.25);
  }

  function updateGameplay(dt) {
    if (ship.dead) {
      updateEffects(dt);
      game.deathTimer -= dt;
      if (game.deathTimer <= 0) endRun();
      return;
    }

    game.fireCooldown -= dt;
    updateBuffsAndTimers(dt);
    updateShip(dt);
    if (input.fire || input.pointerFire) {
      if (game.fireCooldown <= 0) fireBullet();
    } else {
      game.fireCooldown = Math.max(0, game.fireCooldown);
    }

    updateBullets(dt);
    const worldScale = Core.worldTimeScale(game.buffs.slow > 0);
    updateAsteroids(dt * worldScale);
    updateSpawner(dt * worldScale);
    updateHunters(dt);
    updateHunterShots(dt);
    updateDrops(dt);
    resolveCollisions();
    updateEffects(dt);
    updateHudLive();

    if (ship.dead) {
      game.deathTimer -= dt;
    }
  }

  function update(dt) {
    ambient.time += dt;
    if (game.state === STATES.PAUSED) return;

    game.time += dt;

    if (game.state === STATES.PLAYING) {
      updateStars(dt, 1);
      updateDebris(dt, 1);
      updateGameplay(dt);
    } else if (game.state === STATES.MENU) {
      updateStars(dt, 0.35);
      updateDebris(dt, 0.4);
      updateAmbientRocks(dt);
      updateEffects(dt);
    } else if (game.state === STATES.GAMEOVER) {
      updateStars(dt, 0.16);
      updateEffects(dt);
    }
  }

  /* =======================================================
     Render
     ======================================================= */

  function render() {
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.drawImage(ambient.backdrop, 0, 0, WIDTH, HEIGHT);

    let shakeX = 0;
    let shakeY = 0;
    if (game.shake > 0.1 && !reducedMotion) {
      shakeX = rand(-1, 1) * game.shake;
      shakeY = rand(-1, 1) * game.shake;
    }

    ctx.save();
    ctx.translate(shakeX, shakeY);
    drawStars();

    for (const rock of ambient.debris) {
      drawAsteroid(rock, rock.alpha);
    }

    if (game.state === STATES.MENU) {
      for (const rock of ambient.rocks) {
        drawAsteroid(rock, rock.alpha);
      }
    } else {
      for (const asteroid of asteroids) {
        drawAsteroid(asteroid, 1);
      }
      drawDrops();
      drawHunters();
      drawBullets();
      drawHunterShots();
      if (!ship.dead && (game.state === STATES.PLAYING || game.state === STATES.PAUSED)) {
        drawShip();
      }
      drawEffects();
      drawPopups();
    }

    ctx.restore();
    if (game.state === STATES.PLAYING && game.buffs.slow > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      const slowSpan = Math.max(WIDTH, HEIGHT * 0.65);
      const slowGlow = ctx.createRadialGradient(
        WIDTH / 2,
        HEIGHT / 2,
        slowSpan * 0.2,
        WIDTH / 2,
        HEIGHT / 2,
        slowSpan
      );
      slowGlow.addColorStop(0, "rgba(197, 139, 255, 0)");
      slowGlow.addColorStop(1, "rgba(197, 139, 255, 0.16)");
      ctx.fillStyle = slowGlow;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.restore();
    }
    drawFlash();
  }

  /* =======================================================
     Input
     ======================================================= */

  function clearPointer() {
    pointer.active = false;
    pointer.id = null;
    input.pointerFire = false;
  }

  function releaseInput() {
    input.left = false;
    input.right = false;
    input.fire = false;
    clearPointer();
  }

  function handlePointerDown(event) {
    if (event.pointerType === "mouse") return;
    if (game.state !== STATES.PLAYING || ship.dead || pointer.active) return;
    if (!isGameSurface(event.target)) return;
    pointer.active = true;
    pointer.id = event.pointerId;
    pointer.startX = event.clientX;
    pointer.startShipX = ship.x;
    pointer.targetX = ship.x;
    input.pointerFire = true;
    Sound.ensure();
    try {
      screenEl.setPointerCapture(event.pointerId);
    } catch {
      /* Capture is optional; pointerup still ends the drag. */
    }
    event.preventDefault();
    canvas.focus({ preventScroll: true });
  }

  function handlePointerMove(event) {
    if (!pointer.active || event.pointerId !== pointer.id) return;
    const dxLogical = ((event.clientX - pointer.startX) / (view.cssScale || 1)) * TOUCH_GAIN;
    pointer.targetX = Core.dragTargetX(pointer.startShipX, dxLogical, WIDTH, Core.SHIP_MARGIN);
    event.preventDefault();
  }

  function handlePointerEnd(event) {
    if (!pointer.active || event.pointerId !== pointer.id) return;
    clearPointer();
  }

  function handleKeyDown(event) {
    const code = event.code;

    if (code === "KeyM" && !event.repeat) {
      toggleMute();
      return;
    }

    if (game.state === STATES.PLAYING) {
      if (code === "ArrowLeft" || code === "ArrowRight" || code === "Space") {
        event.preventDefault();
      }
      if (ship.dead) return;

      if (code === "ArrowLeft") {
        input.left = true;
      } else if (code === "ArrowRight") {
        input.right = true;
      } else if (code === "Space") {
        input.fire = true;
      } else if ((code === "KeyP" || code === "Escape") && !event.repeat) {
        event.preventDefault();
        pauseGame();
      }
      return;
    }

    if (game.state === STATES.PAUSED) {
      if ((code === "KeyP" || code === "Escape") && !event.repeat) {
        event.preventDefault();
        resumeGame();
      }
      return;
    }

    if (!event.repeat && (code === "Enter" || code === "Space")) {
      if (isInteractiveTarget(event.target)) return;
      event.preventDefault();
      if (game.state === STATES.MENU) {
        startGame();
      } else if (game.state === STATES.GAMEOVER && code === "Enter") {
        startGame();
      }
    }
  }

  function handleKeyUp(event) {
    if (event.code === "ArrowLeft") input.left = false;
    if (event.code === "ArrowRight") input.right = false;
    if (event.code === "Space") input.fire = false;
  }

  function handleBlur() {
    releaseInput();
    if (game.state === STATES.PLAYING && !ship.dead) {
      pauseGame(false);
    }
  }

  function handleVisibilityChange() {
    if (document.hidden) handleBlur();
  }

  /* =======================================================
     Canvas and boot
     ======================================================= */

  function resizeWorld(nextW, nextH) {
    const kx = nextW / WIDTH;
    const ky = nextH / HEIGHT;
    WIDTH = nextW;
    HEIGHT = nextH;
    scaleX = WIDTH / WIDTH_REF;
    scaleY = HEIGHT / HEIGHT_REF;

    clearPointer();
    input.pointerFire = false;

    ship.x = clamp(ship.x * kx, Core.SHIP_MARGIN, WIDTH - Core.SHIP_MARGIN);
    ship.y = shipBaseY();
    ship.vx *= kx;
    pointer.targetX = clamp(pointer.targetX * kx, Core.SHIP_MARGIN, WIDTH - Core.SHIP_MARGIN);
    pointer.startShipX = pointer.targetX;

    const scaleEntity = (entity) => {
      if (typeof entity.x === "number") entity.x *= kx;
      if (typeof entity.y === "number") entity.y *= ky;
      if (typeof entity.prevX === "number") entity.prevX *= kx;
      if (typeof entity.prevY === "number") entity.prevY *= ky;
      if (typeof entity.vx === "number") entity.vx *= kx;
      if (typeof entity.vy === "number") entity.vy *= ky;
    };
    for (const list of [asteroids, bullets, hunters, hunterShots, drops, particles, shockwaves, popups]) {
      for (const entity of list) scaleEntity(entity);
    }
    game.flashX *= kx;
    game.flashY *= ky;
    initAmbientScene();
  }

  function syncCanvas(force = false) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const arena = Core.arenaForViewport(rect.width, rect.height, portraitQuery.matches);
    let nextH = arena.height;
    if (arena.width === WIDTH && Math.abs(nextH - HEIGHT) <= 2) nextH = HEIGHT;
    const resized = arena.width !== WIDTH || nextH !== HEIGHT;
    if (resized) resizeWorld(arena.width, nextH);

    view.cssScale = rect.width / WIDTH;
    const deviceDpr = window.devicePixelRatio || 1;
    const maxPixels = coarseQuery.matches ? 2200000 : 4200000;
    const dpr = clamp(
      Math.min(MAX_DPR, deviceDpr, (rect.width * deviceDpr) / WIDTH, Math.sqrt(maxPixels / (WIDTH * HEIGHT))),
      0.6,
      MAX_DPR
    );
    if (!force && !resized && dpr === view.dpr) return;
    view.dpr = dpr;
    canvas.width = Math.max(1, Math.round(WIDTH * dpr));
    canvas.height = Math.max(1, Math.round(HEIGHT * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    if (game.state === STATES.PAUSED) render();
  }

  let lastFrame = performance.now();

  function frame(now) {
    const dt = Math.min(0.033, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    if (!document.hidden && game.state !== STATES.PAUSED) {
      update(dt);
      render();
    }
    window.requestAnimationFrame(frame);
  }

  function bindEvents() {
    window.addEventListener("keydown", handleKeyDown, { passive: false });
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleBlur);
    window.addEventListener("resize", () => syncCanvas(false), { passive: true });
    document.addEventListener("visibilitychange", handleVisibilityChange);

    startButton.addEventListener("click", startGame);
    restartButton.addEventListener("click", startGame);
    pauseButton.addEventListener("click", () => {
      Sound.ensure();
      pauseGame();
    });
    resumeButton.addEventListener("click", resumeGame);

    for (const button of soundToggles) {
      button.addEventListener("click", toggleMute);
    }

    canvas.addEventListener("pointerdown", () => {
      if (game.state === STATES.PLAYING) canvas.focus({ preventScroll: true });
    });

    screenEl.addEventListener("pointerdown", handlePointerDown, { passive: false });
    screenEl.addEventListener("pointermove", handlePointerMove, { passive: false });
    screenEl.addEventListener("pointerup", handlePointerEnd);
    screenEl.addEventListener("pointercancel", handlePointerEnd);
    screenEl.addEventListener("lostpointercapture", handlePointerEnd);
    screenEl.addEventListener("contextmenu", (event) => {
      if (game.state === STATES.PLAYING) event.preventDefault();
    });

    if ("ResizeObserver" in window) {
      const observer = new ResizeObserver(() => syncCanvas(false));
      observer.observe(canvas);
    }

    if (motionQuery.addEventListener) {
      motionQuery.addEventListener("change", (event) => {
        reducedMotion = event.matches;
        if (reducedMotion) game.shake = 0;
      });
    } else if (motionQuery.addListener) {
      motionQuery.addListener((event) => {
        reducedMotion = event.matches;
        if (reducedMotion) game.shake = 0;
      });
    }

    if (portraitQuery.addEventListener) {
      portraitQuery.addEventListener("change", () => syncCanvas(true));
    } else if (portraitQuery.addListener) {
      portraitQuery.addListener(() => syncCanvas(true));
    }
  }

  function boot() {
    initAmbientScene();
    bindEvents();
    setState(STATES.MENU);
    syncSoundUi();
    updateHud();
    syncCanvas(true);
    setHudInteractive(false);
    window.requestAnimationFrame((now) => {
      lastFrame = now;
      window.requestAnimationFrame(frame);
    });
  }

  boot();
})();



