import * as THREE from 'three';
import { INK_PALETTE } from './inkMaterials';
import { GraphicsQuality } from './types';

interface InkParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  rotSpeed: number;
  initialScale: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxRadius: number;
}

interface BloodStain {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  baseOpacity: number;
}

interface LightningArc {
  group: THREE.Group;
  materials: THREE.Material[];
  life: number;
  maxLife: number;
}

/**
 * Manages ink-wash visual effects:
 * - Ink-splatter death puffs (水墨消散)
 * - Cinnabar-ink AoE cannon shockwaves (震天雷水墨冲击波)
 * - Jade frost bursts & calligraphic chain-lightning bolts
 * - Arrow hit sparks & crimson bleeding droplets / ground blood stains
 * - Drifting ambient ink-blossom / mist motes across the mountain valley
 */
export class InkEffectsManager {
  private readonly group = new THREE.Group();
  private readonly particles: InkParticle[] = [];
  private readonly rings: ShockwaveRing[] = [];
  private readonly stains: BloodStain[] = [];
  private readonly arcs: LightningArc[] = [];
  private readonly ambientMotes: THREE.Points;
  private readonly ambientPositions: Float32Array;
  private readonly ambientCount = 90;
  private quality: GraphicsQuality = 'high';

  private readonly puffGeo = new THREE.DodecahedronGeometry(0.18, 0);
  private readonly ringGeo = new THREE.RingGeometry(0.75, 1.0, 28);
  private readonly stainGeo = new THREE.CircleGeometry(0.28, 10);

