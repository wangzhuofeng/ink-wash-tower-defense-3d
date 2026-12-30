import * as THREE from 'three';
import { InterpolatedAtmosphere } from '../atmosphere';
import {
  INK_PALETTE,
  addInkOutline,
  createInkToonMaterial,
} from '../inkMaterials';
import { MAP_DEFINITIONS } from '../maps';
import { GraphicsQuality, Vec3 } from '../types';
import { EnvironmentHandles } from './environment';
import { attachWeatherLayer } from './weatherPrimitives';

/**
 * Builds the 3D Chinese Ink-Wash "桃花源记 · 曲径通幽" (Peach Blossom Spring) stage:
 * - Single-choke rocky mountain cave tunnel ("林尽水源，山有小口") on the west
 * - Dual flower paths looping around a central lotus pond & stone islet
 * - Lush pink-cinnabar ink peach orchards + drifting peach petals (落英缤纷)
 * - Quaint white-wall grey-tile village cottages & Peach Blossom Ancestral Shrine (桃源古祠)
 */
export function createTaohuaEnvironment(): EnvironmentHandles {
  const group = new THREE.Group();
  const lanternLights: THREE.Mesh[] = [];
  const pointLights: THREE.PointLight[] = [];

  const taohuaMap = MAP_DEFINITIONS.taohua;
  const weather = attachWeatherLayer(group, {
    rippleBounds: { minX: -1.6, maxX: 8.0, minZ: -4.2, maxZ: 4.2, y: -0.02 },
  });

  // 1. Valley Ground with brushed dual-ring flower paths
  const groundTex = createTaohuaGroundTexture(taohuaMap.paths);
  const groundMat = new THREE.MeshToonMaterial({
    map: groundTex,
    color: 0xffffff,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(86, 86), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  group.add(ground);

  // 2. Central Lotus Pond & Elevated Stone Islet under th-5 (3.2, 0.35, 0)
  const pondTex = createLotusPondTexture();
  const pondMat = new THREE.MeshBasicMaterial({
    map: pondTex,
    transparent: true,
    opacity: 0.92,
  });
  const pond = new THREE.Mesh(new THREE.CircleGeometry(5.1, 32), pondMat);
  pond.rotation.x = -Math.PI / 2;
  pond.scale.set(1.12, 0.88, 1);
  pond.position.set(3.2, 0.01, 0);
  group.add(pond);

  // Stone bank rim around the pond
  const stoneMat = createInkToonMaterial(0xd2cbc0);
  const rockMat = createInkToonMaterial(0x6d7474);
  const islet = new THREE.Mesh(
    new THREE.CylinderGeometry(2.1, 2.55, 0.42, 12),
    stoneMat
  );
  islet.position.set(3.2, 0.14, 0);
  islet.receiveShadow = true;
  islet.castShadow = true;
  addInkOutline(islet, 1.03, true);
  group.add(islet);

  // Decorative lotus leaves & pink blossoms on the pond
  const leafMat = createInkToonMaterial(0x466d58);
  const blossomMat = createInkToonMaterial(0xe89ca2);
  const lotusSpots: Array<[number, number, number, boolean]> = [
    [0.2, -2.0, 0.65, true],
    [1.1, 2.6, 0.72, false],
    [5.8, -1.8, 0.68, true],
    [6.4, 1.9, 0.62, true],
    [-0.5, 1.2, 0.55, false],
    [4.4, -3.0, 0.6, false],
    [2.6, 3.2, 0.58, true],
  ];
  for (const [lx, lz, s, hasFlower] of lotusSpots) {
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(s, s * 0.92, 0.05, 10),
      leafMat
    );
    pad.position.set(lx, 0.04, lz);
    group.add(pad);
    if (hasFlower) {
      const bud = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.34, 6), blossomMat);
      bud.position.set(lx, 0.22, lz);
      group.add(bud);
    }
  }

  // 3. Rocky Mountain Cave Tunnel ("山有小口", straddling x = -11.5, z = 0)
  // Carefully leaves th-1/2 (x=-15.5, z=±4.2) and th-3/4 (x=-7.5, z=±4.6) completely open!
  const caveGroup = buildMountainCaveRidge(rockMat);
  caveGroup.position.set(-11.5, 0, 0);
  group.add(caveGroup);

  // 4. West Creek Spawn Archway (武陵溪口妖门)
  const { gate: spawnGate, portalRing } = createTaohuaSpawnGate();
  spawnGate.position.set(-20.4, 0, 0);
  spawnGate.rotation.y = Math.PI / 2;
  group.add(spawnGate);

  // 5. East Peach Blossom Ancestral Shrine (桃源古祠) at (20.2, 0.2, 0)
  const { shrine, shrineLanterns, banner } = createPeachShrine();
  shrine.position.set(20.2, 0, 0);
  group.add(shrine);
  lanternLights.push(...shrineLanterns);

  const shrinePt = new THREE.PointLight(0xffae62, 0, 15, 1.7);
  shrinePt.position.set(18.6, 3.6, 0);
  group.add(shrinePt);
  pointLights.push(shrinePt);

  // 6. Quaint White-Wall Grey-Tile Village Cottages (青瓦白墙农舍)
  const cottageSpecs: Array<[number, number, number, number]> = [
    [-2.4, -14.2, 0.25, 1.0],
    [9.4, -13.6, -0.3, 0.92],
    [10.8, 13.8, 2.8, 1.05],
    [-2.8, 14.2, -2.9, 0.9],
  ];
  for (const [cx, cz, ry, sc] of cottageSpecs) {
    const { cottage, windowMesh } = createVillageCottage();
    cottage.position.set(cx, 0, cz);
    cottage.rotation.y = ry;
    cottage.scale.setScalar(sc);
    group.add(cottage);
    lanternLights.push(windowMesh);
  }

  // 7. Blossoming Ink Peach Orchards (十里桃花林)
  const peachSpots: Array<[number, number, number, number]> = [
    [-19.0, -6.5, 1.15, 0],
    [-18.8, 6.8, 1.1, 0],
    [-16.2, -10.5, 1.25, 0],
    [-16.5, 10.2, 1.2, 0],
    [-11.5, -6.2, 0.95, 2.8], // Perched on cave ridge
    [-11.2, 6.4, 1.0, 2.6],   // Perched on cave ridge
    [-6.2, -11.5, 1.15, 0],
    [-6.0, 11.8, 1.2, 0],
    [-0.5, -11.8, 1.05, 0],
    [6.6, -11.6, 1.12, 0],
    [6.8, 11.8, 1.15, 0],
    [13.6, -9.8, 1.25, 0],
    [14.0, 9.6, 1.2, 0],
    [17.5, -8.2, 1.1, 0],
    [17.8, 7.6, 1.15, 0],
    [15.8, 4.4, 0.92, 0],
    [22.4, -5.8, 1.3, 0],
    [22.2, 6.0, 1.25, 0],
  ];
  for (const [tx, tz, sc, ty] of peachSpots) {
    const tree = createPeachBlossomTree(sc);
    tree.position.set(tx, ty, tz);
    tree.rotation.y = (tx * 1.7 + tz * 0.9) % (Math.PI * 2);
    group.add(tree);
  }

  // 8. Distant Ink-Wash Misty Peaks Framing the Hidden Valley
  const distantPeaks: Array<[number, number, number, number, number]> = [
    [-36, -26, 14, 19, 0x5c6f68],
    [-14, -30, 13, 21, 0x4f625c],
    [12, -29, 15, 22, 0x596b64],
    [35, -24, 14, 18, 0x62736b],
    [37, 22, 13, 17, 0x5c6b65],
    [14, 30, 14, 19, 0x51625d],
    [-16, 29, 13, 18, 0x5a6b65],
    [-35, 24, 13, 16, 0x667670],
  ];
  for (const [mx, mz, rad, h, col] of distantPeaks) {
    const peak = new THREE.Mesh(
      new THREE.ConeGeometry(rad, h, 7),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.72 })
    );
    peak.position.set(mx, h * 0.44, mz);
    peak.rotation.y = mx * 0.23;
    group.add(peak);
  }

  // 9. Animated Drifting Peach Blossom Petals (落英缤纷)
  const petalCount = 68;
  const petalGeo = new THREE.PlaneGeometry(0.24, 0.16);
  const petalMat = new THREE.MeshBasicMaterial({
    color: 0xf4b2b8,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.86,
  });
  const petals: Array<{
    mesh: THREE.Mesh;
    phase: number;
    speedX: number;
    speedY: number;
    baseZ: number;
  }> = [];
  for (let i = 0; i < petalCount; i++) {
    const mesh = new THREE.Mesh(petalGeo, petalMat);
    const x = -20 + Math.random() * 42;
    const y = 0.6 + Math.random() * 8.5;
    const z = -15 + Math.random() * 30;
    mesh.position.set(x, y, z);
    mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    group.add(mesh);
    petals.push({
      mesh,
      phase: Math.random() * Math.PI * 2,
      speedX: 0.7 + Math.random() * 0.7,
      speedY: 0.35 + Math.random() * 0.38,
      baseZ: z,
    });
  }

  const update = (
    time: number,
    dt: number,
    atmo: InterpolatedAtmosphere,
    quality: GraphicsQuality
  ) => {
    weather.update(time, dt, atmo, quality);
    portalRing.rotation.z = time * 1.1;
    pondTex.offset.x = (time * 0.012) % 1;

    // Gentle glowing village lanterns & windows
    const glow = Math.max(0.25, atmo.lanternGlow);
    for (const lm of lanternLights) {
      const m = lm.material as THREE.MeshBasicMaterial;
      m.color.setHex(glow > 0.7 ? 0xffae4a : 0xe36b42);
    }
    const enablePts = quality === 'high' && atmo.lanternGlow > 0.18;
    for (const pt of pointLights) {
      pt.intensity = enablePts ? atmo.lanternGlow * 4.5 : 0;
    }
    banner.rotation.z = Math.sin(time * 2.4) * 0.08;

    // Drift peach blossom petals gently on spring breeze
    const activePetals = quality === 'smooth' ? 30 : petalCount;
    for (let i = 0; i < petalCount; i++) {
      const p = petals[i];
      if (i >= activePetals) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.visible = true;
      p.mesh.position.x += p.speedX * dt;
      p.mesh.position.y -= p.speedY * dt;
      p.mesh.position.z = p.baseZ + Math.sin(time * 1.3 + p.phase) * 1.15;
      p.mesh.rotation.x += dt * 1.8;
      p.mesh.rotation.y += dt * 1.4;
      if (p.mesh.position.y < 0.15 || p.mesh.position.x > 22) {
        p.mesh.position.set(-20 + Math.random() * 34, 7.5 + Math.random() * 2.5, p.baseZ);
      }
    }
  };

  return {
    group,
    waterMesh: pond,
    portalRing,
    lanternLights,
    citadelBanner: banner,
    update,
  };
}

