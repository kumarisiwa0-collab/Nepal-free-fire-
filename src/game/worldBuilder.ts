import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import {
  groundHeightAt,
  isInLumbiniPond,
  isInPhewaLake,
  LUMBINI_POND_D,
  LUMBINI_POND_W,
  LUMBINI_POND_X,
  LUMBINI_POND_Z,
  POHKARA_LAKE_CENTER_X,
  POHKARA_LAKE_CENTER_Z,
  POHKARA_LAKE_RX,
  POHKARA_LAKE_RZ,
  WATER_LEVEL,
} from './rules';
import { ProceduralTexturePack } from './textures';
import { createAirdropCrate, createDropPlane, createNepaliTempo, createTacticalJeep } from './entities';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  isLowCover?: boolean;
  mesh?: THREE.Object3D;
}

export interface ZiplineRoute {
  id: string;
  label: string;
  start: THREE.Vector3;
  end: THREE.Vector3;
}

export interface WorldHandles {
  group: THREE.Group;
  colliders: ColliderBox[];
  raycastMeshes: THREE.Object3D[];
  waterMesh: THREE.Mesh;
  prayerFlags: THREE.Mesh[];
  ziplines: ZiplineRoute[];
  jeepObj: THREE.Group;
  tempoObj: THREE.Group;
  airdropObj: THREE.Group;
  dropPlane: THREE.Group;
  dropPlaneProps: THREE.Object3D[];
  zoneWallMesh: THREE.Mesh;
  zoneRingMesh: THREE.Mesh;
  lobbyPedestal: THREE.Group;
  godRaysGroup: THREE.Group;
  terrainMat: THREE.MeshStandardMaterial;
  nightLights: THREE.PointLight[];
  puddleRipples: THREE.Mesh[];
  cyberAccents: THREE.Group;
  clashLockBox: THREE.Mesh;
  trainingPortalA: THREE.Group;
  trainingPortalB: THREE.Group;
  trainingBuyCrate: THREE.Group;
  waveRevealRing: THREE.Mesh;
  update: (time: number, dt: number) => void;
  dispose: () => void;
}

