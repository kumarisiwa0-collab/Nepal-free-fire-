import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDragToHeadshotCurve,
  applyGamepadDeadzone,
  calculateMatchRewards,
  canArbiterSpeak,
  clampHudControl,
  computeAccountLevelFromXp,
  computeAdaptiveScale,
  computeBallisticDamage,
  computeFixedTimestepSteps,
  computeKhukuriComboDamage,
  computeRankPointDelta,
  computeSolarEphemeris,
  computeSpeedOfSoundDelay,
  computeVehicleSuspensionTilt,
  computeWaterWading,
  evaluateZoneAtTime,
  getBiomeName,
  getRankTierFromPoints,
  groundHeightAt,
  isInLumbiniPond,
  isInPhewaLake,
  normalizeVirtualStick,
  pickNepaliHitReaction,
  resolveCircleVsAabb,
  validateHudImportJson,
} from './rules';
import { WEAPONS } from './data';

test('Nepal heightfield is flat at Durbar plaza and rises sharply in Himalayas', () => {
  const durbar = groundHeightAt(0, 4);
  const himalaya = groundHeightAt(0, -105);
  const farPeak = groundHeightAt(0, -165);
  assert.equal(durbar, 0);
  assert.ok(himalaya > 12, `expected Himalayan elevation > 12, got ${himalaya}`);
  assert.ok(farPeak > himalaya + 20, `expected outer Everest peak taller than ridge`);
});

test('Pokhara Phewa lake carves below water level while Tal Barahi island rises', () => {
  assert.equal(isInPhewaLake(-65, -18), true);
  assert.equal(isInPhewaLake(-52, -16), false); // island temple
  assert.equal(isInLumbiniPond(-52, 56), true);
});

test('Biome classification identifies authentic Nepal POIs', () => {
  assert.equal(getBiomeName(0, 4), 'Kathmandu Durbar');
  assert.equal(getBiomeName(-52, 46), 'Lumbini Sacred Zone');
  assert.equal(getBiomeName(56, 46), 'Terai Plains');
  assert.equal(getBiomeName(-58, -18), 'Pokhara Lakeside');
  assert.equal(getBiomeName(0, -76), 'Himalayan Ridge');
});

test('Ballistics calculates headshots, armor mitigation, and armor break accurately', () => {
  const body = computeBallisticDamage({
    weapon: WEAPONS.m4_mustang,
    distance: 20,
    isHeadshot: false,
    targetHp: 200,
    targetArmorHp: 100,
    targetArmorLevel: 2,
  });
  const head = computeBallisticDamage({
    weapon: WEAPONS.m4_mustang,
    distance: 20,
    isHeadshot: true,
    targetHp: 200,
    targetArmorHp: 100,
    targetArmorLevel: 2,
  });
  assert.ok(head.hpDamage > body.hpDamage * 2.2, 'headshot must significantly outperform body hit');
  assert.ok(body.remainingArmor < 100, 'armor absorbs portion of shot');

  const breakShot = computeBallisticDamage({
    weapon: WEAPONS.awm_everest,
    distance: 40,
    isHeadshot: true,
    targetHp: 200,
    targetArmorHp: 20,
    targetArmorLevel: 1,
  });
  assert.equal(breakShot.isArmorBreak, true);
  assert.equal(breakShot.remainingArmor, 0);
});

test('Blizzard safe zone shrinks and escalates DPS across phases', () => {
  const p1 = evaluateZoneAtTime(0);
  const p2 = evaluateZoneAtTime(30);
  const pEnd = evaluateZoneAtTime(200);
  assert.equal(p1.phase, 1);
  assert.equal(p1.radius, 122);
  assert.ok(p2.radius < p1.radius);
  assert.ok(p2.dps > p1.dps);
  assert.equal(pEnd.radius, 0);
  assert.equal(pEnd.dps, 24);
});

test('Drag-to-headshot curve boosts upward vertical sensitivity', () => {
  const up = Math.abs(applyDragToHeadshotCurve(-20, 100, 100, false));
  const down = Math.abs(applyDragToHeadshotCurve(20, 100, 100, false));
  assert.ok(up > down, 'upward swipe should accelerate more than downward swipe');
});

test('HUD layout clamping and JSON import validation protect bounds', () => {
  const clamped = clampHudControl({
    id: 'fire',
    label: 'Fire',
    x: 150,
    y: -10,
    scale: 5,
    opacity: 0,
  });
  assert.equal(clamped.x, 96);
  assert.equal(clamped.y, 4);
  assert.equal(clamped.scale, 2);
  assert.equal(clamped.opacity, 0.1);

  assert.equal(validateHudImportJson('not json'), null);
  assert.equal(validateHudImportJson('[{"id":"a"}]'), null);
  const valid = validateHudImportJson(
    JSON.stringify([
      { id: 'fire', label: 'Fire', x: 85, y: 75, scale: 1.1, opacity: 0.9 },
      { id: 'ads', label: 'ADS', x: 92, y: 55, scale: 0.9, opacity: 0.9 },
      { id: 'jump', label: 'Jump', x: 94, y: 70, scale: 0.8, opacity: 0.85 },
    ])
  );
  assert.ok(valid && valid.length === 3);
});

test('Match rewards scale with victory, kills, and headshots', () => {
  const win = calculateMatchRewards({ victory: true, kills: 5, headshots: 3, damageDealt: 1000 });
  const loss = calculateMatchRewards({ victory: false, kills: 1, headshots: 0, damageDealt: 180 });
  assert.ok(win.gold > loss.gold);
  assert.equal(win.diamonds, 20);
  assert.equal(loss.diamonds, 0);
});

