import * as THREE from 'three';
import { InterpolatedAtmosphere } from '../atmosphere';
import {
  INK_PALETTE,
  addInkOutline,
  createInkSkyTexture,
  createInkToonMaterial,
} from '../inkMaterials';
import { MAP_DEFINITIONS } from '../maps';
import { GraphicsQuality } from '../types';
import { EnvironmentHandles } from './environment';

/**
 * Builds the 3D Chinese Ink-Wash "赤壁烽火 · 连环水寨" (Battle of Red Cliffs) battlefield:
 * - Wide flowing Yangtze ink river with gentle ripples
 * - Chained ancient Chinese warships (铁索连舟) + timber boarding bridges + iron chains
 * - 7 moored river barge platforms supporting the river build pads
 * - Towering cinnabar-ochre Red Cliffs (赤壁绝壁) with monumental "赤壁" calligraphy inscription
 * - Blazing signal beacon towers (烽火台) with dynamic warm night firelight
 * - Elevated Three Kingdoms Command Camp Gate (中军帅营辕门) as the base to defend
 */
export function createChibiEnvironment(): EnvironmentHandles {
  const group = new THREE.Group();
  const lanternLights: THREE.Mesh[] = [];
  const firePointLights: THREE.PointLight[] = [];
  const rockingHulls: Array<{ obj: THREE.Object3D; phase: number; amp: number }> = [];
  const flames: Array<{ mesh: THREE.Mesh; phase: number; baseY: number }> = [];

  const chibiMap = MAP_DEFINITIONS.chibi;

  // 1. Sky Dome
  const skyGeo = new THREE.SphereGeometry(130, 32, 20);
  const skyMat = new THREE.MeshBasicMaterial({
    map: createInkSkyTexture(),
    side: THREE.BackSide,
    fog: false,
  });
  group.add(new THREE.Mesh(skyGeo, skyMat));

  // 2. Vast Flowing Yangtze River Plane (滔滔墨江)
  const waterTex = createYangtzeWaterTexture();
  const waterMat = new THREE.MeshBasicMaterial({
    map: waterTex,
    transparent: true,
    opacity: 0.94,
  });
  const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(86, 86), waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(-4, -0.15, 0);
  group.add(waterMesh);

  // 3. Eastern Red Cliffs Shoreline & Elevated Camp Plateau (X >= 4.2)
  const shoreGroup = buildRedCliffsShore(chibiMap.waypoints);
  group.add(shoreGroup);

  // 4. Enemy Armada Flagship (Spawn Gate / 敌军楼船旗舰) at (-20.4, 0, -7.5)
  const { flagship, portalRing, shipLanterns } = createEnemyFlagship();
  flagship.position.set(-20.4, 0, -7.5);
  group.add(flagship);
  lanternLights.push(...shipLanterns);
  rockingHulls.push({ obj: flagship, phase: 0.2, amp: 0.015 });

  // 5. Four Chained Fleet Warships along the river path corners (铁索连环古战船)
  const fleetSpecs: Array<[number, number, number, boolean]> = [
    [-12.0, -7.5, Math.PI / 2, true],  // Warship 1 (North)
    [-12.0, 4.5, 0, false],            // Warship 2 (South)
    [-4.0, 4.5, Math.PI / 2, true],    // Warship 3 (Central)
    [-4.0, -4.5, 0, true],             // Warship 4 (Vanguard)
  ];
  fleetSpecs.forEach(([x, z, rotY, hasSail], idx) => {
    const { ship, lantern } = createFleetWarship(hasSail, idx);
    ship.position.set(x, 0, z);
    ship.rotation.y = rotY;
    group.add(ship);
    lanternLights.push(lantern);
    rockingHulls.push({ obj: ship, phase: idx * 1.4, amp: 0.012 });

    const shipPt = new THREE.PointLight(0xff9c48, 0, 10, 1.8);
    shipPt.position.set(x, 2.3, z);
    group.add(shipPt);
    firePointLights.push(shipPt);
  });

  // 6. Timber Boarding Bridges & Heavy Iron Chains connecting the fleet to the shore!
  const deckBridges: Array<[number, number, number, number, number]> = [
    // [x1, z1, x2, z2, y]
    [-19.2, -7.5, -12.0, -7.5, 0.62],
    [-12.0, -7.5, -12.0, 4.5, 0.62],
    [-12.0, 4.5, -4.0, 4.5, 0.62],
    [-4.0, 4.5, -4.0, -4.5, 0.62],
    [-4.0, -4.5, 4.4, -4.5, 0.56],
  ];
  deckBridges.forEach(([x1, z1, x2, z2, y]) => {
    group.add(createChainedPlankBridge(x1, z1, x2, z2, y));
  });

  // 7. Moored Gunboat/Barge Hulls beneath the 7 River Build Pads (cb-1..cb-7)
  chibiMap.buildPads.slice(0, 7).forEach((pad, idx) => {
    const barge = createTowerBarge(idx);
    barge.position.set(pad.x, 0, pad.z);
    barge.rotation.y = idx % 2 === 0 ? 0.12 : -0.14;
    group.add(barge);
    rockingHulls.push({ obj: barge, phase: idx * 0.95 + 0.5, amp: 0.008 });
  });

  // Stone foundation pedestals for elevated cliffside pads (cb-8..cb-10)
  chibiMap.buildPads.slice(7).forEach((pad) => {
    const cliffPedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 2.25, (pad.y ?? 0.6) + 0.4, 8),
      createInkToonMaterial(0x6e4a3d)
    );
    cliffPedestal.position.set(pad.x, ((pad.y ?? 0.6) - 0.2) / 2, pad.z);
    cliffPedestal.receiveShadow = true;
    addInkOutline(cliffPedestal, 1.04, true);
    group.add(cliffPedestal);
  });

  // 8. Monumental Cinnabar Red Cliffs & "赤壁" Cliff Inscription (赤壁摩崖石刻)
  const cliffWall = createRedCliffPrecipice();
  cliffWall.position.set(14.5, 0, -14.8);
  cliffWall.rotation.y = -0.28;
  group.add(cliffWall);

  // Additional surrounding distant crimson-ink cliffs & river mist peaks
  const cliffPeaks: Array<[number, number, number, number, number]> = [
    [25, -18, 9.5, 21, 0x6a3c32],
    [30, -6, 9.0, 19, 0x5c3730],
    [29, 10, 10.5, 20, 0x563934],
    [18, 19, 9.5, 16, 0x5c413a],
    [5, 22, 8.5, 14, 0x4b4846],
    [-28, -22, 11, 20, 0x454f52],
    [-12, -25, 10, 18, 0x505a5d],
    [4, -26, 11, 22, 0x5a433e],
    [-28, 18, 10, 16, 0x465154],
    [-32, -2, 9.5, 17, 0x4b5558],
  ];
  cliffPeaks.forEach(([x, z, r, h, color], idx) => {
    const peak = createCliffMountain(r, h, color, idx);
    peak.position.set(x, -0.5, z);
    group.add(peak);
  });

  // 9. Three Kingdoms Command Camp Gatehouse (中军帅营辕门) at (20.6, 0.62, -1.5)
  const { camp, banner, campLanterns } = createCommandCampGate();
  camp.position.set(20.6, 0.62, -1.5);
  camp.rotation.y = -Math.PI / 2;
  group.add(camp);
  lanternLights.push(...campLanterns);

  const campLamp = new THREE.PointLight(0xff9244, 0, 18, 1.45);
  campLamp.position.set(18.5, 3.6, -1.5);
  group.add(campLamp);
  firePointLights.push(campLamp);

  // 10. Blazing Signal Beacon Towers (岸边烽火台)
  const beaconSpots: Array<[number, number, number]> = [
    [6.8, 0.35, -10.8],
    [14.2, 0.7, 9.8],
    [18.8, 0.85, -7.8],
  ];
  beaconSpots.forEach(([x, y, z], idx) => {
    const { tower, flame } = createBeaconTower();
    tower.position.set(x, y, z);
    group.add(tower);
    flames.push({ mesh: flame, phase: idx * 1.9, baseY: 2.75 });
    lanternLights.push(flame);

    const pt = new THREE.PointLight(0xff7e30, 0, 15, 1.5);
    pt.position.set(x, y + 3.1, z);
    group.add(pt);
    firePointLights.push(pt);
  });

  // 11. Nocturnal Ink-Wash Moon (孤月照大江)
  const moonGroup = new THREE.Group();
  moonGroup.position.set(-46, 44, -74);
  moonGroup.lookAt(0, 4, 0);
  const moonCoreMat = new THREE.MeshBasicMaterial({
    color: 0xf7efd8,
    transparent: true,
    opacity: 0,
    fog: false,
  });
  moonGroup.add(new THREE.Mesh(new THREE.CircleGeometry(7.2, 32), moonCoreMat));
  const moonHaloMat = new THREE.MeshBasicMaterial({
    color: 0xc9d9e8,
    transparent: true,
    opacity: 0,
    fog: false,
  });
  const moonHalo = new THREE.Mesh(new THREE.RingGeometry(7.2, 13.0, 32), moonHaloMat);
  moonHalo.position.z = -0.1;
  moonGroup.add(moonHalo);
  group.add(moonGroup);

  // 12. 3D Slanted Ink Rain Streaks & Yangtze Raindrop Ripples
  const rainCount = 300;
  const rainCoords = new Float32Array(rainCount * 6);
  const rainOrigins: Array<{ x: number; y: number; z: number; speed: number }> = [];
  for (let i = 0; i < rainCount; i++) {
    const x = (Math.random() - 0.5) * 56;
    const y = Math.random() * 24;
    const z = (Math.random() - 0.5) * 44;
    const speed = 18 + Math.random() * 9;
    rainOrigins.push({ x, y, z, speed });
    rainCoords[i * 6] = x;
    rainCoords[i * 6 + 1] = y;
    rainCoords[i * 6 + 2] = z;
    rainCoords[i * 6 + 3] = x - 0.32;
    rainCoords[i * 6 + 4] = y - 1.35;
    rainCoords[i * 6 + 5] = z + 0.14;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainCoords, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0x6c807d,
    transparent: true,
    opacity: 0,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.visible = false;
  group.add(rainLines);

  const rippleCount = 20;
  const rippleGeo = new THREE.RingGeometry(0.16, 0.24, 18);
  const ripples: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    phase: number;
    speed: number;
  }> = [];
  for (let i = 0; i < rippleCount; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xeaf2ee,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(rippleGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(-22 + Math.random() * 25, -0.11, -18 + Math.random() * 36);
    mesh.visible = false;
    group.add(mesh);
    ripples.push({ mesh, mat, phase: Math.random(), speed: 0.7 + Math.random() * 0.55 });
  }

  const update = (
    time: number,
    dt: number,
    atmo: InterpolatedAtmosphere,
    quality: GraphicsQuality
  ) => {
    waterTex.offset.y = -time * (0.16 + atmo.rainIntensity * 0.09);
    waterTex.offset.x = Math.sin(time * 0.25) * 0.04;
    skyMat.color.copy(atmo.skyTint);
    waterMat.color.copy(atmo.waterTint);

    portalRing.rotation.z = time * 0.85;
    portalRing.scale.setScalar(1 + Math.sin(time * 3.1) * 0.07);

    banner.rotation.z = Math.sin(time * 2.9) * 0.1;
    banner.rotation.y = Math.cos(time * 2.2) * 0.14;

    // Gentle Yangtze wave rocking on warships & barges
    for (const h of rockingHulls) {
      h.obj.rotation.z = Math.sin(time * 1.45 + h.phase) * h.amp;
      h.obj.position.y = Math.cos(time * 1.7 + h.phase) * h.amp * 2.4;
    }

    // Blazing beacon flame flicker
    for (const f of flames) {
      const s = 0.86 + Math.sin(time * 8.5 + f.phase) * 0.2;
      f.mesh.scale.set(s * 0.9, s * 1.35, s * 0.9);
      f.mesh.position.y = f.baseY + Math.sin(time * 6.2 + f.phase) * 0.08;
    }

    // Moon visibility
    moonGroup.visible = atmo.moonOpacity > 0.01;
    if (moonGroup.visible) {
      moonCoreMat.opacity = atmo.moonOpacity * 0.94;
      moonHaloMat.opacity = atmo.moonOpacity * 0.26;
    }

    // Dynamic firelight & lanterns (beacons always glow warmly, stronger at dusk/night)
    const enablePointLights = quality === 'high';
    firePointLights.forEach((pt, idx) => {
      if (!enablePointLights) {
        pt.intensity = 0;
        return;
      }
      const flicker = 0.88 + Math.sin(time * 6.0 + idx * 1.8) * 0.12;
      const baseGlow = 0.32 + atmo.lanternGlow * 0.85;
      pt.intensity = baseGlow * 5.0 * flicker;
    });

    // Slanted 3D rain & wide Yangtze ripples
    const rainActive = atmo.rainIntensity > 0.02;
    rainLines.visible = rainActive;
    if (rainActive) {
      const activeStreaks = quality === 'smooth' ? Math.floor(rainCount * 0.5) : rainCount;
      rainGeo.setDrawRange(0, activeStreaks * 2);
      rainMat.opacity = atmo.rainIntensity * (quality === 'smooth' ? 0.36 : 0.48);

      const posAttr = rainGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < activeStreaks; i++) {
        const r = rainOrigins[i];
        r.y -= r.speed * dt;
        r.x -= r.speed * 0.22 * dt;
        r.z += r.speed * 0.09 * dt;
        if (r.y < 0) {
          r.y = 21 + Math.random() * 5;
          r.x = (Math.random() - 0.5) * 56;
          r.z = (Math.random() - 0.5) * 44;
        }
        rainCoords[i * 6] = r.x;
        rainCoords[i * 6 + 1] = r.y;
        rainCoords[i * 6 + 2] = r.z;
        rainCoords[i * 6 + 3] = r.x - 0.32;
        rainCoords[i * 6 + 4] = r.y - 1.35;
        rainCoords[i * 6 + 5] = r.z + 0.14;
      }
      posAttr.needsUpdate = true;
    }

    const activeRipples = quality === 'smooth' ? 10 : rippleCount;
    for (let i = 0; i < rippleCount; i++) {
      const rp = ripples[i];
      if (!rainActive || i >= activeRipples) {
        rp.mesh.visible = false;
        continue;
      }
      rp.mesh.visible = true;
      rp.phase += dt * rp.speed;
      if (rp.phase >= 1) {
        rp.phase -= 1;
        rp.mesh.position.set(
          -22 + Math.random() * 25,
          -0.11,
          -18 + Math.random() * 36
        );
      }
      rp.mesh.scale.setScalar(0.35 + rp.phase * 2.6);
      rp.mat.opacity = atmo.rainIntensity * 0.56 * (1 - rp.phase);
    }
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

function createYangtzeWaterTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0, '#445d5d');
  grad.addColorStop(0.45, '#5d7774');
  grad.addColorStop(0.85, '#7e9792');
  grad.addColorStop(1, '#58716e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Flowing calligraphy ink river waves
  for (let i = 0; i < 95; i++) {
    const x = ((i * 73) % (size - 40)) + 20;
    const y = (i * 47) % size;
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(235, 232, 220, 0.28)' : 'rgba(22, 34, 38, 0.24)';
    ctx.lineWidth = 2.2 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 12, y + 26, x - 6, y + 52);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildRedCliffsShore(waypoints: Array<{ x: number; y: number; z: number }>): THREE.Group {
  const g = new THREE.Group();

  // Eastern shoreline terrace mesh with brushed shore road texture
  const width = 34;
  const depth = 58;
  const texCanvas = document.createElement('canvas');
  texCanvas.width = 512;
  texCanvas.height = 512;
  const ctx = texCanvas.getContext('2d')!;

  // Warm ochre-cinnabar Xuan-paper cliff earth
  const bg = ctx.createLinearGradient(0, 0, 512, 0);
  bg.addColorStop(0, '#c6b59f');
  bg.addColorStop(0.25, '#d8c9b2');
  bg.addColorStop(0.75, '#cbb69e');
  bg.addColorStop(1, '#9e7d6c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Brushstroke cliff washes
  for (let i = 0; i < 32; i++) {
    const cx = ((i * 89) % 480) + 16;
    const cy = ((i * 61) % 480) + 16;
    const r = 35 + (i % 4) * 28;
    const rad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
    rad.addColorStop(0, i % 2 === 0 ? 'rgba(138, 62, 46, 0.14)' : 'rgba(42, 44, 48, 0.1)');
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Draw the shore road segments (waypoints index 5..10)
  const originX = 4.0;
  const toU = (wx: number) => ((wx - originX) / width) * 512;
  const toV = (wz: number) => ((wz + depth / 2) / depth) * 512;

  const drawShoreRoad = (wUnits: number, color: string) => {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    waypoints.slice(5).forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(toU(p.x), toV(p.z));
      else ctx.lineTo(toU(p.x), toV(p.z));
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = (wUnits / width) * 512;
    ctx.stroke();
    ctx.restore();
  };

  drawShoreRoad(3.1, 'rgba(32, 30, 30, 0.55)');
  drawShoreRoad(2.5, '#dfd3bc');
  drawShoreRoad(1.9, 'rgba(168, 148, 126, 0.45)');

  const shoreTex = new THREE.CanvasTexture(texCanvas);
  shoreTex.colorSpace = THREE.SRGBColorSpace;

  const shoreGeo = new THREE.BoxGeometry(width, 1.0, depth, 14, 1, 14);
  const pos = shoreGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i); // -width/2 .. +width/2
    const ly = pos.getY(i);
    const lz = pos.getZ(i);
    if (ly > 0) {
      // Gently rise from beachhead (lx=-17 -> y=0.22) up to camp rampart (lx=+17 -> y=0.72)
      const t = (lx + width / 2) / width;
      const elevation = 0.22 + Math.min(1, t * 1.4) * 0.45;
      // Add organic shoreline contour along western edge
      if (lx < -width / 2 + 1.5) {
        pos.setX(i, lx + Math.sin(lz * 0.25) * 1.15);
      }
      pos.setY(i, elevation);
    }
  }
  shoreGeo.computeVertexNormals();

  const shoreMesh = new THREE.Mesh(
    shoreGeo,
    new THREE.MeshStandardMaterial({
      map: shoreTex,
      roughness: 0.94,
    })
  );
  shoreMesh.position.set(originX + width / 2, -0.05, 0);
  shoreMesh.receiveShadow = true;
  g.add(shoreMesh);

  // Decorative rugged riverfront boulders along the shore edge
  const rockMat = createInkToonMaterial(0x6e473b);
  const rockSpots: Array<[number, number, number]> = [
    [4.6, -11.5, 1.25],
    [4.8, -1.2, 0.85],
    [5.0, 2.2, 0.95],
    [5.2, 11.0, 1.3],
    [16.8, 9.4, 1.15],
  ];
  rockSpots.forEach(([x, z, s], i) => {
    const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), rockMat);
    r.scale.set(1.25 * s, 0.85 * s, 1.1 * s);
    r.position.set(x, 0.25, z);
    r.rotation.set(i * 0.4, i * 1.2, 0.15);
    r.castShadow = true;
    addInkOutline(r, 1.06, true);
    g.add(r);
  });

  return g;
}

