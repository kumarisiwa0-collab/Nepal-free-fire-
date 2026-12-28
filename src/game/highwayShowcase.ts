import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

export interface HighwayFeatureFlags {
  proceduralNoise: boolean;
  normalMap: boolean;
  roughnessMap: boolean;
  ambientOcclusion: boolean;
  hdriSky: boolean;
  softShadows: boolean;
  rayTracing: boolean;
  emissiveLights: boolean;
  particles: boolean;
  volumetricLight: boolean;
  motionBlur: boolean;
  colorGrade: boolean;
  waveReveal: boolean;
  speedKmh: 60 | 100;
}

export const DEFAULT_HIGHWAY_FLAGS: HighwayFeatureFlags = {
  proceduralNoise: true,
  normalMap: true,
  roughnessMap: true,
  ambientOcclusion: true,
  hdriSky: true,
  softShadows: true,
  rayTracing: true,
  emissiveLights: false, // Day/Monsoon Sunset by default; toggle ON for Blue Hour Dusk + emissive glow!
  particles: true,
  volumetricLight: true,
  motionBlur: false,
  colorGrade: true,
  waveReveal: false,
  speedKmh: 60,
};

// ============================================================================
// DETERMINISTIC VALUE NOISE & FBM (Zero external images, repeatable every frame)
// ============================================================================
function hash2(x: number, y: number, seed = 17): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function vnoise(x: number, y: number, period: number, seed = 17): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y0 = ((yi % period) + period) % period;
  const y1 = (y0 + 1) % period;
  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = baseFreq;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += vnoise(u * freq, v * freq, freq, seed + i * 19) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function heightToNormalCanvas(heights: Float32Array, size: number, strength: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const at = (x: number, y: number) => heights[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      img.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      img.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function makeTex(canvas: HTMLCanvasElement, repeatX: number, repeatY: number, isColor: boolean): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  if (isColor) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

// Procedural Noise + Normal + Roughness sets (Road, Brick, Dhaka, Canvas, Tyre)
function buildHighwayTextures() {
  const size = 256;

  // --- 1. ASPHALT ROAD (grain, cracks, repair patches, terracotta dust, damp stains, puddle mask) ---
  const roadColorC = document.createElement('canvas');
  const roadRoughC = document.createElement('canvas');
  roadColorC.width = roadRoughC.width = size;
  roadColorC.height = roadRoughC.height = size;
  const rCtx = roadColorC.getContext('2d')!;
  const rgCtx = roadRoughC.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);
  const rgImg = rgCtx.createImageData(size, size);
  const rHeights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const macro = fbm(u, v, 4, 4, 11);
      const grain = fbm(u, v, 32, 2, 37);
      const crackNoise = Math.abs(fbm(u, v, 8, 3, 73) - 0.5);
      const crack = crackNoise < 0.022 ? (0.022 - crackNoise) / 0.022 : 0;
      const patch = fbm(u, v, 4, 2, 91) > 0.68 ? 1 : 0;
      const edgeDust = Math.pow(Math.abs(u - 0.5) * 2, 3.2);
      // Same noise drives puddle mask (puddles = 0.04 roughness, wet asphalt = 0.34-0.52)
      const puddleMask = macro > 0.56 && u > 0.10 && u < 0.90 ? Math.min(1, (macro - 0.56) * 4.5) : 0;

      let base = 42 + grain * 20 - patch * 9 - crack * 20;
      base *= 1 - puddleMask * 0.32; // Slightly darker inside smooth puddles
      const r = Math.min(255, Math.max(18, base + edgeDust * 52));
      const g = Math.min(255, Math.max(18, base + edgeDust * 30));
      const b = Math.min(255, Math.max(20, base + edgeDust * 12 + puddleMask * 8));

      // Painted highway dashed center yellow line + crisp white edge shoulders
      let lr = r;
      let lg = g;
      let lb = b;
      const centerDist = Math.abs(u - 0.5);
      if (centerDist < 0.011 && (v < 0.38 || (v > 0.54 && v < 0.92))) {
        lr = 228;
        lg = 180;
        lb = 40;
      } else if (Math.abs(u - 0.065) < 0.011 || Math.abs(u - 0.935) < 0.011) {
        lr = 214;
        lg = 216;
        lb = 212;
      }

      const idx = (y * size + x) * 4;
      rImg.data[idx] = lr;
      rImg.data[idx + 1] = lg;
      rImg.data[idx + 2] = lb;
      rImg.data[idx + 3] = 255;

      // Realistic roughness: puddles smooth 0.05, damp asphalt 0.36..0.52
      const roughVal = puddleMask > 0.2 ? 0.05 + (1 - puddleMask) * 0.24 : 0.36 + grain * 0.16;
      const rv = Math.round(Math.min(1, roughVal) * 255);
      rgImg.data[idx] = rv;
      rgImg.data[idx + 1] = rv;
      rgImg.data[idx + 2] = rv;
      rgImg.data[idx + 3] = 255;

      // Smooth puddles flatten height (no molten waves!); only grain & faint cracks catch light
      rHeights[y * size + x] = (grain * 0.18 - crack * 0.32 + patch * 0.04) * (1 - puddleMask * 0.9);
    }
  }
  rCtx.putImageData(rImg, 0, 0);
  rgCtx.putImageData(rgImg, 0, 0);
  const roadNormC = heightToNormalCanvas(rHeights, size, 1.15);

  // --- 2. NEWARI TEMPLE BRICK (terracotta dust, mortar, damp stains, stone/brick roughness 0.75) ---
  const bSize = 128;
  const brickC = document.createElement('canvas');
  const brickRC = document.createElement('canvas');
  brickC.width = brickRC.width = bSize;
  brickC.height = brickRC.height = bSize;
  const bCtx = brickC.getContext('2d')!;
  const brCtx = brickRC.getContext('2d')!;
  const bImg = bCtx.createImageData(bSize, bSize);
  const brImg = brCtx.createImageData(bSize, bSize);
  const bH = new Float32Array(bSize * bSize);
  for (let y = 0; y < bSize; y++) {
    const row = Math.floor(y / 12);
    for (let x = 0; x < bSize; x++) {
      const ox = (x + (row % 2) * 16) % 32;
      const oy = y % 12;
      const mortar = ox < 2 || oy < 2;
      const n = fbm(x / bSize, y / bSize, 8, 3, 29);
      const damp = fbm(x / bSize, y / bSize, 4, 2, 55);
      const dampDark = Math.max(0, damp - 0.55) * 0.55;
      const idx = (y * bSize + x) * 4;
      if (mortar) {
        bImg.data[idx] = 102;
        bImg.data[idx + 1] = 88;
        bImg.data[idx + 2] = 74;
        bH[y * bSize + x] = 0.08;
      } else {
        bImg.data[idx] = Math.round((136 + n * 48) * (1 - dampDark));
        bImg.data[idx + 1] = Math.round((56 + n * 24) * (1 - dampDark));
        bImg.data[idx + 2] = Math.round((36 + n * 18) * (1 - dampDark));
        bH[y * bSize + x] = 0.72 + n * 0.28;
      }
      bImg.data[idx + 3] = 255;
      const rv = Math.round((mortar ? 0.9 : 0.75 - dampDark * 0.35) * 255);
      brImg.data[idx] = brImg.data[idx + 1] = brImg.data[idx + 2] = rv;
      brImg.data[idx + 3] = 255;
    }
  }
  bCtx.putImageData(bImg, 0, 0);
  brCtx.putImageData(brImg, 0, 0);
  const brickNormC = heightToNormalCanvas(bH, bSize, 4.2);

  // --- 3. DHAKA TRIM & TEMPO CANVAS HOOD (woven pattern + canvas grain normal map) ---
  const dSize = 128;
  const dhakaC = document.createElement('canvas');
  dhakaC.width = dhakaC.height = dSize;
  const dCtx = dhakaC.getContext('2d')!;
  const dH = new Float32Array(dSize * dSize);
  dCtx.fillStyle = '#991b1b';
  dCtx.fillRect(0, 0, dSize, dSize);
  for (let y = 0; y < dSize; y += 16) {
    for (let x = 0; x < dSize; x += 16) {
      dCtx.fillStyle = '#eab308';
      dCtx.beginPath();
      dCtx.moveTo(x + 8, y + 1);
      dCtx.lineTo(x + 15, y + 8);
      dCtx.lineTo(x + 8, y + 15);
      dCtx.lineTo(x + 1, y + 8);
      dCtx.closePath();
      dCtx.fill();
      dCtx.fillStyle = '#0f172a';
      dCtx.fillRect(x + 6, y + 6, 4, 4);
    }
  }
  for (let y = 0; y < dSize; y++) {
    for (let x = 0; x < dSize; x++) {
      dH[y * dSize + x] = 0.5 + 0.35 * Math.sin(x * 1.4) * Math.sin(y * 1.4);
    }
  }
  const dhakaNormC = heightToNormalCanvas(dH, dSize, 3.0);

  // --- 4. CANVAS HOOD NORMAL ---
  const cvC = document.createElement('canvas');
  cvC.width = cvC.height = 128;
  const cvCtx = cvC.getContext('2d')!;
  cvCtx.fillStyle = '#14532d';
  cvCtx.fillRect(0, 0, 128, 128);
  const cvH = new Float32Array(128 * 128);
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const weave = 0.14 * Math.sin(x * 2.2) + 0.14 * Math.sin(y * 2.2);
      const sag = Math.sin((x / 128) * Math.PI * 3) * 0.3;
      const seam = y % 32 < 2 ? -0.3 : 0;
      cvH[y * 128 + x] = 0.5 + weave + sag + seam;
      const shade = Math.round(22 + (0.5 + sag) * 18);
      cvCtx.fillStyle = `rgb(${shade}, ${78 + shade}, ${40 + shade})`;
      cvCtx.fillRect(x, y, 1, 1);
    }
  }
  const canvasNormC = heightToNormalCanvas(cvH, 128, 3.6);

  // --- 5. TYRE TREAD (roughness 0.90) ---
  const tyC = document.createElement('canvas');
  tyC.width = tyC.height = 128;
  const tyH = new Float32Array(128 * 128);
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const chevron = Math.abs(((x + Math.abs(y - 64) * 0.7) % 18) - 9) < 3.5;
      tyH[y * 128 + x] = chevron ? 0.9 : 0.18;
    }
  }
  const tyreNormC = heightToNormalCanvas(tyH, 128, 4.5);

  // --- 6. CRISP NEPALI SHOP SIGN TEXTURE (high-res, never blurry!) ---
  const makeSignTex = (title: string, sub: string, bg: string, fg: string) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 160;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, c.width - 16, c.height - 16);
    ctx.fillStyle = fg;
    ctx.font = 'bold 54px "Oswald", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, c.width / 2, 64);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 28px monospace';
    ctx.fillText(sub, c.width / 2, 118);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };

  // --- 7. PRAYER FLAG STRIP ---
  const pfC = document.createElement('canvas');
  pfC.width = 256;
  pfC.height = 48;
  const pfCtx = pfC.getContext('2d')!;
  const pfCols = ['#1d4ed8', '#f8fafc', '#dc2626', '#16a34a', '#facc15'];
  for (let i = 0; i < 8; i++) {
    pfCtx.fillStyle = pfCols[i % pfCols.length];
    pfCtx.fillRect(i * 32 + 2, 4, 27, 40);
  }
  const prayerFlagTex = new THREE.CanvasTexture(pfC);
  prayerFlagTex.colorSpace = THREE.SRGBColorSpace;
  prayerFlagTex.wrapS = THREE.RepeatWrapping;

  // --- 8. SOFT CONTACT AO DISC (radius 1–2.5 m soft ground shadow) ---
  const aoC = document.createElement('canvas');
  aoC.width = aoC.height = 128;
  const aoCtx = aoC.getContext('2d')!;
  const aoGrad = aoCtx.createRadialGradient(64, 64, 10, 64, 64, 62);
  aoGrad.addColorStop(0, 'rgba(0,0,0,0.72)');
  aoGrad.addColorStop(0.55, 'rgba(0,0,0,0.38)');
  aoGrad.addColorStop(1, 'rgba(0,0,0,0.0)');
  aoCtx.fillStyle = aoGrad;
  aoCtx.fillRect(0, 0, 128, 128);
  const aoTex = new THREE.CanvasTexture(aoC);

  // --- 9. SOFT RADIAL MIST SPRITE (for silky wheel spray, never hard squares) ---
  const mistC = document.createElement('canvas');
  mistC.width = mistC.height = 64;
  const mistCtx = mistC.getContext('2d')!;
  const mistG = mistCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  mistG.addColorStop(0, 'rgba(226,238,248,0.62)');
  mistG.addColorStop(0.45, 'rgba(203,218,232,0.28)');
  mistG.addColorStop(1, 'rgba(203,218,232,0.0)');
  mistCtx.fillStyle = mistG;
  mistCtx.fillRect(0, 0, 64, 64);
  const mistTex = new THREE.CanvasTexture(mistC);

  // --- 10. NEPALI LICENSE PLATE ---
  const makePlateTex = (text: string, bg: string, fg: string) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 96;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, 246, 86);
    ctx.fillStyle = fg;
    ctx.font = 'bold 28px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 50);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  return {
    roadColor: makeTex(roadColorC, 1, 14, true),
    roadNormal: makeTex(roadNormC, 1, 14, false),
    roadRough: makeTex(roadRoughC, 1, 14, false),
    brickColor: makeTex(brickC, 2, 2, true),
    brickNormal: makeTex(brickNormC, 2, 2, false),
    brickRough: makeTex(brickRC, 2, 2, false),
    dhakaColor: makeTex(dhakaC, 2, 1, true),
    dhakaNormal: makeTex(dhakaNormC, 2, 1, false),
    canvasColor: makeTex(cvC, 1, 1, true),
    canvasNormal: makeTex(canvasNormC, 1, 1, false),
    tyreNormal: makeTex(tyreNormC, 4, 1, false),
    prayerFlagTex,
    aoTex,
    mistTex,
    plateTempo: makePlateTex('BA 1 JA 4521', '#15803d', '#ffffff'),
    plateJeep: makePlateTex('BA 2 CHA 8890', '#dc2626', '#ffffff'),
    signMomo: makeSignTex('HIMALAYAN MOMO', 'HOT TEA · CHOWK', '#7f1d1d', '#ffffff'),
    signTea: makeSignTex('DURBAR CHAI PASAL', 'नेपाली चिया · OPEN', '#0c4a6e', '#ffffff'),
    signGarage: makeSignTex('GORKHA MOTORS', '4x4 · TEMPO CARE', '#14532d', '#fde047'),
  };
}

