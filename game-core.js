(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else if (root) {
    root.AsteroidXCore = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const WIDTH = 960;
  const HEIGHT = 640;
  const PORTRAIT_WIDTH = 600;
  const PORTRAIT_MIN_HEIGHT = 800;
  const PORTRAIT_MAX_HEIGHT = 1800;
  const SHIP_MARGIN = 31;
  const WAVE_STEP = 1500;
  const WAVE_MAX = 12;
  const MAX_ASTEROIDS = 36;
  const COMBO_WINDOW = 1.75;
  const COMBO_MAX = 5;
  const POWER_DURATION = Object.freeze({ shield: 12, spread: 8, slow: 5 });
  const DROP_CHANCE = 0.06;
  const DROP_PITY = 18;
  const DROP_WEIGHTS = Object.freeze({ shield: 0.4, spread: 0.35, slow: 0.25 });
  const SLOW_SCALE = 0.55;
  const SHIP_INVULN = 1.0;
  const SPREAD_ANGLE = 0.18;
  const PICKUP_RADIUS = 34;
  const HUNTER_HP = 3;
  const HUNTER_POINTS = 150;
  const HUNTER_SHOT_SPEED = 220;

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function arenaForViewport(rectWidth, rectHeight, isPortrait) {
    if (!isPortrait || !(rectWidth > 0) || !(rectHeight > 0)) {
      return { width: WIDTH, height: HEIGHT };
    }
    const height = clamp(
      Math.round(PORTRAIT_WIDTH * (rectHeight / rectWidth)),
      PORTRAIT_MIN_HEIGHT,
      PORTRAIT_MAX_HEIGHT
    );
    return { width: PORTRAIT_WIDTH, height };
  }

  function difficulty(wave) {
    const stage = Math.min(WAVE_MAX, Math.max(1, Math.floor(Number(wave) || 1)));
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

  function tierForRadius(radius) {
    if (radius <= 26) return "small";
    if (radius <= 38) return "medium";
    return "large";
  }

  function waveForScore(score) {
    return 1 + Math.floor(Math.max(0, score) / WAVE_STEP);
  }

  function comboMultiplier(combo) {
    return Math.min(COMBO_MAX, 1 + Math.floor(Math.max(0, combo) / 3));
  }

  function splitRadii(radius) {
    const tier = tierForRadius(radius);
    if (tier === "large") {
      const child = clamp(radius * 0.62, 28, 34);
      return [child, child];
    }
    if (tier === "medium") {
      const child = clamp(radius * 0.58, 18, 24);
      return [child, child];
    }
    return [];
  }

  function dragTargetX(startShipX, dxLogical, width = WIDTH, margin = SHIP_MARGIN) {
    return clamp(startShipX + dxLogical, margin, width - margin);
  }

  function rollDrop(killsSinceDrop, rng = Math.random) {
    const forced = killsSinceDrop + 1 >= DROP_PITY;
    if (!forced && rng() >= DROP_CHANCE) return null;
    const pick = rng();
    if (pick < DROP_WEIGHTS.shield) return "shield";
    if (pick < DROP_WEIGHTS.shield + DROP_WEIGHTS.spread) return "spread";
    return "slow";
  }

  function worldTimeScale(slowActive) {
    return slowActive ? SLOW_SCALE : 1;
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

  function rankForScore(score) {
    if (score >= 8000) return "LEGEND";
    if (score >= 4000) return "ACE";
    if (score >= 1500) return "PILOT";
    return "CADET";
  }

  function waveEvent(wave) {
    const number = Math.max(1, Math.floor(Number(wave) || 1));
    if (number === 1) return "normal";
    const mod = number % 4;
    if (mod === 2) return "heavy";
    if (mod === 3) return "hunter";
    if (mod === 0) return "swarm";
    return "normal";
  }

  function hunterAim(shipX, shipY, hunterX, hunterY, speed = HUNTER_SHOT_SPEED) {
    const dx = shipX - hunterX;
    const dy = shipY - hunterY;
    const distance = Math.hypot(dx, dy);
    if (distance < 0.0001) return { vx: 0, vy: speed };
    return { vx: (dx / distance) * speed, vy: (dy / distance) * speed };
  }

  return Object.freeze({
    WIDTH,
    HEIGHT,
    PORTRAIT_WIDTH,
    PORTRAIT_MIN_HEIGHT,
    PORTRAIT_MAX_HEIGHT,
    SHIP_MARGIN,
    WAVE_STEP,
    WAVE_MAX,
    MAX_ASTEROIDS,
    COMBO_WINDOW,
    COMBO_MAX,
    POWER_DURATION,
    DROP_CHANCE,
    DROP_PITY,
    DROP_WEIGHTS,
    SLOW_SCALE,
    SHIP_INVULN,
    SPREAD_ANGLE,
    PICKUP_RADIUS,
    HUNTER_HP,
    HUNTER_POINTS,
    HUNTER_SHOT_SPEED,
    clamp,
    arenaForViewport,
    difficulty,
    pointsForRadius,
    tierForRadius,
    waveForScore,
    comboMultiplier,
    splitRadii,
    dragTargetX,
    rollDrop,
    worldTimeScale,
    segmentHitsCircle,
    rankForScore,
    waveEvent,
    hunterAim,
  });
});
