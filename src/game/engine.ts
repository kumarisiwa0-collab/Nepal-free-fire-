import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SpatialAudioEngine } from './audio';
import { HEROES, OUTFITS, WEAPON_SKINS, WEAPONS, WORLD_RADIUS } from './data';
import {
  CharacterRig,
  createBarrierWallMesh,
  createCharacterRig,
  createWildlifeEntity,
  LobbyEmoteId,
  WildlifeEntity,
} from './entities';
import {
  applyDragToHeadshotCurve,
  applyGamepadDeadzone,
  calculateMatchRewards,
  canArbiterSpeak,
  clamp,
  computeAdaptiveScale,
  computeBallisticDamage,
  computeKhukuriComboDamage,
  computeRankPointDelta,
  computeSolarEphemeris,
  computeSpeedOfSoundDelay,
  computeWaterWading,
  evaluateZoneAtTime,
  getBiomeName,
  groundHeightAt,
  isInLumbiniPond,
  isInPhewaLake,
  pickNepaliHitReaction,
  resolveCircleVsAabb,
  WATER_LEVEL,
} from './rules';
import { createProceduralTextures, ProceduralTexturePack } from './textures';
import {
  BodyType,
  DamagePopup,
  DialogueBark,
  GameMode,
  GamePhase,
  GameSettings,
  HudSnapshot,
  KillFeedEntry,
  MatchSummary,
  MinimapEntity,
  WeaponId,
} from './types';
import { buildNepalWorld, WorldHandles } from './worldBuilder';

interface BotActor {
  id: number;
  name: string;
  team: 'enemy' | 'ally';
  archetype: 'assault' | 'flanker' | 'sniper' | 'heavy';
  rig: CharacterRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  armorHp: number;
  armorLevel: number;
  alive: boolean;
  koTimer: number;
  weaponId: WeaponId;
  fireCd: number;
  strafeDir: number;
  aiTimer: number;
  patrolX: number;
  patrolZ: number;
  gaitPhase: number;
  flashTimer: number;
  isCrouching?: boolean;
  isDummy?: boolean;
  dummyBaseX?: number;
  wallCd?: number;
}

interface BarrierWallEntity {
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  owner: 'player' | 'bot';
}

interface LootDrop {
  id: number;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  kind: 'weapon' | 'medkit' | 'inhaler' | 'wall' | 'armor';
  weaponId?: WeaponId;
  picked: boolean;
}

interface GrenadeProj {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fuse: number;
}

interface TracerBeam {
  mesh: THREE.Mesh;
  life: number;
}

interface EngineCallbacks {
  onHudUpdate: (snap: HudSnapshot) => void;
  onMatchEnd: (summary: MatchSummary) => void;
  onMissionEvent: (metric: 'kills' | 'headshot_dmg' | 'durbar_kills' | 'zipline' | 'walls_placed' | 'wins' | 'vehicle_dist', amount: number) => void;
}

const BOT_NAMES = [
  'Kiran_NP',
  'Suman_KTM',
  'Pema_Everest',
  'Rohan_PKR',
  'Anisha_Gorkha',
  'Bishal_Terai',
  'Tenzing_X',
  'Nabin_Patan',
  'Srijana_NP',
  'Prakash_LMB',
  'Deepak_BR',
  'Kritika_FF',
];

