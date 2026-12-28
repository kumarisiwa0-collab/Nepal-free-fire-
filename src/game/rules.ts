import { HudControlLayout, WeaponDef } from './types';

export const WATER_LEVEL = -1.85;
export const POHKARA_LAKE_CENTER_X = -58;
export const POHKARA_LAKE_CENTER_Z = -18;
export const POHKARA_LAKE_RX = 34;
export const POHKARA_LAKE_RZ = 24;

export const LUMBINI_POND_X = -52;
export const LUMBINI_POND_Z = 56;
export const LUMBINI_POND_W = 14;
export const LUMBINI_POND_D = 10;

export function isInPhewaLake(x: number, z: number): boolean {
  const dx = (x - POHKARA_LAKE_CENTER_X) / POHKARA_LAKE_RX;
  const dz = (z - POHKARA_LAKE_CENTER_Z) / POHKARA_LAKE_RZ;
  // Island temple near center of lake stays above water
  const ix = x - (POHKARA_LAKE_CENTER_X + 6);
  const iz = z - (POHKARA_LAKE_CENTER_Z + 2);
  if (ix * ix + iz * iz < 49) return false;
  return dx * dx + dz * dz < 1.0;
}

export function isInLumbiniPond(x: number, z: number): boolean {
  return (
    Math.abs(x - LUMBINI_POND_X) < LUMBINI_POND_W * 0.5 &&
    Math.abs(z - LUMBINI_POND_Z) < LUMBINI_POND_D * 0.5
  );
}

/**
 * Deterministic heightfield matching Nepal's real South-to-North geography:
 * - South (z > 30): flat Terai plains & Lumbini sacred zone
 * - Center (z in [-28, 30]): Kathmandu valley plateau + Pokhara lake basin
 * - North (z < -30): Himalayan foothills, Swayambhu ridge, Everest peaks
 */
