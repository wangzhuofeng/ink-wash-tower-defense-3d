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
 * Builds the 3D Chinese Ink-Wash "剑门蜀道 · 一夫当关" (Jianmen Pass Cliffside Plankways) stage:
 * - True 3D vertical elevation ascent: demons climb wooden cliffside plankways (栈道)
 *   from y = 0.2 canyon floor up to y = 6.4 summit fortress!
 * - Sheer ink-black twin canyon precipices & animated white-ink waterfall (悬崖飞瀑)
 * - Elevated stone crag perches under every cliffside build pad
 * - Commanding Jianmen Stone Fortress Gatehouse (剑门雄关) atop the mountain crest
 */
export function createJianmenEnvironment(): EnvironmentHandles {
  const group = new THREE.Group();
  const lanternLights: THREE.Mesh[] = [];
  const pointLights: THREE.PointLight[] = [];

  const weather = attachWeatherLayer(group);
  const mapDef = MAP_DEFINITIONS.jianmen;
  const waypoints = mapDef.paths[0];

  // 1. Deep Misty Canyon Floor
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xc9c2b2,
    roughness: 0.96,
  });
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(88, 88), floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = -0.35;
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // Flowing gorge stream far below at the canyon bottom
  const waterTex = createWaterfallTexture();
  const waterMat = new THREE.MeshBasicMaterial({
    map: waterTex,
    transparent: true,
    opacity: 0.85,
  });
  const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 68), waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(-14.0, -0.25, 0);
  group.add(waterMesh);

  // Animated White-Ink Cliff Waterfall plunging down the northern sheer cliff!
  const waterfallTex = createWaterfallTexture();
  const waterfallMat = new THREE.MeshBasicMaterial({
    map: waterfallTex,
    transparent: true,
    opacity: 0.84,
    side: THREE.DoubleSide,
  });
  const waterfall = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 18.0), waterfallMat);
  waterfall.position.set(-14.2, 8.6, -15.2);
  group.add(waterfall);

  // 2. Stepped Mountain Slope Terraces rising from West (y=0) to East Summit (y=6.4)
  const cliffRockMat = createInkToonMaterial(0x52575c, { soft: true });
  const darkRockMat = createInkToonMaterial(0x363b40, { soft: true });

  const summitPlateau = new THREE.Mesh(
    new THREE.BoxGeometry(16, 6.8, 22),
    cliffRockMat
  );
  summitPlateau.position.set(22.5, 3.0, -3.5);
  summitPlateau.receiveShadow = true;
  addInkOutline(summitPlateau, 1.02, true);
  group.add(summitPlateau);

  // 3. Ascending Timber Cliffside Plankways (凌空木栈道) connecting every waypoint segment!
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    group.add(createAscendingPlankway(a, b));
  }

  // 4. Tall Craggy Stone Pillars beneath all 10 Elevated Build Pads
  mapDef.buildPads.forEach((pad, idx) => {
    const py = pad.y ?? 0;
    const h = Math.max(0.6, py + 0.45);
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.78, 2.35, h, 7),
      idx % 2 === 0 ? cliffRockMat : darkRockMat
    );
    pillar.position.set(pad.x, py - h / 2, pad.z);
    pillar.receiveShadow = true;
    pillar.castShadow = true;
    addInkOutline(pillar, 1.03, true);
    group.add(pillar);
  });

  // 5. Canyon Floor Demon Spawn Archway at (-19.2, 0.2, 10.5)
  const { gate: spawnGate, ring: portalRing } = createCanyonSpawnGate();
  spawnGate.position.set(-19.2, 0.2, 10.5);
  spawnGate.rotation.y = Math.PI / 2;
  group.add(spawnGate);

  // 6. Summit Jianmen Stone Fortress Gatehouse (剑门雄关) at (18.6, 6.4, -3.5)
  const { fortress, banner, gateLanterns } = createJianmenFortress();
  fortress.position.set(18.6, 6.4, -3.5);
  fortress.rotation.y = -Math.PI / 2;
  group.add(fortress);
  lanternLights.push(...gateLanterns);

  const fortressLight = new THREE.PointLight(0xff9e4a, 0, 18, 1.5);
  fortressLight.position.set(16.2, 9.2, -3.5);
  group.add(fortressLight);
  pointLights.push(fortressLight);

  const midPassLight = new THREE.PointLight(0xff9c50, 0, 14, 1.6);
  midPassLight.position.set(0.5, 5.2, 0.0);
  group.add(midPassLight);
  pointLights.push(midPassLight);

  // 7. Towering Sheer Twin Jianmen Peaks & Cliff Pines (剑门双峰绝壁)
  const peakSpecs: Array<[number, number, number, number, number]> = [
    [-26, -18, 10, 26, 0x32383d],
    [-10, -21, 12, 28, 0x3c4348],
    [8, -22, 12, 30, 0x343a40],
    [25, -18, 11, 29, 0x2d3238],
    [29, 10, 11, 27, 0x383e44],
    [12, 21, 12, 24, 0x454c52],
    [-6, 22, 11, 22, 0x4b5257],
    [-24, 19, 10, 21, 0x3e454b],
  ];
  peakSpecs.forEach(([x, z, r, h, c], idx) => {
    const peak = new THREE.Mesh(
      new THREE.ConeGeometry(r, h, 6),
      createInkToonMaterial(c, { soft: true })
    );
    peak.scale.set(0.95, 1.15, 0.9);
    peak.position.set(x, h * 0.48 - 0.5, z);
    peak.rotation.y = idx * 0.85;
    addInkOutline(peak, 1.025, true);
    group.add(peak);
  });

  // Gnarled cliff pines clinging to rocky crags
  const pineSpots: Array<[number, number, number]> = [
    [-14, 1.4, -10.5],
    [2.5, 3.6, -13.5],
    [15.5, 6.2, 7.2],
    [18.5, 6.4, -11.5],
    [-16.5, 0.2, 14.5],
  ];
  pineSpots.forEach(([x, y, z], i) => {
    const pine = createCliffPine(i);
    pine.position.set(x, y, z);
    group.add(pine);
  });

  const update = (
    time: number,
    dt: number,
    atmo: InterpolatedAtmosphere,
    quality: GraphicsQuality
  ) => {
    weather.update(time, dt, atmo, quality);
    waterfallTex.offset.y = time * 0.95;
    waterTex.offset.y = -time * 0.32;
    waterMat.color.copy(atmo.waterTint);

    portalRing.rotation.z = time * 0.78;
    portalRing.scale.setScalar(1 + Math.sin(time * 2.9) * 0.06);

    banner.rotation.z = Math.sin(time * 2.8) * 0.1;
    banner.rotation.y = Math.cos(time * 2.0) * 0.14;

    const enablePts = quality === 'high' && atmo.lanternGlow > 0.18;
    pointLights.forEach((pt, idx) => {
      if (!enablePts) {
        pt.intensity = 0;
        return;
      }
      const flicker = 0.9 + Math.sin(time * 5.0 + idx * 1.9) * 0.1;
      pt.intensity = atmo.lanternGlow * (idx === 0 ? 5.6 : 3.5) * flicker;
    });
  };

  return {
    group,
    waterMesh,
    portalRing,
    lanternLights,
    citadelBanner: banner,
    update,
  };
}