function buildMountainCaveRidge(rockMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const darkRockMat = createInkToonMaterial(0x474f52);
  const mossMat = createInkToonMaterial(0x5d7a64);

  // Left (North) and Right (South) massive cliff shoulders flanking z = ±2.3..±13.5
  const shoulderSpecs: Array<[number, number, number, number, number, number]> = [
    [0, 3.0, -5.2, 4.4, 6.2, 5.2],
    [0, 2.2, -10.4, 4.8, 4.8, 6.2],
    [0, 3.1, 5.2, 4.4, 6.4, 5.2],
    [0, 2.1, 10.6, 4.8, 4.6, 6.4],
  ];
  for (const [x, y, z, w, h, d] of shoulderSpecs) {
    const crag = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), rockMat);
    crag.position.set(x, y, z);
    crag.scale.set(w * 0.56, h * 0.56, d * 0.56);
    crag.rotation.set(0.15, z * 0.2, 0.1);
    crag.castShadow = true;
    crag.receiveShadow = true;
    addInkOutline(crag, 1.03, true);
    g.add(crag);
  }

  // Arched rock bridge roof directly over the tunnel path (z = -2.4..2.4, y = 2.7..6.5)
  const archSpan = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 2.6, 7.6),
    darkRockMat
  );
  archSpan.position.set(0, 4.2, 0);
  archSpan.castShadow = true;
  archSpan.receiveShadow = true;
  addInkOutline(archSpan, 1.02, true);
  g.add(archSpan);

  // Organic rocky crest & mossy crown above the tunnel arch
  const crest1 = new THREE.Mesh(new THREE.ConeGeometry(3.4, 4.2, 7), rockMat);
  crest1.position.set(-0.2, 6.6, -1.6);
  crest1.castShadow = true;
  addInkOutline(crest1, 1.03, true);
  g.add(crest1);

  const crest2 = new THREE.Mesh(new THREE.ConeGeometry(3.1, 3.8, 7), rockMat);
  crest2.position.set(0.3, 6.3, 2.1);
  crest2.castShadow = true;
  addInkOutline(crest2, 1.03, true);
  g.add(crest2);

  // Mossy rock cap
  const mossCap = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.1, 0.4, 8), mossMat);
  mossCap.position.set(0, 5.45, 0.2);
  g.add(mossCap);

  // Stone cave arch portals on West (-2.25) and East (+2.25) faces
  const portalMat = createInkToonMaterial(0x3a3f42);
  for (const side of [-2.22, 2.22]) {
    const archRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.15, 0.42, 7, 14, Math.PI),
      portalMat
    );
    archRing.position.set(side, 0.85, 0);
    archRing.rotation.y = Math.PI / 2;
    addInkOutline(archRing, 1.04, true);
    g.add(archRing);
  }

  return g;
}