export function groundHeightAt(x: number, z: number): number {
  // Base gentle south-to-north elevation ramp
  let h = 0;

  // Flat central Durbar Square plaza so pagoda, lion statues & sandbags sit flush
  const durbarDist = Math.hypot(x, z - 4);
  if (durbarDist < 30) {
    return 0;
  }
  const durbarBlend = smoothstep(30, 52, durbarDist);

  // Lumbini flat sacred zone (South-West)
  const lumbiniDist = Math.hypot(x + 52, z - 46);
  const lumbiniFlat = 1 - smoothstep(22, 38, lumbiniDist);

  // Terai rural village flat zone (South-East)
  const teraiDist = Math.hypot(x - 56, z - 46);
  const teraiFlat = 1 - smoothstep(22, 38, teraiDist);

  // Organic mid-hill undulation
  const hills =
    Math.sin(x * 0.032) * Math.cos(z * 0.028) * 3.8 +
    Math.sin(x * 0.075 + 1.2) * Math.sin(z * 0.068 - 0.5) * 1.6;

  // Northern Himalayan ridge climbing steadily behind z < -32
  const northFactor = smoothstep(-28, -110, z);
  const ridge = northFactor * 22 + Math.abs(Math.sin(x * 0.045 + z * 0.02)) * northFactor * 12;

  // Swayambhunath overlook knoll (x=24, z=-48)
  const swayDist = Math.hypot(x - 24, z + 48);
  const swayPlateau = (1 - smoothstep(14, 26, swayDist)) * 7.5;

  // Everest Base Camp plateau (x=-4, z=-76)
  const ebcDist = Math.hypot(x + 4, z + 76);
  const ebcFlat = 1 - smoothstep(13, 24, ebcDist);

  h = hills * 0.8 + ridge * (1 - ebcFlat * 0.55) + swayPlateau;

  // Smooth plateau leveling for Lumbini & Terai
  h = h * (1 - lumbiniFlat) + 0.15 * lumbiniFlat;
  h = h * (1 - teraiFlat) + 0.0 * teraiFlat;

  // Carve Pokhara Phewa Lake basin
  const ldx = (x - POHKARA_LAKE_CENTER_X) / POHKARA_LAKE_RX;
  const ldz = (z - POHKARA_LAKE_CENTER_Z) / POHKARA_LAKE_RZ;
  const lakeR2 = ldx * ldx + ldz * ldz;
  if (lakeR2 < 1.35) {
    const basin = 1 - smoothstep(0.6, 1.35, lakeR2);
    h = h * (1 - basin) + -4.5 * basin;
    // Island Tal Barahi temple mound
    const idist = Math.hypot(x - (POHKARA_LAKE_CENTER_X + 6), z - (POHKARA_LAKE_CENTER_Z + 2));
    if (idist < 10) {
      const mound = 1 - smoothstep(4.5, 10, idist);
      h = h * (1 - mound) + 0.2 * mound;
    }
  }

  // Blend cleanly into central Durbar plaza at y = 0
  h *= durbarBlend;

  // Towering outer Himalayan perimeter peaks (natural boundary, never boxed walls!)
  const distFromCenter = Math.hypot(x, z);
  if (distFromCenter > 108) {
    const ring = smoothstep(108, 175, distFromCenter);
    const northBoost = 0.55 + 0.85 * smoothstep(60, -140, z);
    const crags =
      0.55 +
      0.45 * Math.abs(Math.sin(x * 0.036 + 0.4) * Math.cos(z * 0.031 - 0.3)) +
      0.28 * Math.sin(x * 0.09 - z * 0.07);
    h += ring * 54 * northBoost * Math.max(0.35, crags);
  }

  return h;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function getBiomeName(x: number, z: number): string {
  if (Math.hypot(x, z - 4) < 32) return 'Kathmandu Durbar';
  if (Math.hypot(x + 52, z - 46) < 34) return 'Lumbini Sacred Zone';
  if (Math.hypot(x - 56, z - 46) < 34) return 'Terai Plains';
  if (isInPhewaLake(x, z) || Math.hypot(x + 58, z + 18) < 38) return 'Pokhara Lakeside';
  if (Math.hypot(x - 24, z + 48) < 26) return 'Swayambhunath';
  if (z < -42) return 'Himalayan Ridge';
  if (x > 28 && z < 8) return 'Namche Foothills';
  return 'Mid-Hills Valley';
}

export interface DamageResult {
  hpDamage: number;
  armorDamage: number;
  isHeadshot: boolean;
  isArmorBreak: boolean;
  remainingHp: number;
  remainingArmor: number;
}

export function computeBallisticDamage(params: {
  weapon: WeaponDef;
  distance: number;
  isHeadshot: boolean;
  targetHp: number;
  targetArmorHp: number;
  targetArmorLevel: number;
  bonusArmorPen?: number;
  bonusHeadshotMult?: number;
}): DamageResult {
  const {
    weapon,
    distance,
    isHeadshot,
    targetHp,
    targetArmorHp,
    targetArmorLevel,
    bonusArmorPen = 0,
    bonusHeadshotMult = 0,
  } = params;

  // Distance falloff (minimum 55% at max range)
  const falloff =
    distance <= weapon.range * 0.45
      ? 1.0
      : clamp(1 - ((distance - weapon.range * 0.45) / (weapon.range * 0.85)) * 0.45, 0.55, 1.0);

  const raw = weapon.damage * falloff * (isHeadshot ? weapon.headshotMult + bonusHeadshotMult : 1.0);
  const effectivePen = clamp(weapon.armorPen + bonusArmorPen, 0, 1);

  let armorMitigation = 0;
  let armorDamage = 0;
  if (targetArmorHp > 0 && targetArmorLevel > 0) {
    // Headshots partially bypass body vest; body hits mitigated up to 48% at Lv4
    const levelFactor = isHeadshot ? 0.22 + targetArmorLevel * 0.05 : 0.16 + targetArmorLevel * 0.08;
    armorMitigation = clamp(levelFactor * (1 - effectivePen * 0.72), 0.05, 0.52);
    armorDamage = Math.min(targetArmorHp, Math.round(raw * 0.55));
  }

  const hpDamage = Math.max(1, Math.round(raw * (1 - armorMitigation)));
  const remainingArmor = Math.max(0, targetArmorHp - armorDamage);
  const remainingHp = Math.max(0, targetHp - hpDamage);
  const isArmorBreak = targetArmorHp > 0 && remainingArmor === 0;

  return {
    hpDamage,
    armorDamage,
    isHeadshot,
    isArmorBreak,
    remainingHp,
    remainingArmor,
  };
}

export interface ZonePhaseState {
  phase: number;
  radius: number;
  targetRadius: number;
  timeRemaining: number;
  dps: number;
}

export const ZONE_PHASES = [
  { phase: 1, startRadius: 122, endRadius: 88, duration: 28, dps: 2 },
  { phase: 2, startRadius: 88, endRadius: 56, duration: 24, dps: 5 },
  { phase: 3, startRadius: 56, endRadius: 30, duration: 20, dps: 9 },
  { phase: 4, startRadius: 30, endRadius: 12, duration: 18, dps: 15 },
  { phase: 5, startRadius: 12, endRadius: 0, duration: 16, dps: 24 },
];

export function evaluateZoneAtTime(elapsed: number): ZonePhaseState {
  let acc = 0;
  for (const p of ZONE_PHASES) {
    if (elapsed < acc + p.duration) {
      const localT = clamp((elapsed - acc) / p.duration, 0, 1);
      const radius = p.startRadius + (p.endRadius - p.startRadius) * localT;
      return {
        phase: p.phase,
        radius,
        targetRadius: p.endRadius,
        timeRemaining: Math.ceil(acc + p.duration - elapsed),
        dps: p.dps,
      };
    }
    acc += p.duration;
  }
  const last = ZONE_PHASES[ZONE_PHASES.length - 1];
  return {
    phase: last.phase,
    radius: 0,
    targetRadius: 0,
    timeRemaining: 0,
    dps: last.dps,
  };
}

export function applyDragToHeadshotCurve(deltaY: number, generalSens: number, scopeSens: number, isAds: boolean): number {
  const sensScale = ((isAds ? scopeSens : generalSens) / 100) * 0.0028;
  // Subtle Free Fire upward drag acceleration so quick vertical swipes snap toward headshot height
  const dragBoost = deltaY < 0 ? 1 + Math.min(0.45, Math.abs(deltaY) * 0.012) : 1;
  return deltaY * sensScale * dragBoost;
}

export function clampHudControl(ctrl: HudControlLayout): HudControlLayout {
  return {
    ...ctrl,
    x: clamp(Number.isFinite(ctrl.x) ? ctrl.x : 50, 4, 96),
    y: clamp(Number.isFinite(ctrl.y) ? ctrl.y : 50, 4, 96),
    scale: clamp(Number.isFinite(ctrl.scale) ? ctrl.scale : 1, 0.5, 2.0),
    opacity: clamp(Number.isFinite(ctrl.opacity) ? ctrl.opacity : 0.9, 0.1, 1.0),
  };
}

export function validateHudImportJson(raw: string): HudControlLayout[] | null {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length < 3) return null;
    const valid: HudControlLayout[] = [];
    for (const item of parsed) {
      if (!item || typeof item.id !== 'string' || typeof item.label !== 'string') return null;
      valid.push(
        clampHudControl({
          id: item.id,
          label: item.label,
          x: Number(item.x),
          y: Number(item.y),
          scale: Number(item.scale),
          opacity: Number(item.opacity),
          locked: Boolean(item.locked),
        })
      );
    }
    return valid;
  } catch {
    return null;
  }
}

