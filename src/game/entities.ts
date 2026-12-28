import * as THREE from 'three';
import { GLOO_WALL_SKINS, WEAPON_SKINS } from './data';
import { ProceduralTexturePack } from './textures';
import { ChestPatchId, GlooWallSkinId, WeaponCategory, WeaponSkinId } from './types';

export type LobbyEmoteId =
  | 'idle'
  | 'namaste'
  | 'salute'
  | 'ready'
  | 'victory'
  | 'wave'
  | 'dance'
  | 'dab'
  | 'clap'
  | 'flex'
  | 'cheer'
  | 'bow'
  | 'shrug'
  | 'taunt'
  | 'sit'
  | 'pushup';

export const EMOTE_LIST: { id: LobbyEmoteId; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'namaste', label: 'Namaste' },
  { id: 'salute', label: 'Salute' },
  { id: 'ready', label: 'Ready' },
  { id: 'victory', label: 'Victory' },
  { id: 'wave', label: 'Wave' },
  { id: 'dance', label: 'Dance' },
  { id: 'dab', label: 'Dab' },
  { id: 'clap', label: 'Clap' },
  { id: 'flex', label: 'Flex' },
  { id: 'cheer', label: 'Cheer' },
  { id: 'bow', label: 'Bow' },
  { id: 'shrug', label: 'Shrug' },
  { id: 'taunt', label: 'Taunt' },
  { id: 'sit', label: 'Sit' },
  { id: 'pushup', label: 'Push-Up' },
];

export interface CharacterRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torsoPivot: THREE.Group;
  headGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearmPivot: THREE.Group;
  rightForearmPivot: THREE.Group;
  weaponPivot: THREE.Group;
  muzzleFlash: THREE.Mesh;
  contactShadow: THREE.Mesh;
  flashMeshes: THREE.MeshStandardMaterial[];
  setWeaponVisual: (category: WeaponCategory, skinId: WeaponSkinId) => void;
  setWeaponHeat?: (heat01: number) => void;
  setFacePhoto?: (dataUrl: string | null) => void;
  setChestPatch?: (patch: ChestPatchId) => void;
  setFlash: (amount: number) => void;
  resetPose: () => void;
  animateGait: (
    phase: number,
    speedNorm: number,
    stance: string,
    recoil: number,
    aimPitch?: number,
    switchProg?: number,
    unequipped?: boolean
  ) => void;
  animateEmote: (emote: LobbyEmoteId, time: number) => void;
  dispose: () => void;
}

