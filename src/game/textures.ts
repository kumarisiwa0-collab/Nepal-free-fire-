import * as THREE from 'three';

export interface ProceduralTexturePack {
  brickMap: THREE.CanvasTexture;
  brickNormal: THREE.CanvasTexture;
  brickBump: THREE.CanvasTexture;
  woodMap: THREE.CanvasTexture;
  woodNormal: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  stoneMap: THREE.CanvasTexture;
  stoneNormal: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  plazaMap: THREE.CanvasTexture;
  plazaNormal: THREE.CanvasTexture;
  terrainDetailMap: THREE.CanvasTexture;
  terrainNormal: THREE.CanvasTexture;
  snowRockBump: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  stupaEyesMap: THREE.CanvasTexture;
  prayerFlagMap: THREE.CanvasTexture;
  nepalFlagMap: THREE.CanvasTexture;
  camoMap: THREE.CanvasTexture;
  camoNormal: THREE.CanvasTexture;
  dhakaMap: THREE.CanvasTexture;
  tinRoofMap: THREE.CanvasTexture;
  mudWallMap: THREE.CanvasTexture;
  cloudMap: THREE.CanvasTexture;
  cloudPuffMap: THREE.CanvasTexture;
  faceMap: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
  barkNormal: THREE.CanvasTexture;
  particleGlowMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Converts a grayscale height canvas into a true tangent-space RGB normal map
 * using a Sobel kernel so directional sunlight catches every carved brick, wood grain, and cobble!
 */
function buildNormalFromHeightCanvas(heightCanvas: HTMLCanvasElement, strength = 2.4): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const [out, outCtx] = makeCanvas(w, h);
  const dst = outCtx.createImageData(w, h);
  const d = dst.data;

