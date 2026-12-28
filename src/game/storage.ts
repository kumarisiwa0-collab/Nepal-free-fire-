import { DEFAULT_HUD_PRESETS } from './data';
import { GameSettings, PlayerProgress } from './types';

const SETTINGS_KEY = 'ffn_settings_v1';
const PROGRESS_KEY = 'ffn_progress_v1';

export function getDefaultSettings(): GameSettings {
  return {
    graphics: 'ultra',
    timeOfDay: 'morning',
    weather: 'clear',
    aimAssist: 'default',
    fov: 62,
    hudScale: 1.0,
    upscaler: 'native',
    bodyType: 'male',
    touchControls: 'auto',
    dynamicScaling: true,
    targetFps: 60,
    muted: false,
    volume: 70,
    selectedHeroId: 'aarav',
    selectedOutfitId: 'gorkha_ranger',
    selectedSkinId: 'evo_draco_max',
    selectedGlooSkinId: 'nepal_flag',
    chestPatch: 'nepal_flag',
    displayName: 'GorkhaPro',
    profilePhotoDataUrl: null,
    armyUniformUnlocked: true,
    rankedMode: true,
    customRoom: {
      roomCode: 'NPL-409',
      unlimitedAmmo: false,
      unlimitedWalls: false,
      startingHp: 200,
      botCount: 8,
      zoneSpeed: 'normal',
    },
    vBadge: true,
    activeHudPreset: 'claw2',
    hudPresets: {
      claw2: DEFAULT_HUD_PRESETS.claw2.map((c) => ({ ...c })),
      claw3: DEFAULT_HUD_PRESETS.claw3.map((c) => ({ ...c })),
      claw4: DEFAULT_HUD_PRESETS.claw4.map((c) => ({ ...c })),
    },
    sensitivity: {
      general: 100,
      redDot: 85,
      scope2x: 74,
      scope4x: 62,
      sniper: 48,
      freeLook: 95,
    },
  };
}

export function getDefaultProgress(): PlayerProgress {
  return {
    starterId: 'FFN-10042',
    gold: 2450,
    diamonds: 500,
    xp: 0,
    rankPoints: 1650,
    csRankPoints: 1320,
    bestKills: 0,
    matchesPlayed: 0,
    victories: 0,
    totalHeadshotDamage: 0,
    missions: {
      progress: {},
      claimed: [],
    },
  };
}

export function loadSettings(): GameSettings {
  const def = getDefaultSettings();
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw);
    return {
      ...def,
      ...parsed,
      sensitivity: {
        ...def.sensitivity,
        ...(parsed.sensitivity || {}),
      },
      customRoom: {
        ...def.customRoom,
        ...(parsed.customRoom || {}),
      },
      hudPresets: {
        claw2: Array.isArray(parsed.hudPresets?.claw2) ? parsed.hudPresets.claw2 : def.hudPresets.claw2,
        claw3: Array.isArray(parsed.hudPresets?.claw3) ? parsed.hudPresets.claw3 : def.hudPresets.claw3,
        claw4: Array.isArray(parsed.hudPresets?.claw4) ? parsed.hudPresets.claw4 : def.hudPresets.claw4,
      },
    };
  } catch {
    return def;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function loadProgress(): PlayerProgress {
  const def = getDefaultProgress();
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw);
    return {
      ...def,
      ...parsed,
      missions: {
        progress: parsed.missions?.progress || {},
        claimed: Array.isArray(parsed.missions?.claimed) ? parsed.missions.claimed : [],
      },
    };
  } catch {
    return def;
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // ignore
  }
}
