import * as THREE from 'three';
import { InterpolatedAtmosphere } from '../atmosphere';
import {
  INK_PALETTE,
  addInkOutline,
  createGroundInkTexture,
  createInkSkyTexture,
  createInkToonMaterial,
  getRiverCenterX,
} from '../inkMaterials';
import { GraphicsQuality, PATH_WAYPOINTS } from '../types';

export interface EnvironmentHandles {
  group: THREE.Group;
  waterMesh: THREE.Mesh;
  portalRing: THREE.Mesh;
  lanternLights: THREE.Mesh[];
  citadelBanner: THREE.Mesh;
  update: (
    time: number,
    dt: number,
    atmo: InterpolatedAtmosphere,
    quality: GraphicsQuality
  ) => void;
}

/**
 * Builds the entire 3D Chinese Ink-Wash Mountain Valley environment:
 * - Sky dome with distant misty mountains & vermilion sun
 * - Xuan-paper terrain with ink-brushed winding road
 * - Flowing ink-teal river + Chinese stone arch bridge
 * - Layered Guilin-style ink mountain peaks surrounding the valley
 * - Gnarled ink pine trees (苍松), bamboo groves (翠竹), Taihu rocks
 * - Enemy Spawn: Ancient Demon Paifang Archway (古妖门牌坊)
 * - Home Base: Ancient Chinese Fortress Gatehouse (镇山城楼)
 */