// Procedural HDR Equirectangular Sky (Monsoon Sunset / Himalayan Daylight OR Blue Hour Dusk)
function buildHdriSkyCanvas(mode: 'sunset' | 'dusk'): HTMLCanvasElement {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (mode === 'dusk') {
    grad.addColorStop(0.0, '#070f26');
    grad.addColorStop(0.32, '#132449');
    grad.addColorStop(0.50, '#2a3560');
    grad.addColorStop(0.58, '#4c385a');
    grad.addColorStop(0.75, '#0b1420');
    grad.addColorStop(1.0, '#060a10');
  } else {
    grad.addColorStop(0.0, '#1e3a6e');
    grad.addColorStop(0.26, '#4876a8');
    grad.addColorStop(0.45, '#d98a5f');
    grad.addColorStop(0.53, '#f7c47c');
    grad.addColorStop(0.62, '#645b6e');
    grad.addColorStop(1.0, '#1c242b');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Low sun front-left glow
  const sx = w * 0.32;
  const sy = h * (mode === 'dusk' ? 0.56 : 0.48);
  const sunG = ctx.createRadialGradient(sx, sy, 4, sx, sy, mode === 'dusk' ? 54 : 88);
  if (mode === 'dusk') {
    sunG.addColorStop(0, 'rgba(255,160,96,0.55)');
    sunG.addColorStop(0.4, 'rgba(130,90,150,0.22)');
    sunG.addColorStop(1, 'rgba(0,0,0,0)');
  } else {
    sunG.addColorStop(0, 'rgba(255,248,220,1.0)');
    sunG.addColorStop(0.25, 'rgba(255,190,110,0.75)');
    sunG.addColorStop(1, 'rgba(255,130,60,0)');
  }
  ctx.fillStyle = sunG;
  ctx.fillRect(0, 0, w, h);

  // Broken clouds lit from below
  for (let i = 0; i < 42; i++) {
    const cx = (hash2(i, 3, 41) * w) | 0;
    const cy = (h * (0.14 + hash2(i, 9, 41) * 0.32)) | 0;
    const rw = 26 + hash2(i, 12, 41) * 68;
    const rh = 7 + hash2(i, 5, 41) * 14;
    const cg = ctx.createLinearGradient(cx, cy - rh, cx, cy + rh);
    if (mode === 'dusk') {
      cg.addColorStop(0, 'rgba(14,22,42,0.55)');
      cg.addColorStop(1, 'rgba(110,82,128,0.42)');
    } else {
      cg.addColorStop(0, 'rgba(72,78,98,0.45)');
      cg.addColorStop(1, 'rgba(255,196,128,0.68)');
    }
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

// Sculpted Yellow-and-Green Nepali Tempo Auto-Rickshaw (local forward = +Z; rotated Math.PI so it drives toward -Z away from chase camera)
function buildTempo(tex: ReturnType<typeof buildHighwayTextures>) {
  const g = new THREE.Group();
  const wheels: THREE.Mesh[] = [];
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.30, metalness: 0.22 });
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.34, metalness: 0.20 });
  const darkInteriorMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.9 });
  const canvasMat = new THREE.MeshStandardMaterial({
    map: tex.canvasColor,
    normalMap: tex.canvasNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.86,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const dhakaMat = new THREE.MeshStandardMaterial({
    map: tex.dhakaColor,
    normalMap: tex.dhakaNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.78,
  });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.16, metalness: 0.92 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.92 });
  const tyreMat = new THREE.MeshStandardMaterial({
    color: 0x16171a,
    normalMap: tex.tyreNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.9,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    roughness: 0.08,
    metalness: 0.12,
    transparent: true,
    opacity: 0.42,
    clearcoat: 1.0,
  });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff7d6, emissive: 0xffd27a, emissiveIntensity: 1.0 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.25 });
  const plateMat = new THREE.MeshStandardMaterial({ map: tex.plateTempo, roughness: 0.45 });

  // Lower frame chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.22, 2.75), new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.72, metalness: 0.45 }));
  chassis.position.set(0, 0.34, 0);
  chassis.castShadow = true;

  // Green passenger tub + rear panel + subtle yellow side panels
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.12, 1.98), darkInteriorMat);
  floor.position.set(0, 0.48, -0.32);

  const rearLower = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.56, 0.14), greenMat);
  rearLower.position.set(0, 0.76, -1.26);
  rearLower.castShadow = true;

  [-0.68, 0.68].forEach((sx) => {
    const sideGreen = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.58, 1.96), greenMat);
    sideGreen.position.set(sx, 0.76, -0.32);
    sideGreen.castShadow = true;
    const sideYellow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 1.98), yellowMat);
    sideYellow.position.set(sx, 1.12, -0.32);
    sideYellow.castShadow = true;
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 1.45), new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.8 }));
    bench.position.set(sx * 0.68, 0.74, -0.45);
    const mudflap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.04), rubberMat);
    mudflap.position.set(sx * 1.08, 0.24, -1.16);
    g.add(sideGreen, sideYellow, bench, mudflap);
  });

  // Passenger silhouette hints inside open cabin
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.48, 0.10), new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.82 }));
  seatBack.position.set(0, 0.92, -0.05);
  const driverTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.48, 10), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 }));
  driverTorso.position.set(0, 1.06, 0.28);
  const driverHead = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), new THREE.MeshStandardMaterial({ color: 0xc28f68, roughness: 0.75 }));
  driverHead.position.set(0, 1.40, 0.28);

  // Rear yellow upper cowl + Dhaka decorative trim band
  const rearYellow = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.24, 0.14), yellowMat);
  rearYellow.position.set(0, 1.12, -1.26);
  const dhakaTrim = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.12, 2.02), dhakaMat);
  dhakaTrim.position.set(0, 0.96, -0.32);

  // Curved front nose cowl (+Z)
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.68, 0.82, 16, 1, false, 0, Math.PI), yellowMat);
  nose.rotation.y = Math.PI / 2;
  nose.position.set(0, 0.78, 0.72);
  nose.castShadow = true;

  // Sculpted arched green canvas canopy roof with soft rounded rear hood valence
  const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 2.34, 20, 1, false, 0, Math.PI), canvasMat);
  hood.rotation.z = Math.PI / 2;
  hood.rotation.y = Math.PI / 2;
  hood.scale.set(1, 0.48, 1);
  hood.position.set(0, 1.56, -0.10);
  hood.castShadow = true;

  const rearCurtain = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.48, 0.06), canvasMat);
  rearCurtain.position.set(0, 1.46, -1.24);
  const rearWindow = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.24, 0.08), glassMat);
  rearWindow.position.set(0, 1.44, -1.25);

  // Side support frame ribs
  const pillarGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.82, 8);
  [-0.68, 0.68].forEach((px) => {
    const pf = new THREE.Mesh(pillarGeo, chromeMat);
    pf.position.set(px, 1.38, 0.72);
    const pm = new THREE.Mesh(pillarGeo, chromeMat);
    pm.position.set(px, 1.38, -0.32);
    const pr = new THREE.Mesh(pillarGeo, chromeMat);
    pr.position.set(px, 1.38, -1.24);
    g.add(pf, pm, pr);
  });

  // Chrome bumpers + rear license plate + red tail/brake lights + front headlights
  const fBump = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.42, 8), chromeMat);
  fBump.rotation.z = Math.PI / 2;
  fBump.position.set(0, 0.42, 1.40);
  const rBump = fBump.clone();
  rBump.position.set(0, 0.42, -1.40);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.04), plateMat);
  plate.position.set(0, 0.62, -1.35);

  [-0.48, 0.48].forEach((hx) => {
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 14), headMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(hx, 0.78, 1.38);
    // Glowing red rear brake lights + amber turn indicators
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.06), tailMat);
    tl.position.set(hx, 0.78, -1.35);
    const amber = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.10, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.7 })
    );
    amber.position.set(hx + (hx < 0 ? -0.17 : 0.17), 0.78, -1.35);
    g.add(hl, tl, amber);
  });

  // Spoked wheels (1 front + 2 rear)
  const wGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.18, 20);
  wGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.20, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const wPos: [number, number, number][] = [
    [0, 0.28, 1.02],
    [-0.76, 0.28, -0.78],
    [0.76, 0.28, -0.78],
  ];
  wPos.forEach(([wx, wy, wz]) => {
    const wt = new THREE.Mesh(wGeo, tyreMat);
    wt.position.set(wx, wy, wz);
    wt.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, chromeMat);
    wt.add(rim);
    g.add(wt);
    wheels.push(wt);
  });

  // Soft grounded AO contact shadow disc
  const ao = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 3.8),
    new THREE.MeshBasicMaterial({ map: tex.aoTex, transparent: true, depthWrite: false })
  );
  ao.rotation.x = -Math.PI / 2;
  ao.position.set(0, 0.03, -0.1);
  g.add(ao);

  g.add(chassis, floor, rearLower, rearYellow, dhakaTrim, seatBack, driverTorso, driverHead, nose, hood, rearCurtain, rearWindow, fBump, rBump, plate);
  return { group: g, wheels, headMat, tailMat, ao, canvasMat, dhakaMat, tyreMat };
}