function createTaohuaSpawnGate(): { gate: THREE.Group; portalRing: THREE.Mesh } {
  const gate = new THREE.Group();
  const woodMat = createInkToonMaterial(0x4b3428);
  const roofMat = createInkToonMaterial(0x282d32);

  for (const sx of [-1.75, 1.75]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 3.6, 8), woodMat);
    p.position.set(sx, 1.8, 0);
    addInkOutline(p, 1.06, true);
    gate.add(p);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.34, 0.4), woodMat);
  beam.position.set(0, 3.4, 0);
  addInkOutline(beam, 1.04, true);
  gate.add(beam);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.24, 1.2), roofMat);
  roof.position.set(0, 3.72, 0);
  addInkOutline(roof, 1.04, true);
  gate.add(roof);

  const portalRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.12, 0.09, 8, 24),
    new THREE.MeshBasicMaterial({ color: INK_PALETTE.cinnabar })
  );
  portalRing.position.set(0, 1.65, 0);
  gate.add(portalRing);

  return { gate, portalRing };
}

function createPeachShrine(): {
  shrine: THREE.Group;
  shrineLanterns: THREE.Mesh[];
  banner: THREE.Mesh;
} {
  const shrine = new THREE.Group();
  const shrineLanterns: THREE.Mesh[] = [];

  const stoneMat = createInkToonMaterial(0xd5cec0);
  const redWoodMat = createInkToonMaterial(0x8e3328);
  const wallMat = createInkToonMaterial(0xefe8d8);
  const roofMat = createInkToonMaterial(0x282d33);

  // Raised stone courtyard platform
  const base = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.5, 8.6), stoneMat);
  base.position.set(0.4, 0.25, 0);
  base.receiveShadow = true;
  base.castShadow = true;
  addInkOutline(base, 1.02, true);
  shrine.add(base);

  // Main shrine hall (white plaster walls + cinnabar pillars)
  const hall = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.0, 6.2), wallMat);
  hall.position.set(0.7, 2.0, 0);
  hall.castShadow = true;
  addInkOutline(hall, 1.02, true);
  shrine.add(hall);

  // Dark arched shrine doorway facing west
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 2.1, 1.6),
    new THREE.MeshBasicMaterial({ color: 0x1a1d20 })
  );
  door.position.set(-0.92, 1.55, 0);
  shrine.add(door);

  // Four vermilion front pillars
  for (const pz of [-2.7, -1.2, 1.2, 2.7]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.1, 8), redWoodMat);
    col.position.set(-1.1, 2.0, pz);
    addInkOutline(col, 1.06, true);
    shrine.add(col);
  }

  // Sweeping double-tier grey-tile hip roof
  const lowerRoof = new THREE.Mesh(new THREE.ConeGeometry(4.6, 1.6, 4), roofMat);
  lowerRoof.position.set(0.4, 4.1, 0);
  lowerRoof.rotation.y = Math.PI / 4;
  lowerRoof.scale.set(0.82, 1, 1.38);
  lowerRoof.castShadow = true;
  addInkOutline(lowerRoof, 1.03, true);
  shrine.add(lowerRoof);

  const upperRoof = new THREE.Mesh(new THREE.ConeGeometry(3.1, 1.3, 4), roofMat);
  upperRoof.position.set(0.4, 5.2, 0);
  upperRoof.rotation.y = Math.PI / 4;
  upperRoof.scale.set(0.8, 1, 1.3);
  addInkOutline(upperRoof, 1.03, true);
  shrine.add(upperRoof);

  // Inscribed "桃源" plaque
  const plaqueTex = createPlaqueTexture('桃源');
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(1.7, 0.65),
    new THREE.MeshBasicMaterial({ map: plaqueTex })
  );
  plaque.position.set(-1.26, 3.25, 0);
  plaque.rotation.y = -Math.PI / 2;
  shrine.add(plaque);

  // Hanging warm lanterns
  for (const lz of [-2.2, 2.2]) {
    const lantern = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xe86d42 })
    );
    lantern.position.set(-1.32, 2.85, lz);
    lantern.scale.set(0.85, 1.25, 0.85);
    shrine.add(lantern);
    shrineLanterns.push(lantern);
  }

  // Subtle fluttering peach-silk banner beside the shrine
  const bannerPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.07, 4.2, 6),
    redWoodMat
  );
  bannerPole.position.set(-1.3, 2.3, -3.5);
  shrine.add(bannerPole);
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 1.35, 0.72),
    createInkToonMaterial(0xe37c86)
  );
  banner.position.set(-1.3, 3.6, -3.9);
  shrine.add(banner);

  return { shrine, shrineLanterns, banner };
}

