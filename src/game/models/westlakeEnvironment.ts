import * as THREE from 'three';
import { InterpolatedAtmosphere } from '../atmosphere';
import {
  INK_PALETTE,
  addInkOutline,
  createInkToonMaterial,
} from '../inkMaterials';
import { MAP_DEFINITIONS } from '../maps';
import { GraphicsQuality } from '../types';
import { EnvironmentHandles } from './environment';
import { attachWeatherLayer } from './weatherPrimitives';

/**
 * Builds the 3D Chinese Ink-Wash "西湖 · 断桥残雪" (West Lake Broken Bridge & Leifeng Pagoda) stage:
 * - Tranquil misty celadon-ink lake with lotus pads, weeping willows, and drifting pleasure boat
 * - Dual West-shore willow causeways converging onto the Central Island
 * - Snow-dusted arched Broken Bridge (断桥残雪) spanning the eastern channel
 * - Towering 5-tier octagonal Leifeng Pagoda (雷峰古塔) as the base to defend
 */
export function createWestLakeEnvironment(): EnvironmentHandles {
  const group = new THREE.Group();
  const lanternLights: THREE.Mesh[] = [];
  const pointLights: THREE.PointLight[] = [];
  const portals: THREE.Mesh[] = [];

  const weather = attachWeatherLayer(group, {
    rippleBounds: { minX: -22, maxX: 16, minZ: -16, maxZ: 16, y: -0.06 },
  });

  // 1. Wide Misty West Lake Surface
  const waterTex = createLakeWaterTexture();
  const waterMat = new THREE.MeshBasicMaterial({
    map: waterTex,
    transparent: true,
    opacity: 0.92,
  });
  const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(86, 86), waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.y = -0.1;
  group.add(waterMesh);

  // 2. Dual Stone-and-Snow Causeways + Central Island + East Shore
  const stoneMat = createInkToonMaterial(0xd8d3c8);
  const snowStoneMat = createInkToonMaterial(0xf0ece2);
  const bankMat = createInkToonMaterial(0x7c8a82);

  // Helper to build a raised causeway deck connecting two points
  const addCauseway = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    y: number,
    width = 2.6
  ) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz) + 0.5;
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(width, y + 0.35, len),
      stoneMat
    );
    deck.position.set((x1 + x2) / 2, (y - 0.35) / 2, (z1 + z2) / 2);
    deck.rotation.y = Math.atan2(dx, dz);
    deck.receiveShadow = true;
    deck.castShadow = true;
    addInkOutline(deck, 1.02, true);
    group.add(deck);

    // Thin pale snow dusting along the causeway border
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.12, 0.08, len),
      snowStoneMat
    );
    trim.position.set((x1 + x2) / 2, y - 0.02, (z1 + z2) / 2);
    trim.rotation.y = Math.atan2(dx, dz);
    group.add(trim);
  };

  // North & South Willow Causeways
  addCauseway(-20.2, -8.0, -11.5, -8.0, 0.25);
  addCauseway(-11.5, -8.0, -6.2, -4.2, 0.3);
  addCauseway(-6.2, -4.2, -1.8, 0.0, 0.4);

  addCauseway(-20.2, 8.0, -11.5, 8.0, 0.25);
  addCauseway(-11.5, 8.0, -6.2, 4.2, 0.3);
  addCauseway(-6.2, 4.2, -1.8, 0.0, 0.4);

  // Central Lake Island (湖心孤岛)
  const centralIsland = new THREE.Mesh(
    new THREE.CylinderGeometry(5.6, 6.6, 0.72, 12),
    bankMat
  );
  centralIsland.position.set(-0.4, 0.14, 0);
  centralIsland.receiveShadow = true;
  addInkOutline(centralIsland, 1.02, true);
  group.add(centralIsland);

  const islandTop = new THREE.Mesh(
    new THREE.CylinderGeometry(5.3, 5.5, 0.12, 12),
    snowStoneMat
  );
  islandTop.position.set(-0.4, 0.48, 0);
  islandTop.receiveShadow = true;
  group.add(islandTop);

  // East Shore Peninsula supporting Leifeng Pagoda & east pads
  const eastShore = new THREE.Mesh(
    new THREE.CylinderGeometry(8.8, 10.4, 0.85, 14),
    bankMat
  );
  eastShore.scale.set(1.25, 1.0, 1.18);
  eastShore.position.set(16.8, 0.16, 0);
  eastShore.receiveShadow = true;
  addInkOutline(eastShore, 1.02, true);
  group.add(eastShore);

  addCauseway(8.6, 0.0, 19.2, 0.0, 0.52, 2.8);

  // Stone islets underneath all West Lake build pads so none float in water
  MAP_DEFINITIONS.westlake.buildPads.forEach((pad) => {
    const py = pad.y ?? 0.4;
    const islet = new THREE.Mesh(
      new THREE.CylinderGeometry(1.9, 2.35, py + 0.35, 8),
      bankMat
    );
    islet.position.set(pad.x, (py - 0.35) / 2, pad.z);
    islet.receiveShadow = true;
    addInkOutline(islet, 1.04, true);
    group.add(islet);
  });

  // 3. Snow-Dusted Broken Bridge (断桥残雪) spanning X = 2.2 .. 8.8, Z = 0
  const brokenBridge = createBrokenBridge();
  brokenBridge.position.set(5.5, 0.45, 0);
  group.add(brokenBridge);

  // 4. Dual West-Shore Spawn Archways (南北古柳妖门)
  [-8.0, 8.0].forEach((zPos) => {
    const { gate, ring } = createLakeSpawnGate();
    gate.position.set(-20.2, 0.25, zPos);
    gate.rotation.y = Math.PI / 2;
    group.add(gate);
    portals.push(ring);
  });

  // 5. Towering 5-Tier Octagonal Leifeng Pagoda (雷峰古塔) at (20.2, 0.65, 0)
  const { pagoda, banner, pagodaLanterns } = createLeifengPagoda();
  pagoda.position.set(20.2, 0.65, 0);
  group.add(pagoda);
  lanternLights.push(...pagodaLanterns);

  const pagodaLight = new THREE.PointLight(0xffa452, 0, 18, 1.5);
  pagodaLight.position.set(18.2, 4.2, 0);
  group.add(pagodaLight);
  pointLights.push(pagodaLight);

  const bridgeLight = new THREE.PointLight(0xffb068, 0, 13, 1.6);
  bridgeLight.position.set(5.5, 2.4, 0);
  group.add(bridgeLight);
  pointLights.push(bridgeLight);

  // 6. Weeping Willows (垂柳) & Floating Lotus Clusters (水墨荷花)
  const willowSpots: Array<[number, number, number]> = [
    [-17.2, -10.8, 1.05],
    [-17.2, 10.8, 1.05],
    [-13.5, -5.6, 0.85],
    [-13.5, 5.6, 0.85],
    [-4.2, -7.2, 0.95],
    [-4.2, 7.2, 0.95],
    [13.6, -7.5, 1.1],
    [13.6, 7.5, 1.1],
    [22.4, -7.0, 1.15],
    [22.4, 7.0, 1.15],
  ];
  willowSpots.forEach(([x, z, s], i) => {
    const w = createWeepingWillow(i);
    w.position.set(x, 0.2, z);
    w.scale.setScalar(s);
    group.add(w);
  });

  // Floating lotus leaves & blooms across West Lake
  const lotusSpots: Array<[number, number]> = [
    [-16, 0.5],
    [-12.5, -2.5],
    [-12.5, 2.5],
    [-4.5, -10.5],
    [-4.5, 10.5],
    [5.2, -6.2],
    [5.2, 6.2],
    [2.8, -11.5],
    [3.5, 11.2],
  ];
  lotusSpots.forEach(([x, z], idx) => {
    const cluster = createLotusCluster(idx);
    cluster.position.set(x, -0.05, z);
    group.add(cluster);
  });

  // Gently drifting West Lake Painted Pleasure Boat (画舫)
  const boat = createPleasureBoat();
  boat.position.set(6.5, -0.04, -12.5);
  group.add(boat);

  // Distant Misty West Lake Hills (远山如黛)
  const hillSpecs: Array<[number, number, number, number, number]> = [
    [-30, -22, 12, 16, 0x5c6d6c],
    [-12, -28, 15, 20, 0x6a7c7a],
    [10, -27, 14, 19, 0x5e706e],
    [28, -20, 12, 17, 0x546463],
    [31, 0, 12, 18, 0x506060],
    [27, 21, 13, 16, 0x5d6d6b],
    [6, 28, 14, 17, 0x6e7e7b],
    [-16, 26, 13, 18, 0x627371],
    [-31, 14, 11, 15, 0x596a6a],
  ];
  hillSpecs.forEach(([x, z, r, h, c], i) => {
    const m = new THREE.Mesh(
      new THREE.ConeGeometry(r, h, 7),
      createInkToonMaterial(c, { soft: true })
    );
    m.scale.set(1.3, 0.78, 1.15);
    m.position.set(x, h * 0.34, z);
    m.rotation.y = i * 0.8;
    addInkOutline(m, 1.025, true);
    group.add(m);
  });

  const update = (
    time: number,
    dt: number,
    atmo: InterpolatedAtmosphere,
    quality: GraphicsQuality
  ) => {
    weather.update(time, dt, atmo, quality);
    waterTex.offset.x = time * 0.03;
    waterTex.offset.y = Math.sin(time * 0.2) * 0.04;
    waterMat.color.copy(atmo.waterTint);

    portals.forEach((p, idx) => {
      p.rotation.z = time * (0.75 + idx * 0.15);
      p.scale.setScalar(1 + Math.sin(time * 2.8 + idx) * 0.06);
    });

    banner.rotation.z = Math.sin(time * 2.5) * 0.08;
    boat.position.x = 6.5 + Math.sin(time * 0.22) * 3.8;
    boat.rotation.y = Math.cos(time * 0.22) * 0.12;

    const enablePts = quality === 'high' && atmo.lanternGlow > 0.18;
    pointLights.forEach((pt, idx) => {
      if (!enablePts) {
        pt.intensity = 0;
        return;
      }
      const flicker = 0.92 + Math.sin(time * 4.8 + idx * 2.0) * 0.08;
      pt.intensity = atmo.lanternGlow * (idx === 0 ? 5.2 : 3.4) * flicker;
    });
  };

  return {
    group,
    waterMesh,
    portalRing: portals[0],
    lanternLights,
    citadelBanner: banner,
    update,
  };
}

function createLakeWaterTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(256, 256, 20, 256, 256, 360);
  grad.addColorStop(0, '#c8d7d2');
  grad.addColorStop(0.55, '#9ab2ac');
  grad.addColorStop(1, '#6f8a85');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 65; i++) {
    const x = (i * 67) % size;
    const y = (i * 43) % size;
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(248, 246, 238, 0.34)' : 'rgba(54, 78, 76, 0.18)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 24, y + 6, x + 48, y - 3);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBrokenBridge(): THREE.Group {
  const bridge = new THREE.Group();
  const stoneMat = createInkToonMaterial(INK_PALETTE.stoneLight);
  const snowMat = createInkToonMaterial(0xf5f2ea);
  const darkMat = createInkToonMaterial(INK_PALETTE.inkDark);

  const segments = 12;
  const span = 6.8;
  for (let i = 0; i < segments; i++) {
    const t = (i + 0.5) / segments;
    const x = -span / 2 + t * span;
    const norm = (t - 0.5) * 2;
    const y = Math.max(0, (1 - norm * norm) * 0.62);
    const slope = -norm * 0.38;

    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(span / segments + 0.14, 0.24, 2.75),
      i % 3 === 0 ? snowMat : stoneMat
    );
    slab.position.set(x, y - 0.08, 0);
    slab.rotation.z = slope;
    slab.castShadow = true;
    slab.receiveShadow = true;
    addInkOutline(slab, 1.03, true);
    bridge.add(slab);

    if (i % 2 === 0 || i === segments - 1) {
      [-1.28, 1.28].forEach((zOff) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.68, 0.2), snowMat);
        post.position.set(x, y + 0.32, zOff);
        addInkOutline(post, 1.07);
        bridge.add(post);

        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 6), darkMat);
        cap.position.set(x, y + 0.7, zOff);
        bridge.add(cap);
      });
    }
  }

  [-1.05, 1.05].forEach((zOff) => {
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(3.0, 0.2, 6, 18, Math.PI),
      createInkToonMaterial(INK_PALETTE.stoneMid)
    );
    arch.position.set(0, -2.35, zOff);
    addInkOutline(arch, 1.04, true);
    bridge.add(arch);
  });

  return bridge;
}