// Reusable module-scope scratch objects (zero GC in loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _projVec = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class FreeFireNepalEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private settings: GameSettings;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private colorGradePass: ShaderPass | null = null;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sky: Sky;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private textures: ProceduralTexturePack;
  private world: WorldHandles;
  private audio = new SpatialAudioEngine();

  private playerRig: CharacterRig;
  private currentHeroId: string;
  private currentOutfitId: string;
  private lobbySquadRigs: CharacterRig[] = [];
  private lobbyEmote: LobbyEmoteId = 'idle';
  private lobbyYaw = 0.22; // angled heroically toward camera
  private lobbySquadSize: 1 | 2 | 4 = 1;
  private isDraggingLobby = false;
  private parachuteMesh: THREE.Group;

  // Game loop handles
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private totalTime = 0;
  private hudEmitAccum = 0;
  private hitstopTimer = 0;
  private trauma = 0;

  // Weather & golden ambient dust mote particle systems
  private weatherPoints: THREE.Points;
  private weatherPositions: Float32Array;
  private rainLines: THREE.LineSegments;
  private rainPositions: Float32Array;
  private dustPoints: THREE.Points;
  private dustPositions: Float32Array;
  private lastEnvTimeOfDay = '';
  private dodgeTimer = 0;
  private dodgeDirX = 0;
  private dodgeDirZ = 0;
  private landSquash = 0;
  private wasOnGround = true;

  // Pooled impact particles
  private sparkGeo = new THREE.BoxGeometry(0.09, 0.09, 0.09);
  private sparkMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  private tracerGeo = new THREE.BoxGeometry(0.036, 0.036, 1);
  private sparks: { mesh: THREE.Mesh; vel: THREE.Vector3; life: number }[] = [];
  private tracers: TracerBeam[] = [];
  private grenades: GrenadeProj[] = [];
  private walls: BarrierWallEntity[] = [];
  private loot: LootDrop[] = [];
  private bots: BotActor[] = [];

  // Match & player state
  private phase: GamePhase = 'title';
  private mode: GameMode = 'br';
  private bestKills = 0;

  private playerX = 0;
  private playerY = 0;
  private playerZ = 18;
  private playerVy = 0;
  private playerYaw = Math.PI; // facing North (-Z) straight at Durbar Pagoda!
  private playerPitch = -0.05;
  private camYaw = Math.PI;
  private camPitch = 0.14;
  private currentCamPos = new THREE.Vector3(0, 6, 30);
  private currentCamLook = new THREE.Vector3(0, 2, -6);
  private currentFov = 62;

  private onGround = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private gaitPhase = 0;
  private footstepAccum = 0;
  private recoilKick = 0;
  private muzzleTimer = 0;

  private hp = 200;
  private maxHp = 200;
  private ep = 60;
  private maxEp = 200;
  private armorHp = 85;
  private maxArmorHp = 100;
  private armorLevel = 2;
  private stance: 'stand' | 'crouch' | 'prone' | 'vehicle' | 'zipline' | 'parachute' | 'plane' = 'stand';
  private parachuteAlt = 0;
  private planeProgress = 0;
  private planeStart = new THREE.Vector3(-92, 54, 78);
  private planeEnd = new THREE.Vector3(92, 54, -84);
  private weaponSwitchTimer = 0;

  private activeSlot = 0;
  private slots: { weaponId: WeaponId; ammo: number; reserve: number }[] = [];
  private fireCooldown = 0;
  private reloading = false;
  private reloadTimer = 0;
  private isAds = false;
  private isSprinting = false;
  private wallCount = 3;
  private grenadeCount = 2;
  private medkitCount = 2;
  private inhalerCount = 2;
  private skillCooldown = 0;
  private skillActiveTimer = 0;

  // Vehicle & Zipline state
  private inVehicle: 'none' | 'jeep' | 'tempo' = 'none';
  private vehicleSpeed = 0;
  private activeZipIndex = -1;
  private zipProgress = 0;
  private airdropLooted = false;

  // Match telemetry
  private matchElapsed = 0;
  private kills = 0;
  private headshots = 0;
  private damageDealt = 0;
  private recentHits: { time: number; dmg: number }[] = [];
  private hitMarkerKind: 'none' | 'body' | 'head' | 'kill' = 'none';
  private hitMarkerTimer = 0;
  private damagePopups: DamagePopup[] = [];
  private nextPopupId = 1;
  private dialogueBarks: DialogueBark[] = [];
  private nextBarkId = 1;
  private lastBarkTime = -10;
  private lastBarkPriority = 0;
  private killFeed: KillFeedEntry[] = [];
  private nextKillId = 1;
  private zoneDamageAccum = 0;
  private epTickAccum = 0;
  private vehicleDistAccum = 0;
  private contextPrompt: string | null = null;
  private summarySent = false;
  private placement = 1;
  private victory = false;

  // V4.1 Wildlife, Weapon Heat, Combo, Peek Lean & Ephemeris state
  private wildlife: WildlifeEntity[] = [];
  private currentBodyType: BodyType = 'male';
  private weaponHeat = 0;
  private khukuriCombo: 1 | 2 | 3 = 1;
  private khukuriComboReset = 0;
  private peekLean: -1 | 0 | 1 = 0;
  private vehicleFuel = 100;
  private matchSeed = 1042;
  private sunElevation = 26;
  private sunAzimuth = 118;
  private inWater = false;
  private waterDepth = 0;
  private lastFacePhotoUrl: string | null = null;
  private lastChestPatch = 'nepal_flag';

  // Clash Squad round state
  private clashRound = 1;
  private clashPlayerWins = 0;
  private clashEnemyWins = 0;
  private clashCredits = 1600;
  private clashBuyPhase = 0;
  private waveRevealTimer = 0;
  private trainingCrateCycle = 0;

  // Inputs
  private keys = new Set<string>();
  private mouseFireHeld = false;
  private hudFireHeld = false;
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerLocked = false;
  private lastPointerLockExit = 0;
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private gamepadMoveX = 0;
  private gamepadMoveY = 0;
  private gamepadFireHeld = false;
  private gamepadPrevBtns: boolean[] = [];
  private emaFrameMs = 16.6;
  private dynamicScale = 1.0;
  private scaleCheckAccum = 0;
  private resizeObserver: ResizeObserver;

  // Bound listeners
  private onKeyDown = (e: KeyboardEvent) => this.handleKeyDown(e);
  private onKeyUp = (e: KeyboardEvent) => this.handleKeyUp(e);
  private onMouseMove = (e: MouseEvent) => this.handleMouseMove(e);
  private onMouseDown = (e: MouseEvent) => this.handleMouseDown(e);
  private onMouseUp = (e: MouseEvent) => this.handleMouseUp(e);
  private onPointerLockChange = () => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    if (this.pointerLocked && !locked) {
      this.lastPointerLockExit = performance.now();
    }
    this.pointerLocked = locked;
  };
  private onPointerLockError = () => {
    this.pointerLocked = false;
    this.lastPointerLockExit = performance.now();
  };
  private onContextMenu = (e: MouseEvent) => e.preventDefault();
  private onBlur = () => {
    this.keys.clear();
    this.mouseFireHeld = false;
    this.hudFireHeld = false;
    this.gamepadFireHeld = false;
    this.virtualMoveX = 0;
    this.virtualMoveY = 0;
    this.gamepadMoveX = 0;
    this.gamepadMoveY = 0;
    this.isDraggingLook = false;
  };
  private onVisibility = () => {
    if (document.hidden) this.onBlur();
  };

  constructor(container: HTMLElement, settings: GameSettings, bestKills: number, callbacks: EngineCallbacks) {
    this.container = container;
    this.settings = settings;
    this.bestKills = bestKills;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    // Renderer setup with software-WebGL guard
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && settings.graphics !== 'smooth';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));

    const w = Math.max(320, container.clientWidth || window.innerWidth);
    const h = Math.max(240, container.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.dataset.testid = 'game-canvas';
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    // Scene & Camera
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(settings.fov, w / h, 0.25, 650);

    // Post-Processing Pipeline (GPU only: HDR Bloom + GTA-6 warm/cool Color Grading + OutputPass)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.3, 0.45, 0.92);
      this.composer.addPass(this.bloomPass);

      const gtaGradeShader = {
        uniforms: {
          tDiffuse: { value: null },
          uWarmth: { value: new THREE.Vector3(1.04, 1.01, 0.96) },
          uShadowCool: { value: new THREE.Vector3(0.95, 0.98, 1.05) },
          uSaturation: { value: 1.12 },
          uContrast: { value: 1.06 },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform sampler2D tDiffuse;
          uniform vec3 uWarmth;
          uniform vec3 uShadowCool;
          uniform float uSaturation;
          uniform float uContrast;
          varying vec2 vUv;
          void main() {
            vec4 tex = texture2D(tDiffuse, vUv);
            vec3 c = tex.rgb;
            float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
            // Split-tone cool Himalayan shadows / warm sunlit highlights
            vec3 graded = c * mix(uShadowCool, uWarmth, smoothstep(0.18, 0.78, luma));
            graded = mix(vec3(luma), graded, uSaturation);
            graded = (graded - 0.5) * uContrast + 0.5;
            // Subtle cinematic vignette
            vec2 d = vUv - 0.5;
            float vig = 1.0 - dot(d, d) * 0.28;
            gl_FragColor = vec4(clamp(graded * vig, 0.0, 4.0), tex.a);
          }
        `,
      };
      this.colorGradePass = new ShaderPass(gtaGradeShader);
      this.composer.addPass(this.colorGradePass);
      this.composer.addPass(new OutputPass());
    }

    // Dynamic Rayleigh/Mie HDR Skybox
    this.sky = new Sky();
    this.sky.scale.setScalar(500);
    this.scene.add(this.sky);

    // Warm/cool 3-point outdoor lighting rig
    this.hemiLight = new THREE.HemisphereLight(0x9ec5f0, 0x5c4f3d, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 2.1);
    this.sunLight.position.set(55, 72, 48);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 220;
    this.sunLight.shadow.camera.left = -85;
    this.sunLight.shadow.camera.right = 85;
    this.sunLight.shadow.camera.top = 85;
    this.sunLight.shadow.camera.bottom = -85;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x88b4e8, 0.72);
    this.rimLight.position.set(-60, 35, -75);
    this.scene.add(this.rimLight);

    // Procedural PBR textures
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);

    // Build seamless Nepal Battleground world (planar Reflector skipped on software GL)
    this.world = buildNepalWorld(this.textures, this.isSoftwareGl);
    this.scene.add(this.world.group);

    // Player Hero Rig styled with active 16-Outfit dress & Evo Max weapon skin
    this.currentHeroId = settings.selectedHeroId;
    this.currentOutfitId = settings.selectedOutfitId || 'gorkha_ranger';
    const outfit = OUTFITS.find((o) => o.id === this.currentOutfitId) || OUTFITS[0];
    this.playerRig = createCharacterRig({
      textures: this.textures,
      uniformColor: new THREE.Color(outfit.uniformHex).getHex(),
      vestColor: new THREE.Color(outfit.vestHex).getHex(),
      accentColor: new THREE.Color(outfit.accentHex).getHex(),
      helmetColor: new THREE.Color(outfit.helmetHex).getHex(),
      visorColor: new THREE.Color(outfit.visorHex).getHex(),
      isEnemy: false,
      skinId: settings.selectedSkinId,
    });
    this.scene.add(this.playerRig.root);

    // Create 3 flanking companion rigs for Free Fire Duo/Squad Lobby Preview
    const squadHeroes = HEROES.slice(1, 4);
    const squadOffsets: [number, number][] = [
      [-1.78, -0.78],
      [1.78, -0.78],
      [-0.96, -1.65],
    ];
    squadHeroes.forEach((sh, i) => {
      const rig = createCharacterRig({
        textures: this.textures,
        uniformColor: new THREE.Color(sh.uniformHex).getHex(),
        vestColor: new THREE.Color(sh.vestHex).getHex(),
        accentColor: new THREE.Color(sh.accentHex).getHex(),
        isEnemy: false,
        skinId: 'olive',
      });
      rig.root.position.set(squadOffsets[i][0], 0.04, 15 + squadOffsets[i][1]);
      rig.root.rotation.y = (i === 0 ? 0.3 : i === 1 ? -0.3 : 0);
      rig.root.visible = false;
      this.lobbySquadRigs.push(rig);
      this.scene.add(rig.root);
    });

    // Nepal Flag Parachute canopy attached when dropping
    this.parachuteMesh = new THREE.Group();
    const canopyGeo = new THREE.SphereGeometry(2.6, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.48);
    const canopyMat = new THREE.MeshStandardMaterial({
      map: this.textures.nepalFlagMap,
      side: THREE.DoubleSide,
      roughness: 0.72,
    });
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.scale.set(1.25, 0.75, 0.85);
    canopy.position.y = 3.8;
    this.parachuteMesh.add(canopy);
    const cordMat = new THREE.LineBasicMaterial({ color: 0xe2e8f0 });
    [[-2.2, -0.4], [2.2, -0.4], [-2.2, 0.4], [2.2, 0.4]].forEach(([cx, cz]) => {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 1.4, 0),
        new THREE.Vector3(cx, 3.85, cz),
      ]);
      this.parachuteMesh.add(new THREE.Line(geo, cordMat));
    });
    this.parachuteMesh.visible = false;
    this.playerRig.root.add(this.parachuteMesh);

    // Weather particles (snow/rain pool)
    const pCount = 900;
    this.weatherPositions = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      this.weatherPositions[i * 3] = (Math.random() - 0.5) * 90;
      this.weatherPositions[i * 3 + 1] = Math.random() * 38;
      this.weatherPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.BufferAttribute(this.weatherPositions, 3));
    const wMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.25, transparent: true, opacity: 0.78 });
    this.weatherPoints = new THREE.Points(wGeo, wMat);
    this.weatherPoints.visible = false;
    this.scene.add(this.weatherPoints);

    // Crisp angled Rain Streak LineSegments pool for realistic Himalayan rain!
    const rCount = 520;
    this.rainPositions = new Float32Array(rCount * 6);
    for (let i = 0; i < rCount; i++) {
      const rx = (Math.random() - 0.5) * 78;
      const ry = Math.random() * 34;
      const rz = (Math.random() - 0.5) * 78;
      this.rainPositions[i * 6] = rx;
      this.rainPositions[i * 6 + 1] = ry;
      this.rainPositions[i * 6 + 2] = rz;
      this.rainPositions[i * 6 + 3] = rx - 0.25;
      this.rainPositions[i * 6 + 4] = ry - 1.55;
      this.rainPositions[i * 6 + 5] = rz;
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rMat = new THREE.LineBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.42 });
    this.rainLines = new THREE.LineSegments(rGeo, rMat);
    this.rainLines.visible = false;
    this.scene.add(this.rainLines);

    // Floating golden dust motes & temple incense embers
    const dustCount = 180;
    this.dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      this.dustPositions[i * 3] = (Math.random() - 0.5) * 44;
      this.dustPositions[i * 3 + 1] = 0.6 + Math.random() * 14;
      this.dustPositions[i * 3 + 2] = 15 + (Math.random() - 0.5) * 44;
    }
    const dGeo = new THREE.BufferGeometry();
    dGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));
    const dMat = new THREE.PointsMaterial({
      color: 0xffdf99,
      map: this.textures.particleGlowMap,
      size: 0.2,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(dGeo, dMat);
    this.scene.add(this.dustPoints);

    // Pre-allocate pooled impact sparks
    for (let i = 0; i < 36; i++) {
      const m = new THREE.Mesh(this.sparkGeo, this.sparkMat);
      m.visible = false;
      this.scene.add(m);
      this.sparks.push({ mesh: m, vel: new THREE.Vector3(), life: 0 });
    }
    // Pre-allocate pooled bullet tracer beams (Lag Fix: zero GC allocation per shot!)
    for (let i = 0; i < 24; i++) {
      const tm = new THREE.Mesh(
        this.tracerGeo,
        new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.88 })
      );
      tm.visible = false;
      this.scene.add(tm);
      this.tracers.push({ mesh: tm, life: 0 });
    }

    // Apply initial atmosphere, quality, audio
    this.applySettings(settings);
    this.spawnShowcaseActors();

    // Events
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('pointerlockerror', this.onPointerLockError);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);

    this.resizeObserver = new ResizeObserver(() => {
      const nw = Math.max(320, this.container.clientWidth || window.innerWidth);
      const nh = Math.max(240, this.container.clientHeight || window.innerHeight);
      this.camera.aspect = nw / nh;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(nw, nh);
      this.composer?.setSize(nw, nh);
      this.bloomPass?.resolution.set(nw, nh);
    });
    this.resizeObserver.observe(this.container);

    // Pre-warm shaders on real GPU only
    if (!this.isSoftwareGl) {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch {
        // ignore compile warning
      }
    }

    document.body.dataset.state = 'title';
    this.lastTime = performance.now();
    this.emitHud();
    this.scheduleNextFrame();
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 85);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  public applySettings(next: GameSettings): void {
    this.settings = next;
    this.audio.setMuted(next.muted);
    this.audio.setVolume(next.volume);

    // Shadows & Upscaler render scale by graphics preset
    const wantShadows = !this.isSoftwareGl && next.graphics !== 'smooth';
    this.renderer.shadowMap.enabled = wantShadows;
    this.sunLight.castShadow = wantShadows;
    if (!this.isSoftwareGl) {
      if (!next.dynamicScaling) this.dynamicScale = 1.0;
      const baseDpr = Math.min(window.devicePixelRatio || 1, 2);
      const scaleMult =
        next.upscaler === 'dlss' ? 0.78 : next.upscaler === 'fsr' ? 0.85 : next.upscaler === 'xess' ? 0.9 : 1.0;
      this.renderer.setPixelRatio(Math.max(0.65, baseDpr * scaleMult * this.dynamicScale));
    }
    this.renderer.toneMappingExposure =
      next.graphics === 'max_hdr' ? 1.18 : next.graphics === 'ultra' ? 1.1 : 1.04;

    // Skybox + Sun Time-of-Day
    const skyUniforms = this.sky.material.uniforms;
    let elevation = 34;
    let azimuth = 140;
    let fogColor = 0xc3d5e5;
    let fogDensity = 0.0036;

    if (next.timeOfDay === 'morning') {
      elevation = 26;
      azimuth = 118;
      this.sunLight.color.setHex(0xffe7ba);
      this.sunLight.intensity = 1.9;
      this.hemiLight.color.setHex(0x7fb5ed);
      this.hemiLight.groundColor.setHex(0x473d31);
      this.hemiLight.intensity = 0.65;
      fogColor = 0xb8d4ea;
      fogDensity = 0.0009;
      skyUniforms['rayleigh'].value = 1.65;
      skyUniforms['mieCoefficient'].value = 0.0028;
    } else if (next.timeOfDay === 'noon') {
      elevation = 62;
      azimuth = 180;
      this.sunLight.color.setHex(0xffffff);
      this.sunLight.intensity = 1.95;
      this.hemiLight.color.setHex(0x88c7fa);
      this.hemiLight.groundColor.setHex(0x524c3b);
      this.hemiLight.intensity = 0.68;
      fogColor = 0xc5ddef;
      fogDensity = 0.0008;
      skyUniforms['rayleigh'].value = 1.25;
      skyUniforms['mieCoefficient'].value = 0.0022;
    } else if (next.timeOfDay === 'golden') {
      elevation = 10.5;
      azimuth = 248;
      this.sunLight.color.setHex(0xffb36c);
      this.sunLight.intensity = 1.9;
      this.hemiLight.color.setHex(0xc994a8);
      this.hemiLight.groundColor.setHex(0x332720);
      this.hemiLight.intensity = 0.54;
      fogColor = 0xd9a07c;
      fogDensity = 0.0014;
      skyUniforms['rayleigh'].value = 2.4;
      skyUniforms['mieCoefficient'].value = 0.008;
    } else if (next.timeOfDay === 'night') {
      // Starlit Himalayan Night Mode with Moon Rim Light & glowing Golden Temple Lanterns!
      elevation = 38;
      azimuth = 215;
      this.sunLight.color.setHex(0x88b4ff);
      this.sunLight.intensity = 1.0;
      this.hemiLight.color.setHex(0x283a63);
      this.hemiLight.groundColor.setHex(0x101728);
      this.hemiLight.intensity = 0.55;
      fogColor = 0x0b1224;
      fogDensity = 0.0022;
      skyUniforms['rayleigh'].value = 0.65;
      skyUniforms['mieCoefficient'].value = 0.0018;
    } else {
      // Monsoon overcast (clearer sightlines, low haze)
      elevation = 38;
      azimuth = 200;
      this.sunLight.color.setHex(0xcbd5e1);
      this.sunLight.intensity = 1.28;
      this.hemiLight.color.setHex(0x748599);
      this.hemiLight.groundColor.setHex(0x2f3632);
      this.hemiLight.intensity = 0.8;
      fogColor = 0x8294a6;
      fogDensity = 0.0026;
      skyUniforms['rayleigh'].value = 2.8;
      skyUniforms['mieCoefficient'].value = 0.011;
    }

    // Activate warm golden temple PointLights & Cyber-Newari V4.1 Blueprint accents in Night Mode
    const isNight = next.timeOfDay === 'night';
    this.sky.visible = !isNight;
    this.world.cyberAccents.visible = isNight;
    for (const nl of this.world.nightLights) {
      nl.intensity = isNight ? 18 : 0;
    }

    // Store deterministic solar/lunar ephemeris for match seed
    const eph = computeSolarEphemeris(next.timeOfDay, this.matchSeed);
    this.sunElevation = eph.elevation;
    this.sunAzimuth = eph.azimuth;

    // Realistic wet PBR terrain specular reflection & puddle ripples when raining!
    const isRaining = next.weather === 'rain';
    this.world.terrainMat.roughness = isRaining ? 0.36 : 0.88;
    this.world.terrainMat.metalness = isRaining ? 0.28 : 0.04;
    for (const rp of this.world.puddleRipples) {
      rp.visible = isRaining;
    }

    if (next.weather === 'fog') {
      fogDensity = Math.max(fogDensity, 0.0062);
      this.weatherPoints.visible = false;
      this.rainLines.visible = false;
    } else if (next.weather === 'rain') {
      fogDensity = Math.max(fogDensity, 0.0036);
      this.weatherPoints.visible = false;
      this.rainLines.visible = true;
    } else if (next.weather === 'snow') {
      fogDensity = Math.max(fogDensity, 0.0034);
      (this.weatherPoints.material as THREE.PointsMaterial).color.setHex(0xf8fafc);
      (this.weatherPoints.material as THREE.PointsMaterial).size = 0.34;
      this.weatherPoints.visible = true;
      this.rainLines.visible = false;
    } else {
      this.weatherPoints.visible = false;
      this.rainLines.visible = false;
    }

    const phi = THREE.MathUtils.degToRad(90 - elevation);
    const theta = THREE.MathUtils.degToRad(azimuth);
    _v1.setFromSphericalCoords(1, phi, theta);
    skyUniforms['sunPosition'].value.copy(_v1);
    this.sunLight.position.copy(_v1).multiplyScalar(110);
    this.scene.fog = new THREE.FogExp2(fogColor, fogDensity);
    this.scene.background = new THREE.Color(fogColor);

    // Regenerate dynamic Himalayan HDRI Environment when timeOfDay changes
    if (this.lastEnvTimeOfDay !== next.timeOfDay) {
      this.lastEnvTimeOfDay = next.timeOfDay;
      this.rebuildHdriEnvironment(next.timeOfDay);
    }

    // Balanced subtle bloom so highlights & sun glare never wash out gameplay
    if (this.bloomPass) {
      this.bloomPass.strength =
        next.graphics === 'smooth' ? 0 : next.timeOfDay === 'night' ? 0.28 : next.graphics === 'max_hdr' ? 0.22 : next.timeOfDay === 'golden' ? 0.2 : 0.14;
    }
    if (this.colorGradePass) {
      if (next.timeOfDay === 'golden') {
        this.colorGradePass.uniforms.uWarmth.value.set(1.12, 1.0, 0.88);
        this.colorGradePass.uniforms.uShadowCool.value.set(0.92, 0.94, 1.08);
        this.colorGradePass.uniforms.uSaturation.value = 1.18;
      } else if (next.timeOfDay === 'night') {
        this.colorGradePass.uniforms.uWarmth.value.set(1.06, 1.0, 0.96);
        this.colorGradePass.uniforms.uShadowCool.value.set(0.76, 0.84, 1.14);
        this.colorGradePass.uniforms.uSaturation.value = 1.16;
      } else if (next.timeOfDay === 'monsoon') {
        this.colorGradePass.uniforms.uWarmth.value.set(0.96, 1.0, 1.04);
        this.colorGradePass.uniforms.uShadowCool.value.set(0.88, 0.94, 1.06);
        this.colorGradePass.uniforms.uSaturation.value = 0.94;
      } else {
        this.colorGradePass.uniforms.uWarmth.value.set(1.05, 1.01, 0.95);
        this.colorGradePass.uniforms.uShadowCool.value.set(0.94, 0.98, 1.06);
        this.colorGradePass.uniforms.uSaturation.value = 1.12;
      }
    }

    // Rebuild player hero rig if player selected a different Hero, 16-Outfit dress, OR Male/Female body rig!
    const nextOutfitId = next.selectedOutfitId || 'gorkha_ranger';
    const nextBodyType: BodyType = next.bodyType === 'female' ? 'female' : 'male';
    if (
      this.currentHeroId !== next.selectedHeroId ||
      this.currentOutfitId !== nextOutfitId ||
      this.currentBodyType !== nextBodyType
    ) {
      this.currentHeroId = next.selectedHeroId;
      this.currentOutfitId = nextOutfitId;
      this.currentBodyType = nextBodyType;
      const outfit = OUTFITS.find((o) => o.id === nextOutfitId) || OUTFITS[0];
      const oldPos = this.playerRig.root.position.clone();
      const oldRot = this.playerRig.root.rotation.y;
      this.playerRig.root.remove(this.parachuteMesh);
      this.scene.remove(this.playerRig.root);
      this.playerRig.dispose();
      this.playerRig = createCharacterRig({
        textures: this.textures,
        uniformColor: new THREE.Color(outfit.uniformHex).getHex(),
        vestColor: new THREE.Color(outfit.vestHex).getHex(),
        accentColor: new THREE.Color(outfit.accentHex).getHex(),
        helmetColor: new THREE.Color(outfit.helmetHex).getHex(),
        visorColor: new THREE.Color(outfit.visorHex).getHex(),
        isEnemy: false,
        bodyType: nextBodyType,
        skinId: next.selectedSkinId,
      });
      this.playerRig.root.position.copy(oldPos);
      this.playerRig.root.rotation.y = oldRot;
      this.playerRig.root.add(this.parachuteMesh);
      this.scene.add(this.playerRig.root);
      this.lastFacePhotoUrl = null;
      this.lastChestPatch = '';
    }

    // Apply custom uploaded 3D Face-Wrap Photo & Chest Emblem Patch live
    if (this.lastFacePhotoUrl !== (next.profilePhotoDataUrl ?? null)) {
      this.lastFacePhotoUrl = next.profilePhotoDataUrl ?? null;
      this.playerRig.setFacePhoto?.(this.lastFacePhotoUrl);
    }
    if (this.lastChestPatch !== next.chestPatch) {
      this.lastChestPatch = next.chestPatch;
      this.playerRig.setChestPatch?.(next.chestPatch);
    }

    // Refresh equipped weapon skin visual
    const activeWep = this.slots[this.activeSlot]?.weaponId || 'm4_mustang';
    this.playerRig.setWeaponVisual(WEAPONS[activeWep].category, next.selectedSkinId);
  }

  private rebuildHdriEnvironment(tod: string): void {
    const envScene = new THREE.Scene();
    const zenith =
      tod === 'night'
        ? 0x050b18
        : tod === 'golden'
        ? 0x2b4570
        : tod === 'monsoon'
        ? 0x4b5b6b
        : tod === 'noon'
        ? 0x1e66b8
        : 0x2b75bd;
    const horizon =
      tod === 'night'
        ? 0x152238
        : tod === 'golden'
        ? 0xf5a264
        : tod === 'monsoon'
        ? 0x8fa1b2
        : 0xcbe2f5;
    const ground = tod === 'night' ? 0x0b1220 : tod === 'golden' ? 0x3b2c20 : 0x3a4a33;
    const sunColor = tod === 'night' ? 0xbcd4ff : tod === 'golden' ? 0xffbb66 : 0xfff8e7;

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(20, 16, 12),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: {
          uZenith: { value: new THREE.Color(zenith) },
          uHorizon: { value: new THREE.Color(horizon) },
          uGround: { value: new THREE.Color(ground) },
        },
        vertexShader: `
          varying vec3 vPos;
          void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: `
          uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uGround;
          varying vec3 vPos;
          void main() {
            float h = normalize(vPos).y;
            vec3 col = h > 0.0 ? mix(uHorizon, uZenith, pow(h, 0.55)) : mix(uHorizon, uGround, pow(-h, 0.45));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      })
    );
    envScene.add(dome);
    const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 8), new THREE.MeshBasicMaterial({ color: sunColor }));
    sunDisc.position.set(10, tod === 'golden' ? 4 : 11, 10);
    envScene.add(sunDisc);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRenderTarget?.dispose();
    this.envRenderTarget = pmrem.fromScene(envScene, 0.035);
    this.scene.environment = this.envRenderTarget.texture;
    pmrem.dispose();
    dome.geometry.dispose();
    (dome.material as THREE.Material).dispose();
    sunDisc.geometry.dispose();
    (sunDisc.material as THREE.Material).dispose();
  }

  public setLobbyEmote(emote: LobbyEmoteId): void {
    this.lobbyEmote = emote;
  }

  public setSquadSize(size: 1 | 2 | 4): void {
    this.lobbySquadSize = size;
    if (this.phase === 'title') {
      this.syncLobbySquadVisibility();
    }
  }

  private syncLobbySquadVisibility(): void {
    const show = this.phase === 'title';
    this.lobbySquadRigs.forEach((rig, idx) => {
      rig.root.visible = show && (this.lobbySquadSize === 4 || (this.lobbySquadSize === 2 && idx === 0));
    });
  }

  private clearDynamicEntities(): void {
    for (const b of this.bots) {
      this.scene.remove(b.rig.root);
      b.rig.dispose();
    }
    this.bots = [];

    for (const w of this.walls) {
      this.scene.remove(w.mesh);
    }
    this.walls = [];

    for (const l of this.loot) {
      this.scene.remove(l.mesh);
    }
    this.loot = [];

    for (const g of this.grenades) {
      this.scene.remove(g.mesh);
    }
    this.grenades = [];

    for (const w of this.wildlife) {
      this.scene.remove(w.root);
      w.dispose();
    }
    this.wildlife = [];
  }

  private spawnShowcaseActors(): void {
    this.clearDynamicEntities();
    // Place hero front-and-center on the Durbar Free Fire Lobby pedestal
    this.playerX = 0;
    this.playerZ = 15;
    this.playerY = 0.22;
    this.lobbyYaw = 0.22;
    this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.root.rotation.y = this.lobbyYaw;
    this.playerRig.bodyPivot.scale.setScalar(1);
    this.playerRig.setWeaponVisual('AR', this.settings.selectedSkinId);
    this.world.lobbyPedestal.visible = true;
    this.syncLobbySquadVisibility();
    // Snap immediately to heroic Free Fire 3D Lobby framing on frame 1 (close enough to show sculpted face & emotes)
    this.currentCamPos.set(0, 1.84, 18.85);
    this.currentCamLook.set(0, 1.38, 12.2);
    this.camera.fov = 45;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentCamLook);
    this.playerRig.root.visible = true;
  }

  public startMatch(mode: GameMode): void {
    this.audio.unlock();
    this.mode = mode;
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.world.lobbyPedestal.visible = false;
    this.syncLobbySquadVisibility();
    this.keys.clear();
    this.mouseFireHeld = false;
    this.hudFireHeld = false;
    this.summarySent = false;
    this.victory = false;
    this.matchElapsed = 0;
    this.kills = 0;
    this.headshots = 0;
    this.damageDealt = 0;
    this.recentHits = [];
    this.damagePopups = [];
    this.dialogueBarks = [];
    this.killFeed = [];
    this.airdropLooted = false;
    this.inVehicle = 'none';
    this.vehicleSpeed = 0;
    this.vehicleFuel = 100;
    this.peekLean = 0;
    this.weaponHeat = 0;
    this.khukuriCombo = 1;
    this.matchSeed = Math.floor(1000 + Math.random() * 8999);
    const eph = computeSolarEphemeris(this.settings.timeOfDay, this.matchSeed);
    this.sunElevation = eph.elevation;
    this.sunAzimuth = eph.azimuth;
    this.activeZipIndex = -1;

    // Reset player loadout using hero passive bonuses + Custom Room rules
    const hero = HEROES.find((h) => h.id === this.settings.selectedHeroId) || HEROES[0];
    this.maxHp = mode === 'custom' ? this.settings.customRoom.startingHp : 200;
    this.hp = this.maxHp;
    this.ep = hero.id === 'aarav' ? 100 : 60;
    this.armorHp = 100;
    this.armorLevel = 2;
    this.wallCount =
      mode === 'training' || (mode === 'custom' && this.settings.customRoom.unlimitedWalls)
        ? 99
        : hero.id === 'dolma'
        ? 5
        : 3;
    this.grenadeCount = mode === 'training' ? 99 : 2;
    this.medkitCount = hero.id === 'maya' ? 3 : 2;
    this.inhalerCount = hero.id === 'maya' ? 3 : 2;
    this.skillCooldown = 0;
    this.skillActiveTimer = 0;
    this.reloading = false;
    this.isAds = false;

    const infAmmo = mode === 'training' || (mode === 'custom' && this.settings.customRoom.unlimitedAmmo);
    this.slots = [
      { weaponId: 'm4_mustang', ammo: WEAPONS.m4_mustang.magSize, reserve: infAmmo ? 999 : 120 },
      {
        weaponId: mode === 'training' ? 'guleli' : 'awm_everest',
        ammo: mode === 'training' ? WEAPONS.guleli.magSize : WEAPONS.awm_everest.magSize,
        reserve: infAmmo ? 999 : 20,
      },
      { weaponId: mode === 'training' ? 'kucho' : 'khukuri', ammo: 1, reserve: 1 },
    ];
    this.activeSlot = 0;
    this.playerRig.setWeaponVisual(WEAPONS.m4_mustang.category, this.settings.selectedSkinId);

    // Clear and spawn mode entities + authentic Nepali wildlife ecosystem!
    this.clearDynamicEntities();
    this.spawnWildlife();

    // Open unobstructed spawn inside Durbar Square courtyard facing the Pagoda & enemies
    this.playerX = 0;
    this.playerZ = 18;
    this.playerY = groundHeightAt(this.playerX, this.playerZ);
    this.playerYaw = Math.PI;
    this.camYaw = Math.PI;
    this.camPitch = 0.08;
    this.playerVy = 0;

    if (mode === 'br') {
      // Battle Royale C-130 Himalayan dropship flight across clouds & valleys!
      this.stance = 'plane';
      this.planeProgress = 0.24;
      this.parachuteAlt = 52;
      this.parachuteMesh.visible = false;
      this.playerRig.root.visible = false;
      this.world.dropPlane.visible = true;
      this.positionPlaneAndPlayer();
      this.spawnBrBots(11);
      this.spawnLootDrops();
      // Snap wider cinematic aerial chase camera behind-and-side of C-130 overlooking Durbar & Everest
      const dir = _v3.subVectors(this.planeEnd, this.planeStart).normalize();
      this.currentCamPos.set(
        this.playerX - dir.x * 38 - dir.z * 14,
        this.playerY + 12.5,
        this.playerZ - dir.z * 38 + dir.x * 14
      );
      this.currentCamLook.set(this.playerX + dir.x * 20, this.playerY - 10, this.playerZ + dir.z * 20);
      this.camera.position.copy(this.currentCamPos);
      this.camera.lookAt(this.currentCamLook);
    } else if (mode === 'clash') {
      this.audio.resetVictoryFlag();
      this.playerRig.root.visible = true;
      this.clashRound = 1;
      this.clashPlayerWins = 0;
      this.clashEnemyWins = 0;
      this.clashCredits = 1600;
      this.startClashRound();
      this.currentCamPos.set(this.playerX + 1.4, this.playerY + 3.2, this.playerZ + 6.5);
      this.currentCamLook.set(0, 2.2, -10);
    } else if (mode === 'lonewolf') {
      // Lone Wolf 1v1 Fast Tactical Duel (First to 5!)
      this.audio.resetVictoryFlag();
      this.playerRig.root.visible = true;
      this.clashRound = 1;
      this.clashPlayerWins = 0;
      this.clashEnemyWins = 0;
      this.clashBuyPhase = 0;
      this.startLoneWolfRound();
      this.currentCamPos.set(this.playerX + 1.4, this.playerY + 3.2, this.playerZ + 6.5);
      this.currentCamLook.set(0, 2.2, -10);
    } else if (mode === 'custom') {
      // Custom Room with configurable rules (starting HP, unlimited ammo/walls, bot count)
      this.audio.resetVictoryFlag();
      this.playerRig.root.visible = true;
      this.stance = 'stand';
      this.parachuteAlt = 0;
      this.parachuteMesh.visible = false;
      this.spawnBrBots(this.settings.customRoom.botCount);
      this.spawnLootDrops();
      this.currentCamPos.set(this.playerX + 1.4, this.playerY + 3.2, this.playerZ + 6.5);
      this.currentCamLook.set(0, 2.2, -10);
    } else {
      // Training Ground
      this.audio.resetVictoryFlag();
      this.playerRig.root.visible = true;
      this.stance = 'stand';
      this.parachuteAlt = 0;
      this.parachuteMesh.visible = false;
      this.spawnTrainingTargets();
      this.currentCamPos.set(this.playerX + 1.4, this.playerY + 3.2, this.playerZ + 6.5);
      this.currentCamLook.set(0, 2.2, -10);
    }

    this.world.trainingPortalA.visible = mode === 'training';
    this.world.trainingPortalB.visible = mode === 'training';
    this.world.trainingBuyCrate.visible = mode === 'training';
    this.world.clashLockBox.visible = mode === 'clash' && this.clashBuyPhase > 0;
    this.playerRig.resetPose();
    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentCamLook);
    this.emitHud();
  }

  private startLoneWolfRound(): void {
    this.clearDynamicEntities();
    this.hp = this.maxHp;
    this.armorHp = 100;
    this.stance = 'stand';
    this.parachuteMesh.visible = false;
    this.playerX = 0;
    this.playerZ = 18;
    this.playerY = groundHeightAt(this.playerX, this.playerZ);
    this.camYaw = Math.PI;
    this.playerYaw = Math.PI;
    // Rotate crisp duel loadouts every round!
    const primary: WeaponId = this.clashRound % 2 === 1 ? 'm1887_terai' : 'awm_everest';
    this.slots = [
      { weaponId: primary, ammo: WEAPONS[primary].magSize, reserve: 99 },
      { weaponId: 'mp40_patan', ammo: WEAPONS.mp40_patan.magSize, reserve: 140 },
      { weaponId: 'khukuri', ammo: 1, reserve: 1 },
    ];
    this.activeSlot = 0;
    this.playerRig.setWeaponVisual(WEAPONS[primary].category, this.settings.selectedSkinId);
    // 1v1 Elite Lone Wolf Rival straight across Durbar Courtyard
    this.createBot(999, 'LoneWolf_ProNP', 'enemy', this.clashRound % 2 === 0 ? 'sniper' : 'flanker', 0, -4);
  }

  private positionPlaneAndPlayer(): void {
    const t = clamp(this.planeProgress, 0, 1);
    const px = THREE.MathUtils.lerp(this.planeStart.x, this.planeEnd.x, t);
    const py = THREE.MathUtils.lerp(this.planeStart.y, this.planeEnd.y, t) + Math.sin(this.totalTime * 1.1) * 0.45;
    const pz = THREE.MathUtils.lerp(this.planeStart.z, this.planeEnd.z, t);
    const dx = this.planeEnd.x - this.planeStart.x;
    const dz = this.planeEnd.z - this.planeStart.z;
    this.world.dropPlane.position.set(px, py, pz);
    this.world.dropPlane.rotation.y = Math.atan2(dx, dz);
    this.world.dropPlane.rotation.z = Math.sin(this.totalTime * 0.9) * 0.04;
    if (this.stance === 'plane') {
      this.playerX = px;
      this.playerY = py;
      this.playerZ = pz;
    }
  }

  private ejectFromPlane(): void {
    if (this.stance !== 'plane') return;
    this.stance = 'parachute';
    const groundY = groundHeightAt(this.playerX, this.playerZ);
    this.playerY = Math.max(groundY + 12, this.world.dropPlane.position.y - 4.5);
    this.parachuteAlt = this.playerY - groundY;
    this.playerRig.root.visible = true;
    this.parachuteMesh.visible = true;
    this.camYaw = this.world.dropPlane.rotation.y;
    this.playerYaw = this.camYaw;
    this.camPitch = 0.22;
    this.audio.playBarrierWall();
    this.emitHud();
  }

  private startClashRound(): void {
    this.clearDynamicEntities();
    this.hp = this.maxHp;
    this.armorHp = 100;
    this.stance = 'stand';
    this.parachuteMesh.visible = false;
    this.playerX = -6;
    this.playerZ = 19;
    this.playerY = groundHeightAt(this.playerX, this.playerZ);
    this.camYaw = Math.PI;
    this.playerYaw = Math.PI;
    this.clashBuyPhase = 5;

    // 3 Ally bots
    for (let i = 0; i < 3; i++) {
      this.createBot(i + 100, `Ally_${i + 1}`, 'ally', 'assault', -2 + i * 4, 19);
    }
    // 4 Enemy bots across Durbar Square
    const archs: ('assault' | 'flanker' | 'sniper' | 'heavy')[] = ['assault', 'flanker', 'sniper', 'heavy'];
    for (let i = 0; i < 4; i++) {
      this.createBot(i, BOT_NAMES[i], 'enemy', archs[i], -9 + i * 6, -4 - (i % 2) * 3);
    }
  }

  private spawnBrBots(count: number): void {
    const archetypes: ('assault' | 'flanker' | 'sniper' | 'heavy')[] = ['assault', 'flanker', 'sniper', 'heavy'];
    // Guarantee 2 visible enemies nearby near Durbar perimeter + others across Nepal POIs
    const presetCoords: [number, number][] = [
      [-10, 0],
      [11, 2],
      [22, -18],
      [-26, 2],
      [24, -42],
      [-46, 38],
      [48, 38],
      [-4, -64],
      [48, -24],
      [-32, -26],
      [36, 18],
    ];
    for (let i = 0; i < count; i++) {
      const [bx, bz] = presetCoords[i % presetCoords.length];
      this.createBot(i, BOT_NAMES[i % BOT_NAMES.length], 'enemy', archetypes[i % 4], bx, bz);
    }
  }

  private spawnTrainingTargets(): void {
    // Expanded Training Ground: stationary dummies, moving practice targets, AND 2 aggressive combat bots!
    const coords: [number, number, 'assault' | 'flanker' | 'sniper' | 'heavy', boolean, boolean][] = [
      [-8, 3, 'assault', false, false],
      [0, -1, 'heavy', true, false],
      [8, 3, 'flanker', true, false],
      [-5, -16, 'sniper', false, false],
      [12, -12, 'assault', true, false],
      [20, -34, 'flanker', true, true],   // Swayambhu sub-arena combat bot
      [12, -46, 'heavy', true, true],     // Swayambhu sub-arena aggressive bot
      [-14, -4, 'sniper', false, false],
    ];
    coords.forEach(([x, z, arch, moving, aggressive], idx) => {
      const b = this.createBot(idx, aggressive ? `CombatBot_${idx}` : `Target_${idx + 1}`, 'enemy', arch, x, z);
      b.isDummy = !aggressive;
      b.dummyBaseX = x;
      b.strafeDir = moving ? 1 : 0;
    });
  }

  private createBot(
    id: number,
    name: string,
    team: 'enemy' | 'ally',
    archetype: 'assault' | 'flanker' | 'sniper' | 'heavy',
    x: number,
    z: number
  ): BotActor {
    const colorByArch = {
      assault: { u: 0x7c2d12, v: 0x3b2a22, a: 0xf97316 },
      flanker: { u: 0x1e3a8a, v: 0x1e293b, a: 0x38bdf8 },
      sniper: { u: 0xcbd5e1, v: 0x334155, a: 0xeab308 },
      heavy: { u: 0x450a0a, v: 0x18181b, a: 0xef4444 },
    }[archetype];

    const rig = createCharacterRig({
      textures: this.textures,
      uniformColor: team === 'ally' ? 0x1d4ed8 : colorByArch.u,
      vestColor: team === 'ally' ? 0x1e293b : colorByArch.v,
      accentColor: team === 'ally' ? 0x38bdf8 : colorByArch.a,
      isEnemy: team === 'enemy',
      archetype,
    });

    const wId: WeaponId =
      archetype === 'sniper' ? 'awm_everest' : archetype === 'flanker' ? 'mp40_patan' : archetype === 'heavy' ? 'gorkha_ak' : 'm4_mustang';
    rig.setWeaponVisual(WEAPONS[wId].category, 'olive');

    const y = groundHeightAt(x, z);
    rig.root.position.set(x, y, z);
    this.scene.add(rig.root);

    const maxHp = archetype === 'heavy' ? 220 : 200;
    const bot: BotActor = {
      id,
      name,
      team,
      archetype,
      rig,
      x,
      y,
      z,
      yaw: Math.atan2(this.playerX - x, this.playerZ - z),
      hp: maxHp,
      maxHp,
      armorHp: archetype === 'heavy' ? 110 : 60,
      armorLevel: archetype === 'heavy' ? 3 : 1,
      alive: true,
      koTimer: 0,
      weaponId: wId,
      fireCd: 1.0 + Math.random() * 1.5,
      strafeDir: Math.random() > 0.5 ? 1 : -1,
      wallCd: 2.2 + Math.random() * 2.8,
      aiTimer: 0,
      patrolX: x,
      patrolZ: z,
      gaitPhase: Math.random() * 6,
      flashTimer: 0,
    };
    this.bots.push(bot);
    return bot;
  }

  private spawnLootDrops(): void {
    const spots: { x: number; z: number; kind: LootDrop['kind']; w?: WeaponId }[] = [
      { x: -4.5, z: 12, kind: 'weapon', w: 'gorkha_ak' },
      { x: 5.2, z: 11, kind: 'weapon', w: 'mp40_patan' },
      { x: -9, z: 9, kind: 'wall' },
      { x: 9, z: 8, kind: 'medkit' },
      { x: -48, z: 42, kind: 'weapon', w: 'awm_everest' },
      { x: 52, z: 44, kind: 'weapon', w: 'm1887_terai' },
      { x: 18, z: -42, kind: 'armor' },
      { x: -4, z: -72, kind: 'weapon', w: 'crossbow' },
    ];
    spots.forEach((s, i) => {
      const g = new THREE.Group();
      const color =
        s.kind === 'weapon' ? 0xf59e0b : s.kind === 'medkit' ? 0x22c55e : s.kind === 'wall' ? 0x06b6d4 : 0xa855f7;
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.36, 0.68),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.45, roughness: 0.3, metalness: 0.5 })
      );
      crate.position.y = 0.25;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.55, 0.72, 16),
        new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      g.add(crate, ring);
      const y = groundHeightAt(s.x, s.z);
      g.position.set(s.x, y, s.z);
      this.scene.add(g);
      this.loot.push({ id: i, mesh: g, x: s.x, y, z: s.z, kind: s.kind, weaponId: s.w, picked: false });
    });
  }

  public buyClashWeapon(weaponId: WeaponId): void {
    const def = WEAPONS[weaponId];
    if (this.mode !== 'clash' || this.clashCredits < def.cost) return;
    this.clashCredits -= def.cost;
    this.slots[0] = { weaponId, ammo: def.magSize, reserve: def.magSize * 4 };
    this.activeSlot = 0;
    this.playerRig.setWeaponVisual(def.category, this.settings.selectedSkinId);
    this.audio.playReload();
    this.emitHud();
  }

  public buyClashSupply(item: 'wall' | 'grenade' | 'armor'): void {
    const cost = item === 'wall' ? 300 : item === 'grenade' ? 250 : 400;
    if (this.mode !== 'clash' || this.clashCredits < cost) return;
    this.clashCredits -= cost;
    if (item === 'wall') this.wallCount += 2;
    else if (item === 'grenade') this.grenadeCount += 1;
    else {
      this.armorLevel = Math.min(3, this.armorLevel + 1);
      this.armorHp = 100;
    }
    this.audio.playReload();
    this.emitHud();
  }

  public triggerWaveReveal(): void {
    this.waveRevealTimer = 1.15;
    this.world.waveRevealRing.visible = true;
    this.world.waveRevealRing.position.set(this.playerX, this.playerY + 0.14, this.playerZ);
    this.world.waveRevealRing.scale.setScalar(0.5);
    this.audio.playBarrierWall();
  }

  public pause(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    document.body.dataset.state = 'paused';
    document.exitPointerLock?.();
    this.keys.clear();
    this.mouseFireHeld = false;
    this.hudFireHeld = false;
    this.emitHud();
  }

  public resume(): void {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.emitHud();
  }

  public returnToTitle(): void {
    this.phase = 'title';
    document.body.dataset.state = 'title';
    document.exitPointerLock?.();
    this.keys.clear();
    this.mouseFireHeld = false;
    this.hudFireHeld = false;
    this.parachuteMesh.visible = false;
    this.world.clashLockBox.visible = false;
    this.world.trainingPortalA.visible = false;
    this.world.trainingPortalB.visible = false;
    this.world.trainingBuyCrate.visible = false;
    this.spawnShowcaseActors();
    this.emitHud();
  }

  public setButtonFire(held: boolean): void {
    this.hudFireHeld = held;
    if (held) this.tryFire();
  }

  public setVirtualMove(x: number, y: number): void {
    this.virtualMoveX = clamp(Number.isFinite(x) ? x : 0, -1, 1);
    this.virtualMoveY = clamp(Number.isFinite(y) ? y : 0, -1, 1);
  }

  public addLookDelta(dx: number, dy: number): void {
    if (this.phase !== 'playing') return;
    const sens = this.settings.sensitivity;
    const wep = WEAPONS[this.slots[this.activeSlot]?.weaponId || 'm4_mustang'];
    const scopeSens =
      wep.category === 'SNIPER'
        ? sens.sniper
        : wep.scopeZoom > 2
        ? sens.scope4x
        : this.isAds
        ? sens.redDot
        : sens.general;
    this.camYaw -= dx * (scopeSens / 100) * 0.0032;
    this.camPitch = clamp(
      this.camPitch + applyDragToHeadshotCurve(dy, sens.general, scopeSens, this.isAds),
      -0.78,
      0.68
    );
  }

  private pollGamepad(dt: number): void {
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : null;
    const pad = pads ? Array.from(pads).find((p) => p && p.connected) : null;
    if (!pad) {
      this.gamepadMoveX = 0;
      this.gamepadMoveY = 0;
      if (this.gamepadFireHeld) {
        this.gamepadFireHeld = false;
        this.hudFireHeld = false;
      }
      return;
    }

    this.gamepadMoveX = applyGamepadDeadzone(pad.axes[0] ?? 0, 0.18);
    // Invert screen Y so pushing left stick up yields positive forward movement
    this.gamepadMoveY = -applyGamepadDeadzone(pad.axes[1] ?? 0, 0.18);

    const lookX = applyGamepadDeadzone(pad.axes[2] ?? 0, 0.18);
    const lookY = applyGamepadDeadzone(pad.axes[3] ?? 0, 0.18);
    if (lookX !== 0 || lookY !== 0) {
      const rate = 640 * dt;
      this.addLookDelta(lookX * rate, lookY * rate * 0.72);
    }

    const pressed = (i: number) => Boolean(pad.buttons[i]?.pressed || (pad.buttons[i]?.value ?? 0) > 0.45);
    const justPressed = (i: number) => pressed(i) && !this.gamepadPrevBtns[i];

    const rtHeld = pressed(7);
    if (rtHeld !== this.gamepadFireHeld) {
      this.gamepadFireHeld = rtHeld;
      this.setButtonFire(rtHeld);
    }
    if (justPressed(6)) this.triggerAction('ads'); // LT
    if (justPressed(0)) this.triggerAction('jump'); // A
    if (justPressed(1)) this.triggerAction('crouch'); // B
    if (justPressed(2)) this.triggerAction('reload'); // X
    if (justPressed(3)) {
      const nextSlot = (this.activeSlot + 1) % Math.max(1, this.slots.length);
      this.triggerAction(nextSlot === 0 ? 'slot0' : nextSlot === 1 ? 'slot1' : 'slot2');
    } // Y
    if (justPressed(4)) this.triggerAction('wall'); // LB
    if (justPressed(5)) this.triggerAction('skill'); // RB
    if (justPressed(10)) this.triggerAction('sprint'); // L3
    if (justPressed(9)) this.pause(); // Start

    this.gamepadPrevBtns = pad.buttons.map((_, i) => pressed(i));
  }

  public triggerAction(action: 'jump' | 'crouch' | 'prone' | 'reload' | 'wall' | 'grenade' | 'medkit' | 'inhaler' | 'skill' | 'ads' | 'sprint' | 'interact' | 'slot0' | 'slot1' | 'slot2' | 'flick180'): void {
    this.audio.unlock();
    if (this.phase !== 'playing') return;
    switch (action) {
      case 'jump':
        if (this.stance === 'plane') {
          this.ejectFromPlane();
          break;
        }
        this.jumpBufferTimer = 0.14;
        if (this.stance === 'crouch' || this.stance === 'prone') this.stance = 'stand';
        break;
      case 'crouch':
        this.stance = this.stance === 'crouch' ? 'stand' : 'crouch';
        break;
      case 'prone':
        this.stance = this.stance === 'prone' ? 'stand' : 'prone';
        break;
      case 'reload':
        this.startReload();
        break;
      case 'wall':
        this.deployBarrierWall();
        break;
      case 'grenade':
        this.throwGrenade();
        break;
      case 'medkit':
        this.useMedkit();
        break;
      case 'inhaler':
        this.useInhaler();
        break;
      case 'skill':
        this.activateHeroSkill();
        break;
      case 'ads':
        this.isAds = !this.isAds;
        break;
      case 'sprint':
        this.isSprinting = !this.isSprinting;
        break;
      case 'interact':
        this.tryInteract();
        break;
      case 'slot0':
        this.switchSlot(0);
        break;
      case 'slot1':
        this.switchSlot(1);
        break;
      case 'slot2':
        this.switchSlot(2);
        break;
      case 'flick180':
        this.camYaw += Math.PI;
        this.playerYaw = this.camYaw;
        break;
    }
    this.emitHud();
  }

  private switchSlot(idx: number): void {
    if (idx < 0 || idx >= this.slots.length) return;
    if (idx !== this.activeSlot) {
      this.weaponSwitchTimer = 0.32;
    }
    this.activeSlot = idx;
    this.reloading = false; // Free Fire cancelable reload!
    this.reloadTimer = 0;
    const def = WEAPONS[this.slots[idx].weaponId];
    this.playerRig.setWeaponVisual(def.category, this.settings.selectedSkinId);
    if (def.category === 'MELEE') this.isAds = false;
  }

  private startReload(): void {
    const slot = this.slots[this.activeSlot];
    const def = WEAPONS[slot.weaponId];
    if (this.reloading || def.category === 'MELEE' || slot.ammo >= def.magSize || slot.reserve <= 0) return;
    this.reloading = true;
    const heroReloadMult = this.settings.selectedHeroId === 'bikram' && (def.category === 'AR' || def.category === 'SMG') ? 0.85 : 1.0;
    this.reloadTimer = def.reloadTime * heroReloadMult;
    this.audio.playReload();
  }

  private deployBarrierWall(): void {
    if (this.wallCount <= 0 || this.inVehicle !== 'none') return;
    const infWalls = this.mode === 'training' || (this.mode === 'custom' && this.settings.customRoom.unlimitedWalls);
    if (!infWalls) this.wallCount--;
    const heroMaxHp = this.settings.selectedHeroId === 'maya' ? 520 : 400;
    const mesh = createBarrierWallMesh(this.settings.selectedGlooSkinId, this.textures);
    const fwdX = Math.sin(this.camYaw);
    const fwdZ = Math.cos(this.camYaw);
    const wx = this.playerX + fwdX * 1.5;
    const wz = this.playerZ + fwdZ * 1.5;
    const wy = groundHeightAt(wx, wz);
    mesh.position.set(wx, wy, wz);
    mesh.rotation.y = this.camYaw + Math.PI;
    this.scene.add(mesh);
    this.walls.push({ mesh, x: wx, y: wy, z: wz, yaw: this.camYaw, hp: heroMaxHp, maxHp: heroMaxHp, owner: 'player' });
    this.audio.playBarrierWall();
    this.callbacks.onMissionEvent('walls_placed', 1);
  }

  private throwGrenade(): void {
    if (this.grenadeCount <= 0) return;
    if (this.mode !== 'training') this.grenadeCount--;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.45, metalness: 0.6 })
    );
    const dir = new THREE.Vector3(Math.sin(this.camYaw), -Math.sin(this.camPitch) + 0.35, Math.cos(this.camYaw)).normalize();
    mesh.position.set(this.playerX, this.playerY + 1.5, this.playerZ);
    this.scene.add(mesh);
    this.grenades.push({ mesh, pos: mesh.position, vel: dir.multiplyScalar(20), fuse: 1.9 });
  }

  private useMedkit(): void {
    if (this.medkitCount <= 0 || this.hp >= this.maxHp) return;
    this.medkitCount--;
    const amt = Math.min(this.maxHp - this.hp, 75);
    this.hp += amt;
    this.audio.playHeal();
    this.pushPopup(50, 44, amt, 'heal');
  }

  private useInhaler(): void {
    if (this.inhalerCount <= 0) return;
    this.inhalerCount--;
    this.hp = Math.min(this.maxHp, this.hp + 25);
    this.ep = Math.min(this.maxEp, this.ep + 55);
    this.audio.playHeal();
    this.pushPopup(50, 40, 25, 'heal');
  }

  private activateHeroSkill(): void {
    if (this.skillCooldown > 0) return;
    const hero = HEROES.find((h) => h.id === this.settings.selectedHeroId) || HEROES[0];
    this.skillCooldown = hero.activeSkill.cooldown || 20;
    this.skillActiveTimer = 6.0;
    if (hero.id === 'maya') {
      this.hp = Math.min(this.maxHp, this.hp + 45);
      this.armorHp = Math.min(this.maxArmorHp, this.armorHp + 35);
      this.pushPopup(50, 42, 45, 'heal');
    } else if (hero.id === 'aarav') {
      this.ep = Math.min(this.maxEp, this.ep + 25);
    }
    this.audio.playHeal();
  }

  private tryInteract(): void {
    if (this.stance === 'plane') {
      this.ejectFromPlane();
      return;
    }
    if (this.inVehicle !== 'none') {
      this.inVehicle = 'none';
      this.stance = 'stand';
      this.vehicleSpeed = 0;
      this.playerX += 2.2;
      this.playerY = groundHeightAt(this.playerX, this.playerZ);
      this.playerRig.root.visible = true;
      return;
    }
    if (this.activeZipIndex >= 0) {
      this.activeZipIndex = -1;
      this.stance = 'stand';
      return;
    }
    // Check Jeep / Tempo
    const dJeep = Math.hypot(this.playerX - this.world.jeepObj.position.x, this.playerZ - this.world.jeepObj.position.z);
    if (dJeep < 4.5) {
      this.inVehicle = 'jeep';
      this.stance = 'vehicle';
      this.playerRig.root.visible = false;
      return;
    }
    const dTempo = Math.hypot(this.playerX - this.world.tempoObj.position.x, this.playerZ - this.world.tempoObj.position.z);
    if (dTempo < 4.2) {
      this.inVehicle = 'tempo';
      this.stance = 'vehicle';
      this.playerRig.root.visible = false;
      return;
    }
    // Training Ground Teleport Portals & Buy Crate
    if (this.mode === 'training') {
      const pA = this.world.trainingPortalA.position;
      const pB = this.world.trainingPortalB.position;
      if (Math.hypot(this.playerX - pA.x, this.playerZ - pA.z) < 2.6) {
        this.playerX = pB.x + 2.5;
        this.playerZ = pB.z + 2.5;
        this.playerY = groundHeightAt(this.playerX, this.playerZ);
        this.triggerWaveReveal();
        return;
      }
      if (Math.hypot(this.playerX - pB.x, this.playerZ - pB.z) < 2.6) {
        this.playerX = pA.x - 2.5;
        this.playerZ = pA.z;
        this.playerY = groundHeightAt(this.playerX, this.playerZ);
        this.triggerWaveReveal();
        return;
      }
      const bc = this.world.trainingBuyCrate.position;
      if (Math.hypot(this.playerX - bc.x, this.playerZ - bc.z) < 3.2) {
        const cycleIds: WeaponId[] = ['scar_annapurna', 'gorkha_ak', 'ump_pokhara', 'awm_everest', 'm1014_chitwan', 'deagle_durbar'];
        const pick = cycleIds[this.trainingCrateCycle % cycleIds.length];
        this.trainingCrateCycle++;
        const def = WEAPONS[pick];
        this.slots[0] = { weaponId: pick, ammo: def.magSize, reserve: 999 };
        this.activeSlot = 0;
        this.wallCount = 99;
        this.grenadeCount = 99;
        this.playerRig.setWeaponVisual(def.category, this.settings.selectedSkinId);
        this.audio.playReload();
        this.triggerWaveReveal();
        return;
      }
    }
    // Check Ziplines
    for (let i = 0; i < this.world.ziplines.length; i++) {
      const z = this.world.ziplines[i];
      if (Math.hypot(this.playerX - z.start.x, this.playerZ - z.start.z) < 4.5) {
        this.activeZipIndex = i;
        this.zipProgress = 0;
        this.stance = 'zipline';
        this.callbacks.onMissionEvent('zipline', 1);
        return;
      }
    }
    // Check Airdrop
    const dDrop = Math.hypot(this.playerX - this.world.airdropObj.position.x, this.playerZ - this.world.airdropObj.position.z);
    if (dDrop < 4.5 && !this.airdropLooted) {
      this.airdropLooted = true;
      this.armorLevel = 4;
      this.armorHp = 100;
      this.maxArmorHp = 100;
      this.wallCount += 4;
      this.medkitCount += 2;
      this.slots[1] = { weaponId: 'awm_everest', ammo: 5, reserve: 30 };
      this.audio.playHeal();
      this.pushPopup(50, 38, 100, 'heal');
    }
  }

  private tryFire(): void {
    if (this.phase !== 'playing' || this.reloading || this.fireCooldown > 0 || this.inVehicle !== 'none' || this.stance === 'plane') return;
    const slot = this.slots[this.activeSlot];
    const def = WEAPONS[slot.weaponId];
    const isMeleeLike = def.category === 'MELEE' || def.category === 'BROOM';
    if (!isMeleeLike && slot.ammo <= 0) {
      this.startReload();
      return;
    }

    const rateBonus = this.skillActiveTimer > 0 && this.settings.selectedHeroId === 'bikram' ? 1.15 : 1.0;
    this.fireCooldown = 1 / (def.fireRate * rateBonus);
    const infAmmo = this.mode === 'training' || (this.mode === 'custom' && this.settings.customRoom.unlimitedAmmo);
    if (!isMeleeLike && !infAmmo) {
      slot.ammo = Math.max(0, slot.ammo - 1);
    }

    this.recoilKick = 1.0;
    this.muzzleTimer = 0.055;
    this.playerRig.muzzleFlash.visible = !isMeleeLike && def.category !== 'SLINGSHOT';
    this.trauma = Math.min(1, this.trauma + (def.category === 'SNIPER' ? 0.38 : def.category === 'SHOTGUN' ? 0.3 : 0.1));
    this.audio.playShot(def.category, 1.0, 0, 0);

    // Heat-glow ramp for rapid firearms & 3-hit Nepali Khukuri/Kucho combo escalation
    if (!isMeleeLike && def.category !== 'SLINGSHOT') {
      this.weaponHeat = Math.min(1, this.weaponHeat + 0.12);
    } else if (isMeleeLike) {
      this.khukuriComboReset = 1.45;
      this.khukuriCombo = this.khukuriCombo === 3 ? 1 : ((this.khukuriCombo + 1) as 1 | 2 | 3);
    }

    // Subtle upward recoil pitch kick
    this.camPitch = clamp(this.camPitch - def.recoilPitch * (this.isAds ? 0.55 : 0.85), -0.82, 0.72);

    // Shoot from camera center crosshair ray (exact TPS feel)
    _rayOrigin.copy(this.camera.position);
    this.camera.getWorldDirection(_rayDir).normalize();

    const pellets = def.pellets;
    for (let p = 0; p < pellets; p++) {
      const spread = (this.isAds ? def.adsSpread : def.spread) * (this.skillActiveTimer > 0 ? 0.65 : 1);
      _v2.copy(_rayDir);
      _v2.x += (Math.random() - 0.5) * spread;
      _v2.y += (Math.random() - 0.5) * spread;
      _v2.z += (Math.random() - 0.5) * spread;
      _v2.normalize();

      // Check closest hit against bots & barrier walls
      let hitBot: BotActor | null = null;
      let hitHead = false;
      let hitDist = def.range;
      const hitPoint = _v3.copy(_rayOrigin).addScaledVector(_v2, def.range);

      for (const b of this.bots) {
        if (!b.alive || b.team === 'ally') continue;
        // Head sphere center (generous crisp Free Fire headshot feel)
        const headX = b.x;
        const headY = b.y + 1.66;
        const headZ = b.z;
        const toHead = _v1.set(headX - _rayOrigin.x, headY - _rayOrigin.y, headZ - _rayOrigin.z);
        const projH = toHead.dot(_v2);
        if (projH > 1.2 && projH < hitDist) {
          const perpSq = toHead.lengthSq() - projH * projH;
          if (perpSq <= 0.34 * 0.34) {
            hitDist = projH;
            hitBot = b;
            hitHead = true;
            hitPoint.copy(_rayOrigin).addScaledVector(_v2, projH);
            continue;
          }
        }
        // Body cylinder check
        const bodyY = b.y + 1.0;
        const toBody = _v1.set(b.x - _rayOrigin.x, bodyY - _rayOrigin.y, b.z - _rayOrigin.z);
        const projB = toBody.dot(_v2);
        if (projB > 1.2 && projB < hitDist) {
          const perpSq = toBody.lengthSq() - projB * projB;
          if (perpSq <= 0.55 * 0.55) {
            hitDist = projB;
            hitBot = b;
            hitHead = false;
            hitPoint.copy(_rayOrigin).addScaledVector(_v2, projB);
          }
        }
      }

      // Draw crisp pooled tracer beam styled with active Evo Max skin color!
      if (def.category !== 'MELEE' && def.category !== 'BROOM' && p === 0) {
        const startPos = _v1.set(this.playerX, this.playerY + 1.45, this.playerZ);
        const eqSkin = WEAPON_SKINS.find((s) => s.id === this.settings.selectedSkinId);
        this.spawnTracer(startPos, hitPoint, hitHead ? 0xef4444 : eqSkin?.tracerHex ?? 0xfff7ed);
      }

      // Check closest hit against bots & Nepali wildlife
      if (hitBot) {
        this.spawnSparks(hitPoint, hitHead ? 0xef4444 : 0xffffff, hitHead ? 10 : 5);
        const bonusPen = this.settings.selectedHeroId === 'dolma' && (def.category === 'SNIPER' || def.category === 'CROSSBOW') ? 0.12 : 0;
        const bonusHead = this.settings.selectedHeroId === 'bikram' ? 0.1 : 0;
        const effectiveDef =
          def.category === 'MELEE' ? { ...def, damage: computeKhukuriComboDamage(this.khukuriCombo) } : def;
        const res = computeBallisticDamage({
          weapon: effectiveDef,
          distance: hitDist,
          isHeadshot: hitHead,
          targetHp: hitBot.hp,
          targetArmorHp: hitBot.armorHp,
          targetArmorLevel: hitBot.armorLevel,
          bonusArmorPen: bonusPen,
          bonusHeadshotMult: bonusHead,
        });

        hitBot.hp = hitBot.isDummy && res.remainingHp <= 0 ? hitBot.maxHp : res.remainingHp;
        hitBot.armorHp = res.remainingArmor;
        hitBot.flashTimer = 0.08;
        this.damageDealt += res.hpDamage;
        this.recentHits.push({ time: this.totalTime, dmg: res.hpDamage });
        if (hitHead) {
          this.callbacks.onMissionEvent('headshot_dmg', res.hpDamage);
        }

        // Crisp White body damage numbers / crisp Red headshot numbers!
        _projVec.set(hitBot.x, hitBot.y + (hitHead ? 1.95 : 1.35), hitBot.z).project(this.camera);
        const sx = (_projVec.x * 0.5 + 0.5) * 100 + (Math.random() - 0.5) * 3;
        const sy = (-_projVec.y * 0.5 + 0.5) * 100 + (Math.random() - 0.5) * 3;
        this.pushPopup(
          sx,
          sy,
          res.hpDamage,
          res.isHeadshot ? 'headshot' : 'body'
        );

        if (!hitBot.isDummy && res.remainingHp <= 0) {
          this.handleBotEliminated(hitBot, def.name, hitHead);
        } else if (hitHead) {
          this.hitMarkerKind = 'head';
          this.hitMarkerTimer = 0.2;
          this.hitstopTimer = 0.032;
          this.audio.playHitMarker('head');
        } else if (res.isArmorBreak) {
          this.hitMarkerKind = 'body';
          this.hitMarkerTimer = 0.16;
          this.audio.playHitMarker('armor');
        } else {
          this.hitMarkerKind = 'body';
          this.hitMarkerTimer = 0.14;
          this.audio.playHitMarker('body');
        }
        // Trigger localized Nepali hit-reaction dialogue bark via arbiter
        this.maybeSpeakNepaliReaction(hitBot.name, res.remainingHp / hitBot.maxHp);
      } else {
        // Check hit against roaming Nepali wildlife (Village Chickens, Tiger, Bear, Elephant)
        for (const w of this.wildlife) {
          if (!w.alive) continue;
          const toW = _v1.set(w.x - _rayOrigin.x, w.y + w.height * 0.55 - _rayOrigin.y, w.z - _rayOrigin.z);
          const projW = toW.dot(_v2);
          if (projW > 1.0 && projW < hitDist) {
            const perpSq = toW.lengthSq() - projW * projW;
            if (perpSq <= w.hitRadius * w.hitRadius) {
              const wDmg = Math.round(def.damage * (def.category === 'MELEE' ? 1.25 : 1.0));
              w.hp = Math.max(0, w.hp - wDmg);
              this.spawnSparks(hitPoint.copy(_rayOrigin).addScaledVector(_v2, projW), 0xf97316, 6);
              _projVec.set(w.x, w.y + w.height + 0.3, w.z).project(this.camera);
              this.pushPopup((_projVec.x * 0.5 + 0.5) * 100, (-_projVec.y * 0.5 + 0.5) * 100, wDmg, 'body');
              this.audio.playHitMarker('body');
              if (w.hp <= 0) {
                w.alive = false;
                w.root.rotation.z = Math.PI * 0.48; // limp ragdoll topple
                this.killFeed.unshift({
                  id: this.nextKillId++,
                  killer: 'YOU',
                  victim: w.name,
                  weapon: def.name,
                  headshot: false,
                  time: this.totalTime,
                });
                if (this.killFeed.length > 4) this.killFeed.pop();
              } else {
                w.yaw = Math.atan2(this.playerX - w.x, this.playerZ - w.z);
              }
              break;
            }
          }
        }
      }
    }

    if (slot.ammo <= 0 && def.category !== 'MELEE' && def.category !== 'BROOM') {
      this.startReload();
    }
  }

  private handleBotEliminated(bot: BotActor, weaponName: string, isHeadshot: boolean): void {
    bot.alive = false;
    bot.koTimer = 0.55;
    this.kills++;
    if (isHeadshot) this.headshots++;
    this.hitMarkerKind = 'kill';
    this.hitMarkerTimer = 0.35;
    this.hitstopTimer = 0.055;
    this.audio.playHitMarker('kill');
    this.callbacks.onMissionEvent('kills', 1);
    if (getBiomeName(bot.x, bot.z) === 'Kathmandu Durbar') {
      this.callbacks.onMissionEvent('durbar_kills', 1);
    }
    this.killFeed.unshift({
      id: this.nextKillId++,
      killer: 'YOU',
      victim: bot.name,
      weapon: weaponName,
      headshot: isHeadshot,
      time: this.totalTime,
    });
    if (this.killFeed.length > 4) this.killFeed.pop();

    if (this.mode === 'clash') {
      this.clashCredits += 450;
    }

    // Check victory condition!
    const enemiesLeft = this.bots.filter((b) => b.team === 'enemy' && b.alive).length;
    if (this.mode === 'br' && enemiesLeft === 0) {
      this.finishMatch(true, 1);
    } else if (this.mode === 'clash' && enemiesLeft === 0) {
      this.clashPlayerWins++;
      this.clashRound++;
      if (this.clashPlayerWins >= 4) {
        this.finishMatch(true, 1);
      } else {
        this.clashCredits += 1400;
        this.startClashRound();
      }
    } else if (this.mode === 'lonewolf' && enemiesLeft === 0) {
      this.clashPlayerWins++;
      this.clashRound++;
      if (this.clashPlayerWins >= 5) {
        this.finishMatch(true, 1);
      } else {
        this.startLoneWolfRound();
      }
    }
  }

  private finishMatch(won: boolean, place: number): void {
    if (this.summarySent) return;
    this.summarySent = true;
    this.victory = won;
    this.placement = place;
    this.phase = 'gameover';
    document.body.dataset.state = 'gameover';
    document.exitPointerLock?.();
    if (won) this.audio.playVictoryFanfare();
    if (this.kills > this.bestKills) this.bestKills = this.kills;
    if (won) this.callbacks.onMissionEvent('wins', 1);
    const reward = calculateMatchRewards({
      victory: won,
      kills: this.kills,
      headshots: this.headshots,
      damageDealt: this.damageDealt,
    });
    const rankProgress = computeRankPointDelta({
      victory: won,
      placement: place,
      kills: this.kills,
      headshots: this.headshots,
    });
    this.callbacks.onMatchEnd({
      victory: won,
      mode: this.mode,
      placement: place,
      totalPlayers: this.mode === 'br' ? 12 : this.mode === 'clash' ? 8 : this.mode === 'custom' ? this.settings.customRoom.botCount + 1 : 1,
      kills: this.kills,
      headshots: this.headshots,
      damageDealt: this.damageDealt,
      survivalTime: this.matchElapsed,
      bestKills: this.bestKills,
      goldEarned: reward.gold,
      xpEarned: rankProgress.xp,
      rankDelta: this.settings.rankedMode && (this.mode === 'br' || this.mode === 'clash') ? rankProgress.rp : 0,
    });
    this.emitHud();
  }

  private pushPopup(x: number, y: number, amount: number, kind: DamagePopup['kind']): void {
    this.damagePopups.push({
      id: this.nextPopupId++,
      x: clamp(x, 12, 88),
      y: clamp(y, 12, 84),
      amount: Math.round(amount),
      kind,
    });
    if (this.damagePopups.length > 14) this.damagePopups.shift();
  }

  private spawnTracer(a: THREE.Vector3, b: THREE.Vector3, colorHex: number): void {
    const dist = a.distanceTo(b);
    if (dist < 0.5) return;
    for (const tr of this.tracers) {
      if (tr.life > 0) continue;
      tr.life = 0.065;
      tr.mesh.visible = true;
      tr.mesh.scale.set(1, 1, Math.min(dist, 42));
      (tr.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
      tr.mesh.position.copy(a).lerp(b, 0.5);
      tr.mesh.lookAt(b);
      return;
    }
  }

  private spawnSparks(pos: THREE.Vector3, colorHex: number, count: number): void {
    let spawned = 0;
    for (const s of this.sparks) {
      if (s.life > 0) continue;
      s.mesh.position.copy(pos);
      s.mesh.visible = true;
      (s.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
      s.vel.set((Math.random() - 0.5) * 8, 2 + Math.random() * 5, (Math.random() - 0.5) * 8);
      s.life = 0.24 + Math.random() * 0.14;
      spawned++;
      if (spawned >= count) break;
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    this.totalTime += rawDt;

    // Sim-level hitstop freeze (camera shake & particles keep animating smoothly)
    const simDt = this.hitstopTimer > 0 ? 0 : rawDt;
    if (this.hitstopTimer > 0) this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);

    this.world.update(this.totalTime, rawDt);
    this.updateWeather(rawDt);
    this.updateEffects(rawDt);

    if (this.phase === 'title') {
      this.updateLobbyShowcase(rawDt);
      this.audio.tickMusic(rawDt, false);
    } else if (this.phase === 'playing') {
      this.pollGamepad(rawDt);
      this.updateGameplay(simDt, rawDt);
      this.updateWildlife(simDt);
      // Cool weapon heat-glow & expire Khukuri combo / dialogue barks cleanly
      this.weaponHeat = Math.max(0, this.weaponHeat - rawDt * 0.36);
      this.playerRig.setWeaponHeat?.(this.weaponHeat);
      if (this.khukuriComboReset > 0) {
        this.khukuriComboReset = Math.max(0, this.khukuriComboReset - rawDt);
        if (this.khukuriComboReset <= 0) this.khukuriCombo = 1;
      }
      if (this.dialogueBarks.length > 0) {
        this.dialogueBarks = this.dialogueBarks.filter((b) => b.expiresAt > this.totalTime);
      }
      this.audio.tickMusic(rawDt, true);
      this.audio.tickAmbiance(
        rawDt,
        Math.hypot(this.playerX, this.playerZ - 4) < 34 ||
          Math.hypot(this.playerX + 10.2, this.playerZ + 9.8) < 28 ||
          Math.hypot(this.playerX + 52, this.playerZ - 44) < 36,
        this.settings.weather
      );
    }

    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // EMA Adaptive Resolution Scaling (locks frame pacing to 60 FPS mobile / 120 FPS PC)
    this.emaFrameMs = this.emaFrameMs * 0.92 + rawDt * 1000 * 0.08;
    if (!this.isSoftwareGl && this.settings.dynamicScaling && this.phase === 'playing') {
      this.scaleCheckAccum += rawDt;
      if (this.scaleCheckAccum >= 0.85) {
        this.scaleCheckAccum = 0;
        const nextScale = computeAdaptiveScale(this.dynamicScale, this.emaFrameMs, this.settings.targetFps);
        if (Math.abs(nextScale - this.dynamicScale) >= 0.01) {
          this.dynamicScale = nextScale;
          const baseDpr = Math.min(window.devicePixelRatio || 1, 2);
          const scaleMult =
            this.settings.upscaler === 'dlss'
              ? 0.78
              : this.settings.upscaler === 'fsr'
              ? 0.85
              : this.settings.upscaler === 'xess'
              ? 0.9
              : 1.0;
          this.renderer.setPixelRatio(Math.max(0.65, baseDpr * scaleMult * this.dynamicScale));
        }
      }
    }

    this.hudEmitAccum += rawDt;
    if (this.hudEmitAccum >= 0.1) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    this.scheduleNextFrame();
  }

  private updateLobbyShowcase(dt: number): void {
    // Free Fire 3D Character Lobby framing: closer hero showcase showing sculpted face, eyes & emotes
    // with majestic Durbar Pagoda & snowy Everest peaks soaring behind!
    const sway = Math.sin(this.totalTime * 0.42) * 0.24;
    _v1.set(sway, 1.84, 18.85);
    this.currentCamPos.lerp(_v1, 1 - Math.exp(-5 * dt));
    _v2.set(0, 1.38, 12.2);
    this.currentCamLook.lerp(_v2, 1 - Math.exp(-5 * dt));
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 45, 5, dt);
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentCamLook);

    this.playerRig.root.position.set(0, 0.22, 15);
    this.playerRig.root.rotation.y = THREE.MathUtils.damp(this.playerRig.root.rotation.y, this.lobbyYaw, 10, dt);
    this.playerRig.animateEmote(this.lobbyEmote, this.totalTime);

    // Subtle idle breathing on squad mates
    this.lobbySquadRigs.forEach((rig, idx) => {
      if (rig.root.visible) {
        rig.animateEmote(idx === 1 ? 'ready' : 'idle', this.totalTime + idx * 1.1);
      }
    });
  }

  private updateWeather(dt: number): void {
    // Gently float ambient golden dust motes & incense embers
    for (let i = 0; i < this.dustPositions.length; i += 3) {
      this.dustPositions[i + 1] += 0.28 * dt;
      this.dustPositions[i] += Math.sin(this.totalTime * 0.6 + i) * 0.18 * dt;
      if (this.dustPositions[i + 1] > 14.5) {
        this.dustPositions[i] = this.playerX + (Math.random() - 0.5) * 44;
        this.dustPositions[i + 1] = 0.6;
        this.dustPositions[i + 2] = this.playerZ + (Math.random() - 0.5) * 44;
      }
    }
    this.dustPoints.geometry.attributes.position.needsUpdate = true;

    if (this.rainLines.visible) {
      for (let i = 0; i < this.rainPositions.length; i += 6) {
        this.rainPositions[i + 1] -= 34 * dt;
        this.rainPositions[i] -= 4.5 * dt;
        if (this.rainPositions[i + 1] < 0) {
          this.rainPositions[i] = this.playerX + (Math.random() - 0.5) * 76;
          this.rainPositions[i + 1] = this.playerY + 24 + Math.random() * 14;
          this.rainPositions[i + 2] = this.playerZ + (Math.random() - 0.5) * 76;
        }
        this.rainPositions[i + 3] = this.rainPositions[i] - 0.25;
        this.rainPositions[i + 4] = this.rainPositions[i + 1] - 1.55;
        this.rainPositions[i + 5] = this.rainPositions[i + 2];
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }

    if (this.weatherPoints.visible) {
      for (let i = 0; i < this.weatherPositions.length; i += 3) {
        this.weatherPositions[i + 1] -= 3.2 * dt;
        this.weatherPositions[i] += Math.sin(this.totalTime + i) * 0.8 * dt;
        if (this.weatherPositions[i + 1] < 0) {
          this.weatherPositions[i] = this.playerX + (Math.random() - 0.5) * 85;
          this.weatherPositions[i + 1] = this.playerY + 26 + Math.random() * 12;
          this.weatherPositions[i + 2] = this.playerZ + (Math.random() - 0.5) * 85;
        }
      }
      this.weatherPoints.geometry.attributes.position.needsUpdate = true;
    }
  }

  private updateEffects(dt: number): void {
    if (this.trauma > 0) this.trauma = Math.max(0, this.trauma - dt * 2.6);
    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) this.playerRig.muzzleFlash.visible = false;
    }
    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer -= dt;
      if (this.hitMarkerTimer <= 0) this.hitMarkerKind = 'none';
    }
    this.recoilKick = Math.max(0, this.recoilKick - dt * 8.5);

    for (const tr of this.tracers) {
      if (tr.life <= 0) continue;
      tr.life -= dt;
      if (tr.life <= 0) tr.mesh.visible = false;
    }

    for (const s of this.sparks) {
      if (s.life <= 0) continue;
      s.life -= dt;
      s.vel.y -= 18 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      if (s.life <= 0) s.mesh.visible = false;
    }

    // Expire old kill feed & popups
    this.killFeed = this.killFeed.filter((k) => this.totalTime - k.time < 6.0);
    this.recentHits = this.recentHits.filter((h) => this.totalTime - h.time < 3.0);
  }

  private updateGameplay(dt: number, rawDt: number): void {
    if (dt <= 0) return;
    this.matchElapsed += dt;
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.weaponSwitchTimer > 0) this.weaponSwitchTimer = Math.max(0, this.weaponSwitchTimer - dt);
    if (this.skillCooldown > 0) this.skillCooldown = Math.max(0, this.skillCooldown - dt);
    if (this.skillActiveTimer > 0) this.skillActiveTimer = Math.max(0, this.skillActiveTimer - dt);
    if (this.clashBuyPhase > 0) this.clashBuyPhase = Math.max(0, this.clashBuyPhase - dt);
    this.world.clashLockBox.visible = this.mode === 'clash' && this.clashBuyPhase > 0;
    if (this.waveRevealTimer > 0) {
      this.waveRevealTimer = Math.max(0, this.waveRevealTimer - dt);
      const t = 1 - this.waveRevealTimer / 1.15;
      this.world.waveRevealRing.scale.setScalar(1 + t * 28);
      (this.world.waveRevealRing.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
      if (this.waveRevealTimer <= 0) this.world.waveRevealRing.visible = false;
    }

    // Reload progress
    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.reloading = false;
        const slot = this.slots[this.activeSlot];
        const def = WEAPONS[slot.weaponId];
        const need = def.magSize - slot.ammo;
        const take = Math.min(need, slot.reserve);
        slot.ammo += take;
        slot.reserve -= take;
      }
    }

    // Continuous EP -> HP regen
    this.epTickAccum += dt;
    if (this.epTickAccum >= 1.2) {
      this.epTickAccum = 0;
      if (this.ep > 0 && this.hp < this.maxHp) {
        const conv = this.settings.selectedHeroId === 'maya' ? 4 : 2;
        const take = Math.min(conv, this.ep, this.maxHp - this.hp);
        this.ep -= take;
        this.hp += take;
      }
    }

    // Firing held
    if ((this.mouseFireHeld || this.hudFireHeld) && this.stance !== 'parachute' && this.stance !== 'plane') {
      this.tryFire();
    }

    // Ambient cruise for C-130 dropship when player isn't riding it
    if (this.stance !== 'plane') {
      const orbitT = (this.totalTime * 0.032) % 1;
      const ox = THREE.MathUtils.lerp(-140, 140, orbitT);
      const oz = -65 + Math.sin(this.totalTime * 0.08) * 18;
      this.world.dropPlane.position.set(ox, 62, oz);
      this.world.dropPlane.rotation.y = Math.PI / 2;
      this.world.dropPlane.rotation.z = 0;
    }

    // Movement modes
    if (this.stance === 'plane') {
      this.planeProgress += dt * 0.036;
      this.positionPlaneAndPlayer();
      if (this.planeProgress >= 0.94) {
        this.ejectFromPlane();
      }
    } else if (this.stance === 'parachute') {
      this.parachuteAlt -= 8.4 * dt;
      const keyMoveX = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
      const keyMoveF = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
      const moveX = clamp(keyMoveX + this.virtualMoveX + this.gamepadMoveX, -1, 1);
      const moveF = clamp(keyMoveF + this.virtualMoveY + this.gamepadMoveY, -1, 1);
      this.playerX = clamp(this.playerX + (Math.sin(this.camYaw) * moveF - Math.cos(this.camYaw) * moveX) * 14.5 * dt, -WORLD_RADIUS + 8, WORLD_RADIUS - 8);
      this.playerZ = clamp(this.playerZ + (Math.cos(this.camYaw) * moveF + Math.sin(this.camYaw) * moveX) * 14.5 * dt, -WORLD_RADIUS + 8, WORLD_RADIUS - 8);
      this.playerY = groundHeightAt(this.playerX, this.playerZ) + Math.max(0, this.parachuteAlt);
      if (this.parachuteAlt <= 0.15) {
        this.stance = 'stand';
        this.parachuteAlt = 0;
        this.parachuteMesh.visible = false;
      }
    } else if (this.activeZipIndex >= 0) {
      const zip = this.world.ziplines[this.activeZipIndex];
      this.zipProgress += dt * 0.42;
      const t = clamp(this.zipProgress, 0, 1);
      this.playerX = THREE.MathUtils.lerp(zip.start.x, zip.end.x, t);
      this.playerY = THREE.MathUtils.lerp(zip.start.y, zip.end.y, t) - 0.6;
      this.playerZ = THREE.MathUtils.lerp(zip.start.z, zip.end.z, t);
      if (t >= 1) {
        this.activeZipIndex = -1;
        this.stance = 'stand';
        this.playerY = groundHeightAt(this.playerX, this.playerZ);
      }
    } else if (this.inVehicle !== 'none') {
      const veh = this.inVehicle === 'jeep' ? this.world.jeepObj : this.world.tempoObj;
      const keyFwd = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
      const keySteer = (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) - (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0);
      const fwd = clamp(keyFwd + this.virtualMoveY + this.gamepadMoveY, -1, 1);
      const steer = clamp(keySteer - this.virtualMoveX - this.gamepadMoveX, -1, 1);
      const maxSpd = this.inVehicle === 'jeep' ? 19 : 14;
      this.vehicleSpeed = THREE.MathUtils.damp(this.vehicleSpeed, fwd * maxSpd, 3.2, dt);
      if (Math.abs(this.vehicleSpeed) > 0.3) {
        veh.rotation.y += steer * 1.9 * dt * Math.sign(this.vehicleSpeed);
      }
      const nextX = clamp(veh.position.x + Math.sin(veh.rotation.y) * this.vehicleSpeed * dt, -WORLD_RADIUS + 8, WORLD_RADIUS - 8);
      const nextZ = clamp(veh.position.z + Math.cos(veh.rotation.y) * this.vehicleSpeed * dt, -WORLD_RADIUS + 8, WORLD_RADIUS - 8);
      const dist = Math.hypot(nextX - veh.position.x, nextZ - veh.position.z);
      veh.position.x = nextX;
      veh.position.z = nextZ;
      veh.position.y = groundHeightAt(nextX, nextZ);
      this.playerX = nextX;
      this.playerY = veh.position.y;
      this.playerZ = nextZ;
      this.camYaw = THREE.MathUtils.damp(this.camYaw, veh.rotation.y, 2.5, dt);
      this.vehicleDistAccum += dist;
      if (this.vehicleDistAccum >= 25) {
        this.callbacks.onMissionEvent('vehicle_dist', Math.round(this.vehicleDistAccum));
        this.vehicleDistAccum = 0;
      }
    } else {
      // Standard Free Fire TPS Locomotion
      const keyR = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
      const keyF = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
      const inputR = clamp(keyR + this.virtualMoveX + this.gamepadMoveX, -1, 1);
      const inputF = clamp(keyF + this.virtualMoveY + this.gamepadMoveY, -1, 1);

      const moveLen = Math.hypot(inputR, inputF);
      const sprintKey = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.isSprinting;
      const wepDef = WEAPONS[this.slots[this.activeSlot].weaponId];
      const skillMult = this.skillActiveTimer > 0 && this.settings.selectedHeroId === 'aarav' ? 1.25 : 1.0;
      const inWaterBody = isInPhewaLake(this.playerX, this.playerZ) || isInLumbiniPond(this.playerX, this.playerZ);
      const waterSurfaceY = isInLumbiniPond(this.playerX, this.playerZ) ? 0.56 : WATER_LEVEL;
      const wading = computeWaterWading(groundHeightAt(this.playerX, this.playerZ), waterSurfaceY, inWaterBody);
      this.inWater = wading.inWater;
      this.waterDepth = wading.depth;

      const baseSpeed = this.stance === 'prone' ? 3.2 : this.stance === 'crouch' ? 5.2 : sprintKey && moveLen > 0 ? 10.6 : 7.4;
      const speed = baseSpeed * wepDef.moveSpeedMult * skillMult * wading.speedMult;

      if (moveLen > 0.01) {
        const nf = inputF / moveLen;
        const nr = inputR / moveLen;
        const fwdX = Math.sin(this.camYaw);
        const fwdZ = Math.cos(this.camYaw);
        const rightX = -Math.cos(this.camYaw);
        const rightZ = Math.sin(this.camYaw);
        const dx = (fwdX * nf + rightX * nr) * speed * dt;
        const dz = (fwdZ * nf + rightZ * nr) * speed * dt;

        const targetX = clamp(this.playerX + dx, -WORLD_RADIUS + 6, WORLD_RADIUS - 6);
        const targetZ = clamp(this.playerZ + dz, -WORLD_RADIUS + 6, WORLD_RADIUS - 6);
        const slid = this.resolveEntityCollision(targetX, this.playerY, targetZ, 0.58);
        this.playerX = clamp(slid.x, -WORLD_RADIUS + 6, WORLD_RADIUS - 6);
        this.playerZ = clamp(slid.z, -WORLD_RADIUS + 6, WORLD_RADIUS - 6);

        this.gaitPhase += speed * dt * 1.6;
        this.footstepAccum += speed * dt;
        if (this.onGround && this.footstepAccum > 2.8) {
          this.footstepAccum = 0;
          const surface = wading.inWater
            ? 'water'
            : this.playerY > 14
            ? 'snow'
            : Math.hypot(this.playerX, this.playerZ - 4) < 28
            ? 'stone'
            : 'grass';
          this.audio.playFootstep(surface);
          if (wading.inWater) {
            _v1.set(this.playerX, waterSurfaceY + 0.08, this.playerZ);
            this.spawnSparks(_v1, 0xbae6fd, 5);
          }
        }
      }

      // Face camera direction smoothly while aiming/moving
      this.playerYaw = this.camYaw;

      // Jump with coyote time & buffering
      if (this.onGround) this.coyoteTimer = 0.1;
      else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

      if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
        this.playerVy = 8.4;
        this.onGround = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
      }

      // Tactical dodge roll impulse with solid AABB sliding
      if (this.dodgeTimer > 0) {
        this.dodgeTimer -= dt;
        const dx = this.dodgeDirX * 13.5 * dt;
        const dz = this.dodgeDirZ * 13.5 * dt;
        const targetX = clamp(this.playerX + dx, -WORLD_RADIUS + 6, WORLD_RADIUS - 6);
        const targetZ = clamp(this.playerZ + dz, -WORLD_RADIUS + 6, WORLD_RADIUS - 6);
        const slid = this.resolveEntityCollision(targetX, this.playerY, targetZ, 0.58);
        this.playerX = clamp(slid.x, -WORLD_RADIUS + 6, WORLD_RADIUS - 6);
        this.playerZ = clamp(slid.z, -WORLD_RADIUS + 6, WORLD_RADIUS - 6);
      }

      const groundY = wading.groundY;
      this.playerVy -= 22 * dt;
      this.playerY += this.playerVy * dt;
      if (this.playerY <= groundY) {
        if (!this.wasOnGround && this.playerVy < -3) this.landSquash = 0.16;
        this.playerY = groundY;
        this.playerVy = 0;
        this.onGround = true;
      }
      this.wasOnGround = this.onGround;
      this.landSquash = THREE.MathUtils.damp(this.landSquash, 0, 12, dt);

      const sqY = 1 - this.landSquash;
      const sqXZ = 1 + this.landSquash * 0.5;
      this.playerRig.bodyPivot.scale.set(sqXZ, sqY, sqXZ);

      const switchProg = this.weaponSwitchTimer > 0 ? 1 - this.weaponSwitchTimer / 0.32 : 0;
      this.playerRig.animateGait(
        this.gaitPhase,
        moveLen > 0.01 ? (sprintKey ? 1.15 : 0.85) : 0.05,
        this.dodgeTimer > 0 ? 'crouch' : this.stance,
        this.recoilKick,
        -this.camPitch * 0.65,
        switchProg
      );
    }

    // Clash Squad 5-second Spawn Lock Box: keep player inside spawn zone until countdown finishes!
    if (this.mode === 'clash' && this.clashBuyPhase > 0 && this.inVehicle === 'none') {
      this.playerX = clamp(this.playerX, -10, 6);
      this.playerZ = clamp(this.playerZ, 13, 25);
    }

    // Update player transform
    this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.root.rotation.y = this.playerYaw;

    // Smart auto-pickup loot
    for (const l of this.loot) {
      if (l.picked) continue;
      l.mesh.rotation.y += dt * 1.4;
      if (Math.hypot(this.playerX - l.x, this.playerZ - l.z) < 2.2) {
        l.picked = true;
        l.mesh.visible = false;
        if (l.kind === 'medkit') this.medkitCount++;
        else if (l.kind === 'wall') this.wallCount += 2;
        else if (l.kind === 'armor') {
          this.armorLevel = 3;
          this.armorHp = 100;
        } else if (l.kind === 'weapon' && l.weaponId) {
          this.slots[0] = { weaponId: l.weaponId, ammo: WEAPONS[l.weaponId].magSize, reserve: WEAPONS[l.weaponId].magSize * 4 };
          this.activeSlot = 0;
          this.playerRig.setWeaponVisual(WEAPONS[l.weaponId].category, this.settings.selectedSkinId);
        }
        this.audio.playReload();
      }
    }

    // Update grenades
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuse -= dt;
      g.vel.y -= 20 * dt;
      g.pos.addScaledVector(g.vel, dt);
      const gy = groundHeightAt(g.pos.x, g.pos.z) + 0.18;
      if (g.pos.y < gy) {
        g.pos.y = gy;
        g.vel.y *= -0.35;
        g.vel.x *= 0.65;
        g.vel.z *= 0.65;
      }
      if (g.fuse <= 0) {
        this.audio.playExplosion();
        this.trauma = Math.min(1, this.trauma + 0.65);
        this.spawnSparks(g.pos, 0xf97316, 18);
        for (const b of this.bots) {
          if (!b.alive || b.team === 'ally') continue;
          const d = Math.hypot(b.x - g.pos.x, b.z - g.pos.z);
          if (d < 9.5) {
            const dmg = Math.round(160 * (1 - d / 10));
            b.hp = Math.max(0, b.hp - dmg);
            this.damageDealt += dmg;
            if (b.hp <= 0 && !b.isDummy) this.handleBotEliminated(b, 'Frag Grenade', false);
          }
        }
        this.scene.remove(g.mesh);
        this.grenades.splice(i, 1);
      }
    }

    // Update Himalayan Blizzard safe zone (Battle Royale)
    if (this.mode === 'br') {
      const zone = evaluateZoneAtTime(this.matchElapsed);
      this.world.zoneWallMesh.scale.set(Math.max(0.5, zone.radius), 1, Math.max(0.5, zone.radius));
      this.world.zoneRingMesh.scale.set(Math.max(0.5, zone.radius), Math.max(0.5, zone.radius), 1);
      const distFromCenter = Math.hypot(this.playerX, this.playerZ);
      if (distFromCenter > zone.radius) {
        this.zoneDamageAccum += dt;
        if (this.zoneDamageAccum >= 1.0) {
          this.zoneDamageAccum = 0;
          const reduce = this.settings.selectedHeroId === 'dolma' ? 0.75 : this.settings.selectedHeroId === 'aarav' ? 0.8 : 1.0;
          this.hp = Math.max(0, this.hp - zone.dps * reduce);
          if (this.hp <= 0) this.finishMatch(false, this.bots.filter((b) => b.alive).length + 1);
        }
      }
    } else {
      this.world.zoneWallMesh.scale.set(122, 1, 122);
      this.world.zoneRingMesh.scale.set(122, 122, 1);
    }

    // Update AI bots
    this.updateBots(dt);

    // Contextual interact prompt
    this.contextPrompt = null;
    if (this.inVehicle !== 'none') {
      this.contextPrompt = '[E] Exit Vehicle';
    } else if (this.activeZipIndex >= 0) {
      this.contextPrompt = '[E] Release Zipline';
    } else if (Math.hypot(this.playerX - this.world.jeepObj.position.x, this.playerZ - this.world.jeepObj.position.z) < 4.5) {
      this.contextPrompt = '[E] Drive 4x4 Jeep';
    } else if (Math.hypot(this.playerX - this.world.tempoObj.position.x, this.playerZ - this.world.tempoObj.position.z) < 4.2) {
      this.contextPrompt = '[E] Drive Nepali Tempo';
    } else if (!this.airdropLooted && Math.hypot(this.playerX - this.world.airdropObj.position.x, this.playerZ - this.world.airdropObj.position.z) < 4.5) {
      this.contextPrompt = '[E] Loot Nepal Airdrop';
    } else if (this.mode === 'training' && Math.hypot(this.playerX - this.world.trainingPortalA.position.x, this.playerZ - this.world.trainingPortalA.position.z) < 2.6) {
      this.contextPrompt = '[E] Teleport -> Swayambhu Arena';
    } else if (this.mode === 'training' && Math.hypot(this.playerX - this.world.trainingPortalB.position.x, this.playerZ - this.world.trainingPortalB.position.z) < 2.6) {
      this.contextPrompt = '[E] Teleport -> Durbar Range';
    } else if (this.mode === 'training' && Math.hypot(this.playerX - this.world.trainingBuyCrate.position.x, this.playerZ - this.world.trainingBuyCrate.position.z) < 3.2) {
      this.contextPrompt = '[E] Buy Crate (Swap Gun / Refill Walls)';
    } else {
      for (const z of this.world.ziplines) {
        if (Math.hypot(this.playerX - z.start.x, this.playerZ - z.start.z) < 4.5) {
          this.contextPrompt = `[E] Ride Zipline (${z.label})`;
          break;
        }
      }
    }

    // Update Camera: aerial dropship chase camera in 'plane', else PUBG/Free Fire right-shoulder TPS
    if (this.stance === 'plane') {
      const dir = _v3.subVectors(this.planeEnd, this.planeStart).normalize();
      _v1.set(
        this.playerX - dir.x * 38 - dir.z * 14,
        this.playerY + 12.5,
        this.playerZ - dir.z * 38 + dir.x * 14
      );
      this.currentCamPos.lerp(_v1, 1 - Math.exp(-6 * rawDt));
      _v2.set(this.playerX + dir.x * 20, this.playerY - 10, this.playerZ + dir.z * 20);
      this.currentCamLook.lerp(_v2, 1 - Math.exp(-6 * rawDt));
      this.currentFov = THREE.MathUtils.damp(this.currentFov, 66, 5, rawDt);
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
      this.camera.position.copy(this.currentCamPos);
      this.camera.lookAt(this.currentCamLook);
      return;
    }

    const wep = WEAPONS[this.slots[this.activeSlot].weaponId];
    const targetFov = this.isAds ? Math.max(18, this.settings.fov / wep.scopeZoom) : this.settings.fov + (this.isSprinting ? 4 : 0);
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 12, rawDt);
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();

    const camDist = this.inVehicle !== 'none' ? 7.8 : this.stance === 'parachute' ? 6.8 : this.isAds ? 1.45 : 4.2;
    const baseRight = this.inVehicle !== 'none' ? 0 : this.stance === 'parachute' ? 0 : this.isAds ? 0.56 : 0.92;
    const rightOffset = baseRight + (this.inVehicle === 'none' ? this.peekLean * 0.62 : 0);
    const heightOffset = this.stance === 'prone' ? 0.85 : this.stance === 'crouch' ? 1.25 : this.inVehicle !== 'none' ? 2.8 : this.stance === 'parachute' ? 2.6 : 1.76;

    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    const cosP = Math.cos(this.camPitch);
    const sinP = Math.sin(this.camPitch);

    const anchorX = this.playerX - cosY * rightOffset;
    const anchorY = this.playerY + heightOffset;
    const anchorZ = this.playerZ + sinY * rightOffset;

    const desiredX = anchorX - sinY * cosP * camDist;
    const desiredY = Math.max(groundHeightAt(anchorX - sinY * cosP * camDist, anchorZ - cosY * cosP * camDist) + 0.6, anchorY + sinP * camDist);
    const desiredZ = anchorZ - cosY * cosP * camDist;

    // Camera wall collision pull-in
    _rayOrigin.set(anchorX, anchorY, anchorZ);
    _rayDir.set(desiredX - anchorX, desiredY - anchorY, desiredZ - anchorZ).normalize();
    _raycaster.set(_rayOrigin, _rayDir);
    _raycaster.far = camDist;
    const hits = _raycaster.intersectObjects(this.world.raycastMeshes, true);
    let safeDist = camDist;
    if (hits.length > 0 && hits[0].distance < camDist - 0.3) {
      safeDist = Math.max(0.8, hits[0].distance - 0.25);
    }

    _v1.set(
      anchorX - sinY * cosP * safeDist,
      Math.max(groundHeightAt(anchorX, anchorZ) + 0.5, anchorY + sinP * safeDist),
      anchorZ - cosY * cosP * safeDist
    );
    this.currentCamPos.lerp(_v1, 1 - Math.exp(-16 * rawDt));

    const lookAhead = 22;
    _v2.set(
      anchorX + sinY * cosP * lookAhead,
      anchorY - sinP * lookAhead,
      anchorZ + cosY * cosP * lookAhead
    );
    this.currentCamLook.copy(_v2);

    // Trauma rotational shake
    const shake = this.trauma * this.trauma * 0.22;
    this.camera.position.copy(this.currentCamPos);
    if (shake > 0.002) {
      this.camera.position.x += (Math.random() - 0.5) * shake;
      this.camera.position.y += (Math.random() - 0.5) * shake;
    }
    this.camera.lookAt(this.currentCamLook);
  }

  private updateBots(dt: number): void {
    for (const b of this.bots) {
      if (b.flashTimer > 0) {
        b.flashTimer -= dt;
        b.rig.setFlash(b.flashTimer > 0 ? 1 : 0);
      }
      if (!b.alive) {
        if (b.koTimer > 0) {
          b.koTimer -= dt;
          b.rig.bodyPivot.rotation.x = Math.min(Math.PI / 2, (0.55 - b.koTimer) * 3.2);
          if (b.koTimer <= 0) b.rig.root.visible = false;
        }
        continue;
      }

      if (b.isDummy) {
        if (b.strafeDir !== 0 && b.dummyBaseX !== undefined) {
          b.x = b.dummyBaseX + Math.sin(this.totalTime * 1.4 + b.id) * 4.5;
          b.y = groundHeightAt(b.x, b.z);
          b.gaitPhase += dt * 5;
          b.rig.animateGait(b.gaitPhase, 0.7, 'stand', 0);
        }
        b.yaw = Math.atan2(this.playerX - b.x, this.playerZ - b.z);
        b.rig.root.position.set(b.x, b.y, b.z);
        b.rig.root.rotation.y = b.yaw;
        continue;
      }

      // FIX "ALL ENEMIES ATTACK ME ONLY":
      // In Battle Royale enemies fight EACH OTHER (free-for-all)!
      // In Clash Squad allies actively target & fight enemies!
      let targetX = this.playerX;
      let targetY = this.playerY;
      let targetZ = this.playerZ;
      let targetBot: BotActor | null = null;
      let bestDist = b.team === 'enemy' ? Math.hypot(this.playerX - b.x, this.playerZ - b.z) : Infinity;

      // Never lock onto player while player is flying high inside C-130 plane
      if (b.team === 'enemy' && this.stance === 'plane') {
        bestDist = Infinity;
      }

      // Check rival bots (BR free-for-all infighting + Clash ally vs enemy!)
      for (const other of this.bots) {
        if (!other.alive || other.id === b.id || other.isDummy) continue;
        const isHostile =
          this.mode === 'br' ? true : other.team !== b.team;
        if (!isHostile) continue;
        const od = Math.hypot(other.x - b.x, other.z - b.z);
        // Fair weighting: slightly prefer nearest enemy bot over dogpiling player
        const score = od * (b.team === 'enemy' && this.mode === 'br' ? 0.85 : 1.0);
        if (score < bestDist) {
          bestDist = score;
          targetBot = other;
          targetX = other.x;
          targetY = other.y;
          targetZ = other.z;
        }
      }

      const dx = targetX - b.x;
      const dz = targetZ - b.z;
      const dist = Math.hypot(dx, dz);
      b.yaw = Math.atan2(dx, dz);
      b.aiTimer -= dt;
      if (b.aiTimer <= 0) {
        b.aiTimer = 1.3 + Math.random() * 1.9;
        b.strafeDir = -b.strafeDir;
        b.isCrouching = Math.random() < (b.archetype === 'sniper' ? 0.55 : 0.28);
      }

      const desiredRange =
        b.archetype === 'sniper' ? 38 : b.archetype === 'flanker' ? 8 : b.archetype === 'heavy' ? 16 : 19;
      const baseSpeed = b.archetype === 'flanker' ? 7.0 : b.archetype === 'heavy' ? 4.0 : 5.3;
      const moveSpeed = b.isCrouching ? baseSpeed * 0.55 : baseSpeed;
      let moveAmt = 0;

      if (bestDist < 72 && this.matchElapsed > 2.2) {
        let vx = 0;
        let vz = 0;
        if (dist > desiredRange + 3) {
          vx += (dx / Math.max(0.1, dist)) * moveSpeed;
          vz += (dz / Math.max(0.1, dist)) * moveSpeed;
        } else if (dist < desiredRange - 4) {
          vx -= (dx / Math.max(0.1, dist)) * moveSpeed * 0.72;
          vz -= (dz / Math.max(0.1, dist)) * moveSpeed * 0.72;
        }
        const strafeBoost = b.archetype === 'flanker' ? 0.92 : 0.68;
        vx += (-dz / Math.max(1, dist)) * b.strafeDir * moveSpeed * strafeBoost;
        vz += (dx / Math.max(1, dist)) * b.strafeDir * moveSpeed * strafeBoost;

        b.wallCd = Math.max(0, (b.wallCd ?? 3) - dt);
        // Active Tactical AI: deploy real Gloo Wall defensively when wounded & engaged!
        if (b.hp < b.maxHp * 0.62 && b.wallCd <= 0 && dist < 44 && dist > 6 && this.walls.length < 18) {
          b.wallCd = 8.5 + Math.random() * 4.5;
          const wx = b.x + (dx / Math.max(1, dist)) * 1.9;
          const wz = b.z + (dz / Math.max(1, dist)) * 1.9;
          const wy = groundHeightAt(wx, wz);
          const skinPick = b.team === 'ally' ? 'default_cyan' : 'nepal_flag';
          const wMesh = createBarrierWallMesh(skinPick, this.textures);
          wMesh.position.set(wx, wy, wz);
          wMesh.rotation.y = b.yaw + Math.PI;
          this.scene.add(wMesh);
          this.walls.push({ mesh: wMesh, x: wx, y: wy, z: wz, yaw: b.yaw, hp: 280, maxHp: 280, owner: 'bot' });
          this.audio.playBarrierWall();
        }

        const nx = clamp(b.x + vx * dt, -WORLD_RADIUS + 8, WORLD_RADIUS - 8);
        const nz = clamp(b.z + vz * dt, -WORLD_RADIUS + 8, WORLD_RADIUS - 8);
        const slid = this.resolveEntityCollision(nx, b.y, nz, 0.58);
        b.x = clamp(slid.x, -WORLD_RADIUS + 8, WORLD_RADIUS - 8);
        b.z = clamp(slid.z, -WORLD_RADIUS + 8, WORLD_RADIUS - 8);
        const bInWater = isInPhewaLake(b.x, b.z) || isInLumbiniPond(b.x, b.z);
        const bSurfY = isInLumbiniPond(b.x, b.z) ? 0.56 : WATER_LEVEL;
        const bWade = computeWaterWading(groundHeightAt(b.x, b.z), bSurfY, bInWater);
        b.y = bWade.groundY;
        const sprinting = !b.isCrouching && dist > desiredRange + 6;
        moveAmt = b.isCrouching ? 0.65 : sprinting ? 1.1 : 0.92;
        b.gaitPhase += dt * moveSpeed * (sprinting ? 1.75 : 1.45) * bWade.speedMult;

        b.fireCd -= dt;
        if (b.fireCd <= 0 && dist < 58 && this.matchElapsed > 3.2) {
          b.fireCd = b.archetype === 'sniper' ? 2.2 : b.archetype === 'flanker' ? 0.58 : b.archetype === 'heavy' ? 0.78 : 0.95;
          const blocked = this.isBlockedByBarrierWall(b.x, b.z, targetX, targetZ);
          const distAcc = clamp(1 - dist / 78, 0.25, 0.95);
          const hitProb = (b.archetype === 'sniper' ? 0.52 : 0.42) * distAcc;

          const missAmt = Math.random() < hitProb && !blocked ? 0 : 1.4;
          _v1.set(b.x, b.y + (b.isCrouching ? 1.05 : 1.42), b.z);
          _v2.set(
            targetX + (Math.random() - 0.5) * missAmt,
            targetY + 1.25 + (Math.random() - 0.5) * missAmt * 0.6,
            targetZ + (Math.random() - 0.5) * missAmt
          );
          this.spawnTracer(_v1, _v2, b.team === 'ally' ? 0x38bdf8 : 0xf97316);
          const pDist = Math.hypot(this.playerX - b.x, this.playerZ - b.z);
          const relAngle = Math.atan2(b.x - this.playerX, b.z - this.playerZ) - this.camYaw;
          const pan = clamp(-Math.sin(relAngle), -1, 1);
          const delaySec = computeSpeedOfSoundDelay(pDist);
          this.audio.playShot(WEAPONS[b.weaponId].category, clamp(1 - pDist / 72, 0.08, 0.58), pan, delaySec);

          if (!blocked && Math.random() < hitProb) {
            const dmg = b.archetype === 'sniper' ? 22 : b.archetype === 'heavy' ? 14 : 9;
            if (targetBot) {
              targetBot.hp = Math.max(0, targetBot.hp - dmg);
              targetBot.flashTimer = 0.08;
              if (targetBot.hp <= 0) {
                targetBot.alive = false;
                targetBot.koTimer = 0.55;
                this.killFeed.unshift({
                  id: this.nextKillId++,
                  killer: b.name,
                  victim: targetBot.name,
                  weapon: WEAPONS[b.weaponId].name,
                  headshot: Math.random() < 0.25,
                  time: this.totalTime,
                });
                if (this.killFeed.length > 4) this.killFeed.pop();
                // Check if bot fight ended BR or Clash round!
                const enemiesLeft = this.bots.filter((e) => e.team === 'enemy' && e.alive).length;
                if (this.mode === 'br' && enemiesLeft === 0) {
                  this.finishMatch(true, 1);
                } else if (this.mode === 'clash' && enemiesLeft === 0) {
                  this.clashPlayerWins++;
                  this.clashRound++;
                  if (this.clashPlayerWins >= 4) this.finishMatch(true, 1);
                  else {
                    this.clashCredits += 1400;
                    this.startClashRound();
                  }
                }
              }
            } else {
              // Hitting the player
              this.hp = Math.max(0, this.hp - dmg);
              this.trauma = Math.min(1, this.trauma + 0.16);
              if (this.hp <= 0) {
                if (this.mode === 'lonewolf') {
                  this.clashEnemyWins++;
                  this.clashRound++;
                  if (this.clashEnemyWins >= 5) this.finishMatch(false, 2);
                  else this.startLoneWolfRound();
                } else {
                  this.finishMatch(false, this.bots.filter((o) => o.team === 'enemy' && o.alive).length + 1);
                }
              }
            }
          }
        }
      }

      b.rig.animateGait(b.gaitPhase, moveAmt, b.isCrouching ? 'crouch' : 'stand', 0);
      b.rig.root.position.set(b.x, b.y, b.z);
      b.rig.root.rotation.y = b.yaw;
    }
  }

  private isBlockedByBarrierWall(ax: number, az: number, bx: number, bz: number): boolean {
    for (const w of this.walls) {
      if (w.hp <= 0) continue;
      // Approximate wall shield blocking circle
      const dLine = Math.abs((bz - az) * w.x - (bx - ax) * w.z + bx * az - bz * ax) / Math.max(1, Math.hypot(bx - ax, bz - az));
      const dMid = Math.hypot(w.x - (ax + bx) * 0.5, w.z - (az + bz) * 0.5);
      if (dLine < 2.3 && dMid < Math.hypot(bx - ax, bz - az) * 0.55) {
        w.hp -= 12;
        if (w.hp <= 0) {
          this.scene.remove(w.mesh);
        }
        return true;
      }
    }
    return false;
  }

  private resolveEntityCollision(
    x: number,
    y: number,
    z: number,
    radius: number
  ): { x: number; z: number; collided: boolean } {
    const res = resolveCircleVsAabb(x, y, z, radius, this.world.colliders);
    let ox = res.x;
    let oz = res.z;
    let hit = res.collided;
    // Also slide cleanly against active deployed Gloo Walls (impenetrable barrier)
    for (let i = 0; i < this.walls.length; i++) {
      const w = this.walls[i];
      if (w.hp <= 0) continue;
      const dx = ox - w.x;
      const dz = oz - w.z;
      const dist = Math.hypot(dx, dz);
      const minD = radius + 1.15;
      if (dist < minD && dist > 0.001) {
        ox += (dx / dist) * (minD - dist);
        oz += (dz / dist) * (minD - dist);
        hit = true;
      }
    }
    // Rigid barriers on parked Jeep & Tempo vehicles (when player isn't driving them)
    if (this.inVehicle !== 'jeep') {
      const jx = ox - this.world.jeepObj.position.x;
      const jz = oz - this.world.jeepObj.position.z;
      const jd = Math.hypot(jx, jz);
      const minJ = radius + 2.0;
      if (jd < minJ && jd > 0.001) {
        ox += (jx / jd) * (minJ - jd);
        oz += (jz / jd) * (minJ - jd);
        hit = true;
      }
    }
    if (this.inVehicle !== 'tempo') {
      const tx = ox - this.world.tempoObj.position.x;
      const tz = oz - this.world.tempoObj.position.z;
      const td = Math.hypot(tx, tz);
      const minT = radius + 1.6;
      if (td < minT && td > 0.001) {
        ox += (tx / td) * (minT - td);
        oz += (tz / td) * (minT - td);
        hit = true;
      }
    }
    return { x: ox, z: oz, collided: hit };
  }

  private collidesWorld(x: number, y: number, z: number, radius: number): boolean {
    for (const c of this.world.colliders) {
      if (y + 1.2 < c.minY || y > c.maxY - 0.1) continue;
      if (x + radius > c.minX && x - radius < c.maxX && z + radius > c.minZ && z - radius < c.maxZ) {
        return true;
      }
    }
    return false;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.phase === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.startMatch(this.mode);
      }
      return;
    }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.phase === 'playing') this.pause();
      else if (this.phase === 'paused') this.resume();
      return;
    }
    if (this.phase !== 'playing') return;

    this.keys.add(e.code);
    if (e.code === 'Space') {
      e.preventDefault();
      if (this.stance === 'plane') {
        this.ejectFromPlane();
        return;
      }
      this.jumpBufferTimer = 0.14;
      if (this.stance === 'crouch' || this.stance === 'prone') this.stance = 'stand';
    } else if (e.code === 'KeyC') {
      this.stance = this.stance === 'crouch' ? 'stand' : 'crouch';
    } else if (e.code === 'KeyZ') {
      this.stance = this.stance === 'prone' ? 'stand' : 'prone';
    } else if (e.code === 'KeyR') {
      this.startReload();
    } else if (e.code === 'KeyQ') {
      this.deployBarrierWall();
    } else if (e.code === 'KeyG' || e.code === 'Digit4') {
      this.throwGrenade();
    } else if (e.code === 'KeyH' || e.code === 'Digit5') {
      this.useMedkit();
    } else if (e.code === 'Digit6') {
      this.useInhaler();
    } else if (e.code === 'KeyF') {
      this.activateHeroSkill();
    } else if (e.code === 'KeyE') {
      this.tryInteract();
    } else if (e.code === 'KeyX') {
      this.camYaw += Math.PI;
    } else if (e.code === 'AltLeft' || e.code === 'AltRight') {
      e.preventDefault();
      if (this.dodgeTimer <= 0 && this.onGround && this.inVehicle === 'none') {
        this.dodgeTimer = 0.28;
        this.dodgeDirX = Math.sin(this.camYaw);
        this.dodgeDirZ = Math.cos(this.camYaw);
      }
    } else if (e.code === 'KeyK') {
      this.peekLean = this.peekLean === -1 ? 0 : -1;
    } else if (e.code === 'KeyL') {
      this.peekLean = this.peekLean === 1 ? 0 : 1;
    } else if (e.code === 'Digit1') {
      this.switchSlot(0);
    } else if (e.code === 'Digit2') {
      this.switchSlot(1);
    } else if (e.code === 'Digit3' || e.code === 'KeyV') {
      this.switchSlot(2);
    } else if (e.code === 'KeyB') {
      this.triggerWaveReveal();
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handleMouseDown(e: MouseEvent): void {
    if (this.phase === 'title' && e.button === 0) {
      this.isDraggingLobby = true;
      this.lastPointerX = e.clientX;
      return;
    }
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    if (e.button === 2) {
      this.isAds = !this.isAds;
      return;
    }
    if (e.button === 0) {
      this.mouseFireHeld = true;
      this.isDraggingLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.tryFire();
      // Safely request pointer lock with cooldown & Promise rejection guard (prevents browser exit-lock errors)
      try {
        const cooldownOk = performance.now() - this.lastPointerLockExit > 1250;
        if (!this.isSoftwareGl && cooldownOk && document.pointerLockElement !== this.renderer.domElement) {
          const req = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
          if (req && typeof req.catch === 'function') {
            req.catch(() => {});
          }
        }
      } catch {
        // ignore pointer lock security/exit rejections
      }
    }
  }

  private handleMouseUp(e: MouseEvent): void {
    if (e.button === 0) {
      this.mouseFireHeld = false;
      this.isDraggingLook = false;
      this.isDraggingLobby = false;
    }
  }

  private handleMouseMove(e: MouseEvent): void {
    if (this.phase === 'title' && this.isDraggingLobby) {
      const dx = e.clientX - this.lastPointerX;
      this.lastPointerX = e.clientX;
      this.lobbyYaw += dx * 0.011;
      return;
    }
    if (this.phase !== 'playing') return;
    let dx = 0;
    let dy = 0;
    if (this.pointerLocked) {
      dx = e.movementX;
      dy = e.movementY;
    } else if (this.isDraggingLook) {
      dx = e.clientX - this.lastPointerX;
      dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    } else {
      return;
    }
    this.addLookDelta(dx, dy);
  }

  private emitHud(): void {
    const wepSlot = this.slots[this.activeSlot] || { weaponId: 'm4_mustang' as WeaponId, ammo: 30, reserve: 120 };
    const wepDef = WEAPONS[wepSlot.weaponId];
    const zone = evaluateZoneAtTime(this.matchElapsed);
    const recentDmg = this.recentHits.reduce((acc, h) => acc + h.dmg, 0);
    const enemiesAlive = this.bots.filter((b) => b.team === 'enemy' && b.alive).length;
    const hero = HEROES.find((h) => h.id === this.settings.selectedHeroId) || HEROES[0];

    const minimapEntities: MinimapEntity[] = [];
    for (const b of this.bots) {
      if (!b.alive) continue;
      if (b.team === 'enemy' && (this.mode !== 'br' || this.skillActiveTimer > 0 || Math.hypot(b.x - this.playerX, b.z - this.playerZ) < 42)) {
        minimapEntities.push({ x: b.x, z: b.z, kind: 'enemy' });
      } else if (b.team === 'ally') {
        minimapEntities.push({ x: b.x, z: b.z, kind: 'ally' });
      }
    }
    if (!this.airdropLooted) {
      minimapEntities.push({ x: this.world.airdropObj.position.x, z: this.world.airdropObj.position.z, kind: 'airdrop' });
    }
    minimapEntities.push({ x: this.world.jeepObj.position.x, z: this.world.jeepObj.position.z, kind: 'vehicle' });
    minimapEntities.push({ x: this.world.tempoObj.position.x, z: this.world.tempoObj.position.z, kind: 'vehicle' });
    for (const z of this.world.ziplines) {
      minimapEntities.push({ x: z.start.x, z: z.start.z, kind: 'zipline' });
    }

    this.callbacks.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      ep: Math.round(this.ep),
      maxEp: this.maxEp,
      armorHp: Math.round(this.armorHp),
      maxArmorHp: this.maxArmorHp,
      armorLevel: this.armorLevel,
      alive: this.mode === 'br' ? enemiesAlive + 1 : this.mode === 'clash' ? enemiesAlive + 1 : this.bots.length,
      totalPlayers: this.mode === 'br' ? 12 : this.mode === 'clash' ? 8 : this.bots.length,
      kills: this.kills,
      damageDealt: this.damageDealt,
      headshots: this.headshots,
      activeSlot: this.activeSlot,
      slots: this.slots.map((s) => ({ ...s })),
      reloading: this.reloading,
      reloadProgress: this.reloading ? clamp(1 - this.reloadTimer / wepDef.reloadTime, 0, 1) : 0,
      walls: this.wallCount,
      grenades: this.grenadeCount,
      medkits: this.medkitCount,
      inhalers: this.inhalersSafe(),
      skillCooldown: this.skillCooldown,
      skillMaxCooldown: hero.activeSkill.cooldown || 20,
      skillActive: this.skillActiveTimer > 0,
      stance: this.stance,
      isAds: this.isAds,
      isSprinting: this.isSprinting || this.keys.has('ShiftLeft'),
      inZone: this.mode !== 'br' || Math.hypot(this.playerX, this.playerZ) <= zone.radius,
      zonePhase: zone.phase,
      zoneTimer: zone.timeRemaining,
      zoneRadius: zone.radius,
      zoneCenterX: 0,
      zoneCenterZ: 0,
      playerX: this.playerX,
      playerY: this.playerY,
      playerZ: this.playerZ,
      playerYaw: this.camYaw,
      currentBiome: getBiomeName(this.playerX, this.playerZ),
      contextPrompt: this.contextPrompt,
      hitMarker: this.hitMarkerKind,
      dps: Math.round(recentDmg / 3),
      clashRound: this.clashRound,
      clashPlayerWins: this.clashPlayerWins,
      clashEnemyWins: this.clashEnemyWins,
      clashCredits: this.clashCredits,
      clashBuyPhase: this.clashBuyPhase,
      survivalTime: this.matchElapsed,
      victory: this.victory,
      placement: this.placement,
      bestKills: this.bestKills,
      damagePopups: [...this.damagePopups],
      dialogueBarks: [...this.dialogueBarks],
      killFeed: [...this.killFeed],
      minimapEntities,
      parachuteAlt: this.parachuteAlt,
      vehicleSpeed: Math.abs(Math.round(this.vehicleSpeed * 4.5)),
      vehicleName: this.inVehicle === 'jeep' ? '4x4 Himalayan Jeep' : this.inVehicle === 'tempo' ? 'Nepali Tempo' : '',
      vehicleFuel: Math.round(this.vehicleFuel),
      peekLean: this.peekLean,
      khukuriCombo: this.khukuriCombo,
      matchSeed: this.matchSeed,
      sunElevation: Math.round(this.sunElevation),
      sunAzimuth: Math.round(this.sunAzimuth),
      pointerLocked: this.pointerLocked,
      inWater: this.inWater,
      waterDepth: this.waterDepth,
    });
  }

  private spawnWildlife(): void {
    const spawns: { species: 'chicken' | 'tiger' | 'bear' | 'elephant'; x: number; z: number }[] = [
      { species: 'chicken', x: 52, z: 42 },
      { species: 'chicken', x: 55, z: 44 },
      { species: 'chicken', x: 48, z: 47 },
      { species: 'chicken', x: -16, z: 22 },
      { species: 'elephant', x: 38, z: 54 },
      { species: 'tiger', x: 34, z: 26 },
      { species: 'bear', x: -32, z: -40 },
    ];
    for (const s of spawns) {
      const y = groundHeightAt(s.x, s.z);
      const ent = createWildlifeEntity(s.species, s.x, y, s.z);
      this.scene.add(ent.root);
      this.wildlife.push(ent);
    }
  }

  private updateWildlife(dt: number): void {
    for (const w of this.wildlife) {
      if (!w.alive) continue;
      w.wanderTimer -= dt;
      const distP = Math.hypot(this.playerX - w.x, this.playerZ - w.z);
      if (w.hostile && distP < 14 && this.stance !== 'plane') {
        w.yaw = Math.atan2(this.playerX - w.x, this.playerZ - w.z);
        if (distP > 2.1) {
          w.x += Math.sin(w.yaw) * w.speed * dt;
          w.z += Math.cos(w.yaw) * w.speed * dt;
        } else {
          w.attackCooldown -= dt;
          if (w.attackCooldown <= 0) {
            w.attackCooldown = 1.4;
            this.hp = Math.max(0, this.hp - (w.species === 'tiger' ? 12 : 15));
            this.trauma = Math.min(1, this.trauma + 0.14);
          }
        }
      } else {
        if (w.wanderTimer <= 0) {
          w.wanderTimer = 2.5 + Math.random() * 4;
          const backHome = Math.hypot(w.x - w.homeX, w.z - w.homeZ) > 12;
          w.yaw = backHome ? Math.atan2(w.homeX - w.x, w.homeZ - w.z) : Math.random() * Math.PI * 2;
        }
        w.x += Math.sin(w.yaw) * w.speed * 0.45 * dt;
        w.z += Math.cos(w.yaw) * w.speed * 0.45 * dt;
      }
      w.y = groundHeightAt(w.x, w.z);
      w.root.position.set(w.x, w.y, w.z);
      w.root.rotation.y = w.yaw;
      if (w.species === 'chicken') {
        w.root.position.y += Math.abs(Math.sin(this.totalTime * 6.5 + w.homeX)) * 0.06;
      }
    }
  }

  private maybeSpeakNepaliReaction(speaker: string, hpRatio: number): void {
    const line = pickNepaliHitReaction(hpRatio, Math.random());
    if (!canArbiterSpeak(this.lastBarkTime, this.totalTime, this.lastBarkPriority, line.priority)) return;
    this.lastBarkTime = this.totalTime;
    this.lastBarkPriority = line.priority;
    this.dialogueBarks.push({
      id: this.nextBarkId++,
      romanized: line.romanized,
      devanagari: line.devanagari,
      speaker,
      priority: line.priority,
      expiresAt: this.totalTime + 2.0,
    });
    if (this.dialogueBarks.length > 2) this.dialogueBarks.shift();
  }

  private inhalersSafe(): number {
    return this.inhalerCount;
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('pointerlockerror', this.onPointerLockError);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.resizeObserver.disconnect();

    this.clearDynamicEntities();
    this.lobbySquadRigs.forEach((r) => {
      this.scene.remove(r.root);
      r.dispose();
    });
    this.lobbySquadRigs = [];
    this.playerRig.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.audio.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.dustPoints.geometry.dispose();
    (this.dustPoints.material as THREE.Material).dispose();
    this.weatherPoints.geometry.dispose();
    (this.weatherPoints.material as THREE.Material).dispose();
    this.rainLines.geometry.dispose();
    (this.rainLines.material as THREE.Material).dispose();
    this.tracerGeo.dispose();
    this.envRenderTarget?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