export function createCharacterRig(params: {
  textures: ProceduralTexturePack;
  uniformColor: number;
  vestColor: number;
  accentColor: number;
  helmetColor?: number;
  visorColor?: number;
  isEnemy: boolean;
  archetype?: 'assault' | 'flanker' | 'sniper' | 'heavy';
  bodyType?: 'male' | 'female';
  skinId?: WeaponSkinId;
}): CharacterRig {
  const { textures, uniformColor, vestColor, accentColor, helmetColor, visorColor, isEnemy, archetype = 'assault', bodyType = 'male' } = params;
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const scaleMult = archetype === 'heavy' ? 1.1 : archetype === 'flanker' ? 0.96 : 1.0;
  if (bodyType === 'female') {
    bodyPivot.scale.set(scaleMult * 0.91, scaleMult * 0.96, scaleMult * 0.92);
  } else {
    bodyPivot.scale.setScalar(scaleMult);
  }

  const disposables: (THREE.BufferGeometry | THREE.Material)[] = [];
  const flashMeshes: THREE.MeshStandardMaterial[] = [];

  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    if (m instanceof THREE.MeshStandardMaterial) flashMeshes.push(m);
    return m;
  };
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };

  // High-craft PBR materials with normal maps & vivid outfit tinting
  const uniformMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: uniformColor,
      map: isEnemy ? textures.camoMap : null,
      normalMap: textures.camoNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughness: 0.68,
      metalness: 0.08,
    })
  );
  const vestMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: vestColor,
      normalMap: textures.camoNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.62,
      metalness: 0.2,
    })
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc58d63,
      roughness: 0.52,
      metalness: 0.02,
    })
  );
  const faceMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.faceMap,
      roughness: 0.54,
      metalness: 0.01,
    })
  );
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x181310,
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  const helmetMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: helmetColor ?? (archetype === 'sniper' ? 0xdbe4ee : archetype === 'heavy' ? 0x18202b : 0x2c3426),
      normalMap: textures.camoNormal,
      roughness: 0.34,
      metalness: 0.42,
    })
  );
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: isEnemy ? accentColor : 0x000000,
      emissiveIntensity: isEnemy ? 0.28 : 0,
      roughness: 0.3,
      metalness: 0.48,
    })
  );
  const bootMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1c1917,
      roughness: 0.68,
      metalness: 0.14,
    })
  );
  const darkMetal = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x161c24,
      roughness: 0.26,
      metalness: 0.86,
    })
  );
  const strapMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b352c,
      roughness: 0.82,
      metalness: 0.06,
    })
  );

  // Soft grounded contact shadow
  const shadowGeo = trackGeo(new THREE.CircleGeometry(0.68, 24));
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  disposables.push(shadowMat);
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.025;
  root.add(contactShadow);

  // =========================================================================
  // ANATOMICAL SCULPTED HUMAN LEGS (hip -> thigh -> knee -> calf -> curved boot)
  // =========================================================================
  const buildLeg = (side: number) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.145, 0.94, 0);
    const hip = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.112, 12, 10)), uniformMat);
    hip.scale.set(1.0, 1.1, 0.96);
    leg.add(hip);

    const thigh = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.098, 0.29, 8, 14)), uniformMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    leg.add(thigh);

    // Thigh tactical holster/pouch
    const pouch = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.036, 0.12, 4, 8)), vestMat);
    pouch.position.set(side * 0.105, -0.22, 0.0);
    leg.add(pouch);

    // Sculpted rounded knee pad
    const knee = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.072, 10, 8)), darkMetal);
    knee.scale.set(1.05, 1.0, 0.85);
    knee.position.set(0, -0.44, 0.075);
    leg.add(knee);

    const shin = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.078, 0.29, 8, 14)), uniformMat);
    shin.position.y = -0.64;
    shin.castShadow = true;
    leg.add(shin);

    // Curved realistic combat boot (ankle collar + rounded toe cap + lugged sole)
    const bootAnkle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.068, 0.074, 0.12, 12)), bootMat);
    bootAnkle.position.set(0, -0.82, 0.01);
    const bootToe = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.068, 0.13, 6, 12)), bootMat);
    bootToe.rotation.x = Math.PI / 2;
    bootToe.scale.set(1.08, 1.0, 0.82);
    bootToe.position.set(0, -0.875, 0.065);
    bootToe.castShadow = true;
    const sole = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.07, 0.15, 4, 10)), darkMetal);
    sole.rotation.x = Math.PI / 2;
    sole.scale.set(1.12, 1.0, 0.36);
    sole.position.set(0, -0.915, 0.062);
    leg.add(bootAnkle, bootToe, sole);
    return leg;
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  bodyPivot.add(leftLeg, rightLeg);

  // Sculpted Pelvis & Rounded Utility Belt
  const pelvis = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.145, 0.15, 8, 14)), uniformMat);
  pelvis.rotation.z = Math.PI / 2;
  pelvis.scale.set(1.0, 1.0, 0.78);
  pelvis.position.y = 0.95;
  bodyPivot.add(pelvis);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = 1.0;
  bodyPivot.add(torsoPivot);

  const belt = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.205, 0.215, 0.075, 18)), bootMat);
  belt.scale.set(1.06, 1.0, 0.68);
  belt.position.y = 0.04;
  torsoPivot.add(belt);
  const buckle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.075, 0.058, 0.03)), accentMat);
  buckle.position.set(0, 0.04, 0.148);
  torsoPivot.add(buckle);

  // Athletic Tapered Torso (curved waist -> broader chest -> rounded shoulder yoke)
  const waist = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.215, 0.185, 0.22, 18)), uniformMat);
  waist.scale.set(1.08, 1.0, 0.68);
  waist.position.y = 0.16;
  waist.castShadow = true;
  torsoPivot.add(waist);

  const chest = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.235, 0.215, 0.28, 20)), vestMat);
  chest.scale.set(1.12, 1.0, 0.72);
  chest.position.y = 0.36;
  chest.castShadow = true;
  chest.receiveShadow = true;
  torsoPivot.add(chest);

  // Curved shoulder yoke / trapezius blend
  const yoke = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.115, 0.34, 8, 14)), vestMat);
  yoke.rotation.z = Math.PI / 2;
  yoke.scale.set(0.85, 1.0, 1.15);
  yoke.position.y = 0.48;
  torsoPivot.add(yoke);

  // Realistic contoured tactical ballistic plate carrier + shoulder straps + MOLLE mag pouches
  const frontPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.29, 0.25, 0.052)), vestMat);
  frontPlate.position.set(0, 0.34, 0.145);
  frontPlate.castShadow = true;
  torsoPivot.add(frontPlate);
  const chestPatchMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: accentColor,
      map: isEnemy ? null : textures.nepalFlagMap,
      roughness: 0.42,
      metalness: 0.25,
    })
  );
  const chestPatch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.115, 0.068, 0.016)), chestPatchMat);
  chestPatch.position.set(0, 0.402, 0.176);
  torsoPivot.add(chestPatch);
  [-0.095, 0.095].forEach((sx) => {
    const strap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.055, 0.19, 0.18)), strapMat);
    strap.position.set(sx, 0.47, 0.05);
    torsoPivot.add(strap);
  });
  for (let i = -1; i <= 1; i++) {
    const mp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.068, 0.11, 0.045)), strapMat);
    mp.position.set(i * 0.088, 0.24, 0.172);
    torsoPivot.add(mp);
  }

  // Rounded Tactical Backpack + Bedroll + Radio Antenna
  const pack = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.135, 0.16, 8, 14)), uniformMat);
  pack.scale.set(1.12, 1.0, 0.6);
  pack.position.set(0, 0.32, -0.18);
  pack.castShadow = true;
  torsoPivot.add(pack);
  const bedroll = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.052, 0.052, 0.32, 12)), strapMat);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.52, -0.17);
  torsoPivot.add(bedroll);
  const antenna = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.007, 0.011, 0.4, 6)), darkMetal);
  antenna.position.set(-0.14, 0.68, -0.18);
  torsoPivot.add(antenna);

  // Authentic Nepal Double-Pennant Flag patch mounted proudly on hero's backpack!
  if (!isEnemy) {
    const bpFlagMat = new THREE.MeshBasicMaterial({
      map: textures.nepalFlagMap,
      transparent: true,
      alphaTest: 0.32,
      side: THREE.DoubleSide,
    });
    disposables.push(bpFlagMat);
    const bpFlag = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.18, 0.22)), bpFlagMat);
    bpFlag.position.set(0.0, 0.33, -0.268);
    bpFlag.rotation.y = Math.PI;
    torsoPivot.add(bpFlag);
  }

  // =========================================================================
  // REALISTIC SCULPTED HUMAN HEAD + FACE + NOSE + EARS + HAIR + HELMET
  // =========================================================================
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.56, 0);

  const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.068, 0.082, 0.12, 12)), skinMat);
  neck.position.y = 0.02;
  headGroup.add(neck);

  // Base skull
  const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.135, 22, 18)), skinMat);
  head.scale.set(0.92, 1.06, 0.98);
  head.position.y = 0.165;
  head.castShadow = true;
  headGroup.add(head);

  // Textured face shell aligned squarely onto the front +Z hemisphere
  const faceGeo = trackGeo(new THREE.SphereGeometry(0.137, 22, 18, Math.PI * 0.2, Math.PI * 0.6, Math.PI * 0.22, Math.PI * 0.62));
  const faceShell = new THREE.Mesh(faceGeo, faceMat);
  faceShell.scale.set(0.92, 1.06, 0.98);
  faceShell.position.y = 0.165;
  // phi=0.5*PI already faces +Z in Three.js SphereGeometry — keep rotation.y = 0!
  faceShell.rotation.y = 0;
  headGroup.add(faceShell);

  // Expressive sculpted 3D eyes, eyebrows & lips for crisp close-up lobby realism
  const scleraMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf1f5f9 }));
  const irisMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x2a1a12 }));
  const glintMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const lipMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8a4e3d, roughness: 0.62 }));
  [-0.044, 0.044].forEach((ex) => {
    const brow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.042, 0.011, 0.018)), hairMat);
    brow.position.set(ex, 0.198, 0.122);
    brow.rotation.z = ex < 0 ? 0.08 : -0.08;
    headGroup.add(brow);

    const eyeWhite = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.018, 10, 8)), scleraMat);
    eyeWhite.scale.set(1.25, 0.68, 0.6);
    eyeWhite.position.set(ex, 0.176, 0.122);
    headGroup.add(eyeWhite);

    const pupil = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0105, 8, 8)), irisMat);
    pupil.scale.set(1.0, 1.0, 0.55);
    pupil.position.set(ex, 0.176, 0.13);
    headGroup.add(pupil);

    const glint = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0038, 6, 6)), glintMat);
    glint.position.set(ex + 0.004, 0.18, 0.135);
    headGroup.add(glint);
  });

  const mouth = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.008, 0.036, 4, 8)), lipMat);
  mouth.rotation.z = Math.PI / 2;
  mouth.scale.set(1.0, 1.0, 0.6);
  mouth.position.set(0, 0.112, 0.122);
  headGroup.add(mouth);

  // Sculpted 3D nose bridge & ears
  const nose = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.02, 0.056, 8)), skinMat);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, 0.15, 0.136);
  headGroup.add(nose);

  [-0.124, 0.124].forEach((ex) => {
    const ear = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.028, 8, 8)), skinMat);
    ear.scale.set(0.45, 1.15, 0.72);
    ear.position.set(ex, 0.165, 0.0);
    headGroup.add(ear);
  });

  // Natural dark hair crown/back trim
  const backHair = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.139, 16, 12, 0, Math.PI * 2, Math.PI * 0.26, Math.PI * 0.46)),
    hairMat
  );
  backHair.scale.set(0.93, 1.02, 1.0);
  backHair.position.set(0, 0.168, -0.022);
  headGroup.add(backHair);

  // Modern sculpted tactical FAST Helmet (high rim so eyes & eyebrows stay clearly visible)
  const helmet = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.152, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.46)),
    helmetMat
  );
  helmet.scale.set(0.98, 0.96, 1.05);
  helmet.position.set(0, 0.228, -0.01);
  helmet.castShadow = true;
  headGroup.add(helmet);

  // NVG bracket on helmet crown
  const nvgMount = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.052, 0.04, 0.034)), darkMetal);
  nvgMount.position.set(0, 0.295, 0.134);
  headGroup.add(nvgMount);

  // Tinted goggles pushed UP on helmet brim (matches realistic PUBG/Free Fire operators!)
  const resolvedVisor = visorColor ?? (isEnemy ? 0xef4444 : 0x38bdf8);
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: resolvedVisor,
    emissive: resolvedVisor,
    emissiveIntensity: isEnemy ? 0.55 : 0.38,
    roughness: 0.08,
    metalness: 0.85,
    clearcoat: 1.0,
  });
  disposables.push(visorMat);
  const goggle = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.024, 0.122, 6, 10)), visorMat);
  goggle.rotation.z = Math.PI / 2;
  goggle.position.set(0, 0.262, 0.128);
  headGroup.add(goggle);

  torsoPivot.add(headGroup);

  // =========================================================================
  // ARTICULATED HUMAN ARMS (shoulder -> upper arm -> elbow -> forearm -> hand)
  // =========================================================================
  const buildArm = (side: number) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.285, 0.44, 0);

    const deltoid = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.082, 12, 10)), uniformMat);
    arm.add(deltoid);

    const pad = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.092, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58)), accentMat);
    pad.scale.set(1.05, 0.72, 1.1);
    pad.position.set(side * 0.015, 0.03, 0);
    arm.add(pad);

    const upper = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.062, 0.22, 8, 12)), uniformMat);
    upper.position.set(0, -0.14, 0);
    upper.castShadow = true;
    arm.add(upper);

    // True articulated elbow pivot!
    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -0.27, 0);
    arm.add(forearmPivot);

    const elbow = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.058, 10, 8)), darkMetal);
    forearmPivot.add(elbow);

    const forearm = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.052, 0.2, 8, 12)), uniformMat);
    forearm.position.set(0, -0.13, 0);
    forearm.castShadow = true;
    forearmPivot.add(forearm);

    // Sculpted gloved hand
    const hand = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.052, 10, 8)), bootMat);
    hand.scale.set(0.88, 1.18, 0.95);
    hand.position.set(0, -0.27, 0.01);
    forearmPivot.add(hand);

    return { arm, forearmPivot };
  };
  const { arm: leftArm, forearmPivot: leftForearmPivot } = buildArm(-1);
  const { arm: rightArm, forearmPivot: rightForearmPivot } = buildArm(1);
  torsoPivot.add(leftArm, rightArm);

  // Detailed Composite Rifle + Holographic Optic + Muzzle Brake + Foregrip
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(-0.02, -0.25, 0.08);
  rightForearmPivot.add(weaponPivot);

  const gunBodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b4736,
    roughness: 0.4,
    metalness: 0.58,
    clearcoat: 0.25,
  });
  const gunSteelMat = new THREE.MeshStandardMaterial({
    color: 0x161b22,
    roughness: 0.22,
    metalness: 0.92,
  });
  const opticLensMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  disposables.push(gunBodyMat, gunSteelMat, opticLensMat);

  const rifleGroup = new THREE.Group();
  const receiver = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.072, 0.11, 0.48)), gunBodyMat);
  receiver.position.set(0, 0, 0.16);
  const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.038, 0.022, 0.42)), gunSteelMat);
  rail.position.set(0, 0.065, 0.18);
  const barrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.016, 0.02, 0.42, 10)), gunSteelMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.02, 0.55);
  const muzzleBrake = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.022, 0.068, 8)), gunSteelMat);
  muzzleBrake.rotation.x = Math.PI / 2;
  muzzleBrake.position.set(0, 0.02, 0.76);
  const foregrip = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.11, 8)), gunSteelMat);
  foregrip.position.set(0, -0.07, 0.34);
  const mag = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.044, 0.18, 0.084)), gunSteelMat);
  mag.position.set(0, -0.12, 0.21);
  mag.rotation.x = 0.22;
  const scope = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.2, 10)), gunSteelMat);
  scope.rotation.x = Math.PI / 2;
  scope.position.set(0, 0.095, 0.15);
  const opticLens = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.021, 10)), opticLensMat);
  opticLens.position.set(0, 0.095, 0.252);
  const stock = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.052, 0.105, 0.22)), gunBodyMat);
  stock.position.set(0, -0.01, -0.15);
  // Evo Max glowing energy veins & core crystal strip!
  const evoCoreMat = new THREE.MeshBasicMaterial({ color: 0xff4500, transparent: true, opacity: 0.92 });
  disposables.push(evoCoreMat);
  const evoVeinL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.012, 0.022, 0.44)), evoCoreMat);
  evoVeinL.position.set(-0.036, 0.015, 0.2);
  const evoVeinR = evoVeinL.clone();
  evoVeinR.position.x = 0.036;
  const evoRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.034, 0.007, 6, 14)), evoCoreMat);
  evoRing.position.set(0, 0.02, 0.44);
  evoVeinL.visible = false;
  evoVeinR.visible = false;
  evoRing.visible = false;
  rifleGroup.add(receiver, rail, barrel, muzzleBrake, foregrip, mag, scope, opticLens, stock, evoVeinL, evoVeinR, evoRing);

  // Curved Steel Khukuri Melee
  const khukuriGroup = new THREE.Group();
  const khukShape = new THREE.Shape();
  khukShape.moveTo(0, 0);
  khukShape.quadraticCurveTo(0.14, 0.03, 0.28, 0.16);
  khukShape.quadraticCurveTo(0.36, 0.24, 0.42, 0.12);
  khukShape.quadraticCurveTo(0.28, 0.02, 0.14, -0.04);
  khukShape.lineTo(0, -0.035);
  khukShape.closePath();
  const bladeGeo = trackGeo(
    new THREE.ExtrudeGeometry(khukShape, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 1 })
  );
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.15, metalness: 0.96 });
  disposables.push(bladeMat);
  const blade = new THREE.Mesh(bladeGeo, bladeMat);
  blade.rotation.y = -Math.PI / 2;
  blade.position.set(0.006, 0, 0.04);
  const handle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.026, 0.15, 8)), bootMat);
  handle.rotation.x = Math.PI / 2;
  handle.position.set(0, -0.02, -0.03);
  khukuriGroup.add(blade, handle);
  khukuriGroup.visible = false;

  // Fun Nepali Straw Broom (Kucho) Melee Weapon!
  const kuchoGroup = new THREE.Group();
  const broomWoodMat = new THREE.MeshStandardMaterial({ color: 0x7c532d, roughness: 0.85, metalness: 0.05 });
  const broomStrawMat = new THREE.MeshStandardMaterial({ color: 0xd6b656, roughness: 0.94, metalness: 0.02 });
  const broomBindMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65 });
  disposables.push(broomWoodMat, broomStrawMat, broomBindMat);
  const broomStick = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.022, 0.72, 8)), broomWoodMat);
  broomStick.rotation.x = Math.PI / 2;
  broomStick.position.set(0, 0.0, 0.24);
  const broomHead = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.115, 0.34, 10)), broomStrawMat);
  broomHead.rotation.x = -Math.PI / 2;
  broomHead.scale.set(1.2, 1.0, 0.55);
  broomHead.position.set(0, 0.0, 0.72);
  const broomTie = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.048, 0.012, 6, 10)), broomBindMat);
  broomTie.position.set(0, 0.0, 0.57);
  kuchoGroup.add(broomStick, broomHead, broomTie);
  kuchoGroup.visible = false;

  weaponPivot.add(rifleGroup, khukuriGroup, kuchoGroup);

  // Emissive Muzzle Flash Star Cone
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffd27a,
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
  });
  disposables.push(flashMat);
  const muzzleFlash = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.16, 0.44, 6)), flashMat);
  muzzleFlash.rotation.x = Math.PI / 2;
  muzzleFlash.position.set(0, 0.02, 0.92);
  muzzleFlash.visible = false;
  weaponPivot.add(muzzleFlash);

  const setWeaponVisual = (category: WeaponCategory, skinId: WeaponSkinId) => {
    const skin = WEAPON_SKINS.find((s) => s.id === skinId) || WEAPON_SKINS[0];
    if (skinId === 'dhaka') {
      gunBodyMat.color.setHex(0xffffff);
      gunBodyMat.map = textures.dhakaMap;
    } else {
      gunBodyMat.map = null;
      gunBodyMat.color.setHex(skin.primaryHex);
    }
    gunBodyMat.roughness = skin.roughness;
    gunBodyMat.metalness = skin.metalness;
    if (skin.isEvoMax && skin.emissiveHex) {
      gunBodyMat.emissive.setHex(skin.emissiveHex);
      gunBodyMat.emissiveIntensity = 0.45;
      evoCoreMat.color.setHex(skin.emissiveHex);
      evoVeinL.visible = true;
      evoVeinR.visible = true;
      evoRing.visible = true;
      flashMat.color.setHex(skin.tracerHex ?? 0xffd27a);
    } else {
      gunBodyMat.emissive.setHex(0x000000);
      gunBodyMat.emissiveIntensity = 0;
      evoVeinL.visible = false;
      evoVeinR.visible = false;
      evoRing.visible = false;
      flashMat.color.setHex(skin.tracerHex ?? 0xffd27a);
    }
    gunBodyMat.needsUpdate = true;

    const isMelee = category === 'MELEE';
    const isBroom = category === 'BROOM';
    rifleGroup.visible = !isMelee && !isBroom;
    khukuriGroup.visible = isMelee;
    kuchoGroup.visible = isBroom;

    if (!isMelee && !isBroom) {
      const isSling = category === 'SLINGSHOT';
      barrel.scale.set(
        isSling ? 0.6 : 1,
        isSling ? 0.35 : category === 'SNIPER' ? 1.85 : category === 'SMG' ? 0.65 : category === 'PISTOL' ? 0.45 : 1.0,
        isSling ? 0.6 : 1
      );
      scope.visible = category === 'SNIPER' || category === 'AR' || category === 'CROSSBOW';
      opticLens.visible = scope.visible;
      scope.scale.setScalar(category === 'SNIPER' ? 1.4 : 0.95);
      stock.visible = category !== 'PISTOL' && !isSling;
      mag.visible = category !== 'SHOTGUN' && category !== 'CROSSBOW' && !isSling;
      muzzleBrake.position.z = category === 'SNIPER' ? 1.08 : isSling ? 0.42 : 0.76;
      muzzleFlash.position.z = category === 'SNIPER' ? 1.24 : isSling ? 0.5 : 0.92;
    }
  };

  setWeaponVisual('AR', params.skinId || 'olive');

  const setWeaponHeat = (heat01: number) => {
    const h = Math.max(0, Math.min(1, heat01));
    if (h > 0.05) {
      gunBodyMat.emissive.setRGB(Math.min(1, h * 1.15), h * 0.25, h * 0.04);
      gunBodyMat.emissiveIntensity = 0.2 + h * 1.1;
    }
  };

  let customFaceTex: THREE.Texture | null = null;
  const setFacePhoto = (dataUrl: string | null) => {
    if (customFaceTex) {
      customFaceTex.dispose();
      customFaceTex = null;
    }
    if (!dataUrl) {
      faceMat.map = textures.faceMap;
      faceMat.needsUpdate = true;
      return;
    }
    const img = new Image();
    img.onload = () => {
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      customFaceTex = tex;
      faceMat.map = tex;
      faceMat.needsUpdate = true;
    };
    img.src = dataUrl;
  };

  const setChestPatch = (patch: ChestPatchId) => {
    if (patch === 'none') {
      chestPatch.visible = false;
      return;
    }
    chestPatch.visible = true;
    if (patch === 'nepal_flag') {
      chestPatchMat.map = textures.nepalFlagMap;
      chestPatchMat.color.setHex(0xffffff);
    } else if (patch === 'khukuri_crest') {
      chestPatchMat.map = null;
      chestPatchMat.color.setHex(0xf59e0b);
    } else {
      chestPatchMat.map = null;
      chestPatchMat.color.setHex(0x22c55e);
    }
    chestPatchMat.needsUpdate = true;
  };

  const setFlash = (amount: number) => {
    for (const m of flashMeshes) {
      if (amount > 0.01) {
        m.emissive.setHex(0xffffff);
        m.emissiveIntensity = amount * 0.85;
      } else {
        m.emissive.setHex(isEnemy && m === accentMat ? accentColor : 0x000000);
        m.emissiveIntensity = isEnemy && m === accentMat ? 0.28 : 0;
      }
    }
  };

  const resetPose = () => {
    bodyPivot.position.y = 0;
    bodyPivot.rotation.set(0, 0, 0);
    torsoPivot.rotation.set(0, 0, 0);
    headGroup.rotation.set(0, 0, 0);
    leftLeg.rotation.set(0, 0, 0);
    rightLeg.rotation.set(0, 0, 0);
    leftArm.rotation.set(0, 0, 0);
    rightArm.rotation.set(0, 0, 0);
    leftForearmPivot.rotation.set(-0.25, 0, 0);
    rightForearmPivot.rotation.set(-0.25, 0, 0);
    weaponPivot.rotation.set(0, 0, 0);
    weaponPivot.position.set(-0.02, -0.25, 0.08);
    weaponPivot.visible = true;
  };

  const animateGait = (
    phase: number,
    speedNorm: number,
    stance: string,
    recoil: number,
    aimPitch = 0,
    switchProg = 0,
    unequipped = false
  ) => {
    // Lock/reset secondary rotations left behind by lobby emotes so limbs never stay twisted
    bodyPivot.rotation.z = 0;
    torsoPivot.rotation.z = 0;
    headGroup.rotation.z = 0;

    const isSprint = stance === 'stand' && speedNorm > 0.95;
    const swing = Math.sin(phase) * (isSprint ? 0.82 : 0.62) * speedNorm;
    leftLeg.rotation.set(swing, 0, 0);
    rightLeg.rotation.set(-swing, 0, 0);

    let targetY = 0;
    let bodyTiltX = (isSprint ? 0.28 : 0.09) * speedNorm;
    if (stance === 'crouch') {
      targetY = -0.34;
      bodyTiltX = 0.24;
      leftLeg.rotation.x = -0.46 + swing * 0.5;
      rightLeg.rotation.x = 0.36 - swing * 0.5;
    } else if (stance === 'prone') {
      targetY = -0.68;
      bodyTiltX = 1.38;
      leftLeg.rotation.x = 0;
      rightLeg.rotation.x = 0;
    } else if (stance === 'parachute') {
      targetY = 0.22;
      leftLeg.rotation.x = 0.28 + Math.sin(phase) * 0.12;
      rightLeg.rotation.x = -0.22 - Math.sin(phase) * 0.12;
    }
    bodyPivot.position.y += (targetY - bodyPivot.position.y) * 0.28;
    bodyPivot.rotation.x += (bodyTiltX - bodyPivot.rotation.x) * 0.28;

    // Natural human counter-rotation torso twist while running
    torsoPivot.rotation.y = Math.sin(phase) * (isSprint ? 0.14 : 0.09) * speedNorm;
    torsoPivot.rotation.x = aimPitch * 0.2;

    const bob = Math.abs(Math.cos(phase)) * (isSprint ? 0.068 : 0.045) * speedNorm;
    headGroup.position.y = 0.56 + bob;
    headGroup.rotation.x = aimPitch * 0.45;
    headGroup.rotation.y = -torsoPivot.rotation.y * 0.6;

    const switchDip = Math.sin(switchProg * Math.PI) * 0.95;

    if (unequipped) {
      // Distinct unequipped / fists sprint & idle pump
      rightArm.rotation.set(-swing * 0.85, 0, -0.1);
      rightForearmPivot.rotation.set(-0.65 - Math.abs(swing) * 0.25, 0, 0);
      leftArm.rotation.set(swing * 0.85, 0, 0.1);
      leftForearmPivot.rotation.set(-0.65 - Math.abs(swing) * 0.25, 0, 0);
      weaponPivot.visible = false;
    } else {
      // Subtle breathing & movement weapon sway + crisp two-hand grip
      const swayX = Math.sin(phase * 0.5) * 0.018 * speedNorm;
      const swayY = Math.cos(phase) * 0.014 * speedNorm;
      rightArm.rotation.set(-0.85 + aimPitch * 0.6 + switchDip * 0.6 + swayY, swayX, -0.06);
      rightForearmPivot.rotation.set(-0.68 - switchDip * 0.3, 0, 0);
      leftArm.rotation.set(-0.78 + aimPitch * 0.48 + Math.sin(phase) * 0.06 * speedNorm, 0.36, 0.12);
      leftForearmPivot.rotation.set(-0.74, 0.12, 0);

      weaponPivot.visible = true;
      weaponPivot.rotation.set(1.52 - recoil * 0.22 + switchDip * 0.5, swayX * 0.8, 0);
      weaponPivot.position.set(-0.02, -0.27 + recoil * 0.04 - switchDip * 0.12 + swayY, 0.08);
    }
  };

  const animateEmote = (emote: LobbyEmoteId, time: number) => {
    resetPose();
    const b = Math.sin(time * 2.2);
    bodyPivot.position.y = b * 0.012;
    weaponPivot.rotation.set(1.15, 0, 0);

    switch (emote) {
      case 'namaste':
        // Authentic Nepali Namaste — palms pressed gently at chest with respectful slight bow!
        weaponPivot.visible = false;
        torsoPivot.rotation.x = 0.16 + Math.sin(time * 1.8) * 0.04;
        headGroup.rotation.x = 0.14;
        leftArm.rotation.set(-0.82, 0.48, 0.22);
        leftForearmPivot.rotation.set(-1.18, 0.35, 0);
        rightArm.rotation.set(-0.82, -0.48, -0.22);
        rightForearmPivot.rotation.set(-1.18, -0.35, 0);
        break;
      case 'salute':
        leftArm.rotation.set(-2.28, 0, -0.3);
        leftForearmPivot.rotation.set(-0.65, 0, -0.35);
        rightArm.rotation.set(0.08, 0, -0.1);
        rightForearmPivot.rotation.set(-0.4, 0, 0);
        weaponPivot.rotation.set(0.45, 0, 0);
        headGroup.rotation.y = Math.sin(time * 0.8) * 0.06;
        break;
      case 'wave':
        weaponPivot.visible = false;
        leftArm.rotation.set(-2.65, 0, 0.25 + Math.sin(time * 7.5) * 0.28);
        leftForearmPivot.rotation.set(-0.25, 0, Math.sin(time * 7.5) * 0.35);
        rightArm.rotation.set(0.1, 0, -0.12);
        headGroup.rotation.z = 0.08;
        break;
      case 'victory':
        weaponPivot.visible = false;
        leftArm.rotation.set(-2.65 + Math.sin(time * 5.2) * 0.22, 0, 0.32);
        rightArm.rotation.set(-2.65 + Math.cos(time * 5.2) * 0.22, 0, -0.32);
        bodyPivot.position.y = Math.abs(Math.sin(time * 4.8)) * 0.14;
        leftLeg.rotation.x = -0.15;
        rightLeg.rotation.x = 0.15;
        break;
      case 'dance': {
        weaponPivot.visible = false;
        const beat = time * 6.2;
        bodyPivot.position.y = Math.abs(Math.sin(beat)) * 0.1;
        torsoPivot.rotation.y = Math.sin(beat * 0.5) * 0.35;
        torsoPivot.rotation.z = Math.cos(beat * 0.5) * 0.1;
        leftArm.rotation.set(-1.35 + Math.sin(beat) * 0.8, 0, 0.4);
        rightArm.rotation.set(-1.35 - Math.sin(beat) * 0.8, 0, -0.4);
        leftLeg.rotation.x = Math.sin(beat) * 0.32;
        rightLeg.rotation.x = -Math.sin(beat) * 0.32;
        break;
      }
      case 'dab':
        weaponPivot.visible = false;
        torsoPivot.rotation.y = -0.32;
        headGroup.rotation.set(0.45, 0.5, 0.25);
        rightArm.rotation.set(-1.65, 0.9, -0.35);
        rightForearmPivot.rotation.set(-1.05, 0, 0);
        leftArm.rotation.set(-1.95, -0.25, 0.85);
        leftForearmPivot.rotation.set(-0.15, 0, 0);
        break;
      case 'clap':
        weaponPivot.visible = false;
        leftArm.rotation.set(-1.1, 0.55 + Math.abs(Math.sin(time * 9)) * 0.28, 0.2);
        leftForearmPivot.rotation.set(-0.9, 0.25, 0);
        rightArm.rotation.set(-1.1, -0.55 - Math.abs(Math.sin(time * 9)) * 0.28, -0.2);
        rightForearmPivot.rotation.set(-0.9, -0.25, 0);
        break;
      case 'flex':
        weaponPivot.visible = false;
        leftArm.rotation.set(-1.45, 0, 1.35);
        leftForearmPivot.rotation.set(-1.85, 0, 0);
        rightArm.rotation.set(-1.45, 0, -1.35);
        rightForearmPivot.rotation.set(-1.85, 0, 0);
        torsoPivot.rotation.x = -0.1 + Math.sin(time * 4) * 0.04;
        break;
      case 'cheer':
        weaponPivot.visible = false;
        leftArm.rotation.set(-2.9, 0, 0.45 + Math.sin(time * 8) * 0.16);
        rightArm.rotation.set(-2.9, 0, -0.45 - Math.sin(time * 8) * 0.16);
        bodyPivot.position.y = Math.abs(Math.sin(time * 6.5)) * 0.16;
        break;
      case 'bow':
        weaponPivot.visible = false;
        torsoPivot.rotation.x = 0.52 + Math.sin(time * 1.5) * 0.05;
        headGroup.rotation.x = 0.24;
        leftArm.rotation.set(0.25, 0, 0.2);
        rightArm.rotation.set(0.25, 0, -0.2);
        break;
      case 'shrug':
        weaponPivot.visible = false;
        leftArm.rotation.set(-0.55, 0.18, 0.72 + Math.sin(time * 2.5) * 0.08);
        leftForearmPivot.rotation.set(-0.85, 0, 0.4);
        rightArm.rotation.set(-0.55, -0.18, -0.72 - Math.sin(time * 2.5) * 0.08);
        rightForearmPivot.rotation.set(-0.85, 0, -0.4);
        headGroup.rotation.z = Math.sin(time * 1.8) * 0.12;
        break;
      case 'taunt':
        weaponPivot.visible = false;
        leftArm.rotation.set(-1.25, 0.2, 0.3);
        leftForearmPivot.rotation.set(-0.85 + Math.sin(time * 6.5) * 0.45, 0, 0);
        rightArm.rotation.set(0.18, 0, -0.35);
        torsoPivot.rotation.y = 0.25;
        break;
      case 'sit':
        weaponPivot.visible = false;
        bodyPivot.position.y = -0.46;
        leftLeg.rotation.set(-1.45, 0.18, 0);
        rightLeg.rotation.set(-1.45, -0.18, 0);
        leftArm.rotation.set(-0.7, 0, 0.2);
        rightArm.rotation.set(-0.7, 0, -0.2);
        break;
      case 'pushup': {
        weaponPivot.visible = false;
        const dip = (Math.sin(time * 4.5) * 0.5 + 0.5) * 0.22;
        bodyPivot.position.y = 0.26 - dip * 0.45;
        bodyPivot.rotation.x = 1.48 - dip * 0.35;
        leftArm.rotation.set(-1.45 + dip, 0, 0.25);
        rightArm.rotation.set(-1.45 + dip, 0, -0.25);
        break;
      }
      case 'ready':
        torsoPivot.rotation.y = -0.22;
        leftArm.rotation.set(-0.88, 0.38, 0.14);
        leftForearmPivot.rotation.set(-0.74, 0, 0);
        rightArm.rotation.set(-0.85, 0, -0.06);
        rightForearmPivot.rotation.set(-0.68, 0, 0);
        weaponPivot.rotation.set(1.5, 0, 0);
        headGroup.rotation.y = 0.2 + Math.sin(time * 1.4) * 0.14;
        break;
      default:
        // Confident Free Fire idle stance holding rifle across low ready
        leftArm.rotation.set(-0.18 + b * 0.03, 0.12, 0.14);
        leftForearmPivot.rotation.set(-0.55, 0, 0);
        rightArm.rotation.set(-0.32 + b * 0.03, 0, -0.08);
        rightForearmPivot.rotation.set(-0.58, 0, 0);
        weaponPivot.rotation.set(1.32, -0.15, 0);
        headGroup.rotation.y = Math.sin(time * 0.7) * 0.14;
        break;
    }
  };

  return {
    root,
    bodyPivot,
    torsoPivot,
    headGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    leftForearmPivot,
    rightForearmPivot,
    weaponPivot,
    muzzleFlash,
    contactShadow,
    flashMeshes,
    setWeaponVisual,
    setWeaponHeat,
    setFacePhoto,
    setChestPatch,
    setFlash,
    resetPose,
    animateGait,
    animateEmote,
    dispose: () => {
      if (customFaceTex) customFaceTex.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}

/**
 * Detailed Composite 4x4 Himalayan Tactical Jeep (curved fenders, slatted grille, turret, spare tire, alloy rims)
 */
export function createTacticalJeep(textures: ProceduralTexturePack): THREE.Group {
  const g = new THREE.Group();
  const camoMat = new THREE.MeshPhysicalMaterial({
    map: textures.camoMap,
    normalMap: textures.camoNormal,
    color: 0xffffff,
    roughness: 0.4,
    metalness: 0.36,
    clearcoat: 0.72,
    clearcoatRoughness: 0.18,
  });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x161c24, roughness: 0.32, metalness: 0.82 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xbac4cf, roughness: 0.2, metalness: 0.92 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x141619, roughness: 0.94, metalness: 0.04 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x9ec5e6, roughness: 0.06, metalness: 0.15, transparent: true, opacity: 0.46, clearcoat: 1.0 });
  const headlightMat = new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd166, emissiveIntensity: 2.0, roughness: 0.12 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.6 });

  // Main chassis tub + curved rounded front hood
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.68, 4.15), camoMat);
  chassis.position.y = 0.84;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  g.add(chassis);

  const hood = new THREE.Mesh(new THREE.CapsuleGeometry(0.65, 0.72, 6, 12), camoMat);
  hood.rotation.z = Math.PI / 2;
  hood.scale.set(0.32, 1.48, 1.0);
  hood.position.set(0, 1.24, 1.22);
  hood.castShadow = true;
  g.add(hood);

  // Classic vertical slatted front grille
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.44, 0.1), darkMetal);
  grille.position.set(0, 1.05, 2.06);
  g.add(grille);
  for (let i = -3; i <= 3; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.12), chrome);
    slat.position.set(i * 0.16, 1.05, 2.07);
    g.add(slat);
  }

  // Curved wheel arch fenders
  [[-1.08, 1.25], [1.08, 1.25], [-1.08, -1.25], [1.08, -1.25]].forEach(([fx, fz]) => {
    const fender = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.08, 6, 12, Math.PI), darkMetal);
    fender.rotation.y = Math.PI / 2;
    fender.position.set(fx, 0.56, fz);
    g.add(fender);
  });

  // Angled windshield + frame + side mirrors
  const ws = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.62, 0.07), glass);
  ws.position.set(0, 1.62, 0.46);
  ws.rotation.x = -0.22;
  g.add(ws);
  [-1.02, 1.02].forEach((mx) => {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.08), darkMetal);
    mirror.position.set(mx, 1.48, 0.56);
    g.add(mirror);
  });

  // Roll cage + roof lightbar + rear spare tire
  const postGeo = new THREE.CylinderGeometry(0.052, 0.052, 1.02, 8);
  [[-0.9, -1.6], [0.9, -1.6], [-0.9, 0.35], [0.9, 0.35]].forEach(([px, pz]) => {
    const p = new THREE.Mesh(postGeo, darkMetal);
    p.position.set(px, 1.65, pz);
    p.castShadow = true;
    g.add(p);
  });
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.075, 2.08), darkMetal);
  topBar.position.set(0, 2.13, -0.62);
  g.add(topBar);
  const lightBar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.1), headlightMat);
  lightBar.position.set(0, 2.22, 0.32);
  g.add(lightBar);

  // Rear mounted spare tire & taillights
  const spare = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.14, 10, 18), rubber);
  spare.position.set(0, 1.15, -2.18);
  g.add(spare);
  [-0.75, 0.75].forEach((tx) => {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.06), tailMat);
    tl.position.set(tx, 0.96, -2.09);
    g.add(tl);
  });

  // Front winch bumper + round headlights
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.24, 0.28), darkMetal);
  bumper.position.set(0, 0.62, 2.16);
  g.add(bumper);
  [-0.72, 0.72].forEach((hx) => {
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.09, 14), headlightMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(hx, 1.06, 2.1);
    g.add(hl);
  });

  // Detailed torus tires + alloy rims
  const wheelGeo = new THREE.TorusGeometry(0.34, 0.145, 10, 20);
  const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.16, 10);
  const wheelCoords: [number, number][] = [[-1.08, 1.25], [1.08, 1.25], [-1.08, -1.25], [1.08, -1.25]];
  for (const [wx, wz] of wheelCoords) {
    const w = new THREE.Mesh(wheelGeo, rubber);
    w.rotation.y = Math.PI / 2;
    w.position.set(wx, 0.48, wz);
    w.castShadow = true;
    const h = new THREE.Mesh(rimGeo, chrome);
    h.rotation.z = Math.PI / 2;
    h.position.set(wx, 0.48, wz);
    g.add(w, h);
  }

  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 5.1),
    new THREE.MeshBasicMaterial({ map: textures.contactShadowMap, transparent: true, opacity: 0.65, depthWrite: false })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.03;
  g.add(sh);

  return g;
}

