"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Core = require("../game-core.js");

function sequenceRng(values) {
  let index = 0;
  const rng = () => {
    const value = values[Math.min(index, values.length - 1)];
    index += 1;
    return value;
  };
  rng.calls = () => index;
  return rng;
}

test("difficulty scales with wave and clamps at wave 12", () => {
  assert.deepEqual(Core.difficulty(1), { speed: 54, interval: 1.05, cap: 9 });
  assert.deepEqual(Core.difficulty(6), { speed: 109, interval: 0.7, cap: 18 });
  assert.deepEqual(Core.difficulty(12), { speed: 175, interval: 0.38, cap: 18 });
  assert.deepEqual(Core.difficulty(20), Core.difficulty(12));
  assert.deepEqual(Core.difficulty(0), Core.difficulty(1));
});

test("points and tiers match asteroid radius boundaries", () => {
  assert.equal(Core.pointsForRadius(18), 100);
  assert.equal(Core.pointsForRadius(26), 100);
  assert.equal(Core.pointsForRadius(27), 50);
  assert.equal(Core.pointsForRadius(38), 50);
  assert.equal(Core.pointsForRadius(39), 25);
  assert.equal(Core.tierForRadius(26), "small");
  assert.equal(Core.tierForRadius(27), "medium");
  assert.equal(Core.tierForRadius(38), "medium");
  assert.equal(Core.tierForRadius(39), "large");
});

test("wave increases every 1500 points", () => {
  assert.equal(Core.WAVE_STEP, 1500);
  assert.equal(Core.waveForScore(0), 1);
  assert.equal(Core.waveForScore(1499), 1);
  assert.equal(Core.waveForScore(1500), 2);
  assert.equal(Core.waveForScore(3000), 3);
  assert.equal(Core.waveForScore(-50), 1);
});

test("combo multiplier steps every three kills up to x5", () => {
  assert.equal(Core.comboMultiplier(0), 1);
  assert.equal(Core.comboMultiplier(2), 1);
  assert.equal(Core.comboMultiplier(3), 2);
  assert.equal(Core.comboMultiplier(5), 2);
  assert.equal(Core.comboMultiplier(6), 3);
  assert.equal(Core.comboMultiplier(8), 3);
  assert.equal(Core.comboMultiplier(9), 4);
  assert.equal(Core.comboMultiplier(11), 4);
  assert.equal(Core.comboMultiplier(12), 5);
  assert.equal(Core.comboMultiplier(40), 5);
  assert.equal(Core.COMBO_WINDOW, 1.75);
});

test("splitRadii breaks large and medium rocks into two valid children", () => {
  const large = Core.splitRadii(44);
  assert.equal(large.length, 2);
  for (const child of large) {
    assert.ok(child >= 28 && child <= 34, `large child ${child} out of range`);
    assert.equal(Core.tierForRadius(child), "medium");
  }
  const medium = Core.splitRadii(32);
  assert.equal(medium.length, 2);
  for (const child of medium) {
    assert.ok(child >= 18 && child <= 24, `medium child ${child} out of range`);
    assert.equal(Core.tierForRadius(child), "small");
  }
  assert.deepEqual(Core.splitRadii(20), []);
  assert.equal(Core.splitRadii(39).length, 2);
  assert.equal(Core.tierForRadius(Core.splitRadii(39)[0]), "medium");
  assert.deepEqual(Core.splitRadii(27).length, 2);
  assert.equal(Core.tierForRadius(Core.splitRadii(27)[0]), "small");
});

test("dragTargetX moves with the pointer and clamps to the playfield", () => {
  assert.equal(Core.dragTargetX(480, 0, 960, 31), 480);
  assert.equal(Core.dragTargetX(480, 120, 960, 31), 600);
  assert.equal(Core.dragTargetX(480, -120, 960, 31), 360);
  assert.equal(Core.dragTargetX(480, -900, 960, 31), 31);
  assert.equal(Core.dragTargetX(480, 900, 960, 31), 929);
  assert.equal(Core.dragTargetX(30, 200, 400, 20), 230);
});

