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
 * Builds the 3D Chinese Ink-Wash "敦煌月牙 · 阳关古道" (Dunhuang Crescent Lake & Yangguan Pass) stage:
 * - Warm Dunhuang ochre-gold & pale-ink Singing Sand Dunes (鸣沙山)
 * - Shimmering emerald Crescent Lake (月牙泉) & upturned-eave lakeside pavilion + desert poplars (胡杨)
 * - Mogao Grotto cliff niches (莫高窟崖壁) framing the western spawn rift
 * - Weathered Han Dynasty rammed-earth signal beacons (汉代烽燧) & Yangguan Pass (阳关)
 */
export function createDunhuangEnvironment(): EnvironmentHandles {
  const group = new THREE.Group();
  const lanternLights: THREE.Mesh[] = [];
  const pointLights: THREE.PointLight[] = [];
  const flames: Array<{ mesh: THREE.Mesh; phase: number; baseY: number }> = [];

  const dhMap = MAP_DEFINITIONS.dunhuang;
  const weather = attachWeatherLayer(group, {
    rippleBounds: { minX: -2.2, maxX: 6.2, minZ: -1.8, maxZ: 6.2, y: 0.04 },
  });

  // 1. Warm Dunhuang Ochre-Sand Ground with 270° C-Loop Silk Road Path
  const groundTex = createDunhuangGroundTexture(dhMap.paths[0]);
  const groundMat = new THREE.MeshToonMaterial({
    map: groundTex,
    color: 0xffffff,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(88, 88), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  group.add(ground);

  // 2. Emerald Crescent Lake (月牙泉) curved around the inner oasis
  const lakeShape = new THREE.Shape();
  // Outer arc of crescent
  lakeShape.moveTo(-4.8, 0.2);
  lakeShape.bezierCurveTo(-3.2, -5.8, 4.6, -6.2, 6.2, -0.8);
  lakeShape.bezierCurveTo(7.1, 2.2, 4.8, 4.5, 2.4, 3.8);
  // Inner concave arc cradling the golden oasis peninsula (dh-5 at 0.2, -0.6)
  lakeShape.bezierCurveTo(4.0, 1.5, 3.4, -2.8, -0.2, -3.1);
  lakeShape.bezierCurveTo(-2.4, -3.2, -3.6, -1.6, -4.8, 0.2);

  const lakeTex = createEmeraldLakeTexture();
  const lakeMat = new THREE.MeshBasicMaterial({
    map: lakeTex,
    transparent: true,
    opacity: 0.94,
  });
  const lakeMesh = new THREE.Mesh(new THREE.ShapeGeometry(lakeShape, 24), lakeMat);
  lakeMesh.rotation.x = -Math.PI / 2;
  lakeMesh.position.set(0.6, 0.02, 2.8);
  group.add(lakeMesh);

  // Elevated stone-and-sand peninsula terrace under dh-5 (0.2, 0.38, -0.6)
  const earthMat = createInkToonMaterial(0xcda673);
  const peninsula = new THREE.Mesh(
    new THREE.CylinderGeometry(2.3, 2.8, 0.44, 12),
    earthMat
  );
  peninsula.position.set(0.2, 0.16, -0.6);
  peninsula.receiveShadow = true;
  peninsula.castShadow = true;
  addInkOutline(peninsula, 1.03, true);
  group.add(peninsula);

  // Ornate Dunhuang Lakeside Pavilion (月牙泉古亭) on the southern lake curve
  const { pavilion, pavLanterns } = createLakesidePavilion();
  pavilion.position.set(1.6, 0.05, 5.1);
  pavilion.rotation.y = -0.35;
  group.add(pavilion);
  lanternLights.push(...pavLanterns);

  const oasisPt = new THREE.PointLight(0xffb460, 0, 13, 1.8);
  oasisPt.position.set(1.6, 3.0, 5.1);
  group.add(oasisPt);
  pointLights.push(oasisPt);

  // 3. Mogao Cliff Wall & Grotto Niches (莫高窟崖壁) framing the western spawn
  const { cliff, portalRing } = createMogaoCliffAndSpawn();
  cliff.position.set(-22.2, 0, -5.0);
  group.add(cliff);

  // 4. Yangguan Rammed-Earth Pass Fortress (阳关城关) at (21.0, 0.35, -2.0)
  const { fortress, fortLanterns, fortFlames, banner } = createYangguanFortress();
  fortress.position.set(21.4, 0, -2.0);
  group.add(fortress);
  lanternLights.push(...fortLanterns);
  flames.push(...fortFlames);

  const gatePt = new THREE.PointLight(0xff9642, 0, 17, 1.65);
  gatePt.position.set(19.0, 4.0, -2.0);
  group.add(gatePt);
  pointLights.push(gatePt);

  // 5. Weathered Han Dynasty Rammed-Earth Beacons (汉代烽燧)
  const beaconSpots: Array<[number, number]> = [
    [13.5, -15.8],
    [-7.0, 16.5],
  ];
  for (let i = 0; i < beaconSpots.length; i++) {
    const [bx, bz] = beaconSpots[i];
    const { beacon, flame } = createHanBeacon();
    beacon.position.set(bx, 0, bz);
    group.add(beacon);
    flames.push({ mesh: flame, phase: i * 1.9, baseY: flame.position.y });

    const bPt = new THREE.PointLight(0xff8e3c, 0, 13, 1.8);
    bPt.position.set(bx, 5.2, bz);
    group.add(bPt);
    pointLights.push(bPt);
  }

  // 6. Sculpted Golden Singing Sand Dunes (鸣沙山) ringing the desert basin
  const duneMat1 = createInkToonMaterial(0xd9b37d);
  const duneMat2 = createInkToonMaterial(0xc89a64);
  const duneSpecs: Array<[number, number, number, number, number, number, boolean]> = [
    [-20, -20, 16, 8.2, 10, 0.25, true],
    [-4, -22, 18, 9.5, 11, -0.18, false],
    [14, -23, 17, 8.8, 10, 0.14, true],
    [30, -16, 15, 7.8, 11, -0.4, false],
    [31, 14, 16, 8.4, 11, 0.35, true],
    [12, 22, 18, 9.2, 10, -0.22, false],
    [-8, 22, 19, 8.6, 11, 0.28, true],
    [-26, 16, 15, 7.6, 10, -0.32, false],
  ];
  for (const [dx, dz, rx, h, rz, ry, useLight] of duneSpecs) {
    const dune = new THREE.Mesh(
      new THREE.ConeGeometry(1, h, 6),
      useLight ? duneMat1 : duneMat2
    );
    dune.position.set(dx, h * 0.42, dz);
    dune.scale.set(rx, 1, rz);
    dune.rotation.y = ry;
    dune.receiveShadow = true;
    addInkOutline(dune, 1.02, true);
    group.add(dune);
  }

  // 7. Golden Desert Poplars (大漠胡杨) around the Crescent Oasis & Silk Road
  const poplarSpots: Array<[number, number, number]> = [
    [-3.4, 4.4, 1.05],
    [-1.8, 6.4, 0.92],
    [4.4, 6.2, 1.1],
    [7.2, 3.8, 0.95],
    [3.8, -5.2, 0.88],
    [-16.2, -13.2, 1.15],
    [17.5, 7.8, 1.05],
    [10.2, 14.5, 1.12],
  ];
  for (const [px, pz, sc] of poplarSpots) {
    const tree = createDesertPoplar(sc);
    tree.position.set(px, 0, pz);
    tree.rotation.y = (px * 1.1 + pz * 0.7) % (Math.PI * 2);
    group.add(tree);
  }

  // 8. Wind-Drifting Golden Sand Motes
  const moteCount = 54;
  const moteGeo = new THREE.PlaneGeometry(0.28, 0.08);
  const moteMat = new THREE.MeshBasicMaterial({
    color: 0xe8c996,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
  });
  const motes: Array<{ mesh: THREE.Mesh; speed: number; baseY: number }> = [];
  for (let i = 0; i < moteCount; i++) {
    const m = new THREE.Mesh(moteGeo, moteMat);
    const baseY = 0.4 + Math.random() * 6.5;
    m.position.set(-24 + Math.random() * 48, baseY, -16 + Math.random() * 32);
    group.add(m);
    motes.push({ mesh: m, speed: 3.4 + Math.random() * 2.8, baseY });
  }

  const update = (
    time: number,
    dt: number,
    atmo: InterpolatedAtmosphere,
    quality: GraphicsQuality
  ) => {
    weather.update(time, dt, atmo, quality);
    portalRing.rotation.z = time * 1.15;
    lakeTex.offset.x = (time * 0.015) % 1;

    // Flickering Han beacon & Yangguan pass braziers
    for (const f of flames) {
      const pulse = 0.85 + 0.28 * Math.sin(time * 9.5 + f.phase);
      f.mesh.scale.set(pulse, 0.9 + 0.35 * Math.cos(time * 12 + f.phase), pulse);
      f.mesh.position.y = f.baseY + Math.sin(time * 8 + f.phase) * 0.06;
    }

    const glow = Math.max(0.35, atmo.lanternGlow);
    for (const lm of lanternLights) {
      const mat = lm.material as THREE.MeshBasicMaterial;
      mat.color.setHex(glow > 0.65 ? 0xffb34d : 0xe4743e);
    }
    const enablePts = quality === 'high' && atmo.lanternGlow > 0.14;
    for (const pt of pointLights) {
      pt.intensity = enablePts ? Math.max(1.2, atmo.lanternGlow * 5.0) : 0;
    }
    banner.rotation.z = Math.sin(time * 3.1) * 0.1;

    // Wind-blown golden sand streaks
    const activeMotes = quality === 'smooth' ? 24 : moteCount;
    for (let i = 0; i < moteCount; i++) {
      const m = motes[i];
      if (i >= activeMotes) {
        m.mesh.visible = false;
        continue;
      }
      m.mesh.visible = true;
      m.mesh.position.x += m.speed * dt;
      m.mesh.position.y = m.baseY + Math.sin(time * 2.4 + i) * 0.22;
      if (m.mesh.position.x > 25) {
        m.mesh.position.x = -25;
      }
    }
  };

  return {
    group,
    waterMesh: lakeMesh,
    portalRing,
    lanternLights,
    citadelBanner: banner,
    update,
  };
}

function createLakesidePavilion(): {
  pavilion: THREE.Group;
  pavLanterns: THREE.Mesh[];
} {
  const pavilion = new THREE.Group();
  const pavLanterns: THREE.Mesh[] = [];

  const stoneMat = createInkToonMaterial(0xd7c8b2);
  const redWoodMat = createInkToonMaterial(0x94382a);
  const roofMat = createInkToonMaterial(0x2d4342); // Dunhuang mineral green-ink glazed tile
  const goldMat = createInkToonMaterial(0xd8a852);

  const deck = new THREE.Mesh(
    new THREE.CylinderGeometry(2.1, 2.35, 0.45, 6),
    stoneMat
  );
  deck.position.y = 0.22;
  deck.receiveShadow = true;
  addInkOutline(deck, 1.03, true);
  pavilion.add(deck);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.12, 2.3, 6),
      redWoodMat
    );
    col.position.set(Math.cos(a) * 1.45, 1.55, Math.sin(a) * 1.45);
    addInkOutline(col, 1.07, true);
    pavilion.add(col);
  }

  const roof1 = new THREE.Mesh(new THREE.ConeGeometry(2.5, 1.1, 6), roofMat);
  roof1.position.y = 3.15;
  roof1.castShadow = true;
  addInkOutline(roof1, 1.03, true);
  pavilion.add(roof1);

  const roof2 = new THREE.Mesh(new THREE.ConeGeometry(1.65, 1.05, 6), roofMat);
  roof2.position.y = 4.15;
  addInkOutline(roof2, 1.03, true);
  pavilion.add(roof2);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), goldMat);
  finial.position.y = 4.82;
  pavilion.add(finial);

  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffa64a })
  );
  lantern.position.set(0, 2.35, 0);
  pavilion.add(lantern);
  pavLanterns.push(lantern);

  return { pavilion, pavLanterns };
}

