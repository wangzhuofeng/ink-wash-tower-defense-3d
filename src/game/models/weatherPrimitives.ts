import * as THREE from 'three';
import { InterpolatedAtmosphere } from '../atmosphere';
import { createInkSkyTexture } from '../inkMaterials';
import { GraphicsQuality } from '../types';

export interface WeatherLayer {
  skyMat: THREE.MeshBasicMaterial;
  update: (
    time: number,
    dt: number,
    atmo: InterpolatedAtmosphere,
    quality: GraphicsQuality
  ) => void;
}

/**
 * Shared ink-wash sky dome, nocturnal pale moon, slanted 3D rain streaks,
 * and optional water-surface raindrop ripples for any stage environment.
 */
export function attachWeatherLayer(
  group: THREE.Group,
  options?: {
    rippleBounds?: { minX: number; maxX: number; minZ: number; maxZ: number; y: number };
  }
): WeatherLayer {
  // 1. Sky Dome
  const skyMat = new THREE.MeshBasicMaterial({
    map: createInkSkyTexture(),
    side: THREE.BackSide,
    fog: false,
  });
  group.add(new THREE.Mesh(new THREE.SphereGeometry(130, 32, 20), skyMat));

  // 2. Nocturnal Ink-Wash Pale Moon (孤月)
  const moonGroup = new THREE.Group();
  moonGroup.position.set(-46, 44, -74);
  moonGroup.lookAt(0, 4, 0);
  const moonCoreMat = new THREE.MeshBasicMaterial({
    color: 0xf7efd8,
    transparent: true,
    opacity: 0,
    fog: false,
  });
  moonGroup.add(new THREE.Mesh(new THREE.CircleGeometry(7.0, 32), moonCoreMat));
  const moonHaloMat = new THREE.MeshBasicMaterial({
    color: 0xc9d9e8,
    transparent: true,
    opacity: 0,
    fog: false,
  });
  const moonHalo = new THREE.Mesh(new THREE.RingGeometry(7.0, 12.6, 32), moonHaloMat);
  moonHalo.position.z = -0.1;
  moonGroup.add(moonHalo);
  group.add(moonGroup);

  // 3. 3D Slanted Ink Rain Streaks
  const rainCount = 300;
  const rainCoords = new Float32Array(rainCount * 6);
  const rainOrigins: Array<{ x: number; y: number; z: number; speed: number }> = [];
  for (let i = 0; i < rainCount; i++) {
    const x = (Math.random() - 0.5) * 56;
    const y = Math.random() * 25;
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

  // 4. Optional Water Surface Raindrop Ripples
  const rb = options?.rippleBounds;
  const rippleCount = rb ? 18 : 0;
  const rippleGeo = new THREE.RingGeometry(0.15, 0.23, 18);
  const ripples: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    phase: number;
    speed: number;
  }> = [];
  if (rb) {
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
      mesh.position.set(
        rb.minX + Math.random() * (rb.maxX - rb.minX),
        rb.y,
        rb.minZ + Math.random() * (rb.maxZ - rb.minZ)
      );
      mesh.visible = false;
      group.add(mesh);
      ripples.push({ mesh, mat, phase: Math.random(), speed: 0.72 + Math.random() * 0.55 });
    }
  }

  const update = (
    _time: number,
    dt: number,
    atmo: InterpolatedAtmosphere,
    quality: GraphicsQuality
  ) => {
    skyMat.color.copy(atmo.skyTint);

    moonGroup.visible = atmo.moonOpacity > 0.01;
    if (moonGroup.visible) {
      moonCoreMat.opacity = atmo.moonOpacity * 0.94;
      moonHaloMat.opacity = atmo.moonOpacity * 0.25;
    }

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
          r.y = 22 + Math.random() * 5;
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

    if (rb) {
      const activeRipples = quality === 'smooth' ? 9 : rippleCount;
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
            rb.minX + Math.random() * (rb.maxX - rb.minX),
            rb.y,
            rb.minZ + Math.random() * (rb.maxZ - rb.minZ)
          );
        }
        rp.mesh.scale.setScalar(0.35 + rp.phase * 2.5);
        rp.mat.opacity = atmo.rainIntensity * 0.56 * (1 - rp.phase);
      }
    }
  };

  return { skyMat, update };
}