/**
 * Detailed Nepali 3-Wheeler Tempo (curved front apron, arched canopy, seats, handlebars)
 */
export function createNepaliTempo(textures: ProceduralTexturePack): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    map: textures.camoMap,
    normalMap: textures.camoNormal,
    color: 0xffffff,
    roughness: 0.42,
    metalness: 0.3,
    clearcoat: 0.62,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x1e261f, roughness: 0.78, metalness: 0.1 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.38, metalness: 0.75 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x141619, roughness: 0.92, metalness: 0.02 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xaed4f5, roughness: 0.08, transparent: true, opacity: 0.45, clearcoat: 1.0 });

  // Curved front cowl
  const cowl = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 0.52, 8, 14), bodyMat);
  cowl.scale.set(1.08, 1.0, 0.85);
  cowl.position.set(0, 0.96, 0.92);
  cowl.castShadow = true;
  g.add(cowl);

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.66, 2.35), bodyMat);
  base.position.set(0, 0.65, -0.25);
  base.castShadow = true;
  g.add(base);

  // Arched canopy roof
  const roof = new THREE.Mesh(new THREE.CapsuleGeometry(0.76, 1.9, 8, 14), roofMat);
  roof.rotation.x = Math.PI / 2;
  roof.scale.set(1.06, 1.0, 0.34);
  roof.position.set(0, 2.02, -0.15);
  roof.castShadow = true;
  g.add(roof);

  // Frame posts
  [[-0.72, -1.25], [0.72, -1.25], [-0.7, 0.65], [0.7, 0.65]].forEach(([px, pz]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1.25, 8), darkMetal);
    post.position.set(px, 1.4, pz);
    g.add(post);
  });

  // Interior passenger benches
  [-0.52, 0.52].forEach((sx) => {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 1.35), roofMat);
    seat.position.set(sx, 0.98, -0.58);
    g.add(seat);
  });

  const ws = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.62, 0.06), glass);
  ws.position.set(0, 1.56, 1.02);
  ws.rotation.x = -0.18;
  g.add(ws);
  const hl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.13, 0.1, 12),
    new THREE.MeshStandardMaterial({ color: 0xffefaa, emissive: 0xffd166, emissiveIntensity: 1.8 })
  );
  hl.rotation.x = Math.PI / 2;
  hl.position.set(0, 0.78, 1.44);
  g.add(hl);

  const wGeo = new THREE.TorusGeometry(0.24, 0.1, 8, 16);
  const wheels: [number, number][] = [[0, 1.15], [-0.82, -0.95], [0.82, -0.95]];
  for (const [wx, wz] of wheels) {
    const w = new THREE.Mesh(wGeo, rubber);
    w.rotation.y = Math.PI / 2;
    w.position.set(wx, 0.34, wz);
    w.castShadow = true;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.14, 8), darkMetal);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(wx, 0.34, wz);
    g.add(w, hub);
  }
  return g;
}