function createEnemyFlagship(): {
  flagship: THREE.Group;
  portalRing: THREE.Mesh;
  shipLanterns: THREE.Mesh[];
} {
  const flagship = new THREE.Group();
  const hullMat = createInkToonMaterial(INK_PALETTE.woodDark);
  const deckMat = createInkToonMaterial(INK_PALETTE.woodWarm);
  const sailMat = createInkToonMaterial(0x2d3036, { side: THREE.DoubleSide });
  const cinnabarMat = createInkToonMaterial(INK_PALETTE.cinnabar);
  const shipLanterns: THREE.Mesh[] = [];

  // Massive multi-deck war junk hull pointing east (+X)
  const hull = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.3, 3.6), hullMat);
  hull.position.y = 0.22;
  hull.castShadow = true;
  addInkOutline(hull, 1.03);
  flagship.add(hull);

  // Upturned prow ram
  const prow = new THREE.Mesh(new THREE.ConeGeometry(1.7, 2.2, 4), hullMat);
  prow.rotation.z = -Math.PI / 2;
  prow.rotation.x = Math.PI / 4;
  prow.position.set(3.4, 0.45, 0);
  addInkOutline(prow, 1.04);
  flagship.add(prow);

  // Stern pavilion superstructure (楼船箭楼)
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.9, 2.8), deckMat);
  cabin.position.set(-1.3, 1.75, 0);
  cabin.castShadow = true;
  addInkOutline(cabin, 1.04);
  flagship.add(cabin);

  const cabinRoof = new THREE.Mesh(
    new THREE.ConeGeometry(2.2, 0.9, 4),
    createInkToonMaterial(INK_PALETTE.inkDeep)
  );
  cabinRoof.rotation.y = Math.PI / 4;
  cabinRoof.scale.set(1.05, 1, 1.2);
  cabinRoof.position.set(-1.3, 3.1, 0);
  addInkOutline(cabinRoof, 1.04);
  flagship.add(cabinRoof);

  // Main mast & tattered dark-ink Chinese batten sail
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.14, 5.4, 6),
    hullMat
  );
  mast.position.set(0.3, 3.2, 0);
  flagship.add(mast);

  const sail = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 3.4), sailMat);
  sail.position.set(0.45, 3.6, 0);
  sail.rotation.y = Math.PI / 2 + 0.15;
  flagship.add(sail);

  // Glowing vermilion demon spawn rift at the prow
  const portalRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.1, 0.08, 8, 24),
    new THREE.MeshBasicMaterial({
      color: INK_PALETTE.cinnabarBright,
      transparent: true,
      opacity: 0.8,
    })
  );
  portalRing.rotation.y = Math.PI / 2;
  portalRing.position.set(1.6, 1.95, 0);
  flagship.add(portalRing);

  // Hanging stern red war lanterns
  [-1.25, 1.25].forEach((z) => {
    const l = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 7, 7),
      new THREE.MeshBasicMaterial({ color: 0xeb5638 })
    );
    l.position.set(-0.05, 2.35, z);
    flagship.add(l);
    shipLanterns.push(l);
  });

  // Crimson war pennant atop mast
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.85, 0.55), cinnabarMat);
  flag.position.set(0.3, 5.7, 0.25);
  flagship.add(flag);

  return { flagship, portalRing, shipLanterns };
}