  constructor(scene: THREE.Scene) {
    scene.add(this.group);

    // Subtle drifting ink petals & mountain mist motes
    this.ambientPositions = new Float32Array(this.ambientCount * 3);
    for (let i = 0; i < this.ambientCount; i++) {
      this.ambientPositions[i * 3] = (Math.random() - 0.5) * 52;
      this.ambientPositions[i * 3 + 1] = 1.2 + Math.random() * 11;
      this.ambientPositions[i * 3 + 2] = (Math.random() - 0.5) * 40;
    }
    const ptsGeo = new THREE.BufferGeometry();
    ptsGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.ambientPositions, 3)
    );
    const ptsMat = new THREE.PointsMaterial({
      color: 0x3b4046,
      size: 0.22,
      transparent: true,
      opacity: 0.36,
    });
    this.ambientMotes = new THREE.Points(ptsGeo, ptsMat);
    this.group.add(this.ambientMotes);
  }

  public setAtmosphereMotes(color: THREE.Color, quality: GraphicsQuality): void {
    this.quality = quality;
    const mat = this.ambientMotes.material as THREE.PointsMaterial;
    mat.color.copy(color);
    const activeCount = quality === 'smooth' ? 40 : this.ambientCount;
    this.ambientMotes.geometry.setDrawRange(0, activeCount);
  }

  spawnMuzzleFlash(
    pos: THREE.Vector3,
    kind: 'arrow' | 'cannon' | 'frost' | 'lightning' | 'fire',
    level = 1
  ): void {
    if (kind === 'arrow') {
      if (level < 2) return;
      const color = level >= 3 ? INK_PALETTE.ochreGold : INK_PALETTE.paperWarm;
      this.spawnBurst(pos, 3 + Math.min(level, 4), color, 1.8, 0.22, 0.42);
      return;
    }
    if (kind === 'frost') {
      this.spawnBurst(pos, 5 + Math.min(level, 4), 0x8ce6de, 2.2, 0.3, 0.55);
      return;
    }
    if (kind === 'lightning') {
      this.spawnBurst(pos, 6 + Math.min(level * 2, 6), 0xffe07d, 3.0, 0.26, 0.58);
      return;
    }
    if (kind === 'fire') {
      this.spawnBurst(pos, 6 + Math.min(level, 5), 0xff6e28, 2.6, 0.32, 0.62);
      this.spawnBurst(pos, 4, 0xffd066, 2.0, 0.26, 0.48);
      return;
    }
    const power = 1 + Math.min(level - 1, 5) * 0.16;
    this.spawnBurst(
      pos,
      6 + Math.min(level * 2, 8),
      INK_PALETTE.cinnabarBright,
      3.2 * power,
      0.28,
      0.65 * power
    );
    this.spawnBurst(pos, 5, INK_PALETTE.inkWash, 2.2, 0.38, 0.78 * power);
  }

  spawnFrostBurst(pos: THREE.Vector3, radius: number, level = 1): void {
    const boost = 1 + Math.min(level - 1, 4) * 0.12;
    this.spawnBurst(pos, Math.round(9 * boost), 0x9cf0e8, 3.0 * boost, 0.48, 0.85 * boost);
    this.spawnBurst(pos, 6, INK_PALETTE.mineralTeal, 2.2, 0.52, 0.92 * boost);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x62c4bc,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, Math.max(0.16, pos.y + 0.07), pos.z);
    ring.scale.setScalar(0.2);
    this.group.add(ring);

    this.rings.push({
      mesh: ring,
      life: 0,
      maxLife: 0.46,
      maxRadius: radius,
    });
  }

  /**
   * Renders crackling calligraphic ink-gold 3D lightning bolts jumping across a chain of points.
   */
  spawnLightningChain(points: THREE.Vector3[], level = 1): void {
    if (points.length < 2) return;
    const arcGroup = new THREE.Group();
    const materials: THREE.Material[] = [];

    const coreThickness = 0.055 + Math.min(level - 1, 5) * 0.015;
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xfff3b0,
      transparent: true,
      opacity: 0.96,
    });
    const outerMat = new THREE.MeshBasicMaterial({
      color: level >= 3 ? INK_PALETTE.cinnabarBright : 0xd99b26,
      transparent: true,
      opacity: 0.65,
    });
    materials.push(coreMat, outerMat);

    const up = new THREE.Vector3(0, 1, 0);

    for (let s = 0; s < points.length - 1; s++) {
      const start = points[s];
      const end = points[s + 1];
      const segCount = 6;
      const nodes: THREE.Vector3[] = [start.clone()];

      for (let k = 1; k < segCount; k++) {
        const t = k / segCount;
        const pt = new THREE.Vector3().lerpVectors(start, end, t);
        const jitter = 0.42 + (level >= 3 ? 0.14 : 0);
        pt.x += (Math.random() - 0.5) * jitter;
        pt.y += (Math.random() - 0.35) * jitter;
        pt.z += (Math.random() - 0.5) * jitter;
        nodes.push(pt);
      }
      nodes.push(end.clone());

      for (let k = 0; k < nodes.length - 1; k++) {
        const a = nodes[k];
        const b = nodes[k + 1];
        const diff = new THREE.Vector3().subVectors(b, a);
        const len = diff.length();
        if (len < 0.001) continue;

        const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
        const quat = new THREE.Quaternion().setFromUnitVectors(
          up,
          diff.clone().normalize()
        );

        const coreGeo = new THREE.CylinderGeometry(coreThickness, coreThickness, len, 5);
        const coreMesh = new THREE.Mesh(coreGeo, coreMat);
        coreMesh.position.copy(mid);
        coreMesh.quaternion.copy(quat);
        arcGroup.add(coreMesh);

        const glowGeo = new THREE.CylinderGeometry(
          coreThickness * 2.1,
          coreThickness * 2.1,
          len,
          5
        );
        const glowMesh = new THREE.Mesh(glowGeo, outerMat);
        glowMesh.position.copy(mid);
        glowMesh.quaternion.copy(quat);
        arcGroup.add(glowMesh);
      }

      // Spark burst on every struck enemy along the chain
      this.spawnBurst(end, 5 + Math.min(level, 4), 0xffe07d, 3.2, 0.3, 0.62);
      this.spawnBurst(end, 3, INK_PALETTE.inkDeep, 2.4, 0.32, 0.52);
    }

    this.group.add(arcGroup);
    this.arcs.push({
      group: arcGroup,
      materials,
      life: 0,
      maxLife: 0.24,
    });
  }

  spawnArrowImpact(pos: THREE.Vector3, level = 1): void {
    const count = 5 + Math.min(level - 1, 4) * 2;
    const scale = 0.62 + Math.min(level - 1, 5) * 0.1;
    this.spawnBurst(pos, count, INK_PALETTE.inkDeep, 2.5, 0.34, scale);
    if (level >= 2) {
      this.spawnBurst(
        pos,
        2 + Math.min(level - 1, 3),
        level >= 3 ? INK_PALETTE.ochreGold : INK_PALETTE.cinnabarBright,
        2.9,
        0.28,
        scale * 0.82
      );
    }
  }

  spawnCannonExplosion(pos: THREE.Vector3, radius: number, level = 1): void {
    const boost = 1 + Math.min(level - 1, 5) * 0.14;
    // Ink & cinnabar fiery droplets
    this.spawnBurst(
      pos,
      Math.round(11 * boost),
      INK_PALETTE.cinnabarBright,
      4.6 * boost,
      0.52,
      1.05 * boost
    );
    this.spawnBurst(
      pos,
      Math.round(8 * boost),
      INK_PALETTE.inkDeep,
      3.5 * boost,
      0.62,
      1.25 * boost
    );
    if (level >= 3) {
      this.spawnBurst(pos, 6, INK_PALETTE.ochreGold, 4.2, 0.48, 0.85 * boost);
    }

    // Expanding ink-brush shockwave ring on the ground
    const ringMat = new THREE.MeshBasicMaterial({
      color: INK_PALETTE.cinnabar,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, Math.max(0.18, pos.y + 0.08), pos.z);
    ring.scale.setScalar(0.2);
    this.group.add(ring);

    this.rings.push({
      mesh: ring,
      life: 0,
      maxLife: 0.45,
      maxRadius: radius,
    });

    // Secondary outer black ink ring
    const inkRingMat = new THREE.MeshBasicMaterial({
      color: INK_PALETTE.inkDeep,
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide,
    });
    const inkRing = new THREE.Mesh(this.ringGeo, inkRingMat);
    inkRing.rotation.x = -Math.PI / 2;
    inkRing.position.set(pos.x, Math.max(0.15, pos.y + 0.05), pos.z);
    inkRing.scale.setScalar(0.15);
    this.group.add(inkRing);

    this.rings.push({
      mesh: inkRing,
      life: 0,
      maxLife: 0.55,
      maxRadius: radius * 1.12,
    });
  }

  spawnFireBurst(pos: THREE.Vector3, radius: number, level = 1): void {
    const boost = 1 + Math.min(level - 1, 4) * 0.14;
    this.spawnBurst(pos, Math.round(10 * boost), 0xff5a22, 3.6 * boost, 0.5, 0.92 * boost);
    this.spawnBurst(pos, Math.round(6 * boost), 0xffc652, 2.8 * boost, 0.42, 0.72 * boost);
    this.spawnBurst(pos, 5, INK_PALETTE.inkDeep, 2.2, 0.56, 0.85 * boost);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff6b26,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, Math.max(0.16, pos.y + 0.08), pos.z);
    ring.scale.setScalar(0.2);
    this.group.add(ring);

    this.rings.push({
      mesh: ring,
      life: 0,
      maxLife: 0.46,
      maxRadius: radius,
    });
  }

  spawnBurnEmber(pos: THREE.Vector3, isHeavy = false): void {
    this.spawnBurst(
      pos,
      isHeavy ? 3 : 2,
      Math.random() > 0.4 ? 0xff6a24 : 0xffcc55,
      1.8,
      0.34,
      isHeavy ? 0.62 : 0.44
    );
  }

  spawnShockCrackle(pos: THREE.Vector3, isPrimary = false): void {
    const count = isPrimary ? 3 : 2;
    this.spawnBurst(
      pos,
      count,
      Math.random() > 0.4 ? 0xfff5b0 : 0x8ce8ff,
      2.6,
      0.22,
      isPrimary ? 0.55 : 0.42
    );
  }

  spawnBleedTriggerBurst(pos: THREE.Vector3, isHeavy = false): void {
    const count = isHeavy ? 14 : 9;
    this.spawnBurst(pos, count, 0xc81a18, 2.8, 0.48, isHeavy ? 0.95 : 0.72);
    this.spawnBurst(
      pos,
      Math.ceil(count / 2),
      0x7d1012,
      2.1,
      0.52,
      isHeavy ? 0.85 : 0.62
    );
  }

  spawnBloodDrip(
    bodyPos: THREE.Vector3,
    groundY: number,
    isHeavy = false
  ): void {
    // Falling crimson droplets from torso
    const dropCount = isHeavy ? 3 : 2;
    for (let i = 0; i < dropCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i === 0 ? 0xc91b18 : 0x8c1114,
        transparent: true,
        opacity: 0.92,
      });
      const mesh = new THREE.Mesh(this.puffGeo, mat);
      mesh.position.set(
        bodyPos.x + (Math.random() - 0.5) * (isHeavy ? 0.65 : 0.4),
        bodyPos.y + (Math.random() - 0.5) * 0.25,
        bodyPos.z + (Math.random() - 0.5) * (isHeavy ? 0.65 : 0.4)
      );
      const s = (isHeavy ? 0.68 : 0.48) * (0.75 + Math.random() * 0.45);
      mesh.scale.set(s * 0.8, s * 1.25, s * 0.8);
      this.group.add(mesh);

      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 0.9,
          0.35 + Math.random() * 0.55,
          (Math.random() - 0.5) * 0.9
        ),
        life: 0,
        maxLife: 0.42 + Math.random() * 0.18,
        rotSpeed: (Math.random() - 0.5) * 4,
        initialScale: s,
      });
    }

    // Lingering cinnabar-ink blood stain on the road behind the limping enemy
    if (this.stains.length < 75) {
      const baseOpacity = 0.52 + Math.random() * 0.16;
      const stainMat = new THREE.MeshBasicMaterial({
        color: Math.random() > 0.35 ? 0x9c1416 : 0xb8221e,
        transparent: true,
        opacity: baseOpacity,
        depthWrite: false,
      });
      const stain = new THREE.Mesh(this.stainGeo, stainMat);
      stain.rotation.x = -Math.PI / 2;
      stain.rotation.z = Math.random() * Math.PI * 2;
      stain.position.set(
        bodyPos.x + (Math.random() - 0.5) * 0.42,
        groundY + 0.045,
        bodyPos.z + (Math.random() - 0.5) * 0.42
      );
      const scale = (isHeavy ? 1.25 : 0.85) * (0.7 + Math.random() * 0.55);
      stain.scale.set(scale, scale * (0.72 + Math.random() * 0.45), 1);
      this.group.add(stain);

      this.stains.push({
        mesh: stain,
        life: 0,
        maxLife: 3.4,
        baseOpacity,
      });
    }
  }

  spawnEnemyDeath(pos: THREE.Vector3, isHeavy = false): void {
    const count = isHeavy ? 22 : 12;
    this.spawnBurst(pos, count, INK_PALETTE.inkDeep, 3.5, 0.72, isHeavy ? 1.5 : 1.0);
    this.spawnBurst(
      pos,
      Math.floor(count / 2),
      INK_PALETTE.cinnabar,
      2.6,
      0.58,
      isHeavy ? 1.1 : 0.75
    );
  }

  spawnBuildFlourish(pos: THREE.Vector3): void {
    this.spawnBurst(pos, 10, INK_PALETTE.ochreGold, 2.8, 0.55, 0.85);
    const ringMat = new THREE.MeshBasicMaterial({
      color: INK_PALETTE.ochreGold,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, pos.y + 0.28, pos.z);
    this.group.add(ring);
    this.rings.push({ mesh: ring, life: 0, maxLife: 0.5, maxRadius: 2.3 });
  }

  /**
   * Stratagem 1: 天降墨雨 (Ink Rain Barrage AoE burst + icy teal shockwave)
   */
  spawnInkRainStrike(pos: THREE.Vector3, radius: number): void {
    for (let k = 0; k < 14; k++) {
      const ang = (k / 14) * Math.PI * 2;
      const r = Math.random() * radius * 0.82;
      const dropPos = new THREE.Vector3(
        pos.x + Math.cos(ang) * r,
        pos.y + 2.4 + Math.random() * 4.5,
        pos.z + Math.sin(ang) * r
      );
      this.spawnBurst(dropPos, 3, k % 2 === 0 ? 0x62d8cf : INK_PALETTE.inkDeep, 3.8, 0.58, 0.85);
    }
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x52c7be,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, pos.y + 0.22, pos.z);
    this.group.add(ring);
    this.rings.push({ mesh: ring, life: 0, maxLife: 0.65, maxRadius: radius });

    const innerRingMat = new THREE.MeshBasicMaterial({
      color: INK_PALETTE.inkDeep,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    const innerRing = new THREE.Mesh(this.ringGeo, innerRingMat);
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.set(pos.x, pos.y + 0.18, pos.z);
    this.group.add(innerRing);
    this.rings.push({ mesh: innerRing, life: 0, maxLife: 0.72, maxRadius: radius * 0.75 });
  }

  /**
   * Boss Roar / War Drums / Fortify shockwave ring at any 3D position
   */
  spawnPulseRing(pos: THREE.Vector3, radius: number, color: number): void {
    this.spawnBurst(pos, 10, color, 3.4, 0.5, 0.9);
    const ringMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, pos.y + 0.25, pos.z);
    this.group.add(ring);
    this.rings.push({ mesh: ring, life: 0, maxLife: 0.58, maxRadius: radius });
  }

  private spawnBurst(
    origin: THREE.Vector3,
    count: number,
    color: number,
    speed: number,
    maxLife: number,
    scale: number
  ): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.9,
      });
      const mesh = new THREE.Mesh(this.puffGeo, mat);
      mesh.position.copy(origin);
      const s = scale * (0.55 + Math.random() * 0.75);
      mesh.scale.setScalar(s);
      this.group.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const horiz = (0.35 + Math.random() * 0.65) * speed;
      const vel = new THREE.Vector3(
        Math.cos(angle) * horiz,
        1.2 + Math.random() * speed * 0.85,
        Math.sin(angle) * horiz
      );

      this.particles.push({
        mesh,
        vel,
        life: 0,
        maxLife: maxLife * (0.75 + Math.random() * 0.45),
        rotSpeed: (Math.random() - 0.5) * 6,
        initialScale: s,
      });
    }
  }

  update(dt: number, elapsed: number): void {
    // Update burst particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.group.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      const t = p.life / p.maxLife;
      p.vel.y -= 6.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.mesh.position.y < 0.08) {
        p.mesh.position.y = 0.08;
        p.vel.y *= -0.25;
      }
      p.mesh.rotation.x += p.rotSpeed * dt;
      p.mesh.rotation.y += p.rotSpeed * dt;
      p.mesh.scale.setScalar(p.initialScale * (1 - t * 0.85));
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.92 * (1 - t);
    }

    // Update shockwave rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life += dt;
      if (r.life >= r.maxLife) {
        this.group.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const t = r.life / r.maxLife;
      const easeOut = 1 - Math.pow(1 - t, 2.2);
      r.mesh.scale.setScalar(0.2 + easeOut * r.maxRadius);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.82 * (1 - t);
    }

    // Fade lingering crimson ink blood stains on the ground
    for (let i = this.stains.length - 1; i >= 0; i--) {
      const st = this.stains[i];
      st.life += dt;
      if (st.life >= st.maxLife) {
        this.group.remove(st.mesh);
        (st.mesh.material as THREE.Material).dispose();
        this.stains.splice(i, 1);
        continue;
      }
      const t = st.life / st.maxLife;
      const fade = t < 0.55 ? 1 : 1 - (t - 0.55) / 0.45;
      (st.mesh.material as THREE.MeshBasicMaterial).opacity =
        st.baseOpacity * fade;
    }

    // Fade 3D lightning chain arcs
    for (let i = this.arcs.length - 1; i >= 0; i--) {
      const arc = this.arcs[i];
      arc.life += dt;
      if (arc.life >= arc.maxLife) {
        this.disposeArc(arc);
        this.arcs.splice(i, 1);
        continue;
      }
      const alpha = 1 - arc.life / arc.maxLife;
      arc.materials.forEach((m, idx) => {
        (m as THREE.MeshBasicMaterial).opacity = (idx === 0 ? 0.96 : 0.65) * alpha;
      });
    }

    // Drift ambient ink motes gently in the mountain breeze
    const activeMotes = this.quality === 'smooth' ? 40 : this.ambientCount;
    const posAttr = this.ambientMotes.geometry.attributes
      .position as THREE.BufferAttribute;
    for (let i = 0; i < activeMotes; i++) {
      let x = this.ambientPositions[i * 3] + dt * 0.45;
      let y =
        this.ambientPositions[i * 3 + 1] +
        Math.sin(elapsed * 0.7 + i) * dt * 0.18;
      const z = this.ambientPositions[i * 3 + 2] + dt * 0.12;
      if (x > 26) x = -26;
      if (y < 0.8) y = 11;
      this.ambientPositions[i * 3] = x;
      this.ambientPositions[i * 3 + 1] = y;
      this.ambientPositions[i * 3 + 2] = z > 20 ? -20 : z;
    }
    posAttr.needsUpdate = true;
  }

  clearDynamic(): void {
    this.particles.forEach((p) => {
      this.group.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    });
    this.particles.length = 0;
    this.rings.forEach((r) => {
      this.group.remove(r.mesh);
      (r.mesh.material as THREE.Material).dispose();
    });
    this.rings.length = 0;
    this.stains.forEach((st) => {
      this.group.remove(st.mesh);
      (st.mesh.material as THREE.Material).dispose();
    });
    this.stains.length = 0;
    this.arcs.forEach((arc) => this.disposeArc(arc));
    this.arcs.length = 0;
  }

  private disposeArc(arc: LightningArc): void {
    this.group.remove(arc.group);
    arc.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
      }
    });
    arc.materials.forEach((m) => m.dispose());
  }
}

