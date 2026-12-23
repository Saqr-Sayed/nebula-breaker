(() => {
  "use strict";

  /* =======================================================
     Constants and DOM
     ======================================================= */

  const WIDTH = 960;
  const HEIGHT = 640;
  const TAU = Math.PI * 2;
  const STATES = Object.freeze({
    MENU: "menu",
    PLAYING: "playing",
    PAUSED: "paused",
    GAMEOVER: "gameover",
  });

  const STORAGE = Object.freeze({
    high: "asteroidX.highScore.v1",
    muted: "asteroidX.muted.v1",
  });

  const SHIP_SPEED = 560;
  const SHIP_Y = HEIGHT - 82;
  const SHIP_HIT_RADIUS = 15;
  const BULLET_SPEED = 880;
  const FIRE_COOLDOWN = 0.16;
  const WAVE_STEP = 500;
  const MAX_DPR = 2;
  const MAX_PARTICLES = 560;
  const MAX_POPUPS = 24;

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
  const soundToggles = Array.from(document.querySelectorAll("[data-sound-toggle]"));
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  let reducedMotion = motionQuery.matches;

  const WAVE_SUBS = [
    "THREAT DENSITY RISING",
    "BELT VELOCITY INCREASING",
    "SECTOR GROWING DENSE",
    "NO CLEAR FLIGHT PATH",
    "HOLD YOUR LINE",
  ];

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

  function readHighScore() {
    const parsed = Number.parseInt(readStored(STORAGE.high), 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }

  function readMuted() {
    return readStored(STORAGE.muted) === "1";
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
  };

  const input = { left: false, right: false, fire: false };

  const ship = {
    x: WIDTH / 2,
    y: SHIP_Y,
    vx: 0,
    angle: 0,
    dead: false,
  };

  const bullets = [];
  const asteroids = [];
  const particles = [];
  const shockwaves = [];
  const popups = [];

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

    return { ensure, setMuted, shoot, explode, wave, gameOver, ui };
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

  function activeWaves() {
    return Math.min(12, game.wave);
  }

  function difficulty() {
    const stage = activeWaves();
    return {
      speed: 54 + (stage - 1) * 11,
      interval: Math.max(0.38, 1.05 - (stage - 1) * 0.07),
      cap: Math.min(18, 7 + stage * 2),
    };
  }

  function pointsForRadius(radius) {
    if (radius <= 26) return 100;
    if (radius <= 38) return 50;
    return 25;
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

    const base = bctx.createLinearGradient(0, 0, 0, HEIGHT);
    base.addColorStop(0, "#020609");
    base.addColorStop(0.5, "#050d12");
    base.addColorStop(1, "#03080c");
    bctx.fillStyle = base;
    bctx.fillRect(0, 0, WIDTH, HEIGHT);

    const cyanCloud = bctx.createRadialGradient(150, 92, 4, 150, 92, 440);
    cyanCloud.addColorStop(0, "rgba(24, 182, 196, 0.15)");
    cyanCloud.addColorStop(0.45, "rgba(11, 105, 121, 0.07)");
    cyanCloud.addColorStop(1, "rgba(2, 8, 12, 0)");
    bctx.fillStyle = cyanCloud;
    bctx.fillRect(0, 0, WIDTH, HEIGHT);

    const magentaCloud = bctx.createRadialGradient(858, 410, 20, 858, 410, 400);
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

    bctx.save();
    bctx.strokeStyle = "rgba(113, 218, 225, 0.062)";
    bctx.lineWidth = 1;
    bctx.beginPath();
    bctx.ellipse(850, 122, 310, 112, -0.26, 0.38, 3.46);
    bctx.stroke();
    bctx.strokeStyle = "rgba(255, 45, 141, 0.034)";
    bctx.beginPath();
    bctx.ellipse(850, 122, 336, 122, -0.26, 0.55, 3.15);
    bctx.stroke();
    bctx.restore();

    for (let i = 0; i < 90; i += 1) {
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
    const count = 142;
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

    const menuRocks = [
      { x: 138, y: 238, radius: 61, vy: 4.4, vx: 2.2, spin: 0.055, alpha: 0.34 },
      { x: 824, y: 164, radius: 43, vy: 6.7, vx: -3.1, spin: -0.08, alpha: 0.3 },
      { x: 778, y: 492, radius: 27, vy: 8.2, vx: -1.4, spin: 0.13, alpha: 0.26 },
      { x: 154, y: 520, radius: 35, vy: 5.8, vx: 2.9, spin: -0.06, alpha: 0.27 },
      { x: 592, y: 102, radius: 22, vy: 3.2, vx: 1.2, spin: 0.16, alpha: 0.24 },
    ];

    for (const preset of menuRocks) {
      const rock = makeRock(preset.x, preset.y, preset.radius, {
        vy: preset.vy,
        vx: preset.vx,
        spin: preset.spin,
      });
      rock.alpha = preset.alpha;
      ambient.rocks.push(rock);
    }

    for (let i = 0; i < 6; i += 1) {
      const radius = rand(2.6, 7.5);
      const rock = makeRock(rand(0, WIDTH), rand(0, HEIGHT), radius, {
        detailed: false,
        vx: rand(-8, 8),
        vy: rand(8, 22),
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
    fill.addColorStop(0, "#293c44");
    fill.addColorStop(0.38, "#17252c");
    fill.addColorStop(0.78, "#0c151b");
    fill.addColorStop(1, "#04090d");
    ctx.fillStyle = fill;
    ctx.fill();

    const rim = ctx.createLinearGradient(-r, -r, r * 0.8, r);
    rim.addColorStop(0, "rgba(178, 247, 251, 0.74)");
    rim.addColorStop(0.26, "rgba(112, 174, 181, 0.32)");
    rim.addColorStop(0.7, "rgba(124, 68, 83, 0.16)");
    rim.addColorStop(1, "rgba(255, 45, 141, 0.24)");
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

  function drawBullets() {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const bullet of bullets) {
      const trail = ctx.createLinearGradient(bullet.x, bullet.y - 18, bullet.x, bullet.y + 7);
      trail.addColorStop(0, "rgba(82, 247, 255, 0)");
      trail.addColorStop(0.42, "rgba(82, 247, 255, 0.55)");
      trail.addColorStop(0.82, "rgba(235, 255, 255, 0.98)");
      trail.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.strokeStyle = trail;
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(bullet.x, bullet.y - 18);
      ctx.lineTo(bullet.x, bullet.y + 7);
      ctx.stroke();

      ctx.shadowColor = "rgba(82, 247, 255, 0.9)";
      ctx.shadowBlur = 12;
      ctx.fillStyle = "#f3ffff";
      ctx.beginPath();
      ctx.ellipse(bullet.x, bullet.y - 2, 1.9, 5.4, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawShip() {
    if (ship.dead) return;
    const moving = Math.abs(ship.vx) / SHIP_SPEED;
    const flicker = 0.84 + Math.sin(game.time * 44) * 0.1 + Math.sin(game.time * 73 + 1.4) * 0.06;
    const flameLength = 16 + moving * 8 + flicker * 5;

    ctx.save();
    ctx.translate(ship.x, ship.y);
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

  function destroyAsteroid(asteroid) {
    const points = pointsForRadius(asteroid.radius);
    game.score += points;
    if (game.score > game.highScore) {
      game.highScore = game.score;
      writeStored(STORAGE.high, game.highScore);
    }
    addPopup(asteroid.x, asteroid.y - asteroid.radius * 0.3, `+${points}`);
    explodeAt(asteroid.x, asteroid.y, asteroid.radius, {
      ringColor: "#52f7ff",
      shake: 3.8 + asteroid.radius * 0.08,
      ringSize: asteroid.radius * 3.1,
    });
    Sound.explode(asteroid.radius / 44);
    updateHud();

    const nextWave = 1 + Math.floor(game.score / WAVE_STEP);
    if (nextWave > game.wave) {
      game.wave = nextWave;
      updateHud();
      showWaveBanner(game.wave);
      Sound.wave();
    }
  }

  function killShip() {
    if (ship.dead) return;
    ship.dead = true;
    input.left = false;
    input.right = false;
    input.fire = false;
    bullets.length = 0;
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
      ctx.globalAlpha = alpha * 0.72;
      ctx.strokeStyle = wave.color;
      ctx.lineWidth = Math.max(0.7, wave.width * alpha);
      ctx.shadowColor = wave.color;
      ctx.shadowBlur = 10;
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
      ctx.shadowColor = "rgba(255, 200, 87, 0.6)";
      ctx.shadowBlur = 8;
      ctx.fillText(popup.text, popup.x, popup.y);
    }
    ctx.restore();
  }

  function drawFlash() {
    if (game.flash <= 0) return;
    const radius = 170 + (1 - game.flash) * 320;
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

  function hideWaveBanner() {
    window.clearTimeout(waveTimeout);
    waveBanner.hidden = true;
  }

  function showWaveBanner(waveNumber) {
    window.clearTimeout(waveTimeout);
    waveKicker.textContent = waveNumber === 1 ? "FLIGHT DECK" : "INCOMING";
    waveTitle.textContent = `WAVE ${padWave(waveNumber)}`;
    waveSub.textContent = WAVE_SUBS[(waveNumber - 1) % WAVE_SUBS.length];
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
    input.left = false;
    input.right = false;
    input.fire = false;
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
    announce("Wave 1. Move with the arrow keys. Hold space to fire.");
  }

  function endRun() {
    setState(STATES.GAMEOVER);
    input.left = false;
    input.right = false;
    input.fire = false;
    hideWaveBanner();
    game.newRecord = game.score > game.runStartHigh && game.score > 0;
    if (game.score > game.highScore) game.highScore = game.score;
    writeStored(STORAGE.high, game.highScore);
    updateHud();
    hud.hidden = true;
    setHudInteractive(false);
    finalScore.textContent = padScore(game.score);
    finalHigh.textContent = padScore(game.highScore);
    recordBadge.hidden = !game.newRecord;
    gameoverOverlay.hidden = false;
    restartButton.focus({ preventScroll: true });
    Sound.gameOver();
    announce(
      `Game over. Final score ${game.score}. ${game.newRecord ? "New record. " : ""}Press Enter to play again.`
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
    ship.x = WIDTH / 2;
    ship.y = SHIP_Y;
    ship.vx = 0;
    ship.angle = 0;
    ship.dead = false;
    input.left = false;
    input.right = false;
    input.fire = false;
    bullets.length = 0;
    asteroids.length = 0;
    particles.length = 0;
    shockwaves.length = 0;
    popups.length = 0;
    recordBadge.hidden = true;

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
      vx: rand(-1, 1) * Math.min(52, 19 + game.wave * 2.1),
      vy: Math.max(36, (baseSpeed + rand(-8, 20)) * sizeFactor),
      spin: rand(-0.85, 0.85) * (radius < 27 ? 1.35 : 1),
    });
    rock.hitRadius = Math.max(9, radius * 0.88);
    return rock;
  }

  function updateShip(dt) {
    const direction = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const targetVelocity = direction * SHIP_SPEED;
    const response = 1 - Math.exp(-dt * (direction ? 17 : 11));
    ship.vx += (targetVelocity - ship.vx) * response;
    if (Math.abs(ship.vx) < 0.8) ship.vx = 0;
    ship.x += ship.vx * dt;

    const margin = 31;
    const maxX = WIDTH - margin;
    if (ship.x < margin) {
      ship.x = margin;
      ship.vx = Math.max(0, ship.vx * 0.2);
    } else if (ship.x > maxX) {
      ship.x = maxX;
      ship.vx = Math.min(0, ship.vx * 0.2);
    }

    const targetAngle = (ship.vx / SHIP_SPEED) * 0.165;
    ship.angle += (targetAngle - ship.angle) * (1 - Math.exp(-dt * 13));
  }

  function fireBullet() {
    const x = ship.x + Math.sin(ship.angle) * 30;
    const y = ship.y - Math.cos(ship.angle) * 36;
    bullets.push({ x, y, prevY: y });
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
      bullet.prevY = bullet.y;
      bullet.y -= BULLET_SPEED * dt;
      if (bullet.y < -24) bullets.splice(i, 1);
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

  function segmentHitsCircle(x1, y1, x2, y2, cx, cy, radius) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lengthSq = dx * dx + dy * dy;
    const t = lengthSq === 0 ? 0 : clamp(((cx - x1) * dx + (cy - y1) * dy) / lengthSq, 0, 1);
    const px = x1 + dx * t;
    const py = y1 + dy * t;
    const ox = cx - px;
    const oy = cy - py;
    return ox * ox + oy * oy <= radius * radius;
  }

  function resolveCollisions() {
    for (let i = bullets.length - 1; i >= 0; i -= 1) {
      const bullet = bullets[i];
      for (let j = asteroids.length - 1; j >= 0; j -= 1) {
        const asteroid = asteroids[j];
        const hit = segmentHitsCircle(
          bullet.x,
          bullet.prevY,
          bullet.x,
          bullet.y,
          asteroid.x,
          asteroid.y,
          asteroid.hitRadius + 2.5
        );
        if (!hit) continue;
        bullets.splice(i, 1);
        asteroids.splice(j, 1);
        destroyAsteroid(asteroid);
        break;
      }
    }

    if (ship.dead) return;
    for (let i = asteroids.length - 1; i >= 0; i -= 1) {
      const asteroid = asteroids[i];
      const dx = ship.x - asteroid.x;
      const dy = ship.y - asteroid.y - 3;
      const collisionRadius = asteroid.radius * 0.82 + SHIP_HIT_RADIUS;
      if (dx * dx + dy * dy < collisionRadius * collisionRadius) {
        asteroids.splice(i, 1);
        killShip();
        break;
      }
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
    updateShip(dt);
    if (input.fire) {
      if (game.fireCooldown <= 0) fireBullet();
    } else {
      game.fireCooldown = Math.max(0, game.fireCooldown);
    }

    updateBullets(dt);
    updateAsteroids(dt);
    resolveCollisions();
    if (!ship.dead) updateSpawner(dt);
    updateEffects(dt);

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
      drawBullets();
      if (!ship.dead && (game.state === STATES.PLAYING || game.state === STATES.PAUSED)) {
        drawShip();
      }
      drawEffects();
      drawPopups();
    }

    ctx.restore();
    drawFlash();
  }

  /* =======================================================
     Input
     ======================================================= */

  function releaseInput() {
    input.left = false;
    input.right = false;
    input.fire = false;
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

  function syncCanvas(force = false) {
    const rect = canvas.getBoundingClientRect();
    view.cssScale = rect.width > 0 ? rect.width / WIDTH : 1;
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    if (!force && dpr === view.dpr) return;
    view.dpr = dpr;
    canvas.width = Math.round(WIDTH * dpr);
    canvas.height = Math.round(HEIGHT * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
  }

  let lastFrame = performance.now();

  function frame(now) {
    const dt = Math.min(0.033, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    update(dt);
    render();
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