function createFleetWarship(hasSail: boolean, idx: number): {
  ship: THREE.Group;
  lantern: THREE.Mesh;
} {
  const ship = new THREE.Group();
  const hullMat = createInkToonMaterial(INK_PALETTE.woodDark);
  const deckMat = createInkToonMaterial(0x7c5a40);
  const sailMat = createInkToonMaterial(0xd8ccb4, { side: THREE.DoubleSide });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.92, 5.2), hullMat);
  hull.position.y = 0.14;
  hull.castShadow = true;
  hull.receiveShadow = true;
  addInkOutline(hull, 1.03);
  ship.add(hull);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 4.7), deckMat);
  deck.position.y = 0.64;
  deck.receiveShadow = true;
  ship.add(deck);

  // Side timber gunwales
  [-1.65, 1.65].forEach((x) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 4.6), hullMat);
    rail.position.set(x, 0.78, 0);
    ship.add(rail);
  });

  if (hasSail) {
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.1, 4.0, 6),
      hullMat
    );
    mast.position.set(1.25, 2.5, idx % 2 === 0 ? -1.4 : 1.4);
    ship.add(mast);

    const sail = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 2.2), sailMat);
    sail.position.set(1.25, 2.95, idx % 2 === 0 ? -1.4 : 1.4);
    sail.rotation.y = 0.35;
    ship.add(sail);
  }

  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 7, 7),
    new THREE.MeshBasicMaterial({ color: 0xef6c38 })
  );
  lantern.position.set(-1.45, 1.55, -2.0);
  ship.add(lantern);

  return { ship, lantern };
}