export function createInkEnvironment(): EnvironmentHandles {
  const group = new THREE.Group();
  const lanternLights: THREE.Mesh[] = [];

  // 1. Sky Dome
  const skyGeo = new THREE.SphereGeometry(130, 32, 20);
  const skyMat = new THREE.MeshBasicMaterial({
    map: createInkSkyTexture(),
    side: THREE.BackSide,
    fog: false,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyDome);

  // 2. Ground Plane (Xuan-paper ink map)
  const worldSize = 72;
  const groundGeo = new THREE.PlaneGeometry(worldSize, worldSize, 48, 48);
  groundGeo.rotateX(-Math.PI / 2);

  // Subtle river depression in terrain mesh so the river sits gracefully below the banks
  const posAttr = groundGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const riverDist = Math.abs(x - getRiverCenterX(z));
    if (riverDist < 2.2) {
      const depth = Math.cos((riverDist / 2.2) * (Math.PI / 2)) * 0.65;
      posAttr.setY(i, -depth);
    } else {
      // Gentle hilly edge elevation outside the central playable valley
      const edgeDist = Math.max(Math.abs(x) - 21, Math.abs(z) - 14.5, 0);
      if (edgeDist > 0) {
        const bump =
          Math.min(edgeDist * 0.16, 2.2) *
          (0.6 + 0.4 * Math.sin(x * 0.23 + z * 0.19));
        posAttr.setY(i, bump);
      }
    }
  }
  groundGeo.computeVertexNormals();

  const groundTex = createGroundInkTexture(worldSize, PATH_WAYPOINTS);
  const groundMat = new THREE.MeshStandardMaterial({
    map: groundTex,
    roughness: 0.96,
    metalness: 0.0,
  });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  // 3. Flowing Ink River Strip
  const riverSegments = 48;
  const riverWidth = 3.2;
  const riverVerts: number[] = [];
  const riverUvs: number[] = [];
  const riverIndices: number[] = [];

  for (let i = 0; i <= riverSegments; i++) {
    const t = i / riverSegments;
    const z = -34 + t * 68;
    const cx = getRiverCenterX(z);
    riverVerts.push(cx - riverWidth / 2, -0.26, z);
    riverVerts.push(cx + riverWidth / 2, -0.26, z);
    riverUvs.push(0, t * 8, 1, t * 8);
    if (i < riverSegments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      riverIndices.push(a, c, b, b, c, d);
    }
  }
  const riverGeo = new THREE.BufferGeometry();
  riverGeo.setAttribute('position', new THREE.Float32BufferAttribute(riverVerts, 3));
  riverGeo.setAttribute('uv', new THREE.Float32BufferAttribute(riverUvs, 2));
  riverGeo.setIndex(riverIndices);
  riverGeo.computeVertexNormals();

  const waterTex = createWaterInkTexture();
  const waterMat = new THREE.MeshBasicMaterial({
    map: waterTex,
    transparent: true,
    opacity: 0.88,
  });
  const waterMesh = new THREE.Mesh(riverGeo, waterMat);
  group.add(waterMesh);

  // 4. Chinese Stone Arch Bridge (石拱桥) at (0, 0, 6)
  const bridge = createStoneArchBridge();
  bridge.position.set(0, 0, 6.0);
  group.add(bridge);

  // 5. Ancient Demon Paifang Archway (Spawn Gate / 妖门古牌坊) at (-19.8, 0, -10)
  const { paifang, portalRing } = createDemonPaifang();
  paifang.position.set(-19.8, 0, -10.0);
  paifang.rotation.y = Math.PI / 2;
  group.add(paifang);

  // 6. Ancient Chinese Fortress Gatehouse (Home Base / 镇山城楼) at (20.6, 0, 3)
  const { citadel, banner, lanterns } = createAncientCitadel();
  citadel.position.set(20.6, 0, 3.0);
  citadel.rotation.y = -Math.PI / 2;
  group.add(citadel);
  lanternLights.push(...lanterns);

  // 7. Distant Guilin-style Ink Mountain Peaks (层峦叠嶂)
  const mountainSpecs: Array<[number, number, number, number, number]> = [
    // [x, z, radius, height, color]
    [-31, -24, 9.5, 19, 0x4b5657],
    [-19, -27, 11, 24, 0x5c6867],
    [-4, -29, 12.5, 22, 0x6b7775],
    [13, -28, 10.5, 26, 0x566463],
    [28, -23, 10, 20, 0x475254],
    [33, -9, 9.5, 17, 0x515d5d],
    [32, 16, 10, 18, 0x596564],
    [19, 25, 11.5, 21, 0x65716f],
    [4, 27, 10, 16, 0x737e7c],
    [-15, 25, 11, 19, 0x5e6a68],
    [-30, 17, 9.5, 17, 0x4b5658],
    [-33, 2, 10.5, 21, 0x566263],
    [-26, -18, 6.5, 12, 0x3b4447],
    [24, -17, 6.2, 11.5, 0x3d4849],
    [-21, 16, 6.8, 11, 0x454f51],
    [17, 17, 6.5, 10.5, 0x465152],
  ];
  mountainSpecs.forEach(([x, z, r, h, color], idx) => {
    const peak = createInkMountain(r, h, color, idx);
    peak.position.set(x, -0.4, z);
    group.add(peak);
  });

  // 8. Gnarled Ink Pine Trees (苍松) placed tastefully around the valley
  const pinePositions: Array<[number, number, number]> = [
    [-17.5, -14.5, 1.15],
    [-12.5, -14.8, 0.92],
    [-5.8, -13.5, 1.1],
    [2.5, -13.8, 1.2],
    [15.8, -13.5, 1.05],
    [20.2, -9.8, 1.15],
    [-18.8, -3.2, 1.0],
    [-18.2, 6.5, 1.2],
    [-13.5, 12.2, 1.1],
    [-1.8, 13.5, 1.0],
    [6.5, 12.6, 1.18],
    [14.2, 11.2, 1.05],
    [22.0, 10.8, 1.2],
    [2.2, -7.8, 0.82],
  ];
  pinePositions.forEach(([x, z, s], i) => {
    const pine = createInkPineTree(i);
    pine.position.set(x, 0, z);
    pine.scale.setScalar(s);
    pine.rotation.y = (i * 1.37) % (Math.PI * 2);
    group.add(pine);
  });

  // 9. Bamboo Groves (翠竹) near the ink riverbanks
  const bambooSpots: Array<[number, number]> = [
    [-4.8, -11.5],
    [-3.6, -2.0],
    [-2.5, 10.8],
    [3.8, 10.2],
    [2.0, -10.8],
    [16.2, 8.2],
  ];
  bambooSpots.forEach(([x, z], i) => {
    const grove = createBambooCluster(i);
    grove.position.set(x, 0, z);
    group.add(grove);
  });

  // 10. Ink Taihu Rocks & Stone Lanterns (山石与石灯笼)
  const rockSpots: Array<[number, number, number]> = [
    [-16.2, -12.6, 1.1],
    [-12.6, 9.2, 0.9],
    [-3.4, 3.2, 0.72],
    [3.3, 3.0, 0.78],
    [8.2, -13.5, 1.15],
    [16.5, -9.8, 0.95],
    [12.5, 8.5, 0.85],
  ];
  rockSpots.forEach(([x, z, s], i) => {
    const rock = createInkRock(i);
    rock.position.set(x, 0, z);
    rock.scale.setScalar(s);
    group.add(rock);
  });

  const stoneLanternSpots: Array<[number, number]> = [
    [-3.2, 4.1],
    [3.2, 7.9],
    [17.4, 5.2],
    [-16.2, -7.8],
  ];
  const lanternPointLights: THREE.PointLight[] = [];
  stoneLanternSpots.forEach(([x, z]) => {
    const { lantern, glow } = createStoneLantern();
    lantern.position.set(x, 0, z);
    group.add(lantern);
    lanternLights.push(glow);

    const pt = new THREE.PointLight(0xffa458, 0, 11, 1.7);
    pt.position.set(x, 1.45, z);
    group.add(pt);
    lanternPointLights.push(pt);
  });

  // Warm palace lantern glow lighting the Citadel Gatehouse at dusk & night
  const citadelLamp = new THREE.PointLight(0xff964a, 0, 16, 1.5);
  citadelLamp.position.set(18.6, 3.0, 3.0);
  group.add(citadelLamp);
  lanternPointLights.push(citadelLamp);

  // 11. Nocturnal Ink-Wash Pale Moon (孤月) fading in during night battles
  const moonGroup = new THREE.Group();
  moonGroup.position.set(-46, 44, -74);
  moonGroup.lookAt(0, 4, 0);
  const moonCoreMat = new THREE.MeshBasicMaterial({
    color: 0xf6eed8,
    transparent: true,
    opacity: 0,
    fog: false,
  });
  const moonCore = new THREE.Mesh(new THREE.CircleGeometry(6.8, 32), moonCoreMat);
  moonGroup.add(moonCore);
  const moonHaloMat = new THREE.MeshBasicMaterial({
    color: 0xc9d9e8,
    transparent: true,
    opacity: 0,
    fog: false,
  });
  const moonHalo = new THREE.Mesh(new THREE.RingGeometry(6.8, 12.2, 32), moonHaloMat);
  moonHalo.position.z = -0.1;
  moonGroup.add(moonHalo);
  group.add(moonGroup);

  // 12. 3D Slanted Ink Rain Streaks (烟雨江南斜雨丝)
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

  // 13. River Surface Raindrop Ripples (溪面雨滴涟漪)
  const rippleCount = 16;
  const rippleGeo = new THREE.RingGeometry(0.14, 0.21, 18);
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
    const rz = -22 + Math.random() * 44;
    mesh.position.set(
      getRiverCenterX(rz) + (Math.random() - 0.5) * 2.3,
      -0.23,
      rz
    );
    mesh.visible = false;
    group.add(mesh);
    ripples.push({
      mesh,
      mat,
      phase: Math.random(),
      speed: 0.75 + Math.random() * 0.55,
    });
  }

  const update = (
    time: number,
    dt: number,
    atmo: InterpolatedAtmosphere,
    quality: GraphicsQuality
  ) => {
    waterTex.offset.y = -time * (0.14 + atmo.rainIntensity * 0.08);
    skyMat.color.copy(atmo.skyTint);
    waterMat.color.copy(atmo.waterTint);

    portalRing.rotation.z = time * 0.7;
    const pulse = 1 + Math.sin(time * 2.8) * 0.06;
    portalRing.scale.setScalar(pulse);

    banner.rotation.z = Math.sin(time * 2.6) * 0.08;
    banner.rotation.y = Math.cos(time * 1.9) * 0.12;

    // Moon visibility
    moonGroup.visible = atmo.moonOpacity > 0.01;
    if (moonGroup.visible) {
      moonCoreMat.opacity = atmo.moonOpacity * 0.92;
      moonHaloMat.opacity = atmo.moonOpacity * 0.24;
    }

    // Lantern emissive mesh flicker & dynamic PointLights at dusk/night
    const glowBoost = 0.85 + atmo.lanternGlow * 0.4;
    lanternLights.forEach((l, idx) => {
      const flicker = 0.88 + Math.sin(time * 4.5 + idx * 1.7) * 0.12;
      l.scale.setScalar(flicker * glowBoost);
      const mat = l.material as THREE.MeshBasicMaterial;
      mat.color.setRGB(
        Math.min(1, 0.88 + atmo.lanternGlow * 0.12),
        Math.min(1, 0.36 + atmo.lanternGlow * 0.36),
        0.22 + atmo.lanternGlow * 0.12
      );
    });

    const enablePointLights = quality === 'high' && atmo.lanternGlow > 0.18;
    lanternPointLights.forEach((pt, idx) => {
      if (!enablePointLights) {
        pt.intensity = 0;
        return;
      }
      const isCitadel = idx === lanternPointLights.length - 1;
      const flicker = 0.92 + Math.sin(time * 5.2 + idx * 2.1) * 0.08;
      const maxIntensity = isCitadel ? 5.2 : 3.4;
      pt.intensity = Math.max(0, (atmo.lanternGlow - 0.15) / 0.85) * maxIntensity * flicker;
    });

    // Slanted 3D ink rain streaks & river raindrop ripples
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

    const activeRipples = quality === 'smooth' ? 8 : rippleCount;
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
        const rz = -22 + Math.random() * 44;
        rp.mesh.position.set(
          getRiverCenterX(rz) + (Math.random() - 0.5) * 2.3,
          -0.23,
          rz
        );
      }
      rp.mesh.scale.setScalar(0.35 + rp.phase * 2.4);
      rp.mat.opacity = atmo.rainIntensity * 0.6 * (1 - rp.phase);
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

function createWaterInkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#5a726d');
  grad.addColorStop(0.2, '#8fa6a0');
  grad.addColorStop(0.5, '#c2cfc8');
  grad.addColorStop(0.8, '#8fa6a0');
  grad.addColorStop(1, '#5a726d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Brushstroke ripples
  for (let i = 0; i < 36; i++) {
    const x = 35 + ((i * 53) % 186);
    const y = (i * 37) % 256;
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(245, 240, 228, 0.42)' : 'rgba(42, 62, 58, 0.25)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 8, y + 18, x - 3, y + 36);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStoneArchBridge(): THREE.Group {
  const bridge = new THREE.Group();
  const stoneMat = createInkToonMaterial(INK_PALETTE.stoneLight);
  const darkStoneMat = createInkToonMaterial(INK_PALETTE.stoneMid);
  const trimMat = createInkToonMaterial(INK_PALETTE.inkDark);

  // Arched deck planks following the exact curve of waypoints (-2.8..2.8, peak 0.62)
  const segments = 11;
  const span = 5.8;
  for (let i = 0; i < segments; i++) {
    const t = (i + 0.5) / segments;
    const x = -span / 2 + t * span;
    const norm = (t - 0.5) * 2; // -1..1
    const y = Math.max(0, (1 - norm * norm) * 0.62);
    const slope = -norm * 0.42;

    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(span / segments + 0.12, 0.24, 2.7),
      i % 2 === 0 ? stoneMat : darkStoneMat
    );
    slab.position.set(x, y - 0.1, 0);
    slab.rotation.z = slope;
    slab.castShadow = true;
    slab.receiveShadow = true;
    addInkOutline(slab, 1.03, true);
    bridge.add(slab);

    // Side stone balustrades & posts
    if (i % 2 === 0 || i === segments - 1) {
      [-1.25, 1.25].forEach((zOff) => {
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.66, 0.22),
          stoneMat
        );
        post.position.set(x, y + 0.3, zOff);
        post.castShadow = true;
        addInkOutline(post, 1.07);
        bridge.add(post);

        const cap = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 7, 6),
          trimMat
        );
        cap.position.set(x, y + 0.68, zOff);
        bridge.add(cap);
      });
    }

    // Railings connecting posts
    [-1.25, 1.25].forEach((zOff) => {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(span / segments + 0.08, 0.1, 0.12),
        darkStoneMat
      );
      rail.position.set(x, y + 0.46, zOff);
      rail.rotation.z = slope;
      bridge.add(rail);
    });
  }

  // Arch support ribs underneath
  [-1.0, 1.0].forEach((zOff) => {
    const archGeo = new THREE.TorusGeometry(2.55, 0.18, 6, 16, Math.PI);
    const arch = new THREE.Mesh(archGeo, darkStoneMat);
    arch.position.set(0, -1.95, zOff);
    addInkOutline(arch, 1.05, true);
    bridge.add(arch);
  });

  return bridge;
}