/**
 * Battle Royale C-130 Himalayan Tactical Dropship Plane with 4 spinning propellers & Nepal tail livery
 */
export function createDropPlane(textures: ProceduralTexturePack): { group: THREE.Group; props: THREE.Object3D[] } {
  const g = new THREE.Group();
  const props: THREE.Object3D[] = [];

  // Authentic NEPAL AIR C-130 Livery (white fuselage, crimson/navy racing stripes & double-pennant tail flag!)
  const hullMat = new THREE.MeshPhysicalMaterial({
    color: 0xe8edf2,
    roughness: 0.28,
    metalness: 0.35,
    clearcoat: 0.65,
  });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xdc143c, roughness: 0.32, metalness: 0.25 });
  const navyMat = new THREE.MeshStandardMaterial({ color: 0x003893, roughness: 0.35, metalness: 0.3 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x161c24, roughness: 0.36, metalness: 0.8 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0b172a, roughness: 0.08, metalness: 0.9, clearcoat: 1.0 });

  // Cylindrical fuselage + crimson/blue cheatline stripes
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.88, 1.88, 18.5, 20), hullMat);
  body.rotation.x = Math.PI / 2;
  body.castShadow = true;
  g.add(body);

  const stripeRed = new THREE.Mesh(new THREE.CylinderGeometry(1.91, 1.91, 18.0, 20, 1, true, 0, Math.PI * 2), stripeMat);
  stripeRed.rotation.x = Math.PI / 2;
  stripeRed.scale.set(1, 1, 0.24);
  stripeRed.position.y = -0.32;
  g.add(stripeRed);

  const stripeBlue = new THREE.Mesh(new THREE.CylinderGeometry(1.905, 1.905, 18.0, 20, 1, true, 0, Math.PI * 2), navyMat);
  stripeBlue.rotation.x = Math.PI / 2;
  stripeBlue.scale.set(1, 1, 0.14);
  stripeBlue.position.y = -0.78;
  g.add(stripeBlue);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.86, 18, 12), hullMat);
  nose.scale.set(1, 0.92, 1.9);
  nose.position.set(0, -0.08, 9.2);
  g.add(nose);

  const radome = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 10), navyMat);
  radome.scale.set(1.0, 0.88, 1.25);
  radome.position.set(0, -0.18, 11.7);
  g.add(radome);

  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.78, 1.45), glassMat);
  cockpit.position.set(0, 0.94, 9.6);
  cockpit.rotation.x = 0.28;
  g.add(cockpit);

  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(1.88, 7.8, 18), hullMat);
  tailCone.rotation.x = -Math.PI / 2;
  tailCone.position.set(0, 0.45, -13.0);
  g.add(tailCone);

  // High main wings with crimson tip accents
  const wing = new THREE.Mesh(new THREE.BoxGeometry(30, 0.4, 4.4), hullMat);
  wing.position.set(0, 1.65, 1.2);
  wing.castShadow = true;
  g.add(wing);
  [-14.2, 14.2].forEach((wx) => {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.43, 4.44), stripeMat);
    tip.position.set(wx, 1.65, 1.2);
    g.add(tip);
  });

  // Tall tail fin with authentic Nepal double-pennant flag decal on both sides!
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 6.6, 4.5), navyMat);
  tailFin.position.set(0, 4.2, -13.4);
  g.add(tailFin);
  const tailFlagMat = new THREE.MeshBasicMaterial({
    map: textures.nepalFlagMap,
    transparent: true,
    alphaTest: 0.3,
    side: THREE.DoubleSide,
  });
  [-0.2, 0.2].forEach((tx) => {
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.8), tailFlagMat);
    decal.position.set(tx, 4.4, -13.3);
    decal.rotation.y = tx > 0 ? Math.PI / 2 : -Math.PI / 2;
    g.add(decal);
  });
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.3, 2.5), hullMat);
  hStab.position.set(0, 1.5, -13.6);
  g.add(hStab);

  // 4 turboprop engines + spinning 4-blade propellers + translucent motion blur disc
  const discMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
  [-10.2, -5.4, 5.4, 10.2].forEach((ex) => {
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.44, 3.2, 12), darkMat);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(ex, 1.12, 2.6);
    g.add(nacelle);

    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.08, 6, 12), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    glowRing.position.set(ex, 1.12, 1.0);
    g.add(glowRing);

    const prop = new THREE.Group();
    prop.position.set(ex, 1.12, 4.25);
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 0.05), darkMat);
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.4, 0.05), darkMat);
    const blur = new THREE.Mesh(new THREE.CircleGeometry(1.65, 16), discMat);
    prop.add(blade1, blade2, blur);
    props.push(prop);
    g.add(prop);
  });

  // Wingtip navigation lights & glowing cabin strobe
  const navL = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  navL.position.set(-15.1, 1.65, 1.4);
  const navR = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  navR.position.set(15.1, 1.65, 1.4);
  const tailLight = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
  tailLight.position.set(0, 7.6, -13.4);
  g.add(navL, navR, tailLight);

  return { group: g, props };
}