function createChainedPlankBridge(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  y: number
): THREE.Group {
  const bridge = new THREE.Group();
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  const angle = Math.atan2(dx, dz);

  bridge.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
  bridge.rotation.y = angle;

  const plankMat = createInkToonMaterial(0x8a6748);
  const darkWoodMat = createInkToonMaterial(INK_PALETTE.woodDark);
  const ironMat = createInkToonMaterial(INK_PALETTE.inkDeep);

  // Main boarding deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.16, len), plankMat);
  deck.receiveShadow = true;
  deck.castShadow = true;
  addInkOutline(deck, 1.03, true);
  bridge.add(deck);

  // Cross-plank slats
  const slats = Math.max(4, Math.floor(len * 1.1));
  for (let i = 0; i < slats; i++) {
    const zPos = -len / 2 + ((i + 0.5) / slats) * len;
    const slat = new THREE.Mesh(
      new THREE.BoxGeometry(2.42, 0.05, 0.16),
      darkWoodMat
    );
    slat.position.set(0, 0.09, zPos);
    bridge.add(slat);
  }

  // Heavy dark-iron chains sagging subtly along both sides (铁索连环!)
  [-1.24, 1.24].forEach((xSide) => {
    const links = Math.max(6, Math.floor(len * 1.6));
    for (let i = 0; i < links; i++) {
      const t = (i + 0.5) / links;
      const zPos = -len / 2 + t * len;
      const sag = Math.sin(t * Math.PI) * 0.24;
      const link = new THREE.Mesh(
        new THREE.TorusGeometry(0.11, 0.032, 5, 8),
        ironMat
      );
      link.position.set(xSide, 0.28 - sag, zPos);
      link.rotation.y = i % 2 === 0 ? 0 : Math.PI / 2;
      bridge.add(link);
    }
  });

  return bridge;
}