function createMogaoCliffAndSpawn(): {
  cliff: THREE.Group;
  portalRing: THREE.Mesh;
} {
  const cliff = new THREE.Group();
  const sandstoneMat = createInkToonMaterial(0xb9855a);
  const darkSandMat = createInkToonMaterial(0x8d5f3e);
  const woodMat = createInkToonMaterial(0x523526);
  const nicheMat = new THREE.MeshBasicMaterial({ color: 0x241a15 });
  const roofMat = createInkToonMaterial(0x2d3538);

  // Towering sculpted Mogao sandstone cliff wall
  const blocks: Array<[number, number, number, number, number, number]> = [
    [-1.5, 4.5, -6.5, 4.5, 9.0, 9.5],
    [-1.8, 5.2, 2.5, 4.8, 10.4, 10.0],
    [-2.0, 3.8, 10.5, 4.4, 7.6, 7.0],
  ];
  for (const [x, y, z, w, h, d] of blocks) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), sandstoneMat);
    b.position.set(x, y, z);
    b.castShadow = true;
    b.receiveShadow = true;
    addInkOutline(b, 1.02, true);
    cliff.add(b);
  }

  // Carved grotto niches & timber facade balconies (inspired by Mogao Nine-Story Pavilion)
  const nicheRows = [1.8, 4.4, 6.9];
  const nicheZs = [-8.5, -4.0, 0.5, 4.5, 8.2];
  for (const ny of nicheRows) {
    for (const nz of nicheZs) {
      if (ny < 3.0 && Math.abs(nz + 4.0) < 1.2) continue; // Keep spawn rift clear
      const niche = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.4, 1.15), nicheMat);
      niche.position.set(0.62, ny, nz);
      cliff.add(niche);

      // Tiny projecting timber eave over select niches
      if ((Math.round(ny + nz) & 1) === 0) {
        const eave = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.16, 1.6), roofMat);
        eave.position.set(0.82, ny + 0.85, nz);
        cliff.add(eave);
      }
    }
  }

  // Iconic multi-eave wooden pagoda facade embedded in the cliff face at z = 2.5
  for (let tier = 0; tier < 3; tier++) {
    const tw = 3.2 - tier * 0.45;
    const ty = 2.8 + tier * 2.25;
    const tierWall = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.6, tw), darkSandMat);
    tierWall.position.set(0.9, ty, 2.5);
    addInkOutline(tierWall, 1.03, true);
    cliff.add(tierWall);

    const eave = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.24, tw + 1.0), roofMat);
    eave.position.set(1.1, ty + 0.9, 2.5);
    addInkOutline(eave, 1.03, true);
    cliff.add(eave);
  }

  // Spawn cave archway at local (1.8, 0, -4.0) -> world (-20.4, 0, -9.0)
  for (const sz of [-5.7, -2.3]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.6, 8), woodMat);
    pillar.position.set(1.8, 1.8, sz);
    addInkOutline(pillar, 1.06, true);
    cliff.add(pillar);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.4, 4.2), woodMat);
  lintel.position.set(1.8, 3.5, -4.0);
  addInkOutline(lintel, 1.04, true);
  cliff.add(lintel);

  const portalRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.18, 0.1, 8, 24),
    new THREE.MeshBasicMaterial({ color: INK_PALETTE.cinnabar })
  );
  portalRing.position.set(1.85, 1.7, -4.0);
  portalRing.rotation.y = Math.PI / 2;
  cliff.add(portalRing);

  return { cliff, portalRing };
}

