export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type GameMode = 'br' | 'clash' | 'lonewolf' | 'training' | 'custom';

export type GraphicsPreset = 'smooth' | 'standard' | 'ultra' | 'max_hdr';

export type TimeOfDay = 'morning' | 'noon' | 'golden' | 'monsoon' | 'night';

export type WeatherType = 'clear' | 'fog' | 'snow' | 'rain';

export type AimAssistMode = 'default' | 'precision' | 'full';

export type WeaponId =
  | 'm4_mustang'
  | 'gorkha_ak'
  | 'scar_annapurna'
  | 'xm8_himal'
  | 'mp40_patan'
  | 'ump_pokhara'
  | 'vector_thamel'
  | 'awm_everest'
  | 'kar98_mustang'
  | 'm1887_terai'
  | 'm1014_chitwan'
  | 'usp_pistol'
  | 'deagle_durbar'
  | 'khukuri'
  | 'kucho'
  | 'crossbow'
  | 'guleli';

export type WeaponCategory =
  | 'AR'
  | 'SMG'
  | 'SNIPER'
  | 'SHOTGUN'
  | 'PISTOL'
  | 'MELEE'
  | 'BROOM'
  | 'CROSSBOW'
  | 'SLINGSHOT';

export type GlooWallSkinId = 'default_cyan' | 'nepal_flag' | 'magma_fire' | 'royal_gold';

export type ChestPatchId = 'nepal_flag' | 'khukuri_crest' | 'army_star' | 'none';

export type RankTierId =
  | 'Bronze'
  | 'Silver'
  | 'Gold'
  | 'Platinum'
  | 'Diamond'
  | 'Heroic'
  | 'Grandmaster';

export interface CustomRoomRules {
  roomCode: string;
  unlimitedAmmo: boolean;
  unlimitedWalls: boolean;
  startingHp: 200 | 500;
  botCount: 4 | 8 | 12;
  zoneSpeed: 'normal' | 'fast';
}

export type UpscalerMode = 'native' | 'fsr' | 'xess' | 'dlss';

export type BodyType = 'male' | 'female';

export type TouchControlsMode = 'auto' | 'always' | 'off';

export type WeaponSkinId =
  | 'olive'
  | 'dhaka'
  | 'glacier'
  | 'royal_gold'
  | 'evo_draco_max'
  | 'evo_cobra_max'
  | 'evo_everest_max';

export interface OutfitDef {
  id: string;
  name: string;
  tag: string;
  uniformHex: string;
  vestHex: string;
  accentHex: string;
  helmetHex: string;
  visorHex: string;
  previewCss: string;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  category: WeaponCategory;
  damage: number;
  headshotMult: number;
  armorPen: number;
  fireRate: number; // shots per second
  magSize: number;
  reloadTime: number; // seconds
  range: number;
  spread: number; // radians hipfire
  adsSpread: number;
  recoilPitch: number;
  scopeZoom: number; // FOV divisor
  pellets: number;
  cost: number; // Clash Squad credits
  moveSpeedMult: number;
  roleNote: string;
}

export interface HeroSkill {
  id: string;
  name: string;
  type: 'active' | 'passive';
  description: string;
  cooldown?: number;
}

export interface HeroDef {
  id: string;
  name: string;
  origin: string;
  role: string;
  accentHex: string;
  uniformHex: string;
  vestHex: string;
  activeSkill: HeroSkill;
  passiveSkills: HeroSkill[];
}

export interface MissionDef {
  id: string;
  title: string;
  cadence: 'Daily' | 'Weekly' | 'Veteran';
  target: number;
  metric: 'kills' | 'headshot_dmg' | 'durbar_kills' | 'zipline' | 'walls_placed' | 'wins' | 'vehicle_dist';
  rewardGold: number;
  rewardDiamonds: number;
}

export interface MissionProgress {
  progress: Record<string, number>;
  claimed: string[];
}

export type HudControlId =
  | 'fire'
  | 'ads'
  | 'jump'
  | 'crouch'
  | 'prone'
  | 'reload'
  | 'wall'
  | 'grenade'
  | 'medkit'
  | 'inhaler'
  | 'skill'
  | 'weapons'
  | 'minimap'
  | 'vitals'
  | 'match_stats'
  | 'sprint'
  | 'interact';

export interface HudControlLayout {
  id: HudControlId;
  label: string;
  x: number; // percent 0..100
  y: number; // percent 0..100
  scale: number; // 0.5..2.0
  opacity: number; // 0.1..1.0
  locked?: boolean;
}