function createTowerBarge(idx: number): THREE.Group {
  const barge = new THREE.Group();
  const hullMat = createInkToonMaterial(INK_PALETTE.woodDark);
  const deckMat = createInkToonMaterial(0x7c5a40);
  const cinnabarMat = createInkToonMaterial(INK_PALETTE.cinnabar);

  const hull = new THREE.Mesh(
    new THREE.CylinderGeometry(2.05, 1.65, 0.72, 8),
    hullMat
  );
  hull.position.y = 0.22;
  hull.castShadow = true;
  hull.receiveShadow = true;
  addInkOutline(hull, 1.04);
  barge.add(hull);

  const topDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(1.92, 1.92, 0.08, 8),
    deckMat
  );
  topDeck.position.y = 0.59;
  barge.add(topDeck);

  // Corner mooring posts + crimson banner pennant
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.05, 1.65, 5),
    hullMat
  );
  const cornerAng = idx * 1.1;
  pole.position.set(Math.cos(cornerAng) * 1.72, 1.25, Math.sin(cornerAng) * 1.72);
  barge.add(pole);

  const pennant = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.45, 0.34), cinnabarMat);
  pennant.position.set(
    Math.cos(cornerAng) * 1.72,
    1.85,
    Math.sin(cornerAng) * 1.72 + 0.16
  );
  barge.add(pennant);

  return barge;
}