/**
 * Curved Gloo / Bamboo-Energy Barrier Wall with skin support (incl. Nepal National Flag Wall!)
 */
export function createBarrierWallMesh(
  skinId: GlooWallSkinId = 'nepal_flag',
  textures?: ProceduralTexturePack
): THREE.Group {
  const skin = GLOO_WALL_SKINS.find((s) => s.id === skinId) || GLOO_WALL_SKINS[0];
  const g = new THREE.Group();
  const shieldGeo = new THREE.CylinderGeometry(3.2, 3.2, 2.28, 20, 1, true, -Math.PI * 0.28, Math.PI * 0.56);
  const shieldMat = new THREE.MeshPhysicalMaterial({
    color: skin.bodyHex,
    emissive: skin.emissiveHex,
    emissiveIntensity: skinId === 'nepal_flag' ? 0.35 : 0.72,
    roughness: skinId === 'royal_gold' ? 0.2 : 0.18,
    metalness: skinId === 'royal_gold' ? 0.75 : 0.22,
    transparent: true,
    opacity: skin.opacity,
    side: THREE.DoubleSide,
  });
  const shield = new THREE.Mesh(shieldGeo, shieldMat);
  shield.position.set(0, 1.14, -2.9);
  g.add(shield);

  if (skinId === 'nepal_flag' && textures) {
    const flagMat = new THREE.MeshBasicMaterial({
      map: textures.nepalFlagMap,
      transparent: true,
      alphaTest: 0.28,
      side: THREE.DoubleSide,
    });
    const flagEmblem = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.85), flagMat);
    flagEmblem.position.set(0, 1.16, 0.34);
    g.add(flagEmblem);
    const backFlag = flagEmblem.clone();
    backFlag.position.set(0, 1.16, 0.28);
    g.add(backFlag);
  }

  const rimMat = new THREE.MeshStandardMaterial({
    color: skin.rimHex,
    emissive: skin.rimHex,
    emissiveIntensity: 1.5,
    roughness: 0.22,
    metalness: 0.72,
  });
  const rimGeo = new THREE.TorusGeometry(3.2, 0.068, 8, 22, Math.PI * 0.56);
  const rimTop = new THREE.Mesh(rimGeo, rimMat);
  rimTop.rotation.x = Math.PI / 2;
  rimTop.rotation.z = Math.PI * 0.22;
  rimTop.position.set(0, 2.28, -2.9);
  g.add(rimTop);

  const rimBot = rimTop.clone();
  rimBot.position.y = 0.08;
  g.add(rimBot);

  return g;
}