function createYangguanFortress(): {
  fortress: THREE.Group;
  fortLanterns: THREE.Mesh[];
  fortFlames: Array<{ mesh: THREE.Mesh; phase: number; baseY: number }>;
  banner: THREE.Mesh;
} {
  const fortress = new THREE.Group();
  const fortLanterns: THREE.Mesh[] = [];
  const fortFlames: Array<{ mesh: THREE.Mesh; phase: number; baseY: number }> = [];

  const earthWallMat = createInkToonMaterial(0xc89d6b);
  const darkWoodMat = createInkToonMaterial(0x4b3324);
  const roofMat = createInkToonMaterial(0x282d32);
  const bannerMat = createInkToonMaterial(INK_PALETTE.cinnabar);

  // Rammed-earth bastion wall
  const mainWall = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.6, 10.4), earthWallMat);
  mainWall.position.set(0.4, 1.8, 0);
  mainWall.castShadow = true;
  mainWall.receiveShadow = true;
  addInkOutline(mainWall, 1.02, true);
  fortress.add(mainWall);

  // Crenellations along top rim
  for (let i = -4; i <= 4; i++) {
    const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.72, 0.75), earthWallMat);
    merlon.position.set(-1.18, 3.92, i * 1.15);
    addInkOutline(merlon, 1.04, true);
    fortress.add(merlon);
  }

  // Dark arched fortress gateway facing west
  const arch = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 2.35, 2.2),
    new THREE.MeshBasicMaterial({ color: 0x1a1715 })
  );
  arch.position.set(-1.42, 1.18, 0);
  fortress.add(arch);

  // Upper desert watchtower pavilion
  const towerBody = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.0, 5.2), darkWoodMat);
  towerBody.position.set(0.5, 4.6, 0);
  addInkOutline(towerBody, 1.03, true);
  fortress.add(towerBody);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.8, 1.5, 4), roofMat);
  roof.position.set(0.5, 6.25, 0);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(0.82, 1, 1.38);
  roof.castShadow = true;
  addInkOutline(roof, 1.03, true);
  fortress.add(roof);

  // "阳关" plaque
  const plaqueTex = createPlaqueTexture('阳关');
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 0.68),
    new THREE.MeshBasicMaterial({ map: plaqueTex })
  );
  plaque.position.set(-1.54, 3.0, 0);
  plaque.rotation.y = -Math.PI / 2;
  fortress.add(plaque);

  // Frontier crimson war banner
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.5, 6), darkWoodMat);
  pole.position.set(-0.6, 6.2, -3.9);
  fortress.add(pole);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.4, 2.0), bannerMat);
  flag.position.set(-0.6, 7.6, -4.9);
  fortress.add(flag);

  // Twin fortress lanterns & top braziers
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -2.3 : 2.3;
    const lantern = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffa64a })
    );
    lantern.position.set(-1.62, 2.55, side);
    fortress.add(lantern);
    fortLanterns.push(lantern);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.9, 6),
      new THREE.MeshBasicMaterial({ color: 0xff8a30 })
    );
    flame.position.set(-1.0, 4.45, side * 1.7);
    fortress.add(flame);
    fortFlames.push({ mesh: flame, phase: i * 2.1, baseY: 4.45 });
  }

  return { fortress, fortLanterns, fortFlames, banner: flag };
}