function createRedCliffPrecipice(): THREE.Group {
  const cliff = new THREE.Group();
  const redCliffMat = createInkToonMaterial(0x8c3f30, { soft: true });
  const darkCliffMat = createInkToonMaterial(0x5c2f27, { soft: true });

  // Towering terraced Red Cliff wall
  const mainWall = new THREE.Mesh(new THREE.BoxGeometry(11.5, 11.0, 4.8), redCliffMat);
  mainWall.position.y = 5.0;
  mainWall.castShadow = true;
  addInkOutline(mainWall, 1.03, true);
  cliff.add(mainWall);

  const cragLeft = new THREE.Mesh(new THREE.ConeGeometry(4.5, 14.5, 6), darkCliffMat);
  cragLeft.position.set(-5.2, 6.8, -0.8);
  addInkOutline(cragLeft, 1.03, true);
  cliff.add(cragLeft);

  const cragRight = new THREE.Mesh(new THREE.ConeGeometry(5.2, 13.0, 6), redCliffMat);
  cragRight.position.set(5.6, 6.0, -0.5);
  addInkOutline(cragRight, 1.03, true);
  cliff.add(cragRight);

  // Monumental carved "赤壁" calligraphy cliff inscription facing the Yangtze!
  const insCanvas = document.createElement('canvas');
  insCanvas.width = 256;
  insCanvas.height = 512;
  const ctx = insCanvas.getContext('2d')!;
  ctx.fillStyle = '#7e392c';
  ctx.fillRect(0, 0, 256, 512);
  ctx.strokeStyle = 'rgba(28, 20, 18, 0.45)';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, 228, 484);

  ctx.fillStyle = '#f2dec2';
  ctx.font = 'bold 148px "Songti SC", "STSong", "Noto Serif SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('赤', 128, 155);
  ctx.fillText('壁', 128, 355);

  // Subtle vermilion seal beneath
  ctx.fillStyle = '#c43624';
  ctx.fillRect(98, 444, 60, 42);
  ctx.fillStyle = '#f8ecd6';
  ctx.font = 'bold 26px "Songti SC", serif';
  ctx.fillText('周郎', 128, 466);

  const insTex = new THREE.CanvasTexture(insCanvas);
  insTex.colorSpace = THREE.SRGBColorSpace;
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 7.2),
    new THREE.MeshBasicMaterial({ map: insTex })
  );
  plaque.position.set(0, 5.4, 2.46);
  cliff.add(plaque);

  return cliff;
}