test('343 m/s speed-of-sound delay scales linearly with distance and clamps safely', () => {
  assert.equal(computeSpeedOfSoundDelay(0), 0);
  assert.ok(Math.abs(computeSpeedOfSoundDelay(343) - 1.0) < 0.001);
  assert.ok(Math.abs(computeSpeedOfSoundDelay(68.6) - 0.2) < 0.001);
  assert.equal(computeSpeedOfSoundDelay(9999), 1.5);
});

test('Khukuri 3-hit melee combo escalates damage per swing', () => {
  assert.equal(computeKhukuriComboDamage(1), 95);
  assert.equal(computeKhukuriComboDamage(2), 115);
  assert.equal(computeKhukuriComboDamage(3), 145);
});

test('Nepali hit-reaction dialogue arbiter enforces cooldown and barge-in priority', () => {
  const lowHpLine = pickNepaliHitReaction(0.2, 0.1);
  assert.equal(lowHpLine.romanized, 'Kina Hanchhas!');
  assert.equal(lowHpLine.devanagari, 'किन हान्छस्!');
  assert.equal(canArbiterSpeak(10, 10.5, 2, 1), false);
  assert.equal(canArbiterSpeak(10, 10.5, 1, 3), true); // higher priority barge-in
  assert.equal(canArbiterSpeak(10, 12.0, 3, 1), true); // cooldown elapsed
});

test('Solar ephemeris is deterministic per match seed and varies across presets', () => {
  const a = computeSolarEphemeris('morning', 42);
  const b = computeSolarEphemeris('morning', 42);
  const c = computeSolarEphemeris('golden', 42);
  assert.deepEqual(a, b);
  assert.notEqual(a.azimuth, c.azimuth);
});

test('Fixed-timestep physics accumulator and vehicle suspension stay bounded', () => {
  const step = computeFixedTimestepSteps(0.05, 1 / 60, 4);
  assert.equal(step.steps, 3);
  assert.ok(step.remainder >= 0 && step.remainder <= 1 / 60);
  const tilt = computeVehicleSuspensionTilt(1, 1, 0.05);
  assert.ok(tilt.pitch < 0.05, 'acceleration pitches nose up slightly');
  assert.ok(tilt.roll > 0, 'turning leans suspension');
});

test('Virtual dual-stick normalizes and clamps analog movement vectors', () => {
  assert.deepEqual(normalizeVirtualStick(0, 0, 48), { x: 0, y: 0 });
  const half = normalizeVirtualStick(24, 0, 48);
  assert.ok(Math.abs(half.x - 0.5) < 0.001 && Math.abs(half.y) < 0.001);
  const clamped = normalizeVirtualStick(120, 120, 48);
  assert.ok(Math.abs(Math.hypot(clamped.x, clamped.y) - 1) < 0.001);
});

test('Gamepad deadzone filters micro-drift and rescales active range smoothly', () => {
  assert.equal(applyGamepadDeadzone(0.1, 0.18), 0);
  assert.equal(applyGamepadDeadzone(-0.15, 0.18), 0);
  const mid = applyGamepadDeadzone(0.59, 0.18);
  assert.ok(Math.abs(mid - 0.5) < 0.01, `expected ~0.5, got ${mid}`);
  assert.equal(applyGamepadDeadzone(-1, 0.18), -1);
});

test('Adaptive resolution scaling drops under load and recovers with headroom', () => {
  const down60 = computeAdaptiveScale(1.0, 26, 60);
  assert.ok(down60 < 1.0 && down60 >= 0.65);
  const downFloor = computeAdaptiveScale(0.66, 30, 60);
  assert.equal(downFloor, 0.65);
  const up120 = computeAdaptiveScale(0.8, 5.5, 120);
  assert.ok(up120 > 0.8 && up120 <= 1.0);
  const hold = computeAdaptiveScale(0.85, 16.6, 60);
  assert.equal(hold, 0.85);
});

test('AABB capsule sliding collision pushes out cleanly without clipping through walls', () => {
  const wall = [{ minX: -2, maxX: 2, minY: 0, maxY: 4, minZ: -1, maxZ: 1 }];
  const res = resolveCircleVsAabb(0, 0, 1.3, 0.6, wall);
  assert.equal(res.collided, true);
  assert.ok(res.z >= 1.599, `expected pushed outside +Z face, got ${res.z}`);
  const inside = resolveCircleVsAabb(0, 0, 0.8, 0.5, wall);
  assert.equal(inside.collided, true);
  assert.ok(inside.z >= 1.49, `expected inside pushed cleanly out, got ${inside.z}`);
});

test('Water wading lowers entity into river/lake and clamps waist-deep without floating', () => {
  const dry = computeWaterWading(1.0, -1.85, false);
  assert.equal(dry.inWater, false);
  assert.equal(dry.speedMult, 1.0);
  const deep = computeWaterWading(-4.5, -1.85, true);
  assert.equal(deep.inWater, true);
  assert.ok(deep.groundY < -1.85, 'must wade below surface rather than float');
  assert.ok(Math.abs(deep.depth - 0.78) < 0.01);
  assert.ok(deep.speedMult < 0.75);
});

test('Ranked tiers and Level 10-200 account progression calculate accurately', () => {
  assert.equal(getRankTierFromPoints(200).tier, 'Bronze');
  assert.equal(getRankTierFromPoints(1700).tier, 'Gold');
  assert.equal(getRankTierFromPoints(3600).tier, 'Heroic');
  assert.equal(getRankTierFromPoints(4500).tier, 'Grandmaster');
  assert.equal(computeAccountLevelFromXp(0), 10);
  assert.equal(computeAccountLevelFromXp(4500), 20);
  assert.equal(computeAccountLevelFromXp(999999), 200);
  const delta = computeRankPointDelta({ victory: true, placement: 1, kills: 5, headshots: 2 });
  assert.ok(delta.rp > 48 && delta.xp > 300);
});