function createAscendingPlankway(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number }
): THREE.Group {
  const g = new THREE.Group();
  const woodMat = createInkToonMaterial(0x7c593c);
  const darkWoodMat = createInkToonMaterial(INK_PALETTE.woodDark);
  const postMat = createInkToonMaterial(0x3a2b20);

  const vA = new THREE.Vector3(a.x, a.y, a.z);
  const vB = new THREE.Vector3(b.x, b.y, b.z);
  const diff = new THREE.Vector3().subVectors(vB, vA);
  const horizLen = Math.hypot(diff.x, diff.z);
  const totalLen = diff.length() + 0.8;

  const mid = new THREE.Vector3().addVectors(vA, vB).multiplyScalar(0.5);
  const yaw = Math.atan2(diff.x, diff.z);
  const pitch = -Math.atan2(diff.y, Math.max(0.001, horizLen));

  const deckGroup = new THREE.Group();
  deckGroup.position.copy(mid);
  deckGroup.rotation.order = 'YXZ';
  deckGroup.rotation.y = yaw;
  deckGroup.rotation.x = pitch;

  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(2.55, 0.22, totalLen),
    woodMat
  );
  deck.position.y = -0.11;
  deck.castShadow = true;
  deck.receiveShadow = true;
  addInkOutline(deck, 1.03, true);
  deckGroup.add(deck);

  // Side timber guardrails
  [-1.22, 1.22].forEach((xOff) => {
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.36, totalLen),
      darkWoodMat
    );
    rail.position.set(xOff, 0.22, 0);
    deckGroup.add(rail);
  });

  g.add(deckGroup);

  // Tall vertical wooden stilts plunging down into the gorge underneath the plankway!
  const stiltCount = Math.max(2, Math.floor(horizLen / 3.4));
  for (let i = 0; i <= stiltCount; i++) {
    const t = i / stiltCount;
    const px = THREE.MathUtils.lerp(a.x, b.x, t);
    const py = THREE.MathUtils.lerp(a.y, b.y, t);
    const pz = THREE.MathUtils.lerp(a.z, b.z, t);
    const stiltH = py + 0.6;
    if (stiltH > 0.35) {
      const rightX = Math.cos(yaw) * 1.05;
      const rightZ = -Math.sin(yaw) * 1.05;
      [-1, 1].forEach((side) => {
        const stilt = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.14, stiltH, 6),
          postMat
        );
        stilt.position.set(
          px + rightX * side,
          py - stiltH / 2 - 0.1,
          pz + rightZ * side
        );
        stilt.castShadow = true;
        g.add(stilt);
      });
    }
  }

  return g;
}

function createWaterfallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0, 'rgba(130, 152, 148, 0.35)');
  grad.addColorStop(0.5, 'rgba(244, 242, 234, 0.88)');
  grad.addColorStop(1, 'rgba(130, 152, 148, 0.35)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);

  for (let i = 0; i < 24; i++) {
    const x = 16 + ((i * 23) % 96);
    const y = (i * 31) % 256;
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(255, 255, 252, 0.8)' : 'rgba(66, 84, 86, 0.25)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + 48);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCanyonSpawnGate(): { gate: THREE.Group; ring: THREE.Mesh } {
  const gate = new THREE.Group();
  const rockMat = createInkToonMaterial(0x3a4046);
  const darkMat = createInkToonMaterial(INK_PALETTE.inkDeep);

  [-1.7, 1.7].forEach((x) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 4.2, 0.65), rockMat);
    pillar.position.set(x, 2.1, 0);
    addInkOutline(pillar, 1.06);
    gate.add(pillar);
  });

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.65, 0.8), darkMat);
  lintel.position.set(0, 4.2, 0);
  addInkOutline(lintel, 1.04);
  gate.add(lintel);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.12, 0.08, 8, 24),
    new THREE.MeshBasicMaterial({
      color: INK_PALETTE.cinnabarBright,
      transparent: true,
      opacity: 0.78,
    })
  );
  ring.position.set(0, 1.85, 0);
  gate.add(ring);

  return { gate, ring };
}

function createJianmenFortress(): {
  fortress: THREE.Group;
  banner: THREE.Mesh;
  gateLanterns: THREE.Mesh[];
} {
  const fortress = new THREE.Group();
  const gateLanterns: THREE.Mesh[] = [];
  const wallMat = createInkToonMaterial(0x8a8780);
  const darkWallMat = createInkToonMaterial(0x525458);
  const woodMat = createInkToonMaterial(INK_PALETTE.woodDark);
  const roofMat = createInkToonMaterial(INK_PALETTE.inkDeep);
  const cinnabarMat = createInkToonMaterial(INK_PALETTE.cinnabar);
  const goldMat = createInkToonMaterial(INK_PALETTE.ochreGold);

  // Heavy Jianmen Pass stone bastion wings
  [-2.35, 2.35].forEach((x) => {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.1, 3.0), wallMat);
    wing.position.set(x, 1.55, 0);
    wing.castShadow = true;
    addInkOutline(wing, 1.03);
    fortress.add(wing);
  });

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.25, 3.0), darkWallMat);
  lintel.position.set(0, 2.45, 0);
  addInkOutline(lintel, 1.03);
  fortress.add(lintel);

  const gateVoid = new THREE.Mesh(
    new THREE.BoxGeometry(1.85, 1.8, 2.8),
    new THREE.MeshBasicMaterial({ color: 0x141618 })
  );
  gateVoid.position.set(0, 0.9, 0);
  fortress.add(gateVoid);

  const hall = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.55, 2.1), woodMat);
  hall.position.set(0, 3.85, 0);
  hall.castShadow = true;
  addInkOutline(hall, 1.03);
  fortress.add(hall);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.8, 1.25, 4), roofMat);
  roof.scale.set(1.38, 1, 0.85);
  roof.rotation.y = Math.PI / 4;
  roof.position.set(0, 5.15, 0);
  roof.castShadow = true;
  addInkOutline(roof, 1.04);
  fortress.add(roof);

  const crest = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 0.22), goldMat);
  crest.position.set(0, 5.8, 0);
  fortress.add(crest);

  [-1.3, 1.3].forEach((x) => {
    const l = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xf26438 })
    );
    l.position.set(x, 2.55, 1.6);
    fortress.add(l);
    gateLanterns.push(l);
  });

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.08, 3.1, 6),
    woodMat
  );
  pole.position.set(-2.7, 4.5, 0.9);
  fortress.add(pole);

  const banner = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.5, 0.82), cinnabarMat);
  banner.position.set(-2.7, 5.2, 1.35);
  addInkOutline(banner, 1.08);
  fortress.add(banner);

  return { fortress, banner, gateLanterns };
}

function createCliffPine(seed: number): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = createInkToonMaterial(INK_PALETTE.inkDark);
  const foliageMat = createInkToonMaterial(INK_PALETTE.pineInk);

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.2, 2.2, 6),
    trunkMat
  );
  trunk.position.y = 1.0;
  trunk.rotation.z = seed % 2 === 0 ? 0.25 : -0.25;
  addInkOutline(trunk, 1.08);
  g.add(trunk);

  const pad = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 0), foliageMat);
  pad.scale.set(1.25, 0.42, 1.05);
  pad.position.set(seed % 2 === 0 ? -0.4 : 0.4, 2.15, 0);
  addInkOutline(pad, 1.06, true);
  g.add(pad);
  return g;
}