export function calculateMatchRewards(params: {
  victory: boolean;
  kills: number;
  headshots: number;
  damageDealt: number;
}): { gold: number; diamonds: number } {
  const gold =
    (params.victory ? 300 : 80) +
    params.kills * 65 +
    params.headshots * 35 +
    Math.floor(params.damageDealt * 0.12);
  const diamonds = params.victory ? 20 : params.kills >= 3 ? 5 : 0;
  return { gold, diamonds };
}

export const SPEED_OF_SOUND_MPS = 343;

export function computeSpeedOfSoundDelay(distanceMeters: number): number {
  const d = Math.max(0, Number.isFinite(distanceMeters) ? distanceMeters : 0);
  return clamp(d / SPEED_OF_SOUND_MPS, 0, 1.5);
}

export function computeKhukuriComboDamage(step: 1 | 2 | 3): number {
  if (step === 3) return 145; // Overhead finisher
  if (step === 2) return 115; // Backhand cross-slash
  return 95; // Fast diagonal cut
}

export interface NepaliDialogueLine {
  romanized: string;
  devanagari: string;
  priority: number;
}

export const NEPALI_HIT_REACTIONS: readonly NepaliDialogueLine[] = [
  { romanized: 'Aia!', devanagari: 'अइअ!', priority: 1 },
  { romanized: 'Dukhyo!', devanagari: 'दुख्यो!', priority: 2 },
  { romanized: 'Kina Hanchhas!', devanagari: 'किन हान्छस्!', priority: 3 },
];

export function pickNepaliHitReaction(hpRatio: number, roll01: number): NepaliDialogueLine {
  const r = clamp(roll01, 0, 0.9999);
  if (hpRatio < 0.35) return NEPALI_HIT_REACTIONS[2]; // Kina Hanchhas!
  if (r < 0.38) return NEPALI_HIT_REACTIONS[0]; // Aia!
  if (r < 0.72) return NEPALI_HIT_REACTIONS[1]; // Dukhyo!
  return NEPALI_HIT_REACTIONS[2]; // Kina Hanchhas!
}