function createCliffMountain(
  radius: number,
  height: number,
  color: number,
  seedIdx: number
): THREE.Group {
  const g = new THREE.Group();
  const mat = createInkToonMaterial(color, { soft: true });
  const peak = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 6), mat);
  peak.position.y = height / 2;
  peak.rotation.y = seedIdx * 0.9;
  addInkOutline(peak, 1.03, true);
  g.add(peak);
  return g;
}

function createCommandCampGate(): {
  camp: THREE.Group;
  banner: THREE.Mesh;
  campLanterns: THREE.Mesh[];
} {
  const camp = new THREE.Group();
  const campLanterns: THREE.Mesh[] = [];
  const timberMat = createInkToonMaterial(INK_PALETTE.woodDark);
  const wallMat = createInkToonMaterial(0x9b8977);
  const cinnabarMat = createInkToonMaterial(INK_PALETTE.cinnabar);
  const roofMat = createInkToonMaterial(INK_PALETTE.inkDark);
  const goldMat = createInkToonMaterial(INK_PALETTE.ochreGold);

  // Wooden stockade wings (辕门木栅)
  [-2.2, 2.2].forEach((x) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.5, 2.6), wallMat);
    wall.position.set(x, 1.25, 0);
    wall.castShadow = true;
    addInkOutline(wall, 1.03);
    camp.add(wall);

    for (let s = -0.9; s <= 0.9; s += 0.45) {
      const stake = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 0.9, 5),
        timberMat
      );
      stake.position.set(x + s, 2.85, 1.15);
      camp.add(stake);
    }
  });

  // Gate arch & watch pavilion
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 2.6), wallMat);
  lintel.position.set(0, 2.05, 0);
  addInkOutline(lintel, 1.04);
  camp.add(lintel);

  const gateVoid = new THREE.Mesh(
    new THREE.BoxGeometry(1.85, 1.65, 2.4),
    new THREE.MeshBasicMaterial({ color: 0x161414 })
  );
  gateVoid.position.set(0, 0.82, 0);
  camp.add(gateVoid);

  const towerHall = new THREE.Mesh(new THREE.BoxGeometry(3.9, 1.5, 2.0), timberMat);
  towerHall.position.set(0, 3.35, 0);
  towerHall.castShadow = true;
  addInkOutline(towerHall, 1.03);
  camp.add(towerHall);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.5, 1.15, 4), roofMat);
  roof.scale.set(1.35, 1, 0.85);
  roof.rotation.y = Math.PI / 4;
  roof.position.set(0, 4.6, 0);
  roof.castShadow = true;
  addInkOutline(roof, 1.04);
  camp.add(roof);

  const crest = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.2, 0.2), goldMat);
  crest.position.set(0, 5.2, 0);
  camp.add(crest);

  // Command war lanterns
  [-1.25, 1.25].forEach((x) => {
    const l = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff6e3a })
    );
    l.scale.set(0.85, 1.2, 0.85);
    l.position.set(x, 2.25, 1.45);
    camp.add(l);
    campLanterns.push(l);
  });

  // Grand fluttering Commander Banner (帅旗)
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.08, 3.2, 6),
    timberMat
  );
  pole.position.set(-2.5, 4.1, 0.6);
  camp.add(pole);

  const banner = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.55, 0.85), cinnabarMat);
  banner.position.set(-2.5, 4.9, 1.08);
  addInkOutline(banner, 1.08);
  camp.add(banner);

  return { camp, banner, campLanterns };
}

function createBeaconTower(): { tower: THREE.Group; flame: THREE.Mesh } {
  const tower = new THREE.Group();
  const stoneMat = createInkToonMaterial(0x7c5749);
  const darkMat = createInkToonMaterial(INK_PALETTE.inkDark);

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.98, 2.2, 6),
    stoneMat
  );
  base.position.y = 1.1;
  base.castShadow = true;
  addInkOutline(base, 1.05);
  tower.add(base);

  const brazier = new THREE.Mesh(
    new THREE.CylinderGeometry(0.82, 0.62, 0.35, 6),
    darkMat
  );
  brazier.position.y = 2.32;
  addInkOutline(brazier, 1.06);
  tower.add(brazier);

  const flame = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.45, 0),
    new THREE.MeshBasicMaterial({ color: 0xff6e2e })
  );
  flame.position.y = 2.75;
  tower.add(flame);

  return { tower, flame };
}