function createDemonPaifang(): { paifang: THREE.Group; portalRing: THREE.Mesh } {
  const paifang = new THREE.Group();
  const pillarMat = createInkToonMaterial(INK_PALETTE.inkDark);
  const roofMat = createInkToonMaterial(INK_PALETTE.inkDeep);
  const stoneMat = createInkToonMaterial(INK_PALETTE.stoneMid);
  const cinnabarMat = createInkToonMaterial(INK_PALETTE.cinnabar, {
    emissive: INK_PALETTE.cinnabar,
    emissiveIntensity: 0.3,
  });

  // Two weathered stone-and-ink pillars
  [-1.8, 1.8].forEach((x) => {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 0.7), stoneMat);
    base.position.set(x, 0.27, 0);
    base.castShadow = true;
    addInkOutline(base, 1.06);
    paifang.add(base);

    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.24, 4.4, 8),
      pillarMat
    );
    pillar.position.set(x, 2.5, 0);
    pillar.castShadow = true;
    addInkOutline(pillar, 1.07);
    paifang.add(pillar);
  });

  // Upper crossbeams
  const beam1 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.34, 0.4), pillarMat);
  beam1.position.set(0, 4.15, 0);
  beam1.castShadow = true;
  addInkOutline(beam1, 1.05);
  paifang.add(beam1);

  const beam2 = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.26, 0.32), cinnabarMat);
  beam2.position.set(0, 3.62, 0);
  addInkOutline(beam2, 1.06);
  paifang.add(beam2);

  // Upturned curved Paifang roof eaves
  const roofCenter = new THREE.Mesh(
    new THREE.ConeGeometry(1.7, 0.9, 4),
    roofMat
  );
  roofCenter.scale.set(2.3, 1.0, 0.85);
  roofCenter.rotation.y = Math.PI / 4;
  roofCenter.position.set(0, 4.88, 0);
  roofCenter.castShadow = true;
  addInkOutline(roofCenter, 1.04);
  paifang.add(roofCenter);

  // Swirling cinnabar-ink demon rift ring inside the gate
  const portalRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.18, 0.08, 8, 24),
    new THREE.MeshBasicMaterial({
      color: INK_PALETTE.cinnabarBright,
      transparent: true,
      opacity: 0.72,
    })
  );
  portalRing.position.set(0, 1.85, 0);
  paifang.add(portalRing);

  const portalCore = new THREE.Mesh(
    new THREE.CircleGeometry(1.12, 20),
    new THREE.MeshBasicMaterial({
      color: 0x1e181b,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    })
  );
  portalCore.position.set(0, 1.85, 0);
  paifang.add(portalCore);

  return { paifang, portalRing };
}