function createHanBeacon(): { beacon: THREE.Group; flame: THREE.Mesh } {
  const beacon = new THREE.Group();
  const earthMat = createInkToonMaterial(0xb98c5b);

  const tower = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.75, 4.4, 4),
    earthMat
  );
  tower.position.y = 2.2;
  tower.rotation.y = Math.PI / 4;
  tower.castShadow = true;
  addInkOutline(tower, 1.03, true);
  beacon.add(tower);

  const bowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.45, 0.35, 8),
    createInkToonMaterial(0x3a322e)
  );
  bowl.position.y = 4.55;
  beacon.add(bowl);

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.42, 1.15, 6),
    new THREE.MeshBasicMaterial({ color: 0xff862c })
  );
  flame.position.y = 5.25;
  beacon.add(flame);

  return { beacon, flame };
}

function createDesertPoplar(scale: number): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = createInkToonMaterial(0x473325);
  const gold1 = createInkToonMaterial(0xdca244);
  const gold2 = createInkToonMaterial(0xc48231);

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.24, 1.85, 7), trunkMat);
  trunk.position.y = 0.92;
  trunk.rotation.z = -0.15;
  trunk.castShadow = true;
  addInkOutline(trunk, 1.06, true);
  g.add(trunk);

  const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 0), gold1);
  crown1.position.set(-0.22, 2.05, 0);
  crown1.scale.set(1.22, 0.72, 1.12);
  crown1.castShadow = true;
  addInkOutline(crown1, 1.03, true);
  g.add(crown1);

  const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), gold2);
  crown2.position.set(0.52, 1.8, 0.25);
  crown2.scale.set(1.1, 0.7, 1.05);
  addInkOutline(crown2, 1.03, true);
  g.add(crown2);

  g.scale.setScalar(scale);
  return g;
}