/**
 * Creates a crisp 3D ink-feathered bamboo arrow projectile.
 * Higher tower levels visibly thicken the shaft & arrowhead and add golden-cinnabar trail fins.
 */
export function createArrowProjectileMesh(scale = 1.0, level = 1): THREE.Group {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 1.05, 5),
    new THREE.MeshBasicMaterial({ color: INK_PALETTE.inkDeep })
  );
  shaft.rotation.x = Math.PI / 2;
  g.add(shaft);

  const tipColor =
    level >= 4 ? INK_PALETTE.ochreGold : INK_PALETTE.cinnabarBright;
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(0.085, 0.26, 4),
    new THREE.MeshBasicMaterial({ color: tipColor })
  );
  tip.rotation.x = Math.PI / 2;
  tip.position.z = 0.61;
  g.add(tip);

  const fletchColor =
    level >= 3 ? INK_PALETTE.cinnabarBright : INK_PALETTE.paperWarm;
  const fletch = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.045, 0.28),
    new THREE.MeshBasicMaterial({ color: fletchColor })
  );
  fletch.position.z = -0.42;
  g.add(fletch);

  if (level >= 2) {
    // Cross-fletching & gilded collar for upgraded heavy arrows
    const fletchV = new THREE.Mesh(
      new THREE.BoxGeometry(0.045, 0.22, 0.26),
      new THREE.MeshBasicMaterial({ color: INK_PALETTE.ochreGold })
    );
    fletchV.position.z = -0.42;
    g.add(fletchV);
  }

  if (level >= 3) {
    // Calligraphic ink-gold streak tail behind the arrow
    const streak = new THREE.Mesh(
      new THREE.ConeGeometry(0.065, 0.65, 5),
      new THREE.MeshBasicMaterial({
        color: level >= 4 ? INK_PALETTE.cinnabarBright : INK_PALETTE.ochreGold,
        transparent: true,
        opacity: 0.55,
      })
    );
    streak.rotation.x = -Math.PI / 2;
    streak.position.z = -0.82;
    g.add(streak);
  }

  // Emphasize thickness (X/Y) more than length (Z) so higher-damage arrows look sturdier!
  const lengthScale = 1 + (scale - 1) * 0.42;
  g.scale.set(scale, scale, lengthScale);

  return g;
}