function createLakeSpawnGate(): { gate: THREE.Group; ring: THREE.Mesh } {
  const gate = new THREE.Group();
  const darkMat = createInkToonMaterial(INK_PALETTE.inkDark);
  const snowRoofMat = createInkToonMaterial(0xeae5d8);

  [-1.55, 1.55].forEach((x) => {
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.2, 3.8, 7),
      darkMat
    );
    pillar.position.set(x, 1.9, 0);
    addInkOutline(pillar, 1.07);
    gate.add(pillar);
  });

  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.5, 0.8, 4), darkMat);
  roof.scale.set(2.1, 1, 0.8);
  roof.rotation.y = Math.PI / 4;
  roof.position.set(0, 4.1, 0);
  addInkOutline(roof, 1.04);
  gate.add(roof);

  const snowCap = new THREE.Mesh(new THREE.ConeGeometry(1.3, 0.3, 4), snowRoofMat);
  snowCap.scale.set(1.9, 1, 0.75);
  snowCap.rotation.y = Math.PI / 4;
  snowCap.position.set(0, 4.42, 0);
  gate.add(snowCap);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.02, 0.075, 8, 22),
    new THREE.MeshBasicMaterial({
      color: INK_PALETTE.cinnabarBright,
      transparent: true,
      opacity: 0.76,
    })
  );
  ring.position.set(0, 1.65, 0);
  gate.add(ring);

  return { gate, ring };
}

