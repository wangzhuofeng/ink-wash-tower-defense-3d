import * as THREE from 'three';

/**
 * Traditional Chinese Ink-Wash Painting (水墨丹青) palette & materials.
 */
export const INK_PALETTE = {
  paperBg: 0xebe3d2,
  paperWarm: 0xf2ebdc,
  paperShadow: 0xd5cbb6,
  inkDeep: 0x16181a,
  inkDark: 0x262a2e,
  inkMedium: 0x454b52,
  inkWash: 0x767d84,
  inkMist: 0xb5b9bc,
  cinnabar: 0xb83a28, // 朱砂红
  cinnabarBright: 0xd94b34,
  mineralTeal: 0x3b6660, // 石青/青绿
  pineInk: 0x2b453d,
  jadeLight: 0x6f968a,
  ochreGold: 0xb68b46, // 泥金/赭石
  woodDark: 0x3c2c22,
  woodWarm: 0x694832,
  stoneLight: 0xc4beb1,
  stoneMid: 0x8e8a80,
  riverInk: 0x8da09b,
};

let sharedGradientMap: THREE.DataTexture | null = null;
let sharedSoftGradientMap: THREE.DataTexture | null = null;
let sharedOutlineMat: THREE.MeshBasicMaterial | null = null;
let sharedSoftOutlineMat: THREE.MeshBasicMaterial | null = null;

/**
 * 4-step quantized ink-wash cel-shading ramp for MeshToonMaterial.
 */