export function canArbiterSpeak(
  lastSpeakTime: number,
  nowTime: number,
  currentPriority: number,
  incomingPriority: number,
  minCooldownSec = 1.15
): boolean {
  const elapsed = nowTime - lastSpeakTime;
  if (elapsed >= minCooldownSec) return true;
  // Barge-in only when strictly higher priority and past brief guard window
  return incomingPriority > currentPriority && elapsed >= 0.35;
}

export function computeSolarEphemeris(
  timeOfDay: 'morning' | 'noon' | 'golden' | 'monsoon' | 'night',
  matchSeed: number
): { elevation: number; azimuth: number } {
  const seedShift = (((Math.abs(Math.floor(matchSeed)) % 97) / 97) - 0.5) * 18;
  switch (timeOfDay) {
    case 'morning':
      return { elevation: 26 + seedShift * 0.25, azimuth: 118 + seedShift };
    case 'noon':
      return { elevation: 72 + seedShift * 0.18, azimuth: 180 + seedShift };
    case 'golden':
      return { elevation: 14 + seedShift * 0.2, azimuth: 256 + seedShift };
    case 'night':
      return { elevation: 38 + seedShift * 0.22, azimuth: 215 + seedShift };
    default:
      return { elevation: 38 + seedShift * 0.2, azimuth: 200 + seedShift };
  }
}

export function computeFixedTimestepSteps(
  accumulatedDt: number,
  stepSize = 1 / 60,
  maxSteps = 4
): { steps: number; remainder: number } {
  const safeDt = Math.max(0, Number.isFinite(accumulatedDt) ? accumulatedDt : 0);
  const rawSteps = Math.floor(safeDt / stepSize);
  const steps = Math.min(maxSteps, rawSteps);
  const remainder = safeDt - steps * stepSize;
  return { steps, remainder: clamp(remainder, 0, stepSize) };
}

export function computeVehicleSuspensionTilt(
  throttle: number,
  steer: number,
  slopePitch = 0
): { pitch: number; roll: number } {
  return {
    pitch: clamp(slopePitch - throttle * 0.055, -0.22, 0.22),
    roll: clamp(steer * 0.085, -0.18, 0.18),
  };
}

export function normalizeVirtualStick(
  dx: number,
  dy: number,
  maxRadius: number
): { x: number; y: number } {
  const safeMax = Math.max(1, Number.isFinite(maxRadius) ? maxRadius : 1);
  const sx = Number.isFinite(dx) ? dx : 0;
  const sy = Number.isFinite(dy) ? dy : 0;
  const dist = Math.hypot(sx, sy);
  if (dist < 0.001) return { x: 0, y: 0 };
  const clamped = Math.min(dist, safeMax);
  const nx = (sx / dist) * (clamped / safeMax);
  const ny = (sy / dist) * (clamped / safeMax);
  return {
    x: clamp(nx, -1, 1),
    y: clamp(ny, -1, 1),
  };
}

export function applyGamepadDeadzone(value: number, deadzone = 0.18): number {
  const v = Number.isFinite(value) ? value : 0;
  const dz = clamp(deadzone, 0, 0.9);
  const mag = Math.abs(v);
  if (mag <= dz) return 0;
  const scaled = (mag - dz) / (1 - dz);
  return Math.sign(v) * clamp(scaled, 0, 1);
}

export function computeAdaptiveScale(
  currentScale: number,
  avgFrameMs: number,
  targetFps: 60 | 120
): number {
  const cur = clamp(Number.isFinite(currentScale) ? currentScale : 1, 0.65, 1.0);
  const ms = Math.max(1, Number.isFinite(avgFrameMs) ? avgFrameMs : 16.6);
  const budgetMs = targetFps === 120 ? 1000 / 120 : 1000 / 60;
  if (ms > budgetMs * 1.18) {
    return clamp(cur - 0.06, 0.65, 1.0);
  }
  if (ms < budgetMs * 0.88) {
    return clamp(cur + 0.04, 0.65, 1.0);
  }
  return cur;
}