function createDunhuangGroundTexture(path: Vec3[]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  // Warm Dunhuang ochre-gold parchment desert
  const bg = ctx.createRadialGradient(512, 512, 80, 512, 512, 590);
  bg.addColorStop(0, '#e8d4ad');
  bg.addColorStop(0.55, '#dfc396');
  bg.addColorStop(1, '#c7a070');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 1024);

  // Wind-swept sand ripple ink strokes
  ctx.strokeStyle = 'rgba(138, 96, 52, 0.14)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 42; i++) {
    const y = 20 + i * 24;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(280, y - 14, 620, y + 14, 1024, y - 6);
    ctx.stroke();
  }

  // Soft oasis greenery halo around Crescent Lake
  const oasisGrad = ctx.createRadialGradient(524, 540, 20, 524, 540, 145);
  oasisGrad.addColorStop(0, 'rgba(90, 136, 102, 0.32)');
  oasisGrad.addColorStop(1, 'rgba(90, 136, 102, 0)');
  ctx.fillStyle = oasisGrad;
  ctx.beginPath();
  ctx.arc(524, 540, 145, 0, Math.PI * 2);
  ctx.fill();

  const worldSize = 88;
  const toU = (wx: number) => ((wx + worldSize / 2) / worldSize) * 1024;
  const toV = (wz: number) => ((wz + worldSize / 2) / worldSize) * 1024;

  const strokeRoad = (wUnits: number, color: string) => {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = color;
    ctx.lineWidth = (wUnits / worldSize) * 1024;
    ctx.beginPath();
    path.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(toU(p.x), toV(p.z));
      else ctx.lineTo(toU(p.x), toV(p.z));
    });
    ctx.stroke();
    ctx.restore();
  };

  strokeRoad(3.4, 'rgba(66, 48, 32, 0.3)');
  strokeRoad(2.65, '#cfa97a');
  strokeRoad(2.15, '#ead8b6');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createEmeraldLakeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#2e7c76');
  grad.addColorStop(0.5, '#46998d');
  grad.addColorStop(1, '#68b3a0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(232, 248, 240, 0.3)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const y = 14 + i * 21;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.quadraticCurveTo(64, y - 4, 128, y);
    ctx.quadraticCurveTo(192, y + 4, 256, y);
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
  ctx.fillStyle = '#332419';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#d9ac60';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 246, 86);
  ctx.fillStyle = '#f6dfb0';
  ctx.font = 'bold 54px "Songti SC", "STSong", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