function createVillageCottage(): { cottage: THREE.Group; windowMesh: THREE.Mesh } {
  const cottage = new THREE.Group();
  const wallMat = createInkToonMaterial(0xf0e9da);
  const roofMat = createInkToonMaterial(0x30363c);

  const body = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.9, 2.6), wallMat);
  body.position.y = 0.95;
  body.castShadow = true;
  body.receiveShadow = true;
  addInkOutline(body, 1.03, true);
  cottage.add(body);

  // Pitched grey-tile roof
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.65, 1.35, 4), roofMat);
  roof.position.y = 2.55;
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.15, 1, 0.92);
  roof.castShadow = true;
  addInkOutline(roof, 1.03, true);
  cottage.add(roof);

  // Glowing paper lattice window
  const windowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.65),
    new THREE.MeshBasicMaterial({ color: 0xeaa055 })
  );
  windowMesh.position.set(0, 1.05, 1.32);
  cottage.add(windowMesh);

  return { cottage, windowMesh };
}

function createPeachBlossomTree(scale: number): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = createInkToonMaterial(0x3b2c26);
  const pink1 = createInkToonMaterial(0xeba9ae);
  const pink2 = createInkToonMaterial(0xdc848c);
  const pink3 = createInkToonMaterial(0xf5c8cc);

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.22, 1.8, 7),
    trunkMat
  );
  trunk.position.y = 0.9;
  trunk.rotation.z = 0.14;
  trunk.castShadow = true;
  addInkOutline(trunk, 1.06, true);
  g.add(trunk);

  const puffs: Array<[number, number, number, number, THREE.Material]> = [
    [0.15, 2.05, 0.0, 1.15, pink1],
    [-0.55, 1.85, 0.35, 0.86, pink2],
    [0.65, 1.8, -0.35, 0.84, pink3],
    [0.05, 2.55, -0.15, 0.78, pink3],
  ];
  for (const [px, py, pz, r, mat] of puffs) {
    const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), mat);
    puff.position.set(px, py, pz);
    puff.scale.set(1.15, 0.78, 1.12);
    puff.castShadow = true;
    addInkOutline(puff, 1.03, true);
    g.add(puff);
  }

  g.scale.setScalar(scale);
  return g;
}