export interface AabbCollider2D {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

/**
 * Solid Circle/Capsule vs AABB sliding collision solver.
 * Pushes entity cleanly out along the minimum penetration axis so moving diagonally
 * slides smoothly along walls, rocks, temples, boats, and Gloo Walls without clipping!
 */
export function resolveCircleVsAabb(
  x: number,
  y: number,
  z: number,
  radius: number,
  colliders: readonly AabbCollider2D[]
): { x: number; z: number; collided: boolean } {
  let outX = x;
  let outZ = z;
  let collided = false;

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (y + 1.35 < c.minY || y > c.maxY - 0.08) continue;

    const closestX = clamp(outX, c.minX, c.maxX);
    const closestZ = clamp(outZ, c.minZ, c.maxZ);
    const dx = outX - closestX;
    const dz = outZ - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      collided = true;
      if (distSq > 0.00001) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        outX += (dx / dist) * push;
        outZ += (dz / dist) * push;
      } else {
        // Inside the box: push out through the nearest face
        const penLeft = Math.abs(outX - c.minX);
        const penRight = Math.abs(c.maxX - outX);
        const penFront = Math.abs(outZ - c.minZ);
        const penBack = Math.abs(c.maxZ - outZ);
        const minPen = Math.min(penLeft, penRight, penFront, penBack);
        if (minPen === penLeft) outX = c.minX - radius;
        else if (minPen === penRight) outX = c.maxX + radius;
        else if (minPen === penFront) outZ = c.minZ - radius;
        else outZ = c.maxZ + radius;
      }
    }
  }

  return { x: outX, z: outZ, collided };
}

/**
 * Water depth wading physics so players & bots wade INTO water instead of floating above it.
 */
export function computeWaterWading(
  rawGroundY: number,
  waterSurfaceY: number,
  inWaterBody: boolean
): { groundY: number; depth: number; speedMult: number; inWater: boolean } {
  if (!inWaterBody) {
    return { groundY: rawGroundY, depth: 0, speedMult: 1.0, inWater: false };
  }
  const rawDepth = Math.max(0, waterSurfaceY - rawGroundY);
  // Clamp max wading immersion to 0.78m (waist-deep) so head/gun stay above water
  const clampedFloorY = Math.max(rawGroundY, waterSurfaceY - 0.78);
  const effectiveDepth = Math.max(0, waterSurfaceY - clampedFloorY);
  const speedMult = clamp(1 - rawDepth * 0.28, 0.58, 1.0);
  return {
    groundY: clampedFloorY,
    depth: effectiveDepth,
    speedMult,
    inWater: rawDepth > 0.08,
  };
}

export interface RankTierInfo {
  tier: 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Diamond' | 'Heroic' | 'Grandmaster';
  colorHex: string;
  minPoints: number;
  nextPoints: number;
}

const RANK_TIERS: readonly RankTierInfo[] = [
  { tier: 'Bronze', colorHex: '#cd7f32', minPoints: 0, nextPoints: 1000 },
  { tier: 'Silver', colorHex: '#cbd5e1', minPoints: 1000, nextPoints: 1600 },
  { tier: 'Gold', colorHex: '#f59e0b', minPoints: 1600, nextPoints: 2200 },
  { tier: 'Platinum', colorHex: '#22d3ee', minPoints: 2200, nextPoints: 2800 },
  { tier: 'Diamond', colorHex: '#818cf8', minPoints: 2800, nextPoints: 3400 },
  { tier: 'Heroic', colorHex: '#f43f5e', minPoints: 3400, nextPoints: 4200 },
  { tier: 'Grandmaster', colorHex: '#facc15', minPoints: 4200, nextPoints: 6000 },
];

export function getRankTierFromPoints(points: number): RankTierInfo {
  const safe = Math.max(0, Number.isFinite(points) ? points : 0);
  for (let i = RANK_TIERS.length - 1; i >= 0; i--) {
    if (safe >= RANK_TIERS[i].minPoints) return RANK_TIERS[i];
  }
  return RANK_TIERS[0];
}

export function computeAccountLevelFromXp(xp: number): number {
  const safeXp = Math.max(0, Number.isFinite(xp) ? xp : 0);
  // Every player starts at Level 10 Starter ID and scales smoothly up to Level 200
  return clamp(10 + Math.floor(safeXp / 450), 10, 200);
}

export function computeRankPointDelta(params: {
  victory: boolean;
  placement: number;
  kills: number;
  headshots: number;
}): { rp: number; xp: number } {
  const rpBase = params.victory ? 48 : params.placement <= 3 ? 22 : params.placement <= 6 ? 6 : -14;
  const rp = clamp(rpBase + params.kills * 7 + params.headshots * 3, -25, 110);
  const xp = Math.max(40, (params.victory ? 220 : 80) + params.kills * 45 + params.headshots * 20);
  return { rp, xp };
}