function createAncientCitadel(): {
  citadel: THREE.Group;
  banner: THREE.Mesh;
  lanterns: THREE.Mesh[];
} {
  const citadel = new THREE.Group();
  const lanterns: THREE.Mesh[] = [];

  const wallMat = createInkToonMaterial(INK_PALETTE.stoneLight);
  const wallDarkMat = createInkToonMaterial(INK_PALETTE.stoneMid);
  const pillarMat = createInkToonMaterial(INK_PALETTE.cinnabar);
  const woodMat = createInkToonMaterial(INK_PALETTE.woodDark);
  const roofMat = createInkToonMaterial(INK_PALETTE.inkDark);
  const goldMat = createInkToonMaterial(INK_PALETTE.ochreGold);

  // Lower fortress bastion walls (left & right of the gate arch)
  [-2.1, 2.1].forEach((x) => {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.6, 3.0), wallMat);
    wing.position.set(x, 1.3, 0);
    wing.castShadow = true;
    wing.receiveShadow = true;
    addInkOutline(wing, 1.03);
    citadel.add(wing);

    // Battlements (女墙垛口)
    for (let m = -0.8; m <= 0.8; m += 0.8) {
      const merlon = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.45, 0.35),
        wallDarkMat
      );
      merlon.position.set(x + m, 2.82, 1.35);
      addInkOutline(merlon, 1.07);
      citadel.add(merlon);
    }
  });

  // Bridge wall above the gate opening
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.05, 3.0), wallMat);
  lintel.position.set(0, 2.08, 0);
  lintel.castShadow = true;
  addInkOutline(lintel, 1.03);
  citadel.add(lintel);

  // Dark inner gate shadow
  const gateVoid = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 1.65, 2.7),
    new THREE.MeshBasicMaterial({ color: 0x17181b })
  );
  gateVoid.position.set(0, 0.82, 0);
  citadel.add(gateVoid);

  // Vermilion plaque above gate
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.52, 0.16), woodMat);
  plaque.position.set(0, 2.2, 1.54);
  addInkOutline(plaque, 1.06);
  citadel.add(plaque);

  const plaqueTrim = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.34, 0.18), goldMat);
  plaqueTrim.position.set(0, 2.2, 1.55);
  citadel.add(plaqueTrim);

  // Upper Pavilion Watchtower (城楼飞檐重檐)
  const hall = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.6, 2.1), woodMat);
  hall.position.set(0, 3.4, 0);
  hall.castShadow = true;
  addInkOutline(hall, 1.03);
  citadel.add(hall);

  // Vermilion pavilion columns
  [-1.9, -0.7, 0.7, 1.9].forEach((x) => {
    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.12, 1.65, 7),
      pillarMat
    );
    col.position.set(x, 3.4, 1.08);
    citadel.add(col);
  });

  // Lower tier sweeping roof
  const lowerRoof = new THREE.Mesh(
    new THREE.ConeGeometry(3.6, 1.05, 4),
    roofMat
  );
  lowerRoof.scale.set(1.38, 1.0, 0.85);
  lowerRoof.rotation.y = Math.PI / 4;
  lowerRoof.position.set(0, 4.65, 0);
  lowerRoof.castShadow = true;
  addInkOutline(lowerRoof, 1.03);
  citadel.add(lowerRoof);

  // Upper tier pavilion & roof (重檐)
  const upperHall = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.95, 1.45), woodMat);
  upperHall.position.set(0, 5.2, 0);
  addInkOutline(upperHall, 1.04);
  citadel.add(upperHall);

  const upperRoof = new THREE.Mesh(
    new THREE.ConeGeometry(2.55, 1.1, 4),
    roofMat
  );
  upperRoof.scale.set(1.35, 1.0, 0.82);
  upperRoof.rotation.y = Math.PI / 4;
  upperRoof.position.set(0, 6.12, 0);
  upperRoof.castShadow = true;
  addInkOutline(upperRoof, 1.04);
  citadel.add(upperRoof);

  // Ridge ornament & finial
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.18, 0.18), goldMat);
  ridge.position.set(0, 6.66, 0);
  citadel.add(ridge);

  // Palace lanterns hanging beside the gate
  [-1.25, 1.25].forEach((x) => {
    const lantern = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xe3563a })
    );
    lantern.scale.set(0.85, 1.15, 0.85);
    lantern.position.set(x, 2.28, 1.62);
    citadel.add(lantern);
    lanterns.push(lantern);
  });

  // Fluttering war banner (旌旗)
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.06, 2.6, 6),
    woodMat
  );
  pole.position.set(-2.55, 4.0, 0.8);
  citadel.add(pole);

  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 1.3, 0.72),
    createInkToonMaterial(INK_PALETTE.cinnabar)
  );
  banner.position.set(-2.55, 4.65, 1.2);
  addInkOutline(banner, 1.08);
  citadel.add(banner);

  return { citadel, banner, lanterns };
}