/**
 * Creates a flaming cinnabar-ink thunder-bomb projectile (震天雷).
 * Higher tower levels visibly enlarge the orb and add golden thunder-seal rings.
 */
export function createCannonBallMesh(scale = 1.0, level = 1): THREE.Group {
  const g = new THREE.Group();
  const orb = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 10, 10),
    new THREE.MeshBasicMaterial({ color: INK_PALETTE.inkDeep })
  );
  g.add(orb);

  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 8, 8),
    new THREE.MeshBasicMaterial({
      color: INK_PALETTE.cinnabarBright,
      transparent: true,
      opacity: Math.min(0.82, 0.52 + (level - 1) * 0.08),
    })
  );
  g.add(halo);

  if (level >= 2) {
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.34, 0.038, 6, 14),
      new THREE.MeshBasicMaterial({ color: INK_PALETTE.ochreGold })
    );
    g.add(band);
  }

  if (level >= 3) {
    const crossBand = new THREE.Mesh(
      new THREE.TorusGeometry(0.38, 0.032, 6, 14),
      new THREE.MeshBasicMaterial({
        color: INK_PALETTE.cinnabarBright,
        transparent: true,
        opacity: 0.85,
      })
    );
    crossBand.rotation.x = Math.PI / 2;
    g.add(crossBand);
  }

  g.scale.setScalar(scale);
  return g;
}