  const sample = (x: number, y: number): number => {
    const cx = ((x % w) + w) % w;
    const cy = ((y % h) + h) % h;
    return src[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * w + x) * 4;
      d[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  outCtx.putImageData(dst, 0, 0);
  return out;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTexturePack {
  const all: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    all.push(t);
    return t;
  };

  // 1. High-Res Newari Terracotta Brick (512x512 Albedo + Normal + Bump with AO mortar)
  const [brickC, bCtx] = makeCanvas(512, 512);
  const [brickB, bbCtx] = makeCanvas(512, 512);
  const r1 = seededRand(101);
  bCtx.fillStyle = '#332219';
  bCtx.fillRect(0, 0, 512, 512);
  bbCtx.fillStyle = '#181818';
  bbCtx.fillRect(0, 0, 512, 512);
  const rows = 20;
  const cols = 6;
  const bh = 512 / rows;
  const bw = 512 / cols;
  for (let row = 0; row < rows; row++) {
    const off = row % 2 === 0 ? 0 : bw * 0.5;
    for (let col = -1; col <= cols; col++) {
      const x = col * bw + off;
      const y = row * bh;
      const shade = r1();
      const rr = Math.floor(124 + shade * 48);
      const gg = Math.floor(54 + shade * 24);
      const bb = Math.floor(35 + shade * 16);
      bCtx.fillStyle = `rgb(${rr},${gg},${bb})`;
      bCtx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
      // Top bevel highlight + bottom crevice AO
      bCtx.fillStyle = `rgba(255,210,180,${0.08 + shade * 0.08})`;
      bCtx.fillRect(x + 2, y + 2, bw - 4, 3);
      bCtx.fillStyle = `rgba(18,10,6,${0.2 + r1() * 0.16})`;
      bCtx.fillRect(x + 2, y + bh - 6, bw - 4, 4);
      // Micro pitting speckles
      for (let s = 0; s < 12; s++) {
        bCtx.fillStyle = r1() > 0.5 ? 'rgba(20,12,8,0.18)' : 'rgba(210,130,90,0.1)';
        bCtx.fillRect(x + 4 + r1() * (bw - 8), y + 4 + r1() * (bh - 8), 2 + r1() * 3, 2);
      }

      const bv = Math.floor(165 + shade * 80);
      bbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bbCtx.fillRect(x + 2.5, y + 2.5, bw - 5, bh - 5);
    }
  }
  const brickMap = track(finalizeTexture(brickC, maxAnisotropy, true, 2, 2));
  const brickBump = track(finalizeTexture(brickB, maxAnisotropy, false, 2, 2));
  const brickNormal = track(finalizeTexture(buildNormalFromHeightCanvas(brickB, 2.8), maxAnisotropy, false, 2, 2));

  // 2. Carved Dark Newari Wood (512x512 Albedo + Normal + Bump)
  const [woodC, wCtx] = makeCanvas(512, 512);
  const [woodB, wbCtx] = makeCanvas(512, 512);
  const r2 = seededRand(202);
  wCtx.fillStyle = '#311d11';
  wCtx.fillRect(0, 0, 512, 512);
  wbCtx.fillStyle = '#7a7a7a';
  wbCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) {
    const g = r2();
    wCtx.fillStyle = g > 0.5 ? `rgba(105,60,34,${0.18 + g * 0.22})` : `rgba(16,9,5,${0.25 + g * 0.16})`;
    wCtx.fillRect(0, y, 512, 2);
    wbCtx.fillStyle = g > 0.5 ? 'rgba(210,210,210,0.34)' : 'rgba(55,55,55,0.34)';
    wbCtx.fillRect(0, y, 512, 2);
  }
  // Ornate carved Newari horizontal lattice frieze
  for (let band = 48; band < 512; band += 96) {
    wCtx.fillStyle = '#1b0f08';
    wCtx.fillRect(0, band, 512, 16);
    wbCtx.fillStyle = '#202020';
    wbCtx.fillRect(0, band, 512, 16);
    for (let x = 8; x < 512; x += 32) {
      wCtx.fillStyle = '#754629';
      wCtx.fillRect(x, band + 2, 14, 12);
      wCtx.fillStyle = '#996039';
      wCtx.fillRect(x + 2, band + 4, 10, 4);
      wbCtx.fillStyle = '#efefef';
      wbCtx.fillRect(x, band + 2, 14, 12);
    }
  }
  const woodMap = track(finalizeTexture(woodC, maxAnisotropy, true, 1, 1));
  const woodBump = track(finalizeTexture(woodB, maxAnisotropy, false, 1, 1));
  const woodNormal = track(finalizeTexture(buildNormalFromHeightCanvas(woodB, 2.5), maxAnisotropy, false, 1, 1));

  // 3. Himalayan Stone Masonry (512x512 Albedo + Normal + Bump)
  const [stoneC, sCtx] = makeCanvas(512, 512);
  const [stoneB, sbCtx] = makeCanvas(512, 512);
  const r3 = seededRand(303);
  sCtx.fillStyle = '#48453f';
  sCtx.fillRect(0, 0, 512, 512);
  sbCtx.fillStyle = '#242424';
  sbCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 44) {
    let x = ((y / 44) | 0) % 2 === 0 ? 0 : -28;
    while (x < 512) {
      const w = 48 + Math.floor(r3() * 58);
      const t = 98 + Math.floor(r3() * 52);
      const warm = Math.floor(r3() * 14);
      sCtx.fillStyle = `rgb(${t + warm},${t + Math.floor(warm * 0.65)},${t - 6})`;
      sCtx.fillRect(x + 3, y + 3, w - 6, 38);
      sCtx.fillStyle = 'rgba(255,255,255,0.08)';
      sCtx.fillRect(x + 3, y + 3, w - 6, 3);
      sCtx.fillStyle = 'rgba(0,0,0,0.22)';
      sCtx.fillRect(x + 3, y + 37, w - 6, 4);
      const bv = 145 + Math.floor(r3() * 95);
      sbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      sbCtx.fillRect(x + 3, y + 3, w - 6, 38);
      x += w;
    }
  }
  const stoneMap = track(finalizeTexture(stoneC, maxAnisotropy, true, 2, 2));
  const stoneBump = track(finalizeTexture(stoneB, maxAnisotropy, false, 2, 2));
  const stoneNormal = track(finalizeTexture(buildNormalFromHeightCanvas(stoneB, 3.0), maxAnisotropy, false, 2, 2));