function createInkMountain(
  radius: number,
  height: number,
  color: number,
  seedIdx: number
): THREE.Group {
  const peakGroup = new THREE.Group();
  const mat = createInkToonMaterial(color, { soft: true });

  const geo = new THREE.ConeGeometry(radius, height, 7, 3);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (y < height * 0.45) {
      const jitter =
        1 + 0.18 * Math.sin(x * 0.7 + seedIdx * 2.1) * Math.cos(z * 0.6 - seedIdx);
      pos.setX(i, x * jitter);
      pos.setZ(i, z * jitter);
    }
  }
  geo.computeVertexNormals();

  const mainPeak = new THREE.Mesh(geo, mat);
  mainPeak.position.y = height / 2;
  addInkOutline(mainPeak, 1.025, true);
  peakGroup.add(mainPeak);

  // Secondary shoulder peak for classic Shan-Shui silhouette
  const subGeo = new THREE.ConeGeometry(radius * 0.62, height * 0.62, 6);
  const subPeak = new THREE.Mesh(subGeo, createInkToonMaterial(color + 0x0b0e0e, { soft: true }));
  subPeak.position.set(
    Math.cos(seedIdx) * radius * 0.55,
    height * 0.31,
    Math.sin(seedIdx) * radius * 0.45
  );
  addInkOutline(subPeak, 1.03, true);
  peakGroup.add(subPeak);

  return peakGroup;
}