export function buildNepalWorld(textures: ProceduralTexturePack, isSoftwareGl = false): WorldHandles {
  const group = new THREE.Group();
  const colliders: ColliderBox[] = [];
  const raycastMeshes: THREE.Object3D[] = [];
  const prayerFlags: THREE.Mesh[] = [];
  const mistSheets: THREE.Mesh[] = [];
  const cloudPuffs: THREE.Group[] = [];
  const reflectors: Reflector[] = [];
  const nightLights: THREE.PointLight[] = [];
  const boats: THREE.Group[] = [];

  const registerBox = (
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    isLowCover = false,
    mesh?: THREE.Object3D
  ) => {
    colliders.push({
      minX: cx - w * 0.5,
      maxX: cx + w * 0.5,
      minY: cy - h * 0.5,
      maxY: cy + h * 0.5,
      minZ: cz - d * 0.5,
      maxZ: cz + d * 0.5,
      isLowCover,
      mesh,
    });
    if (mesh) raycastMeshes.push(mesh);
  };

  // Shared PBR Materials with true Sobel tangent-space Normal Maps
  const brickMat = new THREE.MeshStandardMaterial({
    map: textures.brickMap,
    normalMap: textures.brickNormal,
    normalScale: new THREE.Vector2(1.15, 1.15),
    color: 0xffffff,
    roughness: 0.82,
    metalness: 0.05,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodMap,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(1.05, 1.05),
    color: 0xffffff,
    roughness: 0.68,
    metalness: 0.1,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.stoneMap,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(1.2, 1.2),
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.06,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe6ac22,
    emissive: 0x4a2f00,
    emissiveIntensity: 0.25,
    roughness: 0.18,
    metalness: 0.94,
  });
  const whiteStuccoMat = new THREE.MeshStandardMaterial({
    color: 0xf1ece1,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.78,
    metalness: 0.02,
  });
  const roofTileMat = new THREE.MeshStandardMaterial({
    color: 0x6b2f20,
    normalMap: textures.brickNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.7,
    metalness: 0.08,
  });
  const tinRoofMat = new THREE.MeshStandardMaterial({
    map: textures.tinRoofMap,
    color: 0xffffff,
    roughness: 0.36,
    metalness: 0.66,
  });
  const mudWallMat = new THREE.MeshStandardMaterial({
    map: textures.mudWallMap,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.02,
  });
  const thatchMat = new THREE.MeshStandardMaterial({
    color: 0xc29a48,
    roughness: 0.96,
    metalness: 0.0,
  });
  const sandbagMat = new THREE.MeshStandardMaterial({
    color: 0x8b7655,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.95,
    metalness: 0.0,
  });
  const prayerFlagMat = new THREE.MeshStandardMaterial({
    map: textures.prayerFlagMap,
    color: 0xffffff,
    transparent: true,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.85,
  });

  // =========================================================================
  // 1. CONTINUOUS SCULPTED NEPAL TERRAIN (South Terai -> Mid-Hills -> Himalaya)
  // =========================================================================
  const terrainSize = 400;
  const terrainSegs = 96;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const cTmp = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = groundHeightAt(x, z);
    posAttr.setY(i, y);

    // Biome vertex coloring (rich contrasting Everest granite vs bright snow & deep emerald hills)
    if (y < WATER_LEVEL + 0.55 && isInPhewaLake(x, z)) {
      cTmp.setHex(0x1f4547); // Lakebed
    } else if (y > 29) {
      cTmp.setHex(0xf1f5f9); // Crisp Himalayan summit snow
    } else if (y > 14.5) {
      const snowMix = Math.max(0, (y - 17.5) / 11.5);
      cTmp.setHex(0x4b5563).lerp(new THREE.Color(0xeef3f8), snowMix); // Dark slate rock -> Snow
    } else if (y > 8.5) {
      cTmp.setHex(0x3a5233).lerp(new THREE.Color(0x525d66), (y - 8.5) / 6.0); // Sub-alpine slope
    } else if (z > 28 && x > 14) {
      // Terai golden agricultural fields
      const checker = (Math.floor(x / 18) + Math.floor(z / 18)) % 2 === 0;
      cTmp.setHex(checker ? 0x8f8236 : 0x677b34);
    } else if (z > 24 && x < -20) {
      // Lumbini serene park grass
      cTmp.setHex(0x547039);
    } else {
      // Lush Kathmandu / Pokhara terraced hills
      const varNoise = 0.5 + 0.5 * Math.sin(x * 0.1 + z * 0.08);
      cTmp.setHex(0x37592c).lerp(new THREE.Color(0x536e3b), varNoise * 0.65);
    }

    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: textures.terrainDetailMap,
    normalMap: textures.terrainNormal,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughness: 0.9,
    metalness: 0.04,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);
  raycastMeshes.push(terrainMesh);

  // =========================================================================
  // 2. KATHMANDU DURBAR SQUARE (Central Plaza + Multi-Tier Pagoda + Lions)
  // =========================================================================
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(28, 29, 0.18, 32),
    new THREE.MeshStandardMaterial({
      map: textures.plazaMap,
      normalMap: textures.plazaNormal,
      normalScale: new THREE.Vector2(0.58, 0.58),
      color: 0xd8cec4,
      roughness: 0.82,
      metalness: 0.04,
    })
  );
  plaza.position.set(0, -0.05, 4);
  plaza.receiveShadow = true;
  group.add(plaza);

  const buildPagodaTemple = (px: number, pz: number, baseY: number, tiers: number, scale: number) => {
    const p = new THREE.Group();
    p.position.set(px, baseY, pz);
    p.scale.setScalar(scale);

    // Stepped brick plinth (3 levels like Nyatapola / Durbar reference 09 & 11)
    for (let s = 0; s < 3; s++) {
      const sz = 11.5 - s * 1.6;
      const step = new THREE.Mesh(new THREE.BoxGeometry(sz, 0.72, sz), brickMat);
      step.position.y = 0.36 + s * 0.72;
      step.castShadow = true;
      step.receiveShadow = true;
      p.add(step);
    }

    // Front grand staircase
    const stair = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.0, 2.8), stoneMat);
    stair.position.set(0, 1.0, 5.4);
    stair.receiveShadow = true;
    p.add(stair);

    // Twin Guardian Stone Lions (inspired by 09_kathmandu_durbar.png)
    [-1.65, 1.65].forEach((lx) => {
      const lionBase = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.7, 1.2), stoneMat);
      lionBase.position.set(lx, 0.35, 6.4);
      const lionBody = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.95, 0.95), stoneMat);
      lionBody.position.set(lx, 1.12, 6.45);
      lionBody.castShadow = true;
      const lionHead = new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 8), stoneMat);
      lionHead.position.set(lx, 1.72, 6.62);
      p.add(lionBase, lionBody, lionHead);
    });

    let curY = 2.16;
    let curW = 6.8;
    for (let t = 0; t < tiers; t++) {
      const h = 2.4 - t * 0.32;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(curW, h, curW), t === 0 ? brickMat : woodMat);
      wall.position.y = curY + h * 0.5;
      wall.castShadow = true;
      wall.receiveShadow = true;
      p.add(wall);

      // Carved dark wood doorframe/windows
      if (t === 0) {
        const door = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.75, 0.25), woodMat);
        door.position.set(0, curY + 0.88, curW * 0.5 + 0.08);
        p.add(door);
      }

      // Overhanging sloped pagoda roof tier (nested firmly on wood brackets)
      const roofW = curW + 2.8;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(roofW * 0.72, 1.35, 4), roofTileMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = curY + h + 0.36;
      roof.castShadow = true;
      roof.receiveShadow = true;
      p.add(roof);

      const eaveTrim = new THREE.Mesh(new THREE.BoxGeometry(roofW * 0.92, 0.18, roofW * 0.92), woodMat);
      eaveTrim.position.y = curY + h - 0.16;
      p.add(eaveTrim);

      curY += h + 0.56;
      curW *= 0.76;
    }

    // Golden pinnacle (Gajur)
    const spireBase = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.72, 0.7, 8), goldMat);
    spireBase.position.y = curY + 0.2;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.8, 8), goldMat);
    spire.position.y = curY + 1.3;
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), goldMat);
    orb.position.y = curY + 0.72;
    p.add(spireBase, spire, orb);

    group.add(p);
    registerBox(px, baseY + 3.2 * scale, pz, 8.2 * scale, 6.8 * scale, 8.2 * scale, false, p);
    return p;
  };

  // Hero Central Durbar Pagoda
  buildPagodaTemple(0, -10, 0, 3, 1.15);
  // Secondary flank pagoda (Bhaktapur/Patan feel)
  buildPagodaTemple(18, -2, 0, 2, 0.8);

  const windowDarkMat = new THREE.MeshStandardMaterial({ color: 0x161210, roughness: 0.25, metalness: 0.45 });
  const awningMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.85, metalness: 0.04 });

  // Detailed Authentic Newari Brick Houses (stepped stone plinth, recessed carved wood windows, balcony, awning, overhanging gable roof!)
  const buildNewariHouse = (x: number, z: number, rotY: number, w: number, h: number, d: number) => {
    const baseY = groundHeightAt(x, z);
    const hg = new THREE.Group();
    hg.position.set(x, baseY, z);
    hg.rotation.y = rotY;

    // Stepped stone foundation plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.55, d + 0.6), stoneMat);
    plinth.position.y = 0.27;
    plinth.receiveShadow = true;
    hg.add(plinth);

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    body.position.y = h * 0.5 + 0.35;
    body.castShadow = true;
    body.receiveShadow = true;
    hg.add(body);

    // Carved wood cornice bands & struts
    const band1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.45, 0.3, d + 0.45), woodMat);
    band1.position.y = h * 0.52 + 0.35;
    const band2 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.28, d + 0.6), woodMat);
    band2.position.y = h + 0.32;
    hg.add(band1, band2);

    // Front recessed carved Ankijhyal windows (2nd floor) & ground doorway + cloth market awning
    const winCount = Math.max(2, Math.floor(w / 2.8));
    for (let i = 0; i < winCount; i++) {
      const wx = (i - (winCount - 1) * 0.5) * 2.55;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.32, 1.38, 0.22), woodMat);
      frame.position.set(wx, h * 0.74 + 0.35, d * 0.5 + 0.06);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.96, 0.26), windowDarkMat);
      pane.position.set(wx, h * 0.74 + 0.35, d * 0.5 + 0.06);
      hg.add(frame, pane);

      // Rear windows
      const rFrame = frame.clone();
      rFrame.position.z = -d * 0.5 - 0.06;
      hg.add(rFrame);
    }

    // Ground floor carved double doorway + tilted cloth awning
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.25, 0.24), woodMat);
    doorFrame.position.set(0, 1.45, d * 0.5 + 0.06);
    const doorDark = new THREE.Mesh(new THREE.BoxGeometry(1.32, 1.9, 0.28), windowDarkMat);
    doorDark.position.set(0, 1.35, d * 0.5 + 0.06);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(w * 0.68, 0.12, 1.65), awningMat);
    awning.position.set(0, 2.85, d * 0.5 + 0.78);
    awning.rotation.x = 0.28;
    hg.add(doorFrame, doorDark, awning);

    // Timber roof overhang + pitched terracotta gable + carved ridge beam
    const rf = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.84, 2.15, 4), roofTileMat);
    rf.rotation.y = Math.PI / 4;
    rf.scale.set((w + 1.2) / Math.max(w, d), 1, (d + 1.2) / Math.max(w, d));
    rf.position.y = h + 1.25;
    rf.castShadow = true;
    rf.receiveShadow = true;
    hg.add(rf);

    group.add(hg);
    registerBox(x, baseY + h * 0.5, z, rotY % Math.PI === 0 ? w : d, h, rotY % Math.PI === 0 ? d : w, false, hg);
  };

  buildNewariHouse(-19, -4, Math.PI / 2, 9.5, 6.2, 6.2);
  buildNewariHouse(-19, 12, Math.PI / 2, 8.5, 5.2, 5.8);
  buildNewariHouse(19, 14, -Math.PI / 2, 9.2, 5.8, 5.8);

  // Market stalls with rugged rounded stacked sandbag cover (clear open spawn sightline!)
  const addSandbagCover = (x: number, z: number, rotY: number, len = 3.2) => {
    const by = groundHeightAt(x, z);
    const sg = new THREE.Group();
    sg.position.set(x, by, z);
    sg.rotation.y = rotY;
    const bagGeo = new THREE.CapsuleGeometry(0.24, 0.46, 4, 8);
    bagGeo.rotateZ(Math.PI / 2);
    const cols = Math.max(2, Math.floor(len / 0.85));
    for (let row = 0; row < 3; row++) {
      const rowCols = row === 2 ? Math.max(1, cols - 1) : cols;
      for (let c = 0; c < rowCols; c++) {
        const bag = new THREE.Mesh(bagGeo, sandbagMat);
        bag.position.set((c - (rowCols - 1) * 0.5) * 0.82, 0.22 + row * 0.36, (row % 2 === 0 ? 0 : 0.08));
        bag.castShadow = true;
        bag.receiveShadow = true;
        sg.add(bag);
      }
    }
    group.add(sg);
    const w = Math.abs(Math.cos(rotY)) > 0.7 ? len : 0.9;
    const d = Math.abs(Math.cos(rotY)) > 0.7 ? 0.9 : len;
    registerBox(x, by + 0.6, z, w, 1.25, d, true, sg);
  };

  addSandbagCover(-8.2, 8.5, 0.22, 3.4);
  addSandbagCover(8.2, 7.5, -0.25, 3.4);
  addSandbagCover(-12, -3, Math.PI / 2.2, 3.2);
  addSandbagCover(11.5, -2, -Math.PI / 2.2, 3.2);

  // Tall Nepal National Flag Pole with authentic crimson/blue double-pennant flag waving smoothly in vertex wind!
  const poleY = groundHeightAt(-11.5, 11.5);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.11, 10.2, 10), stoneMat);
  pole.position.set(-11.5, poleY + 5.1, 11.5);
  pole.castShadow = true;
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), goldMat);
  finial.position.set(-11.5, poleY + 10.28, 11.5);
  group.add(pole, finial);

  const nepalFlagGeo = new THREE.PlaneGeometry(3.2, 3.8, 12, 8);
  nepalFlagGeo.translate(1.6, 0, 0); // anchor left edge squarely on flagpole!
  const nepalFlagMat = new THREE.MeshStandardMaterial({
    map: textures.nepalFlagMap,
    transparent: true,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.68,
  });
  const nepalFlag = new THREE.Mesh(nepalFlagGeo, nepalFlagMat);
  nepalFlag.position.set(-11.46, poleY + 8.15, 11.5);
  group.add(nepalFlag);
  const nepalFlagBaseZ = new Float32Array(nepalFlagGeo.attributes.position.count);

  // Helper to stretch catenary-sagged fluttering Tibetan prayer flag lines between two world points
  const addPrayerFlagLine = (a: THREE.Vector3, b: THREE.Vector3) => {
    const dist = a.distanceTo(b);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const geo = new THREE.PlaneGeometry(dist, 0.56, 16, 1);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const sag = Math.min(1.8, dist * 0.065);
    for (let i = 0; i < pos.count; i++) {
      const nx = pos.getX(i) / (dist * 0.5); // -1..1
      pos.setY(i, pos.getY(i) - (1 - nx * nx) * sag);
    }
    geo.computeVertexNormals();
    const flagStrip = new THREE.Mesh(geo, prayerFlagMat);
    flagStrip.position.copy(mid);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    flagStrip.rotation.y = yaw + Math.PI / 2;
    prayerFlags.push(flagStrip);
    group.add(flagStrip);
  };

  // High angled prayer flag lines framing Durbar courtyard above sightline
  addPrayerFlagLine(new THREE.Vector3(-17, 10.6, -2), new THREE.Vector3(-3.5, 11.2, -9));
  addPrayerFlagLine(new THREE.Vector3(3.5, 11.2, -9), new THREE.Vector3(17, 9.8, -2));

  // =========================================================================
  // 3. SWAYAMBHUNATH STUPA (Reference 12_swayambhunath_stupa.png)
  // =========================================================================
  const sx = 24;
  const sz = -48;
  const sy = groundHeightAt(sx, sz);
  const stupaGroup = new THREE.Group();
  stupaGroup.position.set(sx, sy, sz);

  // Solid vertical stepped stone plinth sunk deep into Swayambhunath hill (no overhanging saucer)
  const stupaPlinth = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 11.4, 22.0, 24), stoneMat);
  stupaPlinth.position.y = -9.9;
  stupaPlinth.receiveShadow = true;
  stupaGroup.add(stupaPlinth);
  const stupaTerrace = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 9.5, 1.1, 24), whiteStuccoMat);
  stupaTerrace.position.y = 0.95;
  stupaTerrace.receiveShadow = true;
  stupaGroup.add(stupaTerrace);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(6.8, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.54),
    whiteStuccoMat
  );
  dome.position.y = 1.25;
  dome.castShadow = true;
  dome.receiveShadow = true;
  stupaGroup.add(dome);

  // Golden Harmika block with painted watchful Buddha eyes!
  const eyeMat = new THREE.MeshStandardMaterial({ map: textures.stupaEyesMap, roughness: 0.42, metalness: 0.15 });
  const harmika = new THREE.Mesh(new THREE.BoxGeometry(3.1, 2.0, 3.1), eyeMat);
  harmika.position.y = 8.4;
  harmika.castShadow = true;
  stupaGroup.add(harmika);

  // 13-Step Golden Spire
  const spireCone = new THREE.Mesh(new THREE.ConeGeometry(1.45, 5.2, 16), goldMat);
  spireCone.position.y = 11.9;
  spireCone.castShadow = true;
  stupaGroup.add(spireCone);
  const umbrella = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.85, 0.28, 14), goldMat);
  umbrella.position.y = 14.5;
  stupaGroup.add(umbrella);

  group.add(stupaGroup);
  registerBox(sx, sy + 4.5, sz, 11, 9, 11, false, stupaGroup);

  // Radiating prayer flag cables from Swayambhunath spire!
  const spireTop = new THREE.Vector3(sx, sy + 11.2, sz);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const fx = sx + Math.cos(ang) * 16;
    const fz = sz + Math.sin(ang) * 16;
    addPrayerFlagLine(spireTop, new THREE.Vector3(fx, groundHeightAt(fx, fz) + 2.2, fz));
  }

  // =========================================================================
  // 4. LUMBINI SACRED ZONE (Maya Devi Temple, Ashoka Pillar, Reflecting Pond)
  // =========================================================================
  const lx = -52;
  const lz = 44;
  const ly = groundHeightAt(lx, lz);
  const mayaDevi = new THREE.Group();
  mayaDevi.position.set(lx, ly, lz);
  const mdBody = new THREE.Mesh(new THREE.BoxGeometry(14, 5.2, 9.5), whiteStuccoMat);
  mdBody.position.y = 2.6;
  mdBody.castShadow = true;
  mdBody.receiveShadow = true;
  mayaDevi.add(mdBody);
  const mdTop = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.4, 3.6), goldMat);
  mdTop.position.y = 5.9;
  const mdSpire = new THREE.Mesh(new THREE.ConeGeometry(1.1, 3.2, 8), goldMat);
  mdSpire.position.y = 8.0;
  mayaDevi.add(mdTop, mdSpire);
  group.add(mayaDevi);
  registerBox(lx, ly + 2.6, lz, 14, 5.4, 9.5, false, mayaDevi);

  // Ashoka Pillar (reference 06_lumbini_ashoka_pillar.png)
  const apX = -39;
  const apZ = 44;
  const apY = groundHeightAt(apX, apZ);
  const apBase = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.85, 3.8), brickMat);
  apBase.position.set(apX, apY + 0.42, apZ);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 8.8, 16), stoneMat);
  pillar.position.set(apX, apY + 5.1, apZ);
  pillar.castShadow = true;
  group.add(apBase, pillar);
  registerBox(apX, apY + 4.4, apZ, 1.6, 9, 1.6, false, pillar);

  // Lumbini sacred brick ruins for tactical crouch gunfights
  addSandbagCover(-44, 52, 0.1, 4.2);
  addSandbagCover(-60, 52, -0.1, 3.8);

  // Lumbini stepped brick pond border + planar Reflector / animated water surface
  const pondRim = new THREE.Mesh(new THREE.BoxGeometry(LUMBINI_POND_W + 2.2, 0.55, LUMBINI_POND_D + 2.2), brickMat);
  pondRim.position.set(LUMBINI_POND_X, ly + 0.12, LUMBINI_POND_Z);
  group.add(pondRim);

  if (!isSoftwareGl) {
    const pondReflectGeo = new THREE.PlaneGeometry(LUMBINI_POND_W, LUMBINI_POND_D);
    const pondReflector = new Reflector(pondReflectGeo, {
      clipBias: 0.005,
      textureWidth: 512,
      textureHeight: 512,
      color: 0x628c91,
    });
    pondReflector.rotation.x = -Math.PI / 2;
    pondReflector.position.set(LUMBINI_POND_X, ly + 0.34, LUMBINI_POND_Z);
    reflectors.push(pondReflector);
    group.add(pondReflector);
  }

  const pondWater = new THREE.Mesh(
    new THREE.PlaneGeometry(LUMBINI_POND_W, LUMBINI_POND_D),
    new THREE.MeshPhysicalMaterial({
      color: 0x0f5158,
      normalMap: textures.waterNormal,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughness: 0.08,
      metalness: 0.32,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: !isSoftwareGl,
      opacity: isSoftwareGl ? 1.0 : 0.88,
      depthWrite: true,
    })
  );
  pondWater.rotation.x = -Math.PI / 2;
  pondWater.position.set(LUMBINI_POND_X, ly + 0.45, LUMBINI_POND_Z);
  pondWater.renderOrder = 3;
  group.add(pondWater);

  // =========================================================================
  // 5. POKHARA PHEWA LAKE (Opaque Specular Depth-Sorted Surface + Doonga Boats)
  // =========================================================================
  if (!isSoftwareGl) {
    const lakeReflectGeo = new THREE.CircleGeometry(1, 36);
    lakeReflectGeo.scale(POHKARA_LAKE_RX * 1.12, POHKARA_LAKE_RZ * 1.12, 1);
    const lakeReflector = new Reflector(lakeReflectGeo, {
      clipBias: 0.005,
      textureWidth: 512,
      textureHeight: 512,
      color: 0x4b7f98,
    });
    lakeReflector.rotation.x = -Math.PI / 2;
    lakeReflector.position.set(POHKARA_LAKE_CENTER_X, WATER_LEVEL - 0.14, POHKARA_LAKE_CENTER_Z);
    reflectors.push(lakeReflector);
    group.add(lakeReflector);
  }

  const waterGeo = new THREE.CircleGeometry(1, 40);
  waterGeo.scale(POHKARA_LAKE_RX * 1.12, POHKARA_LAKE_RZ * 1.12, 1);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b5972,
    normalMap: textures.waterNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.06,
    metalness: 0.36,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set(POHKARA_LAKE_CENTER_X, WATER_LEVEL, POHKARA_LAKE_CENTER_Z);
  waterMesh.receiveShadow = true;
  waterMesh.renderOrder = 3;
  group.add(waterMesh);

  // Island Tal Barahi Mini Pagoda
  buildPagodaTemple(POHKARA_LAKE_CENTER_X + 6, POHKARA_LAKE_CENTER_Z + 2, 0.05, 2, 0.65);

  // Wooden Pier & Solid Colorful Doonga Boats (Naau) resting stably on water surface
  const pier = new THREE.Mesh(new THREE.BoxGeometry(10, 0.3, 2.8), woodMat);
  pier.position.set(-34, WATER_LEVEL + 0.55, -15);
  pier.castShadow = true;
  pier.receiveShadow = true;
  group.add(pier);
  registerBox(-34, WATER_LEVEL + 0.55, -15, 10, 0.6, 2.8, true, pier);

  const boatColors = [0xdc2626, 0x0284c7, 0xeab308, 0x16a34a];
  for (let i = 0; i < 4; i++) {
    const boat = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: boatColors[i], roughness: 0.48, metalness: 0.14 });
    const trimWood = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.82 });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.48, 1.32), hullMat);
    hull.castShadow = true;
    hull.receiveShadow = true;
    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.66, 0.95, 6), hullMat);
    bow.rotation.z = -Math.PI / 2;
    bow.position.set(2.35, 0.04, 0);
    const stern = new THREE.Mesh(new THREE.ConeGeometry(0.66, 0.85, 6), hullMat);
    stern.rotation.z = Math.PI / 2;
    stern.position.set(-2.3, 0.04, 0);
    const seatA = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 1.24), trimWood);
    seatA.position.set(-0.75, 0.24, 0);
    const seatB = seatA.clone();
    seatB.position.x = 0.75;
    const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.6, 6), trimWood);
    oar.rotation.x = Math.PI / 2;
    oar.position.set(0.1, 0.3, 0.42);
    boat.add(hull, bow, stern, seatA, seatB, oar);

    const bx = -39.5 - i * 4.2;
    const bz = -11 - (i % 2) * 5.8;
    boat.position.set(bx, WATER_LEVEL + 0.16, bz);
    boat.rotation.y = 0.2 * (i - 1.5);
    group.add(boat);
    boats.push(boat);
    // Solid AABB collider so players & bots collide cleanly instead of walking through boats!
    registerBox(bx, WATER_LEVEL + 0.3, bz, 4.4, 0.9, 1.6, true, boat);
  }

  // =========================================================================
  // 6. HIMALAYAN RIDGE & EVEREST BASE CAMP (Reference 17 & 18)
  // =========================================================================
  const ebcX = -4;
  const ebcZ = -76;
  const ebcY = groundHeightAt(ebcX, ebcZ);
  const tentMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.62, metalness: 0.05 });
  const containerMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.58, metalness: 0.45 });

  [[-10, -74], [-4, -81], [3, -76]].forEach(([tx, tz]) => {
    const ty = groundHeightAt(tx, tz);
    const tent = new THREE.Mesh(new THREE.SphereGeometry(2.3, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), tentMat);
    tent.position.set(tx, ty, tz);
    tent.castShadow = true;
    group.add(tent);
    registerBox(tx, ty + 1.1, tz, 3.8, 2.2, 3.8, true, tent);
  });

  // Tactical Red Outpost Shipping Container
  const cont = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.8, 2.8), containerMat);
  cont.position.set(8.5, groundHeightAt(8.5, -72) + 1.4, -72);
  cont.castShadow = true;
  cont.receiveShadow = true;
  group.add(cont);
  registerBox(8.5, groundHeightAt(8.5, -72) + 1.4, -72, 6.8, 2.8, 2.8, false, cont);

  // Interactive Ziplines across Himalayan Valley & Durbar Overlook!
  const ziplines: ZiplineRoute[] = [
    {
      id: 'zip_swayambhu',
      label: 'Durbar -> Swayambhu',
      start: new THREE.Vector3(10, groundHeightAt(10, -16) + 2.2, -16),
      end: new THREE.Vector3(20, groundHeightAt(20, -39) + 2.2, -39),
    },
    {
      id: 'zip_everest',
      label: 'Swayambhu -> Base Camp',
      start: new THREE.Vector3(14, groundHeightAt(14, -49) + 2.5, -49),
      end: new THREE.Vector3(-2, groundHeightAt(-2, -68) + 2.5, -68),
    },
  ];

  const cableMat = new THREE.LineBasicMaterial({ color: 0xfbbf24 });
  for (const zip of ziplines) {
    // Support pylons
    [zip.start, zip.end].forEach((pt) => {
      const py = groundHeightAt(pt.x, pt.z);
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, pt.y - py + 1.2, 8), stoneMat);
      pylon.position.set(pt.x, py + (pt.y - py + 1.2) * 0.5, pt.z);
      pylon.castShadow = true;
      group.add(pylon);
    });
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(zip.start.x, zip.start.y + 0.8, zip.start.z),
      new THREE.Vector3(zip.end.x, zip.end.y + 0.8, zip.end.z),
    ]);
    group.add(new THREE.Line(lineGeo, cableMat));
    addPrayerFlagLine(
      new THREE.Vector3(zip.start.x, zip.start.y + 0.5, zip.start.z),
      new THREE.Vector3(zip.end.x, zip.end.y + 0.5, zip.end.z)
    );
  }

  // Namche Bazaar Hillside Blue-Tin Houses with recessed windows, stone foundations & chimneys
  [
    [48, -28],
    [56, -34],
    [64, -30],
    [52, -42],
  ].forEach(([nx, nz]) => {
    const ny = groundHeightAt(nx, nz);
    const house = new THREE.Group();
    house.position.set(nx, ny, nz);
    const found = new THREE.Mesh(new THREE.BoxGeometry(7.0, 1.2, 5.5), stoneMat);
    found.position.y = 0.2;
    const walls = new THREE.Mesh(new THREE.BoxGeometry(6.5, 4.4, 5.0), stoneMat);
    walls.position.y = 2.4;
    walls.castShadow = true;
    walls.receiveShadow = true;
    const winTrim = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 5.16), tinRoofMat);
    winTrim.position.set(-1.5, 3.1, 0);
    const winTrim2 = winTrim.clone();
    winTrim2.position.x = 1.5;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.5, 1.65, 4), tinRoofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 5.45;
    roof.castShadow = true;
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.4, 6), stoneMat);
    chimney.position.set(2.1, 5.8, 1.0);
    house.add(found, walls, winTrim, winTrim2, roof, chimney);
    group.add(house);
    registerBox(nx, ny + 2.2, nz, 6.5, 4.4, 5.0, false, house);
  });

  // =========================================================================
  // 7. TERAI RURAL VILLAGE (Veranda porch posts, recessed doorway, thatched hip roof)
  // =========================================================================
  const buildTeraiHut = (tx: number, tz: number, rotY = 0) => {
    const ty = groundHeightAt(tx, tz);
    const hg = new THREE.Group();
    hg.position.set(tx, ty, tz);
    hg.rotation.y = rotY;
    const body = new THREE.Mesh(new THREE.BoxGeometry(5.8, 3.0, 4.4), mudWallMat);
    body.position.y = 1.5;
    body.castShadow = true;
    body.receiveShadow = true;
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.0, 0.2), windowDarkMat);
    door.position.set(0, 1.0, 2.22);
    // Wooden veranda posts
    [-2.4, -0.8, 0.8, 2.4].forEach((px) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.8, 6), woodMat);
      post.position.set(px, 1.4, 2.95);
      hg.add(post);
    });
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.3, 2.0, 4), thatchMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.08, 1.0, 1.08);
    roof.position.set(0, 3.85, 0.35);
    roof.castShadow = true;
    hg.add(body, door, roof);
    group.add(hg);
    registerBox(tx, ty + 1.5, tz, 6.2, 3.0, 4.6, false, hg);
  };
  buildTeraiHut(48, 42, 0.15);
  buildTeraiHut(62, 48, -0.3);
  buildTeraiHut(54, 58, 0.4);

  // Wooden village watchtower (Sarangkot/Terai reference)
  const wtX = 44;
  const wtZ = 56;
  const wtY = groundHeightAt(wtX, wtZ);
  const wtGroup = new THREE.Group();
  wtGroup.position.set(wtX, wtY, wtZ);
  [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]].forEach(([px, pz]) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.26, 7.6, 0.26), woodMat);
    post.position.set(px, 3.8, pz);
    post.castShadow = true;
    wtGroup.add(post);
  });
  const plat = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.35, 3.4), woodMat);
  plat.position.y = 5.6;
  const wtRoof = new THREE.Mesh(new THREE.ConeGeometry(2.8, 1.4, 4), tinRoofMat);
  wtRoof.rotation.y = Math.PI / 4;
  wtRoof.position.y = 8.1;
  wtGroup.add(plat, wtRoof);
  group.add(wtGroup);
  registerBox(wtX, wtY + 3.8, wtZ, 3.0, 7.6, 3.0, false, wtGroup);

  // =========================================================================
  // 8. REAL MULTI-CLUSTER HIMALAYAN TREES, SWAYING GRASS, LANTERNS & BOULDERS
  // =========================================================================
  const treeCount = 155;
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.42, 4.4, 8);
  const boughGeo = new THREE.IcosahedronGeometry(1.65, 1);
  boughGeo.scale(1.18, 0.62, 1.12);
  const trunkMat = new THREE.MeshStandardMaterial({
    map: textures.barkMap,
    normalMap: textures.barkNormal,
    normalScale: new THREE.Vector2(1.4, 1.4),
    color: 0xffffff,
    roughness: 0.94,
  });
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    normalMap: textures.terrainNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.88,
    metalness: 0.01,
    flatShading: true,
  });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const bough1 = new THREE.InstancedMesh(boughGeo, foliageMat, treeCount);
  const bough2 = new THREE.InstancedMesh(boughGeo, foliageMat, treeCount);
  const bough3 = new THREE.InstancedMesh(boughGeo, foliageMat, treeCount);
  const bough4 = new THREE.InstancedMesh(boughGeo, foliageMat, treeCount);
  [trunkInst, bough1, bough2, bough3, bough4].forEach((m) => (m.castShadow = true));

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  let placed = 0;
  let seed = 42;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let attempt = 0; attempt < 720 && placed < treeCount; attempt++) {
    const x = (rand() - 0.5) * 240;
    const z = (rand() - 0.5) * 240;
    if (Math.hypot(x, z - 4) < 31) continue;
    if (isInPhewaLake(x, z) || isInLumbiniPond(x, z)) continue;
    if (Math.hypot(x + 52, z - 44) < 15) continue;
    if (Math.hypot(x - 24, z + 48) < 15) continue;
    if (Math.hypot(x + 4, z + 76) < 15) continue;

    const y = groundHeightAt(x, z);
    if (y > 16 || y < WATER_LEVEL + 0.6) continue;

    const sc = 0.8 + rand() * 0.62;
    const rotY = rand() * Math.PI * 2;
    dummy.position.set(x, y + 1.8 * sc, z);
    dummy.scale.setScalar(sc);
    dummy.rotation.set((rand() - 0.5) * 0.06, rotY, (rand() - 0.5) * 0.06);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(placed, dummy.matrix);

    // 4 irregular overlapping foliage bough clusters forming a real organic alpine canopy!
    dummy.position.set(x + Math.cos(rotY) * 0.6 * sc, y + 4.0 * sc, z + Math.sin(rotY) * 0.6 * sc);
    dummy.scale.set(sc * 1.15, sc * 0.92, sc * 1.08);
    dummy.rotation.set(rand() * 0.3, rotY + 0.2, rand() * 0.25);
    dummy.updateMatrix();
    bough1.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(x - Math.cos(rotY) * 0.55 * sc, y + 4.6 * sc, z - Math.sin(rotY) * 0.45 * sc);
    dummy.scale.set(sc * 0.98, sc * 0.85, sc * 0.96);
    dummy.rotation.set(rand() * 0.2, rotY + 1.6, rand() * 0.2);
    dummy.updateMatrix();
    bough2.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(x + Math.sin(rotY) * 0.4 * sc, y + 5.7 * sc, z - Math.cos(rotY) * 0.35 * sc);
    dummy.scale.set(sc * 0.82, sc * 0.82, sc * 0.84);
    dummy.rotation.set(rand() * 0.2, rotY + 2.8, rand() * 0.2);
    dummy.updateMatrix();
    bough3.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(x, y + 6.7 * sc, z);
    dummy.scale.set(sc * 0.58, sc * 0.68, sc * 0.58);
    dummy.updateMatrix();
    bough4.setMatrixAt(placed, dummy.matrix);

    const tone = 0.68 + rand() * 0.38;
    const isRhod = rand() > 0.86; // occasional crimson Himalayan rhododendron bloom tree!
    if (isRhod) {
      tint.setRGB(0.46 * tone, 0.14 * tone, 0.14 * tone);
      bough3.setColorAt(placed, tint);
      tint.setRGB(0.56 * tone, 0.16 * tone, 0.16 * tone);
      bough4.setColorAt(placed, tint);
    } else {
      tint.setRGB(0.11 * tone, 0.34 * tone, 0.14 * tone);
      bough3.setColorAt(placed, tint);
      tint.setRGB(0.15 * tone, 0.41 * tone, 0.17 * tone);
      bough4.setColorAt(placed, tint);
    }
    tint.setRGB(0.08 * tone, 0.24 * tone, 0.11 * tone);
    bough1.setColorAt(placed, tint);
    tint.setRGB(0.1 * tone, 0.29 * tone, 0.13 * tone);
    bough2.setColorAt(placed, tint);
    // Solid trunk collision so neither players nor vehicles clip through trees!
    registerBox(x, y + 2.0 * sc, z, 0.85 * sc, 4.2 * sc, 0.85 * sc, false);
    placed++;
  }
  [trunkInst, bough1, bough2, bough3, bough4].forEach((inst) => {
    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
  });
  group.add(trunkInst, bough1, bough2, bough3, bough4);

  // Real Multi-Blade Meadow Grass Tufts (crossed curved blades swaying gently in wind!)
  const grassCount = 520;
  const gPlane = new THREE.PlaneGeometry(0.55, 0.78, 1, 2);
  gPlane.translate(0, 0.36, 0);
  // Slight organic outward arch
  const gp = gPlane.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < gp.count; i++) {
    const yy = gp.getY(i);
    if (yy > 0.65) gp.setX(i, gp.getX(i) * 0.15);
    gp.setZ(i, yy * yy * 0.28);
  }
  gPlane.computeVertexNormals();
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const grassInstA = new THREE.InstancedMesh(gPlane, grassMat, grassCount);
  const grassInstB = new THREE.InstancedMesh(gPlane, grassMat, grassCount);
  let gPlaced = 0;
  for (let i = 0; i < 1400 && gPlaced < grassCount; i++) {
    const x = (rand() - 0.5) * 185;
    const z = (rand() - 0.5) * 185;
    if (Math.hypot(x, z - 4) < 27.2 || isInPhewaLake(x, z) || isInLumbiniPond(x, z)) continue;
    const y = groundHeightAt(x, z);
    if (y > 12.5 || y < WATER_LEVEL + 0.45) continue;
    const sc = 0.78 + rand() * 0.95;
    const rotY = rand() * Math.PI * 2;
    dummy.position.set(x, y - 0.06, z);
    dummy.scale.set(sc * 1.25, sc, sc * 1.25);
    dummy.rotation.set(0, rotY, (rand() - 0.5) * 0.14);
    dummy.updateMatrix();
    grassInstA.setMatrixAt(gPlaced, dummy.matrix);
    dummy.rotation.y = rotY + Math.PI * 0.5;
    dummy.updateMatrix();
    grassInstB.setMatrixAt(gPlaced, dummy.matrix);

    const gt = 0.72 + rand() * 0.42;
    tint.setRGB(0.22 * gt, 0.46 * gt, 0.15 * gt);
    grassInstA.setColorAt(gPlaced, tint);
    grassInstB.setColorAt(gPlaced, tint);
    gPlaced++;
  }
  [grassInstA, grassInstB].forEach((gi) => {
    gi.count = gPlaced;
    gi.instanceMatrix.needsUpdate = true;
    if (gi.instanceColor) gi.instanceColor.needsUpdate = true;
    gi.computeBoundingSphere();
  });
  group.add(grassInstA, grassInstB);

  // Instanced Glowing Temple Stone Lanterns (Diyo Pillars) around Durbar Square
  const lanternCoords: [number, number][] = [
    [-6.2, 12.2],
    [6.2, 12.2],
    [-6.5, -1.5],
    [6.5, -1.5],
    [-12.5, 4.0],
    [12.5, 4.0],
    [-46.0, 48.0],
    [-58.0, 48.0],
  ];
  const lanBaseGeo = new THREE.CylinderGeometry(0.26, 0.34, 1.55, 6);
  const lanTopGeo = new THREE.ConeGeometry(0.45, 0.36, 6);
  const lanCoreGeo = new THREE.SphereGeometry(0.16, 8, 8);
  const lanCoreMat = new THREE.MeshBasicMaterial({ color: 0xffd074 }); // Emissive -> soft HDR bloom!
  const lanBaseInst = new THREE.InstancedMesh(lanBaseGeo, stoneMat, lanternCoords.length);
  const lanTopInst = new THREE.InstancedMesh(lanTopGeo, stoneMat, lanternCoords.length);
  const lanCoreInst = new THREE.InstancedMesh(lanCoreGeo, lanCoreMat, lanternCoords.length);
  lanternCoords.forEach(([lx2, lz2], idx) => {
    const ly2 = groundHeightAt(lx2, lz2);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.position.set(lx2, ly2 + 0.78, lz2);
    dummy.updateMatrix();
    lanBaseInst.setMatrixAt(idx, dummy.matrix);
    dummy.position.set(lx2, ly2 + 1.92, lz2);
    dummy.updateMatrix();
    lanTopInst.setMatrixAt(idx, dummy.matrix);
    dummy.position.set(lx2, ly2 + 1.66, lz2);
    dummy.updateMatrix();
    lanCoreInst.setMatrixAt(idx, dummy.matrix);
  });
  group.add(lanBaseInst, lanTopInst, lanCoreInst);

  // Instanced boulders — crisp angular dark Himalayan granite
  const rockCount = 55;
  const rockGeo = new THREE.DodecahedronGeometry(1.1, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.94,
    flatShading: true,
  });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  let rPlaced = 0;
  for (let i = 0; i < 250 && rPlaced < rockCount; i++) {
    const x = (rand() - 0.5) * 210;
    const z = (rand() - 0.5) * 210;
    if (Math.hypot(x, z - 4) < 26 || isInPhewaLake(x, z)) continue;
    const y = groundHeightAt(x, z);
    if (y > 14 || y < WATER_LEVEL + 0.4) continue;
    const sc = 0.65 + rand() * 1.1;
    dummy.position.set(x, y - 0.15 * sc, z);
    dummy.scale.set(sc * (0.9 + rand() * 0.4), sc * 0.65, sc * (0.9 + rand() * 0.4));
    dummy.rotation.set(rand(), rand(), rand());
    dummy.updateMatrix();
    rockInst.setMatrixAt(rPlaced, dummy.matrix);
    const gShade = 0.24 + rand() * 0.16;
    tint.setRGB(gShade, gShade * 0.96, gShade * 0.92);
    rockInst.setColorAt(rPlaced, tint);
    // Solid boulder collider preventing rock clipping
    registerBox(x, y + 0.5 * sc, z, 1.85 * sc, 1.6 * sc, 1.85 * sc, false);
    rPlaced++;
  }
  rockInst.count = rPlaced;
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  // =========================================================================
  // 8b. VOLUMETRIC CLOUDS, VALLEY MIST & SUN GOD RAYS
  // =========================================================================
  const cloudDome = new THREE.Mesh(
    new THREE.SphereGeometry(285, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.44),
    new THREE.MeshBasicMaterial({
      map: textures.cloudMap,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      side: THREE.BackSide,
      fog: false,
    })
  );
  cloudDome.position.y = -24;
  group.add(cloudDome);

  // Thin high-altitude valley mist sheets (heavily toned down for crisp sightlines!)
  const mistMat = new THREE.MeshBasicMaterial({
    map: textures.cloudMap,
    color: 0xe6f0fa,
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 4; i++) {
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(140, 26), mistMat);
    sheet.position.set((i - 1.5) * 44, 14 + i * 3.0, -68 - i * 16);
    sheet.rotation.x = -0.22;
    mistSheets.push(sheet);
    group.add(sheet);
  }

  // Multi-Layer 3D Fluffy Volumetric Cumulus Clouds drifting across the ENTIRE Nepal map!
  const cloudPuffMat = new THREE.MeshBasicMaterial({
    map: textures.cloudPuffMap,
    color: 0xf8fafc,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const puffPlaneGeo = new THREE.PlaneGeometry(24, 15);
  for (let c = 0; c < 26; c++) {
    const cl = new THREE.Group();
    const cx = (rand() - 0.5) * 340;
    const cz = (rand() - 0.5) * 340;
    const cy = 46 + rand() * 34;
    cl.position.set(cx, cy, cz);
    const puffN = 3 + Math.floor(rand() * 3);
    for (let p = 0; p < puffN; p++) {
      const m = new THREE.Mesh(puffPlaneGeo, cloudPuffMat);
      m.position.set((p - puffN * 0.5) * 9.5 + (rand() - 0.5) * 4, (rand() - 0.5) * 2.8, (rand() - 0.5) * 6);
      m.rotation.x = -0.15;
      m.rotation.y = (rand() - 0.5) * 0.8;
      const ps = 0.8 + rand() * 0.85;
      m.scale.set(ps, ps * 0.8, 1);
      cl.add(m);
    }
    cloudPuffs.push(cl);
    group.add(cl);
  }

  // 10 Soaring Himalayan Birds (flapping wings silhouetted gracefully across the upper skybox)
  interface BirdActor {
    root: THREE.Group;
    leftWing: THREE.Mesh;
    rightWing: THREE.Mesh;
    orbitR: number;
    angle: number;
    speed: number;
    alt: number;
    cx: number;
    cz: number;
    flapOffset: number;
  }
  const skyBirds: BirdActor[] = [];
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x1e293b, side: THREE.DoubleSide });
  const wingGeo = new THREE.PlaneGeometry(0.95, 0.28);
  wingGeo.translate(0.47, 0, 0);
  for (let i = 0; i < 10; i++) {
    const root = new THREE.Group();
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.42, 5), birdMat);
    body.rotation.x = Math.PI / 2;
    const leftWing = new THREE.Mesh(wingGeo, birdMat);
    leftWing.rotation.x = -Math.PI / 2;
    const rightWing = new THREE.Mesh(wingGeo, birdMat);
    rightWing.rotation.x = -Math.PI / 2;
    rightWing.rotation.y = Math.PI;
    root.add(body, leftWing, rightWing);
    group.add(root);
    skyBirds.push({
      root,
      leftWing,
      rightWing,
      orbitR: 26 + rand() * 44,
      angle: rand() * Math.PI * 2,
      speed: 0.16 + rand() * 0.14,
      alt: 22 + rand() * 18,
      cx: (rand() - 0.5) * 40,
      cz: -18 + (rand() - 0.5) * 35,
      flapOffset: rand() * Math.PI * 2,
    });
  }

  // Volumetric Sunlight Shafts (God Rays) using smooth additive fade shader
  const godRaysGroup = new THREE.Group();
  const godRayMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(0xffdfa0) },
      uIntensity: { value: 0.085 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      void main() {
        float sideFade = sin(vUv.x * 3.14159265);
        sideFade = pow(max(0.0, sideFade), 2.2);
        float vertFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
        gl_FragColor = vec4(uColor, sideFade * vertFade * uIntensity);
      }
    `,
  });
  const raySpecs: [number, number, number, number][] = [
    [-8, 22, -6, 12],
    [6, 24, -14, 14],
    [22, 32, -46, 18],
  ];
  for (const [rx, ry, rz, rw] of raySpecs) {
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(rw, 46), godRayMat);
    shaft.position.set(rx, ry, rz);
    shaft.rotation.set(0.18, 0.35, -0.38);
    godRaysGroup.add(shaft);
  }
  group.add(godRaysGroup);

  // =========================================================================
  // 8c. FREE FIRE 3D LOBBY PEDESTAL (Glowing ring & stepped basalt dais)
  // =========================================================================
  const lobbyPedestal = new THREE.Group();
  lobbyPedestal.position.set(0, 0.03, 15);
  const pedBase = new THREE.Mesh(
    new THREE.CylinderGeometry(2.1, 2.38, 0.16, 36),
    new THREE.MeshStandardMaterial({
      color: 0x1b222c,
      normalMap: textures.stoneNormal,
      roughness: 0.42,
      metalness: 0.55,
    })
  );
  pedBase.position.y = 0.08;
  pedBase.receiveShadow = true;
  const pedInner = new THREE.Mesh(
    new THREE.CylinderGeometry(1.55, 1.72, 0.22, 36),
    new THREE.MeshStandardMaterial({
      color: 0x262e3a,
      roughness: 0.28,
      metalness: 0.72,
    })
  );
  pedInner.position.y = 0.11;
  pedInner.receiveShadow = true;
  const pedGlowRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.92, 0.04, 10, 48),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
  );
  pedGlowRing.rotation.x = Math.PI / 2;
  pedGlowRing.position.y = 0.17;
  const pedOuterRing = new THREE.Mesh(
    new THREE.RingGeometry(2.18, 2.26, 48),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
  );
  pedOuterRing.rotation.x = -Math.PI / 2;
  pedOuterRing.position.y = 0.05;
  lobbyPedestal.add(pedBase, pedInner, pedGlowRing, pedOuterRing);
  group.add(lobbyPedestal);

  // =========================================================================
  // 8d. SACRED MAHADEV (LORD SHIVA) MURTI & GOLDEN PASHUPATINATH MANDIR
  // =========================================================================
  const shivaGroup = new THREE.Group();
  const shivaX = -10.2;
  const shivaZ = -9.8;
  const shivaY = groundHeightAt(shivaX, shivaZ);
  shivaGroup.position.set(shivaX, shivaY, shivaZ);
  shivaGroup.rotation.y = Math.PI * 0.16; // faces heroically toward Durbar Square & Lobby!

  const goldLeafMat = new THREE.MeshPhysicalMaterial({
    color: 0xf5c542,
    emissive: 0x78350f,
    emissiveIntensity: 0.25,
    roughness: 0.18,
    metalness: 0.92,
    clearcoat: 0.85,
  });
  const shivaSkinMat = new THREE.MeshPhysicalMaterial({
    color: 0x4f7fa3, // Sacred Neelakantha blue-slate bronze
    roughness: 0.36,
    metalness: 0.34,
    clearcoat: 0.45,
  });
  const tigerMat = new THREE.MeshStandardMaterial({ color: 0xc27027, roughness: 0.82 });
  const thirdEyeMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
  const moonGlowMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const templeStoneMat = new THREE.MeshStandardMaterial({ color: 0x64625e, roughness: 0.84, metalness: 0.08 });
  const templeFlameMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });

  // Stepped stone Mandap plinth & Lotus Padmasana base
  const plinth1 = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.9, 10.5), templeStoneMat);
  plinth1.position.y = 0.45;
  plinth1.receiveShadow = true;
  plinth1.castShadow = true;
  const plinth2 = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.7, 8.2), brickMat);
  plinth2.position.y = 1.25;
  const lotusBase = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 3.0, 0.9, 18), templeStoneMat);
  lotusBase.position.y = 2.0;
  shivaGroup.add(plinth1, plinth2, lotusBase);

  // Golden Mandir 4 corner carved pillars + 2-tier Pashupatinath golden roof behind statue
  const mandirBack = new THREE.Group();
  mandirBack.position.set(0, 1.6, -2.5);
  [[-2.8, 0], [2.8, 0]].forEach(([px]) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 4.4, 12), woodMat);
    col.position.set(px, 2.2, 1.2);
    col.castShadow = true;
    mandirBack.add(col);
  });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(6.2, 4.2, 1.6), brickMat);
  backWall.position.set(0, 2.1, -0.4);
  backWall.castShadow = true;
  const mRoof1 = new THREE.Mesh(new THREE.ConeGeometry(5.6, 1.9, 4), goldLeafMat);
  mRoof1.rotation.y = Math.PI / 4;
  mRoof1.position.set(0, 4.85, 0.2);
  mRoof1.castShadow = true;
  const mTier2 = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.9, 2.6), woodMat);
  mTier2.position.set(0, 5.8, 0.2);
  const mRoof2 = new THREE.Mesh(new THREE.ConeGeometry(3.8, 1.8, 4), goldLeafMat);
  mRoof2.rotation.y = Math.PI / 4;
  mRoof2.position.set(0, 7.35, 0.2);
  const gajur = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.5, 10), goldLeafMat);
  gajur.position.set(0, 8.85, 0.2);
  mandirBack.add(backWall, mRoof1, mTier2, mRoof2, gajur);
  shivaGroup.add(mandirBack);

  // Giant Seated Meditating Lord Shiva (Mahadev) Murti!
  const shivaBody = new THREE.Group();
  shivaBody.position.set(0, 2.45, 0.8);

  // Cross-legged meditative Padmasana base draped in tiger-skin orange cloth
  const legs = new THREE.Mesh(new THREE.CapsuleGeometry(0.95, 1.85, 10, 16), tigerMat);
  legs.rotation.z = Math.PI / 2;
  legs.scale.set(0.75, 1.0, 0.92);
  legs.position.y = 0.55;
  legs.castShadow = true;
  shivaBody.add(legs);

  // Sculpted broad athletic torso + Vasuki coiled serpent necklace
  const sTorso = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 0.78, 2.1, 18), shivaSkinMat);
  sTorso.scale.set(1.08, 1.0, 0.72);
  sTorso.position.y = 1.9;
  sTorso.castShadow = true;
  shivaBody.add(sTorso);

  const serpent = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.11, 10, 22), goldLeafMat);
  serpent.rotation.x = Math.PI * 0.44;
  serpent.position.set(0, 2.9, 0.1);
  shivaBody.add(serpent);

  // Meditating shoulders & folded arms resting gently on knees
  [-1, 1].forEach((side) => {
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), shivaSkinMat);
    sh.position.set(side * 1.18, 2.68, 0);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.3, 8, 12), shivaSkinMat);
    arm.position.set(side * 1.18, 1.75, 0.35);
    arm.rotation.z = side * -0.18;
    arm.rotation.x = -0.35;
    shivaBody.add(sh, arm);
  });

  // Serene head, glowing golden Third Eye, matted Jata hair crown & luminous crescent moon!
  const sHead = new THREE.Mesh(new THREE.SphereGeometry(0.64, 18, 14), shivaSkinMat);
  sHead.scale.set(0.92, 1.08, 0.96);
  sHead.position.y = 3.55;
  sHead.castShadow = true;
  shivaBody.add(sHead);

  const jata = new THREE.Mesh(new THREE.SphereGeometry(0.56, 14, 12), new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.85 }));
  jata.scale.set(0.95, 1.18, 0.95);
  jata.position.set(0, 4.18, -0.05);
  shivaBody.add(jata);

  const thirdEye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), thirdEyeMat);
  thirdEye.scale.set(0.65, 1.25, 0.5);
  thirdEye.position.set(0, 3.68, 0.6);
  shivaBody.add(thirdEye);

  const crescent = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 8, 16, Math.PI * 1.2), moonGlowMat);
  crescent.position.set(0.32, 4.45, 0.32);
  crescent.rotation.z = -0.75;
  shivaBody.add(crescent);

  // Sacred golden glowing Halo ring behind Shiva's head
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.075, 8, 32), goldLeafMat);
  halo.position.set(0, 3.65, -0.45);
  shivaBody.add(halo);

  // Tall Golden Trishul (Trident) & Damaru beside Mahadev!
  const trishul = new THREE.Group();
  trishul.position.set(2.15, 0, 0.6);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 6.2, 10), goldLeafMat);
  shaft.position.y = 3.1;
  const prongC = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.15, 8), goldLeafMat);
  prongC.position.y = 6.55;
  const prongArc = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.06, 8, 16, Math.PI), goldLeafMat);
  prongArc.rotation.z = Math.PI;
  prongArc.position.y = 6.08;
  const prongL = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.78, 8), goldLeafMat);
  prongL.position.set(-0.45, 6.42, 0);
  const prongR = prongL.clone();
  prongR.position.x = 0.45;
  const damaru = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.36, 10), tigerMat);
  damaru.rotation.z = Math.PI / 2;
  damaru.position.set(0, 4.8, 0.14);
  trishul.add(shaft, prongC, prongArc, prongL, prongR, damaru);
  shivaBody.add(trishul);

  shivaGroup.add(shivaBody);

  // Glowing sacred oil lamps (Diyo) flanking the steps
  [[-3.6, 4.2], [3.6, 4.2], [-3.6, 1.6], [3.6, 1.6]].forEach(([lx, lz]) => {
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 0.9, 8), templeStoneMat);
    stand.position.set(lx, 0.9, lz);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), templeFlameMat);
    flame.position.set(lx, 1.48, lz);
    shivaGroup.add(stand, flame);
  });

  group.add(shivaGroup);
  registerBox(shivaX, shivaY + 2.5, shivaZ, 8.5, 5.2, 8.5, false, shivaGroup);

  // Warm golden temple PointLights for dramatic Night Mode illumination!
  if (!isSoftwareGl) {
    const shivaLight = new THREE.PointLight(0xffb347, 0, 34, 1.5);
    shivaLight.position.set(shivaX + 2, shivaY + 6.5, shivaZ + 4);
    group.add(shivaLight);
    nightLights.push(shivaLight);

    const durbarLight = new THREE.PointLight(0xffd27a, 0, 46, 1.4);
    durbarLight.position.set(0, 7.5, 8);
    group.add(durbarLight);
    nightLights.push(durbarLight);

    const stupaLight = new THREE.PointLight(0xfde68a, 0, 42, 1.5);
    stupaLight.position.set(24, groundHeightAt(24, -48) + 12, -48);
    group.add(stupaLight);
    nightLights.push(stupaLight);
  }

  // =========================================================================
  // 8e. RAIN PUDDLE RIPPLES (wet Durbar stone & Terai plaza)
  // =========================================================================
  const puddleRipples: THREE.Mesh[] = [];
  const rippleGeo = new THREE.RingGeometry(0.18, 0.25, 24);
  const rippleCoords = [
    [-4, 10], [4.5, 9], [-7, 2], [6.5, 3], [0, 5], [-3, 18], [5, 16], [52, 42], [58, 48],
  ];
  for (const [rx, rz] of rippleCoords) {
    const rm = new THREE.Mesh(
      rippleGeo.clone(),
      new THREE.MeshBasicMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    rm.rotation.x = -Math.PI / 2;
    rm.position.set(rx, groundHeightAt(rx, rz) + 0.04, rz);
    rm.visible = false;
    group.add(rm);
    puddleRipples.push(rm);
  }

  // =========================================================================
  // 8f. CYBER-NEWARI BLUEPRINT V4.1 ACCENT TRIM (Amber & Cyan Rim Guides)
  // =========================================================================
  const cyberAccents = new THREE.Group();
  const cyanTrimMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const amberTrimMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
  });
  // Durbar Pagoda cyan holographic base perimeter + amber eave rims
  const pagodaHoloBase = new THREE.Mesh(new THREE.RingGeometry(6.8, 7.05, 4), cyanTrimMat);
  pagodaHoloBase.rotation.set(-Math.PI / 2, 0, Math.PI / 4);
  pagodaHoloBase.position.set(0, 0.08, -10);
  cyberAccents.add(pagodaHoloBase);

  for (let tier = 0; tier < 3; tier++) {
    const sz = (7.2 - tier * 1.45) * 1.05;
    const eaveBar = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(sz, 0.05, sz)),
      new THREE.LineBasicMaterial({ color: tier === 1 ? 0x38bdf8 : 0xfbbf24, transparent: true, opacity: 0.62 })
    );
    eaveBar.position.set(0, 3.25 + tier * 2.15, -10);
    cyberAccents.add(eaveBar);
  }

  // Swayambhunath Stupa hologrid rings (matching Stupa Hologrid S.D.C. 01 blueprint!)
  const stupaY = groundHeightAt(24, -48);
  const stupaHoloRing = new THREE.Mesh(new THREE.TorusGeometry(6.6, 0.08, 6, 48), cyanTrimMat);
  stupaHoloRing.rotation.x = Math.PI / 2;
  stupaHoloRing.position.set(24, stupaY + 0.6, -48);
  const stupaAmberRing = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.065, 6, 48), amberTrimMat);
  stupaAmberRing.rotation.x = Math.PI / 2;
  stupaAmberRing.position.set(24, stupaY + 5.8, -48);
  cyberAccents.add(stupaHoloRing, stupaAmberRing);
  cyberAccents.visible = false; // highlighted cleanly in Night Mode!
  group.add(cyberAccents);

  // =========================================================================
  // 9. VEHICLES & AIRDROP CRATE
  // =========================================================================
  const jeepObj = createTacticalJeep(textures);
  jeepObj.position.set(11.5, groundHeightAt(11.5, 22), 22);
  jeepObj.rotation.y = -0.65;
  group.add(jeepObj);

  const tempoObj = createNepaliTempo(textures);
  tempoObj.position.set(-14.5, groundHeightAt(-14.5, 24), 24);
  tempoObj.rotation.y = 0.48;
  group.add(tempoObj);

  const airdropObj = createAirdropCrate(textures);
  airdropObj.position.set(-22, groundHeightAt(-22, -24), -24);
  group.add(airdropObj);
  registerBox(-22, groundHeightAt(-22, -24) + 1.0, -24, 2.2, 2.0, 2.2, false, airdropObj);

  // Clash Squad 5s Spawn Lock Barrier Box (visible amber energy wall during round buy countdown)
  const clashLockBox = new THREE.Mesh(
    new THREE.BoxGeometry(16, 4.2, 12),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.16,
      wireframe: true,
    })
  );
  clashLockBox.position.set(-2, 2.1, 19);
  clashLockBox.visible = false;
  group.add(clashLockBox);

  // Training Ground Glowing Teleport Portals (Durbar Square <-> Swayambhu Combat Sub-Arena)
  const makePortalRing = (x: number, z: number, colorHex: number): THREE.Group => {
    const pg = new THREE.Group();
    const py = groundHeightAt(x, z);
    pg.position.set(x, py + 0.08, z);
    const outer = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.11, 10, 32),
      new THREE.MeshBasicMaterial({ color: colorHex })
    );
    outer.rotation.x = Math.PI / 2;
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(1.65, 28),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
    );
    disc.rotation.x = -Math.PI / 2;
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 1.6, 3.6, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false })
    );
    beacon.position.y = 1.8;
    pg.add(outer, disc, beacon);
    pg.visible = false;
    group.add(pg);
    return pg;
  };
  const trainingPortalA = makePortalRing(12.5, 16.5, 0x22d3ee);
  const trainingPortalB = makePortalRing(16, -42, 0xa855f7);

  // Training Ground Glowing Buy Crate (Guns / Skins / Gloo Walls)
  const trainingBuyCrate = new THREE.Group();
  trainingBuyCrate.position.set(-5.8, groundHeightAt(-5.8, 15.8), 15.8);
  const bcBase = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.9, 1.0),
    new THREE.MeshStandardMaterial({ color: 0x0f766e, emissive: 0x14b8a6, emissiveIntensity: 0.55, roughness: 0.3, metalness: 0.55 })
  );
  bcBase.position.y = 0.45;
  const bcRim = new THREE.Mesh(
    new THREE.BoxGeometry(1.58, 0.14, 1.08),
    new THREE.MeshBasicMaterial({ color: 0xfacc15 })
  );
  bcRim.position.y = 0.92;
  trainingBuyCrate.add(bcBase, bcRim);
  trainingBuyCrate.visible = false;
  group.add(trainingBuyCrate);

  // Bonus: Wave Reveal Ground Scan Ring (thin glowing cyan rim expanding outward)
  const waveRevealRing = new THREE.Mesh(
    new THREE.RingGeometry(0.86, 1.0, 48),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
  );
  waveRevealRing.rotation.x = -Math.PI / 2;
  waveRevealRing.visible = false;
  group.add(waveRevealRing);

  // Battle Royale C-130 Himalayan Tactical Dropship Plane
  const { group: dropPlane, props: dropPlaneProps } = createDropPlane(textures);
  dropPlane.position.set(-90, 56, 75);
  dropPlane.rotation.y = 2.35;
  group.add(dropPlane);

  // =========================================================================
  // 10. SHRINKING BLIZZARD / SAFE ZONE CYLINDER
  // =========================================================================
  const zoneWallMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 95, 48, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  zoneWallMesh.position.set(0, 42, 0);
  zoneWallMesh.scale.set(122, 1, 122);
  group.add(zoneWallMesh);

  const zoneRingMesh = new THREE.Mesh(
    new THREE.RingGeometry(0.985, 1.0, 64),
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  zoneRingMesh.rotation.x = -Math.PI / 2;
  zoneRingMesh.position.set(0, 0.3, 0);
  zoneRingMesh.scale.set(122, 122, 1);
  group.add(zoneRingMesh);

  const update = (time: number, dt: number) => {
    // Authentic waving vertex animation on Nepal Double-Pennant Flag!
    const nfPos = nepalFlagGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < nfPos.count; i++) {
      const fx = nfPos.getX(i);
      const fy = nfPos.getY(i);
      const wave = Math.sin(time * 4.2 - fx * 2.1 + fy * 0.4) * (fx / 3.2) * 0.32;
      nfPos.setZ(i, nepalFlagBaseZ[i] + wave);
    }
    nfPos.needsUpdate = true;

    // Gentle fluttering wave on Tibetan prayer flags
    for (let i = 0; i < prayerFlags.length; i++) {
      const f = prayerFlags[i];
      f.rotation.z = Math.sin(time * 2.4 + i * 0.9) * 0.045;
      f.rotation.x = Math.sin(time * 1.8 + i * 0.5) * 0.025;
    }

    // Stable water ripples (capped at ±0.014m so surface NEVER clips under Reflector!)
    waterMesh.position.y = WATER_LEVEL + Math.sin(time * 1.1) * 0.014;
    textures.waterNormal.offset.x = (textures.waterNormal.offset.x + dt * 0.032) % 1;
    textures.waterNormal.offset.y = (textures.waterNormal.offset.y + dt * 0.018) % 1;
    // Gentle synchronized bobbing on Doonga boats (Naau) resting on water surface
    for (let i = 0; i < boats.length; i++) {
      const b = boats[i];
      b.position.y = WATER_LEVEL + 0.16 + Math.sin(time * 1.25 + i * 1.1) * 0.028;
      b.rotation.z = Math.sin(time * 0.9 + i) * 0.022;
      b.rotation.x = Math.cos(time * 1.1 + i * 0.7) * 0.014;
    }

    // Slowly drifting Himalayan clouds & valley mist across whole map
    textures.cloudMap.offset.x = (textures.cloudMap.offset.x + dt * 0.004) % 1;
    for (let i = 0; i < mistSheets.length; i++) {
      mistSheets[i].position.x += Math.sin(time * 0.14 + i * 1.6) * dt * 0.9;
    }
    for (let i = 0; i < cloudPuffs.length; i++) {
      const cl = cloudPuffs[i];
      cl.position.x += dt * (1.2 + (i % 4) * 0.35);
      if (cl.position.x > 180) cl.position.x = -180;
    }

    // Spin C-130 dropship propellers continuously!
    for (let i = 0; i < dropPlaneProps.length; i++) {
      dropPlaneProps[i].rotation.z += dt * 28;
    }

    // Animate soaring skybox birds circling & flapping across Himalayan ridges
    for (let i = 0; i < skyBirds.length; i++) {
      const b = skyBirds[i];
      b.angle += dt * b.speed;
      const nx = b.cx + Math.cos(b.angle) * b.orbitR;
      const nz = b.cz + Math.sin(b.angle) * b.orbitR * 0.72;
      const ny = b.alt + Math.sin(time * 0.8 + i) * 1.4;
      b.root.position.set(nx, ny, nz);
      b.root.rotation.y = -b.angle;
      const flap = Math.sin(time * 7.2 + b.flapOffset) * 0.58;
      b.leftWing.rotation.z = flap;
      b.rightWing.rotation.z = -flap;
    }

    // Subtle rotation on lobby pedestal ring aura
    if (lobbyPedestal.visible) {
      pedGlowRing.rotation.z = time * 0.35;
      pedOuterRing.scale.setScalar(1 + Math.sin(time * 2.2) * 0.015);
    }

    // Gentle pulse on Training Ground portals
    if (trainingPortalA.visible) {
      trainingPortalA.rotation.y = time * 1.4;
      trainingPortalB.rotation.y = -time * 1.4;
    }

    // Animated rain puddle ripples across Durbar stone & Terai
    for (let i = 0; i < puddleRipples.length; i++) {
      const rp = puddleRipples[i];
      if (!rp.visible) continue;
      const cycle = ((time * 1.3 + i * 0.37) % 1.0);
      rp.scale.setScalar(0.35 + cycle * 2.4);
      (rp.material as THREE.MeshBasicMaterial).opacity = (1 - cycle) * 0.42;
    }
  };

  return {
    group,
    colliders,
    raycastMeshes,
    waterMesh,
    prayerFlags,
    ziplines,
    jeepObj,
    tempoObj,
    airdropObj,
    dropPlane,
    dropPlaneProps,
    zoneWallMesh,
    zoneRingMesh,
    lobbyPedestal,
    godRaysGroup,
    terrainMat,
    nightLights,
    puddleRipples,
    cyberAccents,
    clashLockBox,
    trainingPortalA,
    trainingPortalB,
    trainingBuyCrate,
    waveRevealRing,
    update,
    dispose: () => {
      reflectors.forEach((r) => {
        r.getRenderTarget().dispose();
      });
      group.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => m.dispose());
          } else {
            child.material.dispose();
          }
        }
      });
    },
  };
}