// Sculpted 4x4 Himalayan Jeep (local forward = +Z; rotated Math.PI so spare wheel & red tail lights face chase camera!)
function buildJeep(tex: ReturnType<typeof buildHighwayTextures>) {
  const g = new THREE.Group();
  const wheels: THREE.Mesh[] = [];
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3b4d34, roughness: 0.36, metalness: 0.32 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.62, metalness: 0.4 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.2, metalness: 0.88 });
  const tyreMat = new THREE.MeshStandardMaterial({
    color: 0x141416,
    normalMap: tex.tyreNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.9,
  });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.85 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.08,
    transparent: true,
    opacity: 0.36,
    clearcoat: 1.0,
  });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xffd580, emissiveIntensity: 1.0 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.35 });
  const plateMat = new THREE.MeshStandardMaterial({ map: tex.plateJeep, roughness: 0.45 });

  // Lower body shell + flared wheel arches + sculpted hood
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.72, 3.85), bodyMat);
  hull.position.set(0, 0.88, 0);
  hull.castShadow = true;
  hull.receiveShadow = true;

  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.22, 1.48), bodyMat);
  hood.position.set(0, 1.28, 1.12);
  hood.castShadow = true;

  // Rear heavy-duty bumper + dual exhaust + license plate + mudflaps
  const rBump = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.22, 0.24), trimMat);
  rBump.position.set(0, 0.56, -1.96);
  const fBump = rBump.clone();
  fBump.position.set(0, 0.56, 1.96);
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.38, 10), chromeMat);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(-0.62, 0.42, -1.98);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.20, 0.04), plateMat);
  plate.position.set(-0.56, 0.76, -1.96);

  [-0.98, 0.98].forEach((fx) => {
    const flareF = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 1.06), trimMat);
    flareF.position.set(fx, 0.98, 1.32);
    const flareR = flareF.clone();
    flareR.position.set(fx, 0.98, -1.28);
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.04), trimMat);
    flap.position.set(fx, 0.32, -1.78);
    g.add(flareF, flareR, flap);
  });

  // Cab roof + luggage rack + roll bar cage + tinted rear window
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.12, 2.15), trimMat);
  roof.position.set(0, 2.02, -0.52);
  roof.castShadow = true;
  const rack = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, 1.65), chromeMat);
  rack.position.set(0, 2.14, -0.62);

  const wind = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.62, 0.06), glassMat);
  wind.position.set(0, 1.64, 0.48);
  wind.rotation.x = -0.22;
  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.56, 0.06), glassMat);
  rearGlass.position.set(0, 1.62, -1.52);

  const pGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.84, 8);
  [[-0.82, 0.42], [0.82, 0.42], [-0.82, -1.52], [0.82, -1.52]].forEach(([px, pz]) => {
    const p = new THREE.Mesh(pGeo, trimMat);
    p.position.set(px, 1.62, pz);
    g.add(p);
  });

  // Roof spotlights + front headlights + crisp red rear brake lights
  [-0.64, 0.64].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 12), headMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(lx, 0.98, 1.94);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.07), tailMat);
    tl.position.set(lx * 1.12, 0.96, -1.94);
    const spot = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 10), headMat);
    spot.rotation.x = Math.PI / 2;
    spot.position.set(lx * 0.72, 2.16, 0.48);
    g.add(hl, tl, spot);
  });

  // Rear-mounted full-size spare wheel with metallic rim
  const spareGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.24, 20);
  spareGeo.rotateX(Math.PI / 2);
  const spare = new THREE.Mesh(spareGeo, tyreMat);
  spare.position.set(0.18, 1.16, -2.06);
  spare.castShadow = true;
  const spareRim = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.26, 12).rotateX(Math.PI / 2), rimMat);
  spare.add(spareRim);

  // 4 knobby off-road tyres
  const wGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.30, 20);
  wGeo.rotateZ(Math.PI / 2);
  const rGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.32, 12);
  rGeo.rotateZ(Math.PI / 2);
  [[-1.02, 1.32], [1.02, 1.32], [-1.02, -1.28], [1.02, -1.28]].forEach(([wx, wz]) => {
    const w = new THREE.Mesh(wGeo, tyreMat);
    w.position.set(wx, 0.44, wz);
    w.castShadow = true;
    w.add(new THREE.Mesh(rGeo, rimMat));
    g.add(w);
    wheels.push(w);
  });

  // Soft grounded AO contact shadow disc (radius ~2.4 m)
  const ao = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 5.2),
    new THREE.MeshBasicMaterial({ map: tex.aoTex, transparent: true, depthWrite: false })
  );
  ao.rotation.x = -Math.PI / 2;
  ao.position.set(0, 0.03, 0);
  g.add(ao);

  g.add(hull, hood, rBump, fBump, exhaust, plate, roof, rack, wind, rearGlass, spare);
  return { group: g, wheels, headMat, tailMat, ao, tyreMat };
}

export class NepalHighwayShowcaseEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private motionBlurPass: ShaderPass | null = null;
  private colorGradePass: ShaderPass | null = null;
  private flags: HighwayFeatureFlags;
  private tex: ReturnType<typeof buildHighwayTextures>;
  private isSoftwareGl = false;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private roadMat: THREE.MeshStandardMaterial;
  private roadReflector: Reflector | null = null;
  private roadMesh: THREE.Mesh;
  private skyDome: THREE.Mesh;
  private skySunsetTex: THREE.CanvasTexture;
  private skyDuskTex: THREE.CanvasTexture;
  private pmrem: THREE.PMREMGenerator;
  private envSunset: THREE.Texture;
  private envDusk: THREE.Texture;

  private tempo: ReturnType<typeof buildTempo>;
  private jeep: ReturnType<typeof buildJeep>;
  private scrollGroups: THREE.Group[] = [];
  private aoMeshes: THREE.Object3D[] = [];
  private brickMats: THREE.MeshStandardMaterial[] = [];
  private emissiveMats: THREE.MeshStandardMaterial[] = [];
  private emissiveLights: THREE.PointLight[] = [];
  private volBeams: THREE.Mesh[] = [];
  private rainLines: THREE.LineSegments;
  private rippleMeshes: THREE.Mesh[] = [];
  private sprayPoints: THREE.Points;
  private waveRing: THREE.Mesh;
  private waveTimer = 0;

  private rafId = 0;
  private swTimer: number | null = null;
  private lastTime = performance.now();
  private totalTime = 0;
  private disposed = false;

  constructor(container: HTMLElement, initialFlags: HighwayFeatureFlags) {
    this.container = container;
    this.flags = { ...initialFlags };
    const w = Math.max(320, container.clientWidth);
    const h = Math.max(200, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    const gl = this.renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const ren = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL));
      this.isSoftwareGl = /swiftshader|llvmpipe|software/i.test(ren);
    }

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x4b5563, 0.0085);

    // EXACT REQUESTED CHASE CAMERA: 5.5 m behind and 2.5 m up
    this.camera = new THREE.PerspectiveCamera(56, w / h, 0.15, 420);
    this.camera.position.set(0.0, 2.5, 5.5);
    this.camera.lookAt(0.0, 1.15, -14.0);

    this.tex = buildHighwayTextures();

    // HDRI Sky Equirectangular Textures & PMREM environment lighting
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.skySunsetTex = new THREE.CanvasTexture(buildHdriSkyCanvas('sunset'));
    this.skySunsetTex.mapping = THREE.EquirectangularReflectionMapping;
    this.skySunsetTex.colorSpace = THREE.SRGBColorSpace;
    this.skyDuskTex = new THREE.CanvasTexture(buildHdriSkyCanvas('dusk'));
    this.skyDuskTex.mapping = THREE.EquirectangularReflectionMapping;
    this.skyDuskTex.colorSpace = THREE.SRGBColorSpace;
    this.envSunset = this.pmrem.fromEquirectangular(this.skySunsetTex).texture;
    this.envDusk = this.pmrem.fromEquirectangular(this.skyDuskTex).texture;

    this.skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(280, 32, 16),
      new THREE.MeshBasicMaterial({ map: this.skySunsetTex, side: THREE.BackSide, fog: false })
    );
    this.scene.add(this.skyDome);

    // Sun & Sky lighting (low sun at front left!)
    this.sunLight = new THREE.DirectionalLight(0xffcf92, 2.3);
    this.sunLight.position.set(-48, 22, -38);
    this.sunLight.castShadow = true;
    const shadowSize = this.isSoftwareGl ? 512 : 2048;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 160;
    const d = 36;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0006;
    this.hemiLight = new THREE.HemisphereLight(0xf6c28b, 0x263138, 0.85);
    const rimFill = new THREE.DirectionalLight(0x9ec5f0, 0.65);
    rimFill.position.set(14, 16, 22);
    this.scene.add(this.sunLight, this.hemiLight, rimFill);

    // Wet Highway Reflector (Feature #7: Ray-traced / Planar reflections mirroring Tempo, Jeep, Temples, Gloo Walls & Sky)
    if (!this.isSoftwareGl) {
      this.roadReflector = new Reflector(new THREE.PlaneGeometry(11.5, 190), {
        clipBias: 0.004,
        textureWidth: 512,
        textureHeight: 512,
        color: 0x6c8899,
      });
      this.roadReflector.rotation.x = -Math.PI / 2;
      this.roadReflector.position.set(0, -0.04, -55);
      this.scene.add(this.roadReflector);
    }

    // Highway PBR Surface (calm, realistic damp asphalt — no molten chrome ripples)
    this.roadMat = new THREE.MeshStandardMaterial({
      map: this.tex.roadColor,
      normalMap: this.tex.roadNormal,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: this.tex.roadRough,
      roughness: 1.0,
      metalness: 0.14,
      transparent: !this.isSoftwareGl,
      opacity: this.isSoftwareGl ? 1.0 : 0.78,
    });
    this.roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 190), this.roadMat);
    this.roadMesh.rotation.x = -Math.PI / 2;
    this.roadMesh.position.set(0, 0, -55);
    this.roadMesh.receiveShadow = true;
    this.scene.add(this.roadMesh);

    // Lush roadside terrain & Multi-Layered Himalayan Mountain Ridges with vertex-colored snowline
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x35422d, roughness: 0.96 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(380, 280), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.08, -75);
    ground.receiveShadow = true;
    this.scene.add(ground);

    const buildRidgeLayer = (zPos: number, baseH: number, width: number, seed: number, rockHex: number, snowHex: number) => {
      const geo = new THREE.PlaneGeometry(width, 96, 40, 6);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      const colors = new Float32Array(pos.count * 3);
      const rockCol = new THREE.Color(rockHex);
      const mistCol = new THREE.Color(0x4b5563);
      const snowCol = new THREE.Color(snowHex);
      const tmp = new THREE.Color();

      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const t = (y + 48) / 96; // 0 bottom -> 1 ridge crest
        const u = (x + width / 2) / width;
        const ridgeProfile =
          Math.pow(fbm(u, seed * 0.17, 6, 4, seed), 1.15) * 0.8 +
          Math.sin(u * Math.PI * 5.2 + seed) * 0.18 +
          Math.abs(Math.sin(u * Math.PI * 11 + seed * 2)) * 0.14;
        const height = Math.max(0, t * baseH * (0.45 + ridgeProfile));
        pos.setY(i, height - 4);
        pos.setZ(i, (1 - t) * 28);

        const snowFactor = THREE.MathUtils.smoothstep(height / baseH, 0.56, 0.82);
        const mistFactor = THREE.MathUtils.smoothstep(t, 0.0, 0.35);
        tmp.copy(mistCol).lerp(rockCol, mistFactor).lerp(snowCol, snowFactor);
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.04, side: THREE.DoubleSide })
      );
      mesh.position.set(0, 0, zPos);
      this.scene.add(mesh);
    };
    buildRidgeLayer(-112, 34, 280, 17, 0x2f4332, 0x62706b);
    buildRidgeLayer(-158, 66, 360, 43, 0x3b485b, 0xf2e7dc);
    buildRidgeLayer(-204, 88, 420, 89, 0x4b566b, 0xfff3e6);

    // Hero Vehicles: Yellow-and-Green Nepali Tempo (front lane) & 4x4 Himalayan Jeep (passing right!)
    // Rotate Math.PI so vehicles face -Z (driving AWAY from chase camera toward mountains & temple!)
    this.tempo = buildTempo(this.tex);
    this.tempo.group.rotation.y = Math.PI;
    this.tempo.group.position.set(-1.55, 0, 0);
    this.scene.add(this.tempo.group);
    this.aoMeshes.push(this.tempo.ao);

    this.jeep = buildJeep(this.tex);
    this.jeep.group.rotation.y = Math.PI;
    this.jeep.group.position.set(1.95, 0, -2.8);
    this.scene.add(this.jeep.group);
    this.aoMeshes.push(this.jeep.ao);

    // Subtle Volumetric Light Cones projecting FORWARD down the road ahead of headlights
    const volMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color(0xffdfa0) }, uAlpha: { value: 0.14 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 uColor; uniform float uAlpha; varying vec2 vUv; void main(){ float fade = (1.0 - vUv.y) * smoothstep(0.0,0.25,vUv.y); gl_FragColor = vec4(uColor, fade * uAlpha); }`,
    });
    const addBeam = (parent: THREE.Object3D, x: number, y: number, z: number, r: number, len: number, rotX: number) => {
      const m = new THREE.Mesh(new THREE.ConeGeometry(r, len, 18, 1, true), volMat);
      m.position.set(x, y, z);
      m.rotation.x = rotX;
      parent.add(m);
      this.volBeams.push(m);
    };
    addBeam(this.tempo.group, -0.45, 0.72, 4.9, 1.15, 7.0, -Math.PI / 2);
    addBeam(this.tempo.group, 0.45, 0.72, 4.9, 1.15, 7.0, -Math.PI / 2);
    addBeam(this.jeep.group, -0.60, 0.90, 5.8, 1.45, 7.6, -Math.PI / 2);
    addBeam(this.jeep.group, 0.60, 0.90, 5.8, 1.45, 7.6, -Math.PI / 2);

    // Repeating Roadside World Segments (Temples, Stupas, Nepali Shops, Trees, Prayer Flags, Gloo Walls, Lamps)
    const segCount = 6;
    const brickMat = new THREE.MeshStandardMaterial({
      map: this.tex.brickColor,
      normalMap: this.tex.brickNormal,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughnessMap: this.tex.brickRough,
      roughness: 1.0,
    });
    this.brickMats.push(brickMat);
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x5c2214, roughness: 0.72 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.2, metalness: 0.92 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1ece2, roughness: 0.8 });
    const glooMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.82,
      roughness: 0.14,
      metalness: 0.25,
    });
    this.emissiveMats.push(glooMat);

    for (let s = 0; s < segCount; s++) {
      const seg = new THREE.Group();
      seg.position.z = 22 - s * 28;

      // Left side: Sculpted Newari Pagoda Temple OR Nepali Shop + Sign + Warm Diya
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x3f2414, roughness: 0.85 });
      if (s % 2 === 0) {
        const temple = new THREE.Group();
        temple.position.set(-10.8, 0, 0);
        const plinth1 = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.65, 7.2), new THREE.MeshStandardMaterial({ color: 0x6b6159, roughness: 0.92 }));
        plinth1.position.y = 0.32;
        plinth1.receiveShadow = true;
        const plinth2 = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.55, 6.3), new THREE.MeshStandardMaterial({ color: 0x7b6f64, roughness: 0.9 }));
        plinth2.position.y = 0.92;
        const base = new THREE.Mesh(new THREE.BoxGeometry(5.1, 2.7, 5.1), brickMat);
        base.position.y = 2.55;
        base.castShadow = true;
        base.receiveShadow = true;
        const doorway = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.75, 1.35), new THREE.MeshStandardMaterial({ color: 0x2d160a, emissive: 0xffa733, emissiveIntensity: 0.55 }));
        doorway.position.set(2.55, 2.08, 0);
        this.emissiveMats.push(doorway.material as THREE.MeshStandardMaterial);
        [-2.0, -0.95, 0.95, 2.0].forEach((pz) => {
          const col = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.4, 0.24), woodMat);
          col.position.set(2.68, 2.38, pz);
          temple.add(col);
        });
        const r1 = new THREE.Mesh(new THREE.ConeGeometry(4.9, 1.25, 4), roofMat);
        r1.rotation.y = Math.PI / 4;
        r1.position.y = 4.35;
        const tier2 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.0, 3.4), brickMat);
        tier2.position.y = 5.45;
        const r2 = new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.2, 4), roofMat);
        r2.rotation.y = Math.PI / 4;
        r2.position.y = 6.95;
        const pinnacleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.55, 0.45, 10), goldMat);
        pinnacleBase.position.y = 7.75;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.65, 10), goldMat);
        spire.position.y = 8.7;
        const tao = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 9.6), new THREE.MeshBasicMaterial({ map: this.tex.aoTex, transparent: true, depthWrite: false }));
        tao.rotation.x = -Math.PI / 2;
        tao.position.y = 0.04;
        this.aoMeshes.push(tao);
        temple.add(plinth1, plinth2, base, doorway, r1, tier2, r2, pinnacleBase, spire, tao);
        seg.add(temple);
      } else {
        const shop = new THREE.Group();
        shop.position.set(-10.2, 0, 0);
        const wall = new THREE.Mesh(new THREE.BoxGeometry(5.4, 3.6, 6.2), brickMat);
        wall.position.y = 1.8;
        wall.castShadow = true;
        const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.25, 6.8), new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.85 }));
        roofSlab.position.y = 3.72;
        const awning = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 6.3), new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.72 }));
        awning.position.set(3.45, 2.38, 0);
        awning.rotation.z = -0.22;
        awning.castShadow = true;
        [-2.7, 2.7].forEach((pz) => {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.25, 8), woodMat);
          post.position.set(4.25, 1.12, pz);
          shop.add(post);
        });
        const signMat = new THREE.MeshStandardMaterial({
          map: s % 3 === 1 ? this.tex.signMomo : this.tex.signTea,
          emissiveMap: s % 3 === 1 ? this.tex.signMomo : this.tex.signTea,
          emissive: 0xffffff,
          emissiveIntensity: 0.35,
          roughness: 0.3,
        });
        this.emissiveMats.push(signMat);
        const sign = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.25, 4.0), signMat);
        sign.position.set(3.95, 3.10, 0);
        const sAo = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 8.8), new THREE.MeshBasicMaterial({ map: this.tex.aoTex, transparent: true, depthWrite: false }));
        sAo.rotation.x = -Math.PI / 2;
        sAo.position.y = 0.04;
        this.aoMeshes.push(sAo);
        shop.add(wall, roofSlab, awning, sign, sAo);
        seg.add(shop);
      }

      // Right side: Whitewashed Stupa OR Cyan Gloo Wall + Himalayan Tree
      if (s % 2 === 1) {
        const stupa = new THREE.Group();
        stupa.position.set(10.8, 0, -2);
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.2, 5.6), whiteMat);
        plinth.position.y = 0.6;
        plinth.castShadow = true;
        const dome = new THREE.Mesh(new THREE.SphereGeometry(2.3, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), whiteMat);
        dome.position.y = 1.2;
        dome.castShadow = true;
        const harmika = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.8, 1.15), goldMat);
        harmika.position.y = 3.8;
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.4, 10), goldMat);
        sp.position.y = 5.4;
        stupa.add(plinth, dome, harmika, sp);
        seg.add(stupa);
      } else {
        const gloo = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.75, 0.32), glooMat);
        gloo.position.set(7.4, 0.88, -3);
        gloo.rotation.y = -0.35;
        gloo.castShadow = true;
        const gAo = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.6), new THREE.MeshBasicMaterial({ map: this.tex.aoTex, transparent: true, depthWrite: false }));
        gAo.rotation.x = -Math.PI / 2;
        gAo.position.set(7.4, 0.04, -3);
        this.aoMeshes.push(gAo);
        seg.add(gloo, gAo);
      }

      // Multi-tiered sculpted Himalayan Deodar Pine trees (both sides)
      const addDeodar = (tx: number, tz: number, sc: number) => {
        const tr = new THREE.Group();
        tr.position.set(tx, 0, tz);
        tr.scale.setScalar(sc);
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.28, 3.8, 8),
          new THREE.MeshStandardMaterial({ color: 0x3e2d1e, roughness: 0.94 })
        );
        trunk.position.y = 1.9;
        trunk.castShadow = true;
        tr.add(trunk);
        const fColors = [0x173a20, 0x1d4626, 0x23522d, 0x285e33];
        const tiers: [number, number, number][] = [
          [2.15, 2.2, 3.1],
          [1.75, 2.0, 4.3],
          [1.32, 1.8, 5.45],
          [0.88, 1.6, 6.5],
        ];
        tiers.forEach(([rad, ht, ty], idx) => {
          const sk = new THREE.Mesh(
            new THREE.ConeGeometry(rad, ht, 8),
            new THREE.MeshStandardMaterial({ color: fColors[idx], roughness: 0.9 })
          );
          sk.position.y = ty;
          sk.rotation.y = idx * 0.55;
          tr.add(sk);
        });
        seg.add(tr);
      };
      addDeodar(-7.5, -8, 1.05 + (s % 2) * 0.14);
      addDeodar(8.8, -11, 0.92 + ((s + 1) % 2) * 0.18);

      // Prayer Flag poles with natural catenary sagging rope & individual pennant flags
      const poleGeo = new THREE.CylinderGeometry(0.075, 0.10, 7.0, 8);
      const pMat = new THREE.MeshStandardMaterial({ color: 0x3b2f26, roughness: 0.85 });
      const poleL = new THREE.Mesh(poleGeo, pMat);
      poleL.position.set(-6.1, 3.5, 0);
      const poleR = new THREE.Mesh(poleGeo, pMat);
      poleR.position.set(6.1, 3.5, 0);
      const ropePts: THREE.Vector3[] = [];
      const pfCols = [0x1d4ed8, 0xf8fafc, 0xdc2626, 0x16a34a, 0xfacc15];
      for (let k = 0; k <= 16; k++) {
        const u = k / 16;
        const x = -6.1 + u * 12.2;
        const sag = Math.sin(u * Math.PI) * 0.78;
        const y = 6.55 - sag;
        ropePts.push(new THREE.Vector3(x, y, 0));
        if (k > 0 && k < 16) {
          const pennant = new THREE.Mesh(
            new THREE.PlaneGeometry(0.58, 0.44),
            new THREE.MeshBasicMaterial({ color: pfCols[k % pfCols.length], side: THREE.DoubleSide })
          );
          pennant.position.set(x, y - 0.24, 0.02);
          pennant.rotation.x = Math.sin(k * 1.1) * 0.12;
          seg.add(pennant);
        }
      }
      const ropeGeo = new THREE.BufferGeometry().setFromPoints(ropePts);
      const rope = new THREE.Line(ropeGeo, new THREE.LineBasicMaterial({ color: 0x1e293b }));
      seg.add(poleL, poleR, rope);

      // Emissive street lamp & warm diya light on road shoulder
      const bulbMat = new THREE.MeshStandardMaterial({ color: 0xffd580, emissive: 0xffb347, emissiveIntensity: 0.4 });
      this.emissiveMats.push(bulbMat);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), bulbMat);
      bulb.position.set(-5.3, 6.4, 0);
      const ptLight = new THREE.PointLight(0xffb866, 0, 16, 1.5);
      ptLight.position.set(-5.2, 5.2, 0);
      this.emissiveLights.push(ptLight);
      seg.add(bulb, ptLight);
      addBeam(seg, -5.2, 3.2, 0, 2.2, 6.0, 0);

      this.scene.add(seg);
      this.scrollGroups.push(seg);
    }

    // Rain Particles (subtle monsoon streaks)
    const rainN = this.isSoftwareGl ? 360 : 980;
    const rPos = new Float32Array(rainN * 6);
    for (let i = 0; i < rainN; i++) {
      const rx = (hash2(i, 1, 7) - 0.5) * 38;
      const ry = hash2(i, 2, 7) * 18;
      const rz = 8 - hash2(i, 3, 7) * 58;
      rPos[i * 6] = rx;
      rPos[i * 6 + 1] = ry;
      rPos[i * 6 + 2] = rz;
      rPos[i * 6 + 3] = rx - 0.06;
      rPos[i * 6 + 4] = ry - 0.72;
      rPos[i * 6 + 5] = rz + 0.25;
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
    this.rainLines = new THREE.LineSegments(
      rGeo,
      new THREE.LineBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.26 })
    );
    this.scene.add(this.rainLines);

    // Expanding Puddle Ripple Rings along the wet highway
    const rpGeo = new THREE.RingGeometry(0.18, 0.24, 18);
    rpGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(
        rpGeo,
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.36, depthWrite: false })
      );
      m.position.set((hash2(i, 4, 21) - 0.5) * 8.5, 0.025, 2 - hash2(i, 8, 21) * 32);
      this.scene.add(m);
      this.rippleMeshes.push(m);
    }

    // Soft Rear-Wheel Mist Spray trailing behind Tempo & Jeep tyres (radial alpha texture — zero squares!)
    const spN = 110;
    const spPos = new Float32Array(spN * 3);
    for (let i = 0; i < spN; i++) {
      const isJeep = i % 2 === 0;
      const side = i % 4 < 2 ? -1 : 1;
      const ox = isJeep ? 1.95 + side * 1.02 : -1.55 + side * 0.76;
      spPos[i * 3] = ox + (hash2(i, 5, 9) - 0.5) * 0.45;
      spPos[i * 3 + 1] = 0.12 + hash2(i, 6, 9) * 0.48;
      spPos[i * 3 + 2] = (isJeep ? -1.4 : 0.95) + hash2(i, 7, 9) * 2.4;
    }
    const spGeo = new THREE.BufferGeometry();
    spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
    this.sprayPoints = new THREE.Points(
      spGeo,
      new THREE.PointsMaterial({
        map: this.tex.mistTex,
        color: 0xe2eef8,
        size: 0.78,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      })
    );
    this.scene.add(this.sprayPoints);

    // BONUS: Wave Reveal ground scan ring with glowing cyan grid rim
    this.waveRing = new THREE.Mesh(
      new THREE.RingGeometry(0.84, 1.0, 56),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })
    );
    this.waveRing.rotation.x = -Math.PI / 2;
    this.waveRing.position.set(0, 0.09, -1);
    this.waveRing.visible = false;
    this.scene.add(this.waveRing);

    // Post-processing pipeline (Bloom + Speed Motion Blur + Filmic Color Grade)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.16, 0.45, 0.86);
      this.composer.addPass(this.bloomPass);

      this.motionBlurPass = new ShaderPass({
        uniforms: { tDiffuse: { value: null }, uStrength: { value: 0.0 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          uniform sampler2D tDiffuse;
          uniform float uStrength;
          varying vec2 vUv;
          void main(){
            if (uStrength <= 0.001) { gl_FragColor = texture2D(tDiffuse, vUv); return; }
            vec2 dir = (vUv - vec2(0.5, 0.56)) * uStrength;
            vec4 col = vec4(0.0);
            for (int i = 0; i < 6; i++) {
              float t = float(i) / 5.0;
              col += texture2D(tDiffuse, vUv - dir * t);
            }
            gl_FragColor = col / 6.0;
          }
        `,
      });
      this.composer.addPass(this.motionBlurPass);

      this.colorGradePass = new ShaderPass({
        uniforms: { tDiffuse: { value: null }, uEnabled: { value: 1.0 }, uTime: { value: 0.0 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          uniform sampler2D tDiffuse;
          uniform float uEnabled;
          uniform float uTime;
          varying vec2 vUv;
          void main(){
            vec4 tex = texture2D(tDiffuse, vUv);
            if (uEnabled < 0.5) { gl_FragColor = tex; return; }
            vec3 c = tex.rgb;
            float luma = dot(c, vec3(0.299, 0.587, 0.114));
            // Teal shadows, warm highlights
            c = mix(c * vec3(0.88, 1.0, 1.08), c * vec3(1.08, 1.02, 0.92), smoothstep(0.2, 0.85, luma));
            // Slight saturation boost keeping crimson/gold/cyan/tempo rich
            c = mix(vec3(luma), c, 1.14);
            // Vignette
            float dist = distance(vUv, vec2(0.5));
            c *= smoothstep(0.92, 0.34, dist);
            // Fine film grain
            float grain = (fract(sin(dot(vUv * (uTime * 0.1 + 1.0), vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.025;
            gl_FragColor = vec4(c + grain, 1.0);
          }
        `,
      });
      this.composer.addPass(this.colorGradePass);
    }

    this.applyFlags(initialFlags);
    window.addEventListener('resize', this.handleResize);
    this.tick();
  }

  public applyFlags(next: HighwayFeatureFlags): void {
    const waveTriggered = next.waveReveal && !this.flags.waveReveal;
    this.flags = { ...next };

    // 1. Procedural Noise
    this.roadMat.map = next.proceduralNoise ? this.tex.roadColor : null;
    this.roadMat.color.setHex(next.proceduralNoise ? 0xffffff : 0x4b5563);
    this.brickMats.forEach((m) => {
      m.map = next.proceduralNoise ? this.tex.brickColor : null;
      m.color.setHex(next.proceduralNoise ? 0xffffff : 0x8b3a2b);
      m.needsUpdate = true;
    });

    // 2. Normal Map
    this.roadMat.normalMap = next.normalMap ? this.tex.roadNormal : null;
    this.tempo.canvasMat.normalMap = next.normalMap ? this.tex.canvasNormal : null;
    this.tempo.dhakaMat.normalMap = next.normalMap ? this.tex.dhakaNormal : null;
    this.tempo.tyreMat.normalMap = next.normalMap ? this.tex.tyreNormal : null;
    this.jeep.tyreMat.normalMap = next.normalMap ? this.tex.tyreNormal : null;
    this.brickMats.forEach((m) => {
      m.normalMap = next.normalMap ? this.tex.brickNormal : null;
      m.needsUpdate = true;
    });

    // 3. Roughness Map (puddles 0.04, wet asphalt 0.30, tyres 0.90, brick 0.75)
    this.roadMat.roughnessMap = next.roughnessMap ? this.tex.roadRough : null;
    this.roadMat.roughness = next.roughnessMap ? 1.0 : 0.72;
    this.brickMats.forEach((m) => {
      m.roughnessMap = next.roughnessMap ? this.tex.brickRough : null;
      m.roughness = next.roughnessMap ? 1.0 : 0.8;
      m.needsUpdate = true;
    });
    this.roadMat.needsUpdate = true;

    // 4. Ambient Occlusion (1–2.5 m soft contact shadows)
    this.aoMeshes.forEach((m) => (m.visible = next.ambientOcclusion));

    // 5. HDRI Sky + 8. Emissive Dusk Mode
    const isDusk = next.emissiveLights;
    const skyMat = this.skyDome.material as THREE.MeshBasicMaterial;
    skyMat.map = next.hdriSky ? (isDusk ? this.skyDuskTex : this.skySunsetTex) : null;
    skyMat.color.setHex(next.hdriSky ? 0xffffff : isDusk ? 0x0f172a : 0x64748b);
    skyMat.needsUpdate = true;
    this.scene.environment = next.hdriSky ? (isDusk ? this.envDusk : this.envSunset) : null;
    this.sunLight.intensity = isDusk ? 0.55 : 2.35;
    this.sunLight.color.setHex(isDusk ? 0x6c8cff : 0xffcf92);
    this.hemiLight.intensity = isDusk ? 0.38 : 0.88;
    this.scene.fog = new THREE.FogExp2(isDusk ? 0x0f1a2d : 0x8b8690, isDusk ? 0.0085 : 0.0052);

    // 6. Soft Shadows
    this.renderer.shadowMap.enabled = next.softShadows;
    this.sunLight.castShadow = next.softShadows;

    // 7. Ray-traced / Planar Road Reflections
    if (this.roadReflector) {
      this.roadReflector.visible = next.rayTracing;
      this.roadMat.transparent = next.rayTracing;
      this.roadMat.opacity = next.rayTracing ? 0.78 : 1.0;
    }

    // 8. Emissive Lights & Bloom
    this.emissiveLights.forEach((l) => (l.intensity = isDusk ? 22 : 0));
    this.emissiveMats.forEach((m) => (m.emissiveIntensity = isDusk ? 1.55 : 0.35));
    this.tempo.headMat.emissiveIntensity = isDusk ? 2.4 : 0.8;
    this.tempo.tailMat.emissiveIntensity = isDusk ? 2.6 : 0.85;
    this.jeep.headMat.emissiveIntensity = isDusk ? 2.4 : 0.8;
    this.jeep.tailMat.emissiveIntensity = isDusk ? 2.6 : 0.85;
    if (this.bloomPass) this.bloomPass.strength = isDusk ? 0.42 : 0.14;

    // 9. Particles (rain, ripples, rear-wheel spray)
    this.rainLines.visible = next.particles;
    this.rippleMeshes.forEach((m) => (m.visible = next.particles));
    this.sprayPoints.visible = next.particles;

    // 10. Volumetric Light Beams
    this.volBeams.forEach((b) => (b.visible = next.volumetricLight));

    // 11. Motion Blur + FOV widen (+6° at 100 km/h!)
    const targetFov = next.speedKmh === 100 ? 62 : 56;
    this.camera.fov = targetFov;
    this.camera.updateProjectionMatrix();
    if (this.motionBlurPass) {
      this.motionBlurPass.uniforms.uStrength.value = next.motionBlur ? (next.speedKmh === 100 ? 0.036 : 0.02) : 0.0;
    }

    // 12. Color Grade
    if (this.colorGradePass) {
      this.colorGradePass.uniforms.uEnabled.value = next.colorGrade ? 1.0 : 0.0;
    }

    // BONUS: Trigger expanding Wave Reveal ground scan
    if (waveTriggered) {
      this.triggerWaveReveal();
    }
  }

  public triggerWaveReveal(): void {
    this.waveTimer = 1.4;
    this.waveRing.visible = true;
    this.waveRing.scale.setScalar(0.8);
  }

  private handleResize = (): void => {
    const w = Math.max(320, this.container.clientWidth);
    const h = Math.max(200, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
  };

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    this.totalTime += dt;

    // Speed conversion (60 km/h = 16.67 m/s, 100 km/h = 27.78 m/s)
    const speedMps = this.flags.speedKmh / 3.6;

    // Scroll road textures & roadside architecture seamlessly past the vehicles
    this.tex.roadColor.offset.y = (this.tex.roadColor.offset.y + dt * speedMps * 0.072) % 1;
    this.tex.roadNormal.offset.y = this.tex.roadColor.offset.y;
    this.tex.roadRough.offset.y = this.tex.roadColor.offset.y;

    for (const seg of this.scrollGroups) {
      seg.position.z += speedMps * dt;
      if (seg.position.z > 28) seg.position.z -= 6 * 28;
    }

    // True angular wheel spin & gentle suspension bounce (vehicles rotated Math.PI so +x spins forward)
    this.tempo.wheels.forEach((w) => (w.rotation.x += (speedMps / 0.28) * dt));
    this.jeep.wheels.forEach((w) => (w.rotation.x += (speedMps / 0.44) * dt));
    this.tempo.group.position.y = Math.sin(this.totalTime * 11) * 0.012;
    this.jeep.group.position.y = Math.sin(this.totalTime * 9.5 + 1.4) * 0.016;
    this.tempo.group.position.x = -1.55 + Math.sin(this.totalTime * 0.9) * 0.12;
    this.jeep.group.position.x = 1.95 + Math.sin(this.totalTime * 0.65 + 2.0) * 0.14;

    // Deterministic Rain & Ripples
    if (this.flags.particles) {
      const rp = this.rainLines.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < rp.count; i += 2) {
        let y = rp.getY(i) - dt * 26;
        let z = rp.getZ(i) + speedMps * dt * 0.7;
        if (y < 0.05) y += 18;
        if (z > 10) z -= 58;
        rp.setY(i, y);
        rp.setZ(i, z);
        rp.setY(i + 1, y - 0.72);
        rp.setZ(i + 1, z + 0.25);
      }
      rp.needsUpdate = true;
      for (let i = 0; i < this.rippleMeshes.length; i++) {
        const m = this.rippleMeshes[i];
        const cyc = (this.totalTime * 1.6 + i * 0.29) % 1;
        m.scale.setScalar(0.35 + cyc * 2.2);
        (m.material as THREE.MeshBasicMaterial).opacity = (1 - cyc) * 0.34;
      }
    }

    // Expanding Wave Reveal scan ring
    if (this.waveTimer > 0) {
      this.waveTimer = Math.max(0, this.waveTimer - dt);
      const t = 1 - this.waveTimer / 1.4;
      this.waveRing.scale.setScalar(1 + t * 34);
      (this.waveRing.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.92;
      if (this.waveTimer <= 0) this.waveRing.visible = false;
    }

    if (this.colorGradePass) this.colorGradePass.uniforms.uTime.value = this.totalTime;

    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.swTimer = window.setTimeout(() => {
        if (!this.disposed) this.rafId = requestAnimationFrame(this.tick);
      }, 140);
    } else {
      this.rafId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    if (this.swTimer !== null) window.clearTimeout(this.swTimer);
    window.removeEventListener('resize', this.handleResize);
    this.roadReflector?.getRenderTarget().dispose();
    this.envSunset.dispose();
    this.envDusk.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