function createLeifengPagoda(): {
  pagoda: THREE.Group;
  banner: THREE.Mesh;
  pagodaLanterns: THREE.Mesh[];
} {
  const pagoda = new THREE.Group();
  const pagodaLanterns: THREE.Mesh[] = [];
  const baseMat = createInkToonMaterial(INK_PALETTE.stoneLight);
  const bodyMat = createInkToonMaterial(0x7c4a35); // Warm ancient brick-wood pagoda
  const roofMat = createInkToonMaterial(INK_PALETTE.inkDark);
  const goldMat = createInkToonMaterial(INK_PALETTE.ochreGold);
  const cinnabarMat = createInkToonMaterial(INK_PALETTE.cinnabar);

  // Octagonal stone base terrace
  const terrace = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 3.6, 1.2, 8),
    baseMat
  );
  terrace.position.y = 0.6;
  terrace.castShadow = true;
  terrace.receiveShadow = true;
  addInkOutline(terrace, 1.03);
  pagoda.add(terrace);

  // Five tapering octagonal pagoda tiers (五层八角雷峰塔)
  let curY = 1.2;
  for (let tier = 0; tier < 5; tier++) {
    const r = 2.45 - tier * 0.34;
    const h = 1.28 - tier * 0.09;
    const story = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.92, r, h, 8),
      tier % 2 === 0 ? bodyMat : cinnabarMat
    );
    story.position.y = curY + h / 2;
    story.castShadow = true;
    addInkOutline(story, 1.04);
    pagoda.add(story);

    const eave = new THREE.Mesh(
      new THREE.ConeGeometry(r * 1.48, 0.72, 8),
      roofMat
    );
    eave.position.y = curY + h + 0.25;
    eave.castShadow = true;
    addInkOutline(eave, 1.03);
    pagoda.add(eave);

    if (tier === 0 || tier === 2) {
      [-1, 1].forEach((dir) => {
        const l = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 7, 7),
          new THREE.MeshBasicMaterial({ color: 0xf57e42 })
        );
        l.position.set(-r * 1.08, curY + h - 0.1, dir * 0.85);
        pagoda.add(l);
        pagodaLanterns.push(l);
      });
    }

    curY += h + 0.32;
  }

  // Golden Buddhist pagoda spire (塔刹)
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.6, 8), goldMat);
  spire.position.y = curY + 0.85;
  addInkOutline(spire, 1.08);
  pagoda.add(spire);

  // Banner beside the pagoda steps
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.06, 2.8, 6),
    roofMat
  );
  pole.position.set(-2.9, 2.0, 2.1);
  pagoda.add(pole);

  const banner = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.25, 0.65), goldMat);
  banner.position.set(-2.9, 2.75, 2.45);
  pagoda.add(banner);

  return { pagoda, banner, pagodaLanterns };
}

function createWeepingWillow(seed: number): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = createInkToonMaterial(INK_PALETTE.inkDark);
  const leafMat = createInkToonMaterial(0x628c7e);

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.22, 2.2, 6),
    trunkMat
  );
  trunk.position.y = 1.1;
  trunk.rotation.z = seed % 2 === 0 ? 0.12 : -0.12;
  trunk.castShadow = true;
  addInkOutline(trunk, 1.08);
  g.add(trunk);

  const crown = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 7), leafMat);
  crown.scale.set(1.15, 0.72, 1.15);
  crown.position.y = 2.45;
  addInkOutline(crown, 1.05, true);
  g.add(crown);

  // Trailing willow fronds
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + seed;
    const frond = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.02, 1.65, 4),
      leafMat
    );
    frond.position.set(Math.cos(ang) * 0.88, 1.6, Math.sin(ang) * 0.88);
    g.add(frond);
  }
  return g;
}

function createLotusCluster(seed: number): THREE.Group {
  const g = new THREE.Group();
  const padMat = createInkToonMaterial(0x477366);
  const bloomMat = createInkToonMaterial(0xd97c78);

  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + seed;
    const r = 0.45 + (i % 2) * 0.35;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.04, 9), padMat);
    pad.position.set(Math.cos(ang) * r, 0, Math.sin(ang) * r);
    g.add(pad);
  }

  const bloom = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), bloomMat);
  bloom.position.set(0.15, 0.18, -0.1);
  g.add(bloom);
  return g;
}

function createPleasureBoat(): THREE.Group {
  const b = new THREE.Group();
  const woodMat = createInkToonMaterial(INK_PALETTE.woodDark);
  const roofMat = createInkToonMaterial(INK_PALETTE.inkDark);

  const hull = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.5, 1.3), woodMat);
  hull.position.y = 0.22;
  addInkOutline(hull, 1.05);
  b.add(hull);

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.85, 1.05),
    createInkToonMaterial(0xd9ccb2)
  );
  cabin.position.y = 0.82;
  b.add(cabin);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.25, 0.55, 4), roofMat);
  roof.scale.set(1.4, 1, 0.9);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 1.48;
  b.add(roof);

  return b;
}