test("rollDrop respects drop chance, weights, and the pity guarantee", () => {
  const noDropRng = sequenceRng([0.5]);
  assert.equal(Core.rollDrop(0, noDropRng), null);
  assert.equal(noDropRng.calls(), 1);

  assert.equal(Core.rollDrop(0, sequenceRng([0.01, 0.2])), "shield");
  assert.equal(Core.rollDrop(0, sequenceRng([0.01, 0.4])), "spread");
  assert.equal(Core.rollDrop(0, sequenceRng([0.01, 0.5])), "spread");
  assert.equal(Core.rollDrop(0, sequenceRng([0.01, 0.75])), "slow");
  assert.equal(Core.rollDrop(0, sequenceRng([0.059, 0.99])), "slow");

  const forcedRng = sequenceRng([0.2]);
  assert.equal(Core.rollDrop(Core.DROP_PITY - 1, forcedRng), "shield");
  assert.equal(forcedRng.calls(), 1);
  assert.equal(Core.rollDrop(Core.DROP_PITY - 2, sequenceRng([0.9])), null);
});

test("power-up durations, slow scale, and invulnerability window", () => {
  assert.deepEqual(Core.POWER_DURATION, { shield: 12, spread: 8, slow: 5 });
  assert.equal(Core.worldTimeScale(true), 0.55);
  assert.equal(Core.worldTimeScale(false), 1);
  assert.equal(Core.SLOW_SCALE, 0.55);
  assert.equal(Core.SHIP_INVULN, 1.0);
  assert.equal(Core.PICKUP_RADIUS, 34);
  assert.equal(Core.SPREAD_ANGLE, 0.18);
});

test("segmentHitsCircle catches vertical, diagonal, and zero-length shots", () => {
  assert.equal(Core.segmentHitsCircle(100, 200, 100, 100, 100, 100, 10), true);
  assert.equal(Core.segmentHitsCircle(100, 250, 100, 150, 100, 100, 10), false);
  assert.equal(Core.segmentHitsCircle(100, 200, 100, 100, 111, 100, 10), false);
  assert.equal(Core.segmentHitsCircle(0, 0, 10, 10, 5, 5, 1), true);
  assert.equal(Core.segmentHitsCircle(0, 0, 10, 10, 8, 2, 1), false);
  assert.equal(Core.segmentHitsCircle(50, 50, 50, 50, 55, 50, 6), true);
  assert.equal(Core.segmentHitsCircle(50, 50, 50, 50, 57, 50, 6), false);
});

test("ranks map score bands", () => {
  assert.equal(Core.rankForScore(0), "CADET");
  assert.equal(Core.rankForScore(1499), "CADET");
  assert.equal(Core.rankForScore(1500), "PILOT");
  assert.equal(Core.rankForScore(3999), "PILOT");
  assert.equal(Core.rankForScore(4000), "ACE");
  assert.equal(Core.rankForScore(7999), "ACE");
  assert.equal(Core.rankForScore(8000), "LEGEND");
  assert.equal(Core.rankForScore(25000), "LEGEND");
});

test("waveEvent cycles normal, heavy, hunter, and swarm", () => {
  const expected = [
    "normal",
    "heavy",
    "hunter",
    "swarm",
    "normal",
    "heavy",
    "hunter",
    "swarm",
    "normal",
    "heavy",
    "hunter",
    "swarm",
    "normal",
  ];
  expected.forEach((eventName, index) => {
    assert.equal(Core.waveEvent(index + 1), eventName, `wave ${index + 1}`);
  });
});

test("arenaForViewport keeps desktop 3:2 and fills portrait phones without letterboxing", () => {
  assert.deepEqual(Core.arenaForViewport(996, 664, false), { width: 960, height: 640 });
  assert.deepEqual(Core.arenaForViewport(0, 0, true), { width: 960, height: 640 });
  assert.deepEqual(Core.arenaForViewport(390, 844, true), { width: 600, height: 1298 });
  assert.deepEqual(Core.arenaForViewport(360, 640, true), { width: 600, height: 1067 });
  assert.deepEqual(Core.arenaForViewport(300, 1200, true), { width: 600, height: 1800 });
  assert.deepEqual(Core.arenaForViewport(600, 600, true), { width: 600, height: 800 });
});

test("hunterAim points from the hunter at the ship at fixed speed", () => {
  const straight = Core.hunterAim(100, 100, 100, 0);
  assert.ok(Math.abs(straight.vx) < 1e-9);
  assert.ok(Math.abs(straight.vy - 220) < 1e-9);

  const diagonal = Core.hunterAim(103, 104, 100, 100, 220);
  assert.ok(Math.abs(diagonal.vx - (3 / 5) * 220) < 1e-9);
  assert.ok(Math.abs(diagonal.vy - (4 / 5) * 220) < 1e-9);

  const sameSpot = Core.hunterAim(50, 50, 50, 50, 200);
  assert.deepEqual(sameSpot, { vx: 0, vy: 200 });
});