export type HudPresetId = 'claw2' | 'claw3' | 'claw4';

export interface SensitivityConfig {
  general: number; // 0..200
  redDot: number;
  scope2x: number;
  scope4x: number;
  sniper: number;
  freeLook: number;
}

export interface GameSettings {
  graphics: GraphicsPreset;
  timeOfDay: TimeOfDay;
  weather: WeatherType;
  aimAssist: AimAssistMode;
  fov: number;
  hudScale: number;
  upscaler: UpscalerMode;
  bodyType: BodyType;
  touchControls: TouchControlsMode;
  dynamicScaling: boolean;
  targetFps: 60 | 120;
  muted: boolean;
  volume: number; // 0..100
  selectedHeroId: string;
  selectedOutfitId: string;
  selectedSkinId: WeaponSkinId;
  selectedGlooSkinId: GlooWallSkinId;
  chestPatch: ChestPatchId;
  displayName: string;
  profilePhotoDataUrl: string | null;
  armyUniformUnlocked: boolean;
  rankedMode: boolean;
  customRoom: CustomRoomRules;
  vBadge: boolean;
  activeHudPreset: HudPresetId;
  hudPresets: Record<HudPresetId, HudControlLayout[]>;
  sensitivity: SensitivityConfig;
}

export interface PlayerProgress {
  starterId: string;
  gold: number;
  diamonds: number;
  xp: number;
  rankPoints: number;
  csRankPoints: number;
  bestKills: number;
  matchesPlayed: number;
  victories: number;
  totalHeadshotDamage: number;
  missions: MissionProgress;
}

export interface DamagePopup {
  id: number;
  x: number; // screen %
  y: number; // screen %
  amount: number;
  kind: 'body' | 'headshot' | 'armor' | 'heal';
}

export interface DialogueBark {
  id: number;
  romanized: string;
  devanagari: string;
  speaker: string;
  priority: number;
  expiresAt: number;
}

export interface KillFeedEntry {
  id: number;
  killer: string;
  victim: string;
  weapon: string;
  headshot: boolean;
  time: number;
}

export interface MinimapEntity {
  x: number;
  z: number;
  kind: 'enemy' | 'ally' | 'loot' | 'airdrop' | 'vehicle' | 'zipline';
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  hp: number;
  maxHp: number;
  ep: number;
  maxEp: number;
  armorHp: number;
  maxArmorHp: number;
  armorLevel: number;
  alive: number;
  totalPlayers: number;
  kills: number;
  damageDealt: number;
  headshots: number;
  activeSlot: number;
  slots: {
    weaponId: WeaponId;
    ammo: number;
    reserve: number;
  }[];
  reloading: boolean;
  reloadProgress: number;
  walls: number;
  grenades: number;
  medkits: number;
  inhalers: number;
  skillCooldown: number;
  skillMaxCooldown: number;
  skillActive: boolean;
  stance: 'stand' | 'crouch' | 'prone' | 'vehicle' | 'zipline' | 'parachute' | 'plane';
  isAds: boolean;
  isSprinting: boolean;
  inZone: boolean;
  zonePhase: number;
  zoneTimer: number;
  zoneRadius: number;
  zoneCenterX: number;
  zoneCenterZ: number;
  playerX: number;
  playerY: number;
  playerZ: number;
  playerYaw: number;
  currentBiome: string;
  contextPrompt: string | null;
  hitMarker: 'none' | 'body' | 'head' | 'kill';
  dps: number;
  clashRound: number;
  clashPlayerWins: number;
  clashEnemyWins: number;
  clashCredits: number;
  clashBuyPhase: number; // >0 seconds left
  survivalTime: number;
  victory: boolean;
  placement: number;
  bestKills: number;
  damagePopups: DamagePopup[];
  dialogueBarks: DialogueBark[];
  killFeed: KillFeedEntry[];
  minimapEntities: MinimapEntity[];
  parachuteAlt: number;
  vehicleSpeed: number;
  vehicleName: string;
  vehicleFuel: number;
  peekLean: -1 | 0 | 1;
  khukuriCombo: number;
  matchSeed: number;
  sunElevation: number;
  sunAzimuth: number;
  pointerLocked: boolean;
  inWater: boolean;
  waterDepth: number;
}

export interface MatchSummary {
  victory: boolean;
  mode: GameMode;
  placement: number;
  totalPlayers: number;
  kills: number;
  headshots: number;
  damageDealt: number;
  survivalTime: number;
  bestKills: number;
  goldEarned: number;
  xpEarned: number;
  rankDelta: number;
}