function createInkPineTree(seedIdx: number): THREE.Group {
  const pine = new THREE.Group();
  const trunkMat = createInkToonMaterial(INK_PALETTE.inkDark);
  const foliageMat = createInkToonMaterial(
    seedIdx % 2 === 0 ? INK_PALETTE.pineInk : INK_PALETTE.mineralTeal
  );

  // Slightly crooked gnarled trunk
  const lowerTrunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.24, 1.6, 6),
    trunkMat
  );
  lowerTrunk.position.set(0, 0.78, 0);
  lowerTrunk.rotation.z = 0.08 * (seedIdx % 2 === 0 ? 1 : -1);
  lowerTrunk.castShadow = true;
  addInkOutline(lowerTrunk, 1.08);
  pine.add(lowerTrunk);

  const upperTrunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.14, 1.5, 6),
    trunkMat
  );
  upperTrunk.position.set(0.12 * (seedIdx % 2 === 0 ? -1 : 1), 2.1, 0);
  upperTrunk.rotation.z = -0.14 * (seedIdx % 2 === 0 ? 1 : -1);
  upperTrunk.castShadow = true;
  addInkOutline(upperTrunk, 1.08);
  pine.add(upperTrunk);

  // Layered flat cloud-like Chinese pine needle pads (云松枝叶)
  const pads: Array<[number, number, number, number, number]> = [
    [0.0, 2.95, 0.0, 1.35, 0.42],
    [-0.65, 2.35, 0.35, 0.95, 0.34],
    [0.68, 2.1, -0.28, 0.88, 0.32],
    [0.15, 3.32, -0.12, 0.78, 0.3],
  ];
  pads.forEach(([x, y, z, rx, ry]) => {
    const pad = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1, 0),
      foliageMat
    );
    pad.scale.set(rx, ry, rx * 0.88);
    pad.position.set(x, y, z);
    pad.castShadow = true;
    addInkOutline(pad, 1.06, true);
    pine.add(pad);
  });

  return pine;
}

function createBambooCluster(seedIdx: number): THREE.Group {
  const grove = new THREE.Group();
  const stalkMat = createInkToonMaterial(INK_PALETTE.mineralTeal);
  const leafMat = createInkToonMaterial(INK_PALETTE.jadeLight);

  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2 + seedIdx;
    const dist = 0.25 + (i % 3) * 0.28;
    const h = 2.6 + (i % 3) * 0.85;
    const stalk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.06, h, 5),
      stalkMat
    );
    stalk.position.set(Math.cos(angle) * dist, h / 2, Math.sin(angle) * dist);
    stalk.rotation.z = Math.sin(angle) * 0.08;
    stalk.castShadow = true;
    grove.add(stalk);

    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.7, 5), leafMat);
    tuft.position.set(
      Math.cos(angle) * dist,
      h - 0.15,
      Math.sin(angle) * dist
    );
    tuft.rotation.z = Math.sin(angle) * 0.25;
    grove.add(tuft);
  }
  return grove;
}

function createInkRock(seedIdx: number): THREE.Group {
  const g = new THREE.Group();
  const rockMat = createInkToonMaterial(
    seedIdx % 2 === 0 ? INK_PALETTE.inkWash : INK_PALETTE.stoneMid
  );
  const main = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), rockMat);
  main.scale.set(1.2, 0.82, 0.95);
  main.position.y = 0.45;
  main.rotation.set(seedIdx * 0.5, seedIdx * 1.1, 0.2);
  main.castShadow = true;
  main.receiveShadow = true;
  addInkOutline(main, 1.06, true);
  g.add(main);

  const side = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), rockMat);
  side.position.set(0.62, 0.26, 0.3);
  side.castShadow = true;
  addInkOutline(side, 1.07, true);
  g.add(side);
  return g;
}

function createStoneLantern(): { lantern: THREE.Group; glow: THREE.Mesh } {
  const lantern = new THREE.Group();
  const stoneMat = createInkToonMaterial(INK_PALETTE.stoneLight);
  const capMat = createInkToonMaterial(INK_PALETTE.inkDark);

  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.16, 1.1, 6),
    stoneMat
  );
  post.position.y = 0.55;
  post.castShadow = true;
  addInkOutline(post, 1.08);
  lantern.add(post);

  const glow = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.28, 0.24),
    new THREE.MeshBasicMaterial({ color: 0xe66a45 })
  );
  glow.position.y = 1.24;
  lantern.add(glow);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.28, 6), capMat);
  roof.position.y = 1.5;
  addInkOutline(roof, 1.07);
  lantern.add(roof);

  return { lantern, glow };
}