/**
 * Iconic Red & Blue Nepal Airdrop Crate
 */
export function createAirdropCrate(textures: ProceduralTexturePack): THREE.Group {
  const g = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.44, metalness: 0.38 });
  const blueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.4, metalness: 0.46 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.55, roughness: 0.2, metalness: 0.9 });

  const box = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.55, 1.7), redMat);
  box.position.y = 0.78;
  box.castShadow = true;
  box.receiveShadow = true;
  g.add(box);

  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.22, 1.82), blueMat);
  frame.position.y = 1.48;
  g.add(frame);
  const frameBot = frame.clone();
  frameBot.position.y = 0.11;
  g.add(frameBot);

  const flagMat = new THREE.MeshBasicMaterial({ map: textures.nepalFlagMap, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide });
  const flagPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.05), flagMat);
  flagPlane.position.set(0, 0.82, 0.865);
  g.add(flagPlane);

  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.28, 16, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xdc2626,
      transparent: true,
      opacity: 0.15,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  beacon.position.y = 9.5;
  g.add(beacon);

  const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), goldMat);
  cap.position.y = 1.9;
  g.add(cap);

  return g;
}

export type WildlifeSpecies = 'chicken' | 'tiger' | 'bear' | 'elephant';

export interface WildlifeEntity {
  species: WildlifeSpecies;
  name: string;
  root: THREE.Group;
  hp: number;
  maxHp: number;
  alive: boolean;
  hostile: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  homeX: number;
  homeZ: number;
  speed: number;
  wanderTimer: number;
  attackCooldown: number;
  hitRadius: number;
  height: number;
  dispose: () => void;
}