export function getInkGradientMap(): THREE.DataTexture {
  if (sharedGradientMap) return sharedGradientMap;
  const data = new Uint8Array([
    68, 68, 68, 255,
    138, 138, 138, 255,
    208, 208, 208, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sharedGradientMap = tex;
  return tex;
}

/**
 * Slightly softer 5-step wash ramp for terrain & mountains.
 */
export function getSoftWashGradientMap(): THREE.DataTexture {
  if (sharedSoftGradientMap) return sharedSoftGradientMap;
  const data = new Uint8Array([
    88, 88, 88, 255,
    136, 136, 136, 255,
    182, 182, 182, 255,
    224, 224, 224, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 5, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sharedSoftGradientMap = tex;
  return tex;
}

export function getInkOutlineMaterial(soft = false): THREE.MeshBasicMaterial {
  if (soft) {
    if (!sharedSoftOutlineMat) {
      sharedSoftOutlineMat = new THREE.MeshBasicMaterial({
        color: 0x3b4046,
        side: THREE.BackSide,
      });
    }
    return sharedSoftOutlineMat;
  }
  if (!sharedOutlineMat) {
    sharedOutlineMat = new THREE.MeshBasicMaterial({
      color: INK_PALETTE.inkDeep,
      side: THREE.BackSide,
    });
  }
  return sharedOutlineMat;
}

export function createInkToonMaterial(
  color: number,
  options?: {
    map?: THREE.Texture;
    emissive?: number;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
    soft?: boolean;
  }
): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: options?.soft ? getSoftWashGradientMap() : getInkGradientMap(),
    map: options?.map,
    emissive: options?.emissive ?? 0x000000,
    emissiveIntensity: options?.emissiveIntensity ?? 0,
    transparent: options?.transparent ?? false,
    opacity: options?.opacity ?? 1,
    side: options?.side ?? THREE.FrontSide,
  });
}

/**
 * Adds a calligraphic inverted-hull ink stroke around a mesh.
 */
export function addInkOutline(
  mesh: THREE.Mesh,
  thickness = 1.045,
  soft = false
): THREE.Mesh {
  const outline = new THREE.Mesh(mesh.geometry, getInkOutlineMaterial(soft));
  outline.scale.setScalar(thickness);
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.userData.isOutline = true;
  mesh.add(outline);
  return outline;
}

/**
 * Computes the ink river centerline X at a given world Z.
 */
export function getRiverCenterX(z: number): number {
  // Curves smoothly from west-north (-3.1 at z=-10) through (0 at z=6) to east-south (+2.8 at z=20)
  return Math.sin((z - 6) * 0.085) * 2.8 + (z - 6) * 0.14;
}

/**
 * Generates a high-resolution procedural Xuan-paper (宣纸) landscape ground texture
 * with watercolor ink washes, winding mountain road brush strokes, and misty river bed.
 */
export function createGroundInkTexture(
  worldSize: number,
  waypoints: Array<{ x: number; z: number }>
): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const toPxX = (x: number) => ((x + worldSize / 2) / worldSize) * size;
  const toPxY = (z: number) => ((z + worldSize / 2) / worldSize) * size;

  // 1. Base warm Xuan-paper tone
  const bgGrad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.48,
    size * 0.08,
    size * 0.5,
    size * 0.5,
    size * 0.62
  );
  bgGrad.addColorStop(0, '#eee7d6');
  bgGrad.addColorStop(0.55, '#e3dac5');
  bgGrad.addColorStop(1, '#cfc6b1');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  // 2. Subtle rice-paper fibers & mineral wash clouds (山水晕染)
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 42; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const r = 45 + rand() * 140;
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
    const isTeal = rand() > 0.55;
    if (isTeal) {
      g.addColorStop(0, 'rgba(84, 118, 108, 0.11)');
      g.addColorStop(0.6, 'rgba(84, 118, 108, 0.04)');
      g.addColorStop(1, 'rgba(84, 118, 108, 0)');
    } else {
      g.addColorStop(0, 'rgba(55, 60, 66, 0.09)');
      g.addColorStop(0.65, 'rgba(55, 60, 66, 0.03)');
      g.addColorStop(1, 'rgba(55, 60, 66, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine paper fiber speckles
  for (let i = 0; i < 2600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 2 + rand() * 7;
    const ang = rand() * Math.PI;
    ctx.strokeStyle =
      rand() > 0.5 ? 'rgba(90, 82, 68, 0.07)' : 'rgba(255, 250, 240, 0.14)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // 3. Soft ink bank wash around the river channel
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let z = -worldSize / 2; z <= worldSize / 2; z += 0.8) {
    const x = getRiverCenterX(z);
    if (z === -worldSize / 2) ctx.moveTo(toPxX(x), toPxY(z));
    else ctx.lineTo(toPxX(x), toPxY(z));
  }
  ctx.strokeStyle = 'rgba(62, 88, 84, 0.24)';
  ctx.lineWidth = (5.4 / worldSize) * size;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(34, 52, 50, 0.34)';
  ctx.lineWidth = (3.4 / worldSize) * size;
  ctx.stroke();
  ctx.restore();

  // 4. Ink-brushed mountain path (古道石径)
  const drawPathStroke = (widthUnits: number, color: string, dashed = false) => {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (dashed) ctx.setLineDash([8, 10]);
    ctx.beginPath();
    waypoints.forEach((p, idx) => {
      const px = toPxX(p.x);
      const py = toPxY(p.z);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = (widthUnits / worldSize) * size;
    ctx.stroke();
    ctx.restore();
  };

  // Outer wet ink halo
  drawPathStroke(3.45, 'rgba(38, 42, 46, 0.22)');
  // Crisp brush border
  drawPathStroke(2.75, 'rgba(28, 32, 36, 0.65)');
  // Warm stone-parchment road surface
  drawPathStroke(2.32, '#d9cfba');
  // Inner dry-brush texture wash
  drawPathStroke(1.9, 'rgba(176, 164, 142, 0.55)');
  // Subtle paving stone center accent
  drawPathStroke(0.18, 'rgba(65, 62, 55, 0.25)', true);

  // 5. Individual flagstones along the path for ancient road charm
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(2, Math.floor(dist * 1.1));
    const angle = Math.atan2(b.z - a.z, b.x - a.x);
    for (let s = 0; s < steps; s++) {
      const t = (s + 0.5) / steps;
      const wx = a.x + (b.x - a.x) * t;
      const wz = a.z + (b.z - a.z) * t;
      // Skip stones directly over river center (bridge sits above)
      if (Math.abs(wx - getRiverCenterX(wz)) < 1.9 && Math.abs(wz - 6) < 2) continue;
      const px = toPxX(wx + (rand() - 0.5) * 0.45);
      const py = toPxY(wz + (rand() - 0.5) * 0.45);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(angle + (rand() - 0.5) * 0.3);
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(92, 88, 78, 0.16)' : 'rgba(246, 240, 226, 0.35)';
      ctx.strokeStyle = 'rgba(42, 46, 50, 0.18)';
      ctx.lineWidth = 1;
      const rw = 8 + rand() * 8;
      const rh = 5 + rand() * 5;
      ctx.fillRect(-rw / 2, -rh / 2, rw, rh);
      ctx.strokeRect(-rw / 2, -rh / 2, rw, rh);
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an ink-wash mountain painting backdrop texture for the sky dome.
 */
export function createInkSkyTexture(): THREE.CanvasTexture {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Warm rice-paper sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
  skyGrad.addColorStop(0.0, '#d8d2c3');
  skyGrad.addColorStop(0.32, '#e8e0ce');
  skyGrad.addColorStop(0.54, '#f1ead9');
  skyGrad.addColorStop(0.7, '#e6ddca');
  skyGrad.addColorStop(1.0, '#d4cab6');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle vermilion ink sun / moon halo in the upper sky
  const sunX = width * 0.72;
  const sunY = height * 0.25;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 85);
  sunGlow.addColorStop(0, 'rgba(198, 72, 52, 0.55)');
  sunGlow.addColorStop(0.32, 'rgba(198, 72, 52, 0.22)');
  sunGlow.addColorStop(1, 'rgba(198, 72, 52, 0)');
  ctx.fillStyle = sunGlow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 85, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(192, 66, 46, 0.65)';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 24, 0, Math.PI * 2);
  ctx.fill();

  // Layered distant ink-wash mountain silhouettes (远山如黛)
  const drawMountainRange = (
    baseY: number,
    amp: number,
    freq1: number,
    freq2: number,
    phase: number,
    topColor: string,
    bottomColor: string
  ) => {
    const grad = ctx.createLinearGradient(0, baseY - amp, 0, baseY + 80);
    grad.addColorStop(0, topColor);
    grad.addColorStop(0.65, bottomColor);
    grad.addColorStop(1, 'rgba(235, 227, 210, 0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 4) {
      const t = (x / width) * Math.PI * 2;
      const h =
        Math.abs(Math.sin(t * freq1 + phase)) * amp * 0.65 +
        Math.sin(t * freq2 + phase * 1.7) * amp * 0.3 +
        Math.cos(t * (freq2 * 2) - phase) * amp * 0.14;
      ctx.lineTo(x, baseY - h);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
  };

  drawMountainRange(
    height * 0.54,
    82,
    2,
    5,
    0.4,
    'rgba(105, 118, 116, 0.34)',
    'rgba(160, 166, 160, 0.08)'
  );
  drawMountainRange(
    height * 0.56,
    56,
    3,
    7,
    2.1,
    'rgba(72, 84, 86, 0.38)',
    'rgba(145, 150, 145, 0.06)'
  );

  // Soft ink clouds / mist ribbons
  for (let i = 0; i < 16; i++) {
    const cx = (i / 16) * width + Math.sin(i * 3) * 35;
    const cy = height * (0.28 + (i % 4) * 0.06);
    const rw = 70 + (i % 3) * 45;
    const rh = 12 + (i % 2) * 8;
    const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rw);
    cg.addColorStop(0, 'rgba(248, 243, 232, 0.48)');
    cg.addColorStop(1, 'rgba(248, 243, 232, 0)');
    ctx.fillStyle = cg;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, rh / rw);
    ctx.beginPath();
    ctx.arc(0, 0, rw, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an octagonal ancient Bagua/Ink-circle texture for tower build pads.
 */
export function createBuildPadTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Warm stone base circle
  ctx.fillStyle = '#ddd3be';
  ctx.beginPath();
  ctx.arc(c, c, 114, 0, Math.PI * 2);
  ctx.fill();

  // Outer ink brush ring
  ctx.strokeStyle = '#25292d';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(c, c, 108, 0, Math.PI * 2);
  ctx.stroke();

  // Inner concentric ring
  ctx.strokeStyle = 'rgba(42, 46, 52, 0.65)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(c, c, 84, 0, Math.PI * 2);
  ctx.stroke();

  // 8 compass / Bagua-inspired stone ticks
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(ang);
    ctx.strokeStyle = '#383d42';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(88, 0);
    ctx.lineTo(103, 0);
    ctx.stroke();
    ctx.restore();
  }

  // Subtle vermilion seal mark in center ("阵")
  ctx.strokeStyle = 'rgba(184, 58, 40, 0.72)';
  ctx.lineWidth = 4;
  ctx.strokeRect(c - 26, c - 26, 52, 52);

  ctx.fillStyle = 'rgba(184, 58, 40, 0.78)';
  ctx.font = 'bold 34px "Songti SC", "STSong", "Noto Serif SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('阵', c, c + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