/**
 * Creates a faceted jade-frost shard projectile (寒玉冰魄) for the Frost Pavilion.
 */
export function createFrostShardMesh(scale = 1.0, level = 1): THREE.Group {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    new THREE.MeshBasicMaterial({ color: 0xb8f5ef })
  );
  core.scale.set(0.85, 0.85, 2.2);
  g.add(core);

  const shell = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.24, 0),
    new THREE.MeshBasicMaterial({
      color: INK_PALETTE.mineralTeal,
      transparent: true,
      opacity: 0.52,
    })
  );
  shell.scale.set(1.0, 1.0, 2.35);
  g.add(shell);

  if (level >= 2) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.028, 5, 12),
      new THREE.MeshBasicMaterial({ color: 0xe6fffc })
    );
    g.add(ring);
  }

  g.scale.setScalar(scale);
  return g;
}

/**
 * Creates a blazing cinnabar-ink fire orb projectile (业火弹) for the Hellfire Furnace.
 */
export function createFireOrbMesh(scale = 1.0, level = 1): THREE.Group {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 9, 9),
    new THREE.MeshBasicMaterial({ color: 0xffdc70 })
  );
  g.add(core);

  const flameShell = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.3, 0),
    new THREE.MeshBasicMaterial({
      color: 0xff5a20,
      transparent: true,
      opacity: 0.82,
    })
  );
  g.add(flameShell);

  const inkTail = new THREE.Mesh(
    new THREE.ConeGeometry(0.2, 0.56, 6),
    new THREE.MeshBasicMaterial({
      color: INK_PALETTE.inkDeep,
      transparent: true,
      opacity: 0.55,
    })
  );
  inkTail.rotation.x = -Math.PI / 2;
  inkTail.position.z = -0.34;
  g.add(inkTail);

  if (level >= 2) {
    const emberRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.032, 5, 14),
      new THREE.MeshBasicMaterial({ color: 0xffb840 })
    );
    g.add(emberRing);
  }

  g.scale.setScalar(scale);
  return g;
}