export function createWildlifeEntity(species: WildlifeSpecies, x: number, y: number, z: number): WildlifeEntity {
  const root = new THREE.Group();
  root.position.set(x, y, z);
  const disposables: (THREE.BufferGeometry | THREE.Material)[] = [];
  const tGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const tMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  let name = 'Village Chicken';
  let maxHp = 40;
  let hostile = false;
  let speed = 3.2;
  let hitRadius = 0.55;
  let height = 0.7;

  if (species === 'chicken') {
    const bodyMat = tMat(new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.75 }));
    const combMat = tMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 }));
    const beakMat = tMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 }));
    const body = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.24, 10, 8)), bodyMat);
    body.scale.set(0.9, 0.85, 1.25);
    body.position.y = 0.34;
    const head = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.13, 8, 8)), bodyMat);
    head.position.set(0, 0.56, 0.24);
    const comb = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.05, 0.1, 0.12)), combMat);
    comb.position.set(0, 0.68, 0.24);
    const beak = new THREE.Mesh(tGeo(new THREE.ConeGeometry(0.05, 0.13, 6)), beakMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.54, 0.39);
    root.add(body, head, comb, beak);
  } else if (species === 'tiger') {
    name = 'Royal Bengal Tiger';
    maxHp = 220;
    hostile = true;
    speed = 5.4;
    hitRadius = 1.1;
    height = 1.3;
    const furMat = tMat(new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.78 }));
    const stripeMat = tMat(new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.85 }));
    const body = new THREE.Mesh(tGeo(new THREE.CapsuleGeometry(0.42, 1.35, 8, 12)), furMat);
    body.rotation.x = Math.PI / 2;
    body.position.y = 0.82;
    const head = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.34, 10, 10)), furMat);
    head.position.set(0, 1.02, 0.96);
    const tail = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.05, 0.08, 0.95, 6)), furMat);
    tail.rotation.x = -0.9;
    tail.position.set(0, 0.92, -1.08);
    root.add(body, head, tail);
    for (let i = -2; i <= 2; i++) {
      const band = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.86, 0.45, 0.1)), stripeMat);
      band.position.set(0, 0.96, i * 0.28);
      root.add(band);
    }
    for (const sx of [-0.28, 0.28]) {
      for (const sz of [-0.52, 0.52]) {
        const leg = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.11, 0.09, 0.65, 8)), furMat);
        leg.position.set(sx, 0.32, sz);
        root.add(leg);
      }
    }
  } else if (species === 'bear') {
    name = 'Himalayan Black Bear';
    maxHp = 280;
    hostile = true;
    speed = 4.2;
    hitRadius = 1.2;
    height = 1.5;
    const furMat = tMat(new THREE.MeshStandardMaterial({ color: 0x1e2022, roughness: 0.92 }));
    const markMat = tMat(new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.85 }));
    const body = new THREE.Mesh(tGeo(new THREE.CapsuleGeometry(0.56, 1.15, 8, 12)), furMat);
    body.rotation.x = Math.PI / 2;
    body.position.y = 0.98;
    const head = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.38, 10, 10)), furMat);
    head.position.set(0, 1.22, 0.92);
    const chestV = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.45, 0.26, 0.12)), markMat);
    chestV.position.set(0, 1.02, 0.72);
    root.add(body, head, chestV);
    for (const sx of [-0.36, 0.36]) {
      for (const sz of [-0.5, 0.5]) {
        const leg = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.15, 0.14, 0.78, 8)), furMat);
        leg.position.set(sx, 0.39, sz);
        root.add(leg);
      }
    }
  } else {
    name = 'Asian Elephant';
    maxHp = 650;
    hostile = false;
    speed = 2.1;
    hitRadius = 2.1;
    height = 3.2;
    const skinMat = tMat(new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.88 }));
    const tuskMat = tMat(new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.35 }));
    const body = new THREE.Mesh(tGeo(new THREE.SphereGeometry(1.45, 14, 12)), skinMat);
    body.scale.set(0.95, 1.0, 1.32);
    body.position.y = 2.15;
    const head = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.88, 12, 10)), skinMat);
    head.position.set(0, 2.55, 1.82);
    const trunk = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.16, 0.28, 1.75, 8)), skinMat);
    trunk.rotation.x = 0.25;
    trunk.position.set(0, 1.65, 2.65);
    root.add(body, head, trunk);
    for (const sx of [-0.72, 0.72]) {
      const ear = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.12, 1.05, 0.85)), skinMat);
      ear.rotation.y = sx < 0 ? 0.35 : -0.35;
      ear.position.set(sx * 1.35, 2.55, 1.55);
      const tusk = new THREE.Mesh(tGeo(new THREE.ConeGeometry(0.09, 0.92, 6)), tuskMat);
      tusk.rotation.x = Math.PI * 0.62;
      tusk.position.set(sx * 0.55, 2.1, 2.6);
      root.add(ear, tusk);
    }
    for (const sx of [-0.75, 0.75]) {
      for (const sz of [-0.95, 0.95]) {
        const leg = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.32, 0.3, 1.65, 10)), skinMat);
        leg.position.set(sx, 0.82, sz);
        root.add(leg);
      }
    }
  }

  return {
    species,
    name,
    root,
    hp: maxHp,
    maxHp,
    alive: true,
    hostile,
    x,
    y,
    z,
    yaw: Math.random() * Math.PI * 2,
    homeX: x,
    homeZ: z,
    speed,
    wanderTimer: 2 + Math.random() * 4,
    attackCooldown: 0,
    hitRadius,
    height,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