  // 4. Weathered Durbar Square Terracotta Cobble Plaza (softer natural joints!)
  const [plazaC, pCtx] = makeCanvas(512, 512);
  const [plazaB, pbCtx] = makeCanvas(512, 512);
  const r4 = seededRand(404);
  pCtx.fillStyle = '#6c5649';
  pCtx.fillRect(0, 0, 512, 512);
  pbCtx.fillStyle = '#555555';
  pbCtx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 12; col++) {
      const sz = 512 / 12;
      const shade = r4();
      const rr = Math.floor(134 + shade * 30);
      const gg = Math.floor(96 + shade * 24);
      const bb = Math.floor(78 + shade * 18);
      const ox = row % 2 === 0 ? 0 : sz * 0.5;
      const px = (col * sz + ox) % 512;
      const py = row * sz;
      pCtx.fillStyle = `rgb(${rr},${gg},${bb})`;
      pCtx.fillRect(px + 1, py + 1, sz - 2, sz - 2);
      // Soft dust & worn patina
      pCtx.fillStyle = `rgba(210,185,155,${0.05 + r4() * 0.1})`;
      pCtx.fillRect(px + 5, py + 5, sz - 10, sz - 10);
      const bv = Math.floor(175 + shade * 60);
      pbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      pbCtx.fillRect(px + 1.5, py + 1.5, sz - 3, sz - 3);
    }
  }
  const plazaMap = track(finalizeTexture(plazaC, maxAnisotropy, true, 16, 16));
  const plazaNormal = track(finalizeTexture(buildNormalFromHeightCanvas(plazaB, 1.3), maxAnisotropy, false, 16, 16));

  // 5. High-Detail Terrain Micro-Albedo & Normal (adds realistic rocky/grassy grit everywhere!)
  const [tdC, tdCtx] = makeCanvas(512, 512);
  const [rkC, rkCtx] = makeCanvas(512, 512);
  const r5 = seededRand(505);
  tdCtx.fillStyle = '#dcdcdc';
  tdCtx.fillRect(0, 0, 512, 512);
  rkCtx.fillStyle = '#808080';
  rkCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 14000; i++) {
    const x = r5() * 512;
    const y = r5() * 512;
    const v = 165 + Math.floor(r5() * 88);
    const sz = 2 + r5() * 7;
    tdCtx.fillStyle = `rgba(${v},${v},${v},0.28)`;
    tdCtx.fillRect(x, y, sz, sz * (0.5 + r5() * 0.9));

    const bv = 40 + Math.floor(r5() * 195);
    rkCtx.fillStyle = `rgba(${bv},${bv},${bv},0.32)`;
    rkCtx.fillRect(x, y, sz, sz);
  }
  const terrainDetailMap = track(finalizeTexture(tdC, maxAnisotropy, true, 24, 24));
  const snowRockBump = track(finalizeTexture(rkC, maxAnisotropy, false, 24, 24));
  const terrainNormal = track(finalizeTexture(buildNormalFromHeightCanvas(rkC, 2.2), maxAnisotropy, false, 24, 24));

  // 6. Animated Water Ripple Normal Map
  const [wnC, wnCtx] = makeCanvas(256, 256);
  const rW = seededRand(808);
  wnCtx.fillStyle = '#808080';
  wnCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const x = rW() * 256;
    const y = rW() * 256;
    const rx = 8 + rW() * 22;
    const ry = 3 + rW() * 8;
    wnCtx.fillStyle = rW() > 0.5 ? 'rgba(235,235,235,0.22)' : 'rgba(35,35,35,0.22)';
    wnCtx.beginPath();
    wnCtx.ellipse(x, y, rx, ry, (rW() - 0.5) * 0.3, 0, Math.PI * 2);
    wnCtx.fill();
  }
  const waterNormal = track(finalizeTexture(buildNormalFromHeightCanvas(wnC, 2.8), maxAnisotropy, false, 8, 8));

  // 7. Swayambhunath Watchful Eyes on Golden Harmika
  const [eyesC, eCtx] = makeCanvas(512, 320);
  eCtx.fillStyle = '#f5f0e1';
  eCtx.fillRect(0, 0, 512, 320);
  eCtx.fillStyle = '#d49a18';
  eCtx.fillRect(0, 0, 512, 36);
  eCtx.fillRect(0, 284, 512, 36);
  const drawEye = (cx: number) => {
    eCtx.fillStyle = '#ffffff';
    eCtx.beginPath();
    eCtx.moveTo(cx - 96, 144);
    eCtx.quadraticCurveTo(cx, 76, cx + 96, 144);
    eCtx.quadraticCurveTo(cx, 192, cx - 96, 144);
    eCtx.fill();
    eCtx.strokeStyle = '#182436';
    eCtx.lineWidth = 11;
    eCtx.stroke();
    eCtx.fillStyle = '#1d4f8a';
    eCtx.beginPath();
    eCtx.arc(cx, 138, 26, 0, Math.PI * 2);
    eCtx.fill();
    eCtx.fillStyle = '#0a0e14';
    eCtx.beginPath();
    eCtx.arc(cx, 138, 12, 0, Math.PI * 2);
    eCtx.fill();
  };
  drawEye(136);
  drawEye(376);
  eCtx.fillStyle = '#c81e1e';
  eCtx.beginPath();
  eCtx.arc(256, 84, 20, 0, Math.PI * 2);
  eCtx.fill();
  eCtx.strokeStyle = '#f59e0b';
  eCtx.lineWidth = 5;
  eCtx.stroke();
  eCtx.strokeStyle = '#182436';
  eCtx.lineWidth = 14;
  eCtx.beginPath();
  eCtx.arc(256, 172, 22, 0, Math.PI * 1.65);
  eCtx.moveTo(256, 194);
  eCtx.quadraticCurveTo(232, 256, 256, 268);
  eCtx.stroke();
  const stupaEyesMap = track(finalizeTexture(eyesC, maxAnisotropy, true, 1, 1));
  stupaEyesMap.wrapS = THREE.ClampToEdgeWrapping;
  stupaEyesMap.wrapT = THREE.ClampToEdgeWrapping;

  // 8. Tibetan Prayer Flags with crisp rope & transparent pennant spacing
  const [pfC, pfCtx] = makeCanvas(512, 96);
  pfCtx.clearRect(0, 0, 512, 96);
  pfCtx.fillStyle = '#2a221b';
  pfCtx.fillRect(0, 6, 512, 4);
  const flagColors = ['#1d4ed8', '#f8fafc', '#dc2626', '#16a34a', '#eab308'];
  for (let i = 0; i < 10; i++) {
    const fx = i * 51 + 4;
    const fw = 40;
    const fh = 64 + (i % 2) * 4;
    pfCtx.fillStyle = flagColors[i % 5];
    pfCtx.fillRect(fx, 10, fw, fh);
    pfCtx.fillStyle = 'rgba(0,0,0,0.16)';
    pfCtx.fillRect(fx, 10 + fh - 10, fw, 10);
    pfCtx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let line = 22; line < 56; line += 8) {
      pfCtx.fillRect(fx + 6, line, fw - 12, 1.8);
    }
  }
  const prayerFlagMap = track(finalizeTexture(pfC, maxAnisotropy, true, 2, 1));

  // 9. Authentic Nepal National Double-Pennant Flag (exact crimson, blue border, 12-ray sun & crescent moon!)
  const [nfC, nfCtx] = makeCanvas(320, 384);
  nfCtx.clearRect(0, 0, 320, 384);
  // Draw outer blue border first, then inset crimson fill matching Nepal's constitution proportions
  const tracePennant = (pad: number) => {
    nfCtx.beginPath();
    nfCtx.moveTo(12 + pad, 16 + pad * 1.4);
    nfCtx.lineTo(268 - pad * 1.5, 178 + pad * 0.5);
    nfCtx.lineTo(132 - pad * 0.2, 178 + pad * 0.5);
    nfCtx.lineTo(298 - pad * 1.7, 368 - pad);
    nfCtx.lineTo(12 + pad, 368 - pad);
    nfCtx.closePath();
  };
  tracePennant(0);
  nfCtx.fillStyle = '#003893';
  nfCtx.fill();
  tracePennant(16);
  nfCtx.fillStyle = '#DC143C';
  nfCtx.fill();

  const drawStar = (cx: number, cy: number, spikes: number, outerR: number, innerR: number) => {
    nfCtx.fillStyle = '#FFFFFF';
    nfCtx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      const sx = cx + Math.cos(a) * r;
      const sy = cy + Math.sin(a) * r;
      if (i === 0) nfCtx.moveTo(sx, sy);
      else nfCtx.lineTo(sx, sy);
    }
    nfCtx.closePath();
    nfCtx.fill();
  };

  // Upper Pennant: White Crescent Moon + 8-ray emerging Sun
  nfCtx.fillStyle = '#FFFFFF';
  nfCtx.beginPath();
  nfCtx.arc(98, 128, 34, 0.1 * Math.PI, 0.9 * Math.PI, false);
  nfCtx.quadraticCurveTo(98, 152, 66, 138);
  nfCtx.closePath();
  nfCtx.fill();
  drawStar(98, 132, 12, 22, 13);
  // Subtle crimson cutout inside crescent above star for authentic silhouette
  nfCtx.fillStyle = '#DC143C';
  nfCtx.beginPath();
  nfCtx.arc(98, 114, 24, 0, Math.PI * 2);
  nfCtx.fill();
  drawStar(98, 136, 10, 17, 10);

  // Lower Pennant: Iconic 12-Ray White Sun
  drawStar(102, 286, 12, 46, 26);
  nfCtx.fillStyle = '#FFFFFF';
  nfCtx.beginPath();
  nfCtx.arc(102, 286, 24, 0, Math.PI * 2);
  nfCtx.fill();

  const nepalFlagMap = track(finalizeTexture(nfC, maxAnisotropy, true, 1, 1));
  nepalFlagMap.wrapS = THREE.ClampToEdgeWrapping;
  nepalFlagMap.wrapT = THREE.ClampToEdgeWrapping;

  // 10. High-Detail Nepal Army Tactical Camo + Fabric Ripstop Normal Map
  const [camoC, cCtx] = makeCanvas(512, 512);
  const [camoB, cbCtx] = makeCanvas(512, 512);
  const r6 = seededRand(606);
  cCtx.fillStyle = '#4a533c';
  cCtx.fillRect(0, 0, 512, 512);
  cbCtx.fillStyle = '#808080';
  cbCtx.fillRect(0, 0, 512, 512);
  const camoPalette = ['#323b28', '#6b6043', '#23281d', '#586244', '#7a7052', '#3f4831'];
  for (let i = 0; i < 240; i++) {
    cCtx.fillStyle = camoPalette[Math.floor(r6() * camoPalette.length)];
    cCtx.beginPath();
    cCtx.ellipse(r6() * 512, r6() * 512, 18 + r6() * 48, 12 + r6() * 32, r6() * Math.PI, 0, Math.PI * 2);
    cCtx.fill();
  }
  // Subtle ripstop weave crosshatch on both albedo & normal
  for (let i = 0; i < 512; i += 4) {
    cCtx.fillStyle = 'rgba(0,0,0,0.06)';
    cCtx.fillRect(i, 0, 1, 512);
    cCtx.fillRect(0, i, 512, 1);
    cbCtx.fillStyle = 'rgba(40,40,40,0.35)';
    cbCtx.fillRect(i, 0, 1, 512);
    cbCtx.fillRect(0, i, 512, 1);
  }
  const camoMap = track(finalizeTexture(camoC, maxAnisotropy, true, 1, 1));
  const camoNormal = track(finalizeTexture(buildNormalFromHeightCanvas(cbCtx.canvas, 1.4), maxAnisotropy, false, 1, 1));

  // 11. Dhaka Weave Pattern
  const [dhC, dCtx] = makeCanvas(256, 256);
  dCtx.fillStyle = '#7f1d1d';
  dCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      dCtx.fillStyle = '#f59e0b';
      dCtx.beginPath();
      dCtx.moveTo(x + 16, y + 2);
      dCtx.lineTo(x + 30, y + 16);
      dCtx.lineTo(x + 16, y + 30);
      dCtx.lineTo(x + 2, y + 16);
      dCtx.closePath();
      dCtx.fill();
      dCtx.fillStyle = '#0f172a';
      dCtx.beginPath();
      dCtx.moveTo(x + 16, y + 9);
      dCtx.lineTo(x + 23, y + 16);
      dCtx.lineTo(x + 16, y + 23);
      dCtx.lineTo(x + 9, y + 16);
      dCtx.closePath();
      dCtx.fill();
    }
  }
  const dhakaMap = track(finalizeTexture(dhC, maxAnisotropy, true, 2, 2));

  // 12. Corrugated Tin Roof
  const [tinC, tCtx] = makeCanvas(128, 128);
  for (let x = 0; x < 128; x += 8) {
    tCtx.fillStyle = x % 16 === 0 ? '#3a6f9c' : '#254a6b';
    tCtx.fillRect(x, 0, 4, 128);
    tCtx.fillStyle = '#4e8bbd';
    tCtx.fillRect(x + 4, 0, 4, 128);
  }
  const tinRoofMap = track(finalizeTexture(tinC, maxAnisotropy, true, 2, 2));

  // 13. Terai Mud Plaster Wall
  const [mudC, mCtx] = makeCanvas(256, 256);
  const r7 = seededRand(707);
  mCtx.fillStyle = '#b0895c';
  mCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const shade = r7();
    mCtx.fillStyle = shade > 0.5 ? 'rgba(215,185,135,0.18)' : 'rgba(84,58,34,0.2)';
    mCtx.fillRect(r7() * 256, r7() * 256, 4 + r7() * 14, 2 + r7() * 8);
  }
  const mudWallMap = track(finalizeTexture(mudC, maxAnisotropy, true, 1, 1));

  // 14. Soft Volumetric Cloud Layer
  const [clC, clCtx] = makeCanvas(512, 256);
  const rCl = seededRand(909);
  clCtx.clearRect(0, 0, 512, 256);
  for (let i = 0; i < 55; i++) {
    const x = rCl() * 512;
    const y = 30 + rCl() * 170;
    const rad = 28 + rCl() * 68;
    const g = clCtx.createRadialGradient(x, y, 4, x, y, rad);
    g.addColorStop(0, 'rgba(255, 252, 246, 0.42)');
    g.addColorStop(0.5, 'rgba(235, 242, 250, 0.2)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    clCtx.fillStyle = g;
    clCtx.beginPath();
    clCtx.arc(x, y, rad, 0, Math.PI * 2);
    clCtx.fill();
  }
  const cloudMap = track(finalizeTexture(clC, 1, true, 3, 1));

  // 14b. Soft Fluffy Single Cloud Puff Texture (for volumetric multi-layer clouds across map)
  const [cpC, cpCtx] = makeCanvas(256, 256);
  cpCtx.clearRect(0, 0, 256, 256);
  const gP = cpCtx.createRadialGradient(128, 118, 12, 128, 128, 118);
  gP.addColorStop(0, 'rgba(255,253,248,0.88)');
  gP.addColorStop(0.45, 'rgba(232,240,250,0.48)');
  gP.addColorStop(1, 'rgba(220,234,248,0.0)');
  cpCtx.fillStyle = gP;
  cpCtx.beginPath();
  cpCtx.arc(128, 128, 118, 0, Math.PI * 2);
  cpCtx.fill();
  const cloudPuffMap = track(finalizeTexture(cpC, 1, true, 1, 1));
  cloudPuffMap.wrapS = THREE.ClampToEdgeWrapping;
  cloudPuffMap.wrapT = THREE.ClampToEdgeWrapping;

  // 14c. Expressive Realistic Human Face Texture (warm Nepali skin, eyes, brows, nose shadow, lips)
  const [fC, fCtx] = makeCanvas(256, 256);
  // Base warm skin gradient
  const skinG = fCtx.createLinearGradient(0, 0, 0, 256);
  skinG.addColorStop(0, '#c89268');
  skinG.addColorStop(0.55, '#c48b60');
  skinG.addColorStop(1, '#9f6c47');
  fCtx.fillStyle = skinG;
  fCtx.fillRect(0, 0, 256, 256);
  // Subtle forehead & cheek warmth
  const cheekL = fCtx.createRadialGradient(78, 148, 4, 78, 148, 34);
  cheekL.addColorStop(0, 'rgba(186,98,74,0.28)');
  cheekL.addColorStop(1, 'rgba(186,98,74,0)');
  fCtx.fillStyle = cheekL;
  fCtx.fillRect(40, 110, 80, 80);
  const cheekR = fCtx.createRadialGradient(178, 148, 4, 178, 148, 34);
  cheekR.addColorStop(0, 'rgba(186,98,74,0.28)');
  cheekR.addColorStop(1, 'rgba(186,98,74,0)');
  fCtx.fillStyle = cheekR;
  fCtx.fillRect(136, 110, 80, 80);
  // Expressive dark eyebrows
  fCtx.fillStyle = '#1e1612';
  fCtx.beginPath();
  fCtx.moveTo(64, 92);
  fCtx.quadraticCurveTo(88, 82, 112, 92);
  fCtx.lineTo(110, 99);
  fCtx.quadraticCurveTo(88, 91, 66, 99);
  fCtx.closePath();
  fCtx.fill();
  fCtx.beginPath();
  fCtx.moveTo(144, 92);
  fCtx.quadraticCurveTo(168, 82, 192, 92);
  fCtx.lineTo(190, 99);
  fCtx.quadraticCurveTo(168, 91, 146, 99);
  fCtx.closePath();
  fCtx.fill();
  // Realistic almond eyes with sclera, iris, pupil, catchlight
  const drawHumanEye = (ex: number) => {
    fCtx.fillStyle = '#f8f5f0';
    fCtx.beginPath();
    fCtx.ellipse(ex, 114, 18, 9, 0, 0, Math.PI * 2);
    fCtx.fill();
    fCtx.fillStyle = '#3b2416';
    fCtx.beginPath();
    fCtx.arc(ex, 114, 8, 0, Math.PI * 2);
    fCtx.fill();
    fCtx.fillStyle = '#0e0b0a';
    fCtx.beginPath();
    fCtx.arc(ex, 114, 4, 0, Math.PI * 2);
    fCtx.fill();
    fCtx.fillStyle = '#ffffff';
    fCtx.beginPath();
    fCtx.arc(ex - 2.5, 111.5, 2, 0, Math.PI * 2);
    fCtx.fill();
    // Upper lash line
    fCtx.strokeStyle = '#181210';
    fCtx.lineWidth = 3.2;
    fCtx.beginPath();
    fCtx.ellipse(ex, 114, 18, 9, 0, Math.PI * 1.05, Math.PI * 1.95);
    fCtx.stroke();
  };
  drawHumanEye(88);
  drawHumanEye(168);
  // Subtle nose bridge shading & nostrils
  fCtx.fillStyle = 'rgba(92,56,34,0.28)';
  fCtx.fillRect(118, 110, 4, 38);
  fCtx.fillRect(134, 110, 4, 38);
  fCtx.fillStyle = 'rgba(72,40,22,0.45)';
  fCtx.beginPath();
  fCtx.ellipse(121, 152, 5, 3, 0, 0, Math.PI * 2);
  fCtx.ellipse(135, 152, 5, 3, 0, 0, Math.PI * 2);
  fCtx.fill();
  // Natural sculpted mouth / lips
  fCtx.fillStyle = '#8b4e3f';
  fCtx.beginPath();
  fCtx.moveTo(100, 184);
  fCtx.quadraticCurveTo(128, 178, 156, 184);
  fCtx.quadraticCurveTo(128, 198, 100, 184);
  fCtx.closePath();
  fCtx.fill();
  fCtx.strokeStyle = '#5a2f24';
  fCtx.lineWidth = 2;
  fCtx.beginPath();
  fCtx.moveTo(102, 185);
  fCtx.quadraticCurveTo(128, 189, 154, 185);
  fCtx.stroke();
  // Light tactical stubble shadow along jaw
  fCtx.fillStyle = 'rgba(30,22,18,0.14)';
  fCtx.beginPath();
  fCtx.ellipse(128, 214, 58, 28, 0, 0, Math.PI);
  fCtx.fill();
  const faceMap = track(finalizeTexture(fC, maxAnisotropy, true, 1, 1));
  faceMap.wrapS = THREE.ClampToEdgeWrapping;
  faceMap.wrapT = THREE.ClampToEdgeWrapping;

  // 14d. Organic Himalayan Pine Bark Texture + Normal Map
  const [bkC, bkCtx] = makeCanvas(256, 512);
  const [bkB, bkbCtx] = makeCanvas(256, 512);
  const rBk = seededRand(1212);
  bkCtx.fillStyle = '#3b291d';
  bkCtx.fillRect(0, 0, 256, 512);
  bkbCtx.fillStyle = '#606060';
  bkbCtx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 420; i++) {
    const x = rBk() * 256;
    const y = rBk() * 512;
    const w = 4 + rBk() * 12;
    const h = 24 + rBk() * 72;
    const bright = rBk() > 0.45;
    bkCtx.fillStyle = bright ? 'rgba(98,70,48,0.45)' : 'rgba(22,14,9,0.52)';
    bkCtx.fillRect(x, y, w, h);
    bkbCtx.fillStyle = bright ? 'rgba(210,210,210,0.55)' : 'rgba(24,24,24,0.55)';
    bkbCtx.fillRect(x, y, w, h);
  }
  const barkMap = track(finalizeTexture(bkC, maxAnisotropy, true, 1, 2));
  const barkNormal = track(finalizeTexture(buildNormalFromHeightCanvas(bkB, 2.8), maxAnisotropy, false, 1, 2));

  // 15. Soft Radial Glow Particle Sprite (dust motes, embers, light flares)
  const [pgC, pgCtx] = makeCanvas(64, 64);
  const pgGrad = pgCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  pgGrad.addColorStop(0, 'rgba(255,255,255,1.0)');
  pgGrad.addColorStop(0.4, 'rgba(255,244,214,0.65)');
  pgGrad.addColorStop(1, 'rgba(255,244,214,0.0)');
  pgCtx.fillStyle = pgGrad;
  pgCtx.fillRect(0, 0, 64, 64);
  const particleGlowMap = track(finalizeTexture(pgC, 1, true, 1, 1));
  particleGlowMap.wrapS = THREE.ClampToEdgeWrapping;
  particleGlowMap.wrapT = THREE.ClampToEdgeWrapping;

  // 16. Soft Contact Shadow Disc
  const [shC, shCtx] = makeCanvas(128, 128);
  const shGrad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  shGrad.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  shGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
  shGrad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = track(finalizeTexture(shC, 1, true, 1, 1));
  contactShadowMap.wrapS = THREE.ClampToEdgeWrapping;
  contactShadowMap.wrapT = THREE.ClampToEdgeWrapping;

  return {
    brickMap,
    brickNormal,
    brickBump,
    woodMap,
    woodNormal,
    woodBump,
    stoneMap,
    stoneNormal,
    stoneBump,
    plazaMap,
    plazaNormal,
    terrainDetailMap,
    terrainNormal,
    snowRockBump,
    waterNormal,
    stupaEyesMap,
    prayerFlagMap,
    nepalFlagMap,
    camoMap,
    camoNormal,
    dhakaMap,
    tinRoofMap,
    mudWallMap,
    cloudMap,
    cloudPuffMap,
    faceMap,
    barkMap,
    barkNormal,
    particleGlowMap,
    contactShadowMap,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