function createTaohuaGroundTexture(paths: Vec3[][]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  // Soft spring Xuan-paper meadow
  const bg = ctx.createRadialGradient(512, 512, 80, 512, 512, 580);
  bg.addColorStop(0, '#eee6d4');
  bg.addColorStop(0.6, '#e2dcc7');
  bg.addColorStop(1, '#c8cbb8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 1024);

  // Delicate spring celadon & pale blush ink washes
  for (let i = 0; i < 48; i++) {
    const x = ((i * 157) % 940) + 42;
    const y = ((i * 113) % 940) + 42;
    const r = 45 + (i % 4) * 32;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(
      0,
      i % 3 === 0 ? 'rgba(222, 146, 152, 0.14)' : 'rgba(98, 132, 108, 0.11)'
    );
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const worldSize = 86;
  const toU = (wx: number) => ((wx + worldSize / 2) / worldSize) * 1024;
  const toV = (wz: number) => ((wz + worldSize / 2) / worldSize) * 1024;

  const strokePaths = (wUnits: number, color: string) => {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = color;
    ctx.lineWidth = (wUnits / worldSize) * 1024;
    for (const lane of paths) {
      ctx.beginPath();
      lane.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(toU(p.x), toV(p.z));
        else ctx.lineTo(toU(p.x), toV(p.z));
      });
      ctx.stroke();
    }
    ctx.restore();
  };

  strokePaths(3.3, 'rgba(42, 46, 48, 0.25)');
  strokePaths(2.55, '#d6ccb4');
  strokePaths(2.15, '#e8dfd0');

  // Scattered fallen pink petals along the paths
  ctx.fillStyle = 'rgba(224, 128, 138, 0.45)';
  for (let i = 0; i < 160; i++) {
    const px = ((i * 97 + 41) % 920) + 52;
    const py = ((i * 73 + 83) % 920) + 52;
    ctx.beginPath();
    ctx.ellipse(px, py, 3.2, 1.8, (i * 0.7) % Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLotusPondTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 128);
  grad.addColorStop(0, '#5a837e');
  grad.addColorStop(0.7, '#759c95');
  grad.addColorStop(1, '#9eb7ae');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(245, 248, 242, 0.28)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    ctx.beginPath();
    const y = 20 + i * 20;
    ctx.moveTo(0, y);
    ctx.quadraticCurveTo(64, y - 5, 128, y);
    ctx.quadraticCurveTo(192, y + 5, 256, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlaqueTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#24272a';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#d4a65a';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 246, 86);
  ctx.fillStyle = '#f5d999';
  ctx.font = 'bold 54px "Songti SC", "STSong", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
