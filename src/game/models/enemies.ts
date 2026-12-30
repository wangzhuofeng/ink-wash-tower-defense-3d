import * as THREE from 'three';
import {
  INK_PALETTE,
  addInkOutline,
  createInkToonMaterial,
} from '../inkMaterials';
import { EnemyType } from '../types';

export interface EnemyVisual {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  hpBarGroup: THREE.Group;
  hpFillMesh: THREE.Mesh;
  hitFlashMaterials: THREE.MeshToonMaterial[];
  animate: (time: number, walkCycle: number) => void;
  setHpRatio: (ratio: number) => void;
  setBleeding: (bleeding: boolean) => void;
  setChilled: (chilled: boolean) => void;
}

interface BleedDropState {
  mesh: THREE.Mesh;
  origin: THREE.Vector3;
  phase: number;
  fallDist: number;
}

/**
 * Creates a stylized 3D ancient Chinese Yaoguai (妖怪) model with procedural animation
 * and floating ink-style health bar.
 */
export function createEnemyVisual(type: EnemyType): EnemyVisual {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const hitFlashMaterials: THREE.MeshToonMaterial[] = [];
  let animateFn: (time: number, walkCycle: number) => void;
  let barHeight = 2.1;
  let barWidth = 1.1;

  if (type === 'fox') {
    barHeight = 1.7;
    barWidth = 0.95;
    animateFn = buildFoxDemon(bodyGroup, hitFlashMaterials);
  } else if (type === 'soldier') {
    barHeight = 2.35;
    barWidth = 1.12;
    animateFn = buildInkSoldier(bodyGroup, hitFlashMaterials);
  } else {
    barHeight = 3.1;
    barWidth = 1.55;
    animateFn = buildIronGolemDemon(bodyGroup, hitFlashMaterials);
  }

  // Ink-wash world-space HP bar
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.y = barHeight;
  hpBarGroup.visible = false; // Show once damaged (keeps pristine silhouettes)
  root.add(hpBarGroup);

  const bgMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(barWidth + 0.08, 0.17),
    new THREE.MeshBasicMaterial({
      color: INK_PALETTE.inkDeep,
      side: THREE.DoubleSide,
    })
  );
  hpBarGroup.add(bgMesh);

  const fillGeo = new THREE.PlaneGeometry(barWidth, 0.11);
  // Shift geometry so scaling X shrinks cleanly toward the left edge
  fillGeo.translate(barWidth / 2, 0, 0);
  const hpFillMat = new THREE.MeshBasicMaterial({
    color: INK_PALETTE.cinnabarBright,
    side: THREE.DoubleSide,
  });
  const hpFillMesh = new THREE.Mesh(fillGeo, hpFillMat);
  hpFillMesh.position.set(-barWidth / 2, 0, 0.01);
  hpBarGroup.add(hpFillMesh);

  // Crimson blood-drop badge next to HP bar (visible when bleeding)
  const hpBleedBadge = new THREE.Group();
  hpBleedBadge.position.set(barWidth / 2 + 0.19, 0.0, 0.01);
  hpBleedBadge.visible = false;
  const badgeDrop = new THREE.Mesh(
    new THREE.ConeGeometry(0.085, 0.22, 6),
    new THREE.MeshBasicMaterial({ color: 0xc81919 })
  );
  badgeDrop.position.y = 0.03;
  hpBleedBadge.add(badgeDrop);
  const badgeBase = new THREE.Mesh(
    new THREE.SphereGeometry(0.082, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0xc81919 })
  );
  badgeBase.position.y = -0.05;
  hpBleedBadge.add(badgeBase);
  hpBarGroup.add(hpBleedBadge);

  // Body-mounted crimson wounds & dripping blood droplets
  const { bleedGroup, drops } = buildBleedingOverlay(type);
  bleedGroup.visible = false;
  bodyGroup.add(bleedGroup);

  // Icy cyan-jade frost ring & crystalline chill spikes around feet when slowed by Frost Pavilion
  const chillGroup = new THREE.Group();
  chillGroup.visible = false;
  const chillRadius = type === 'golem' ? 0.92 : type === 'soldier' ? 0.62 : 0.58;
  const chillRing = new THREE.Mesh(
    new THREE.RingGeometry(chillRadius * 0.78, chillRadius, 18),
    new THREE.MeshBasicMaterial({
      color: 0x76dbd2,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    })
  );
  chillRing.rotation.x = -Math.PI / 2;
  chillRing.position.y = 0.08;
  chillGroup.add(chillRing);
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2;
    const spike = new THREE.Mesh(
      new THREE.ConeGeometry(0.08, 0.34, 4),
      new THREE.MeshBasicMaterial({
        color: 0xbaf5f0,
        transparent: true,
        opacity: 0.82,
      })
    );
    spike.position.set(
      Math.cos(ang) * chillRadius * 0.75,
      0.17,
      Math.sin(ang) * chillRadius * 0.75
    );
    spike.rotation.z = -Math.cos(ang) * 0.32;
    spike.rotation.x = Math.sin(ang) * 0.32;
    chillGroup.add(spike);
  }
  root.add(chillGroup);

  let isBleeding = false;
  let isChilled = false;

  const setHpRatio = (ratio: number) => {
    const clamped = Math.max(0, Math.min(1, ratio));
    hpBarGroup.visible = clamped < 0.999;
    hpFillMesh.scale.x = Math.max(0.001, clamped);
  };

  const setBleeding = (bleeding: boolean) => {
    isBleeding = bleeding;
    bleedGroup.visible = bleeding;
    hpBleedBadge.visible = bleeding;
    if (!bleeding) {
      hpFillMat.color.setHex(INK_PALETTE.cinnabarBright);
    }
  };

  const setChilled = (chilled: boolean) => {
    isChilled = chilled;
    chillGroup.visible = chilled;
  };

  const wrappedAnimate = (time: number, walkCycle: number) => {
    bodyGroup.rotation.set(0, 0, 0);
    animateFn(time, walkCycle);
    if (isChilled) {
      chillGroup.rotation.y = time * 1.6;
    }
    if (isBleeding) {
      // Subtle wounded limp & hunched lean
      bodyGroup.rotation.z += 0.13 + Math.sin(walkCycle * 3.8) * 0.05;
      bodyGroup.rotation.x += 0.09;

      // Cascading crimson blood droplets dripping down from wounds
      for (const d of drops) {
        const cycle = (time * 1.65 + d.phase) % 1;
        const easeFall = cycle * cycle;
        d.mesh.position.set(
          d.origin.x,
          d.origin.y - easeFall * d.fallDist,
          d.origin.z
        );
        const s = cycle < 0.18 ? cycle / 0.18 : 1 - (cycle - 0.18) * 0.45;
        d.mesh.scale.set(s * 0.85, s * 1.35, s * 0.85);
      }

      // Pulse HP bar deep crimson-scarlet & bob bleed badge
      const pulse = 0.5 + 0.5 * Math.sin(time * 8.5);
      hpFillMat.color.setRGB(0.76 + pulse * 0.2, 0.08 + pulse * 0.08, 0.08);
      hpBleedBadge.scale.setScalar(0.92 + pulse * 0.22);
    }
  };

  return {
    root,
    bodyGroup,
    hpBarGroup,
    hpFillMesh,
    hitFlashMaterials,
    animate: wrappedAnimate,
    setHpRatio,
    setBleeding,
    setChilled,
  };
}

/**
 * Builds visible cinnabar-crimson ink wounds and animated dripping blood drops
 * tailored to each monster silhouette.
 */
function buildBleedingOverlay(type: EnemyType): {
  bleedGroup: THREE.Group;
  drops: BleedDropState[];
} {
  const bleedGroup = new THREE.Group();
  const drops: BleedDropState[] = [];

  const woundMat = new THREE.MeshBasicMaterial({ color: 0x9b1114 });
  const freshBloodMat = new THREE.MeshBasicMaterial({ color: 0xd11f1d });

  // Tailored wound coordinates around each demon's torso/flanks
  const woundCoords: Array<[number, number, number, number]> =
    type === 'fox'
      ? [
          [0.24, 0.58, 0.12, 0.14],
          [-0.24, 0.55, -0.1, 0.13],
          [0.0, 0.75, 0.18, 0.11],
        ]
      : type === 'soldier'
        ? [
            [0.32, 1.08, 0.08, 0.17],
            [-0.32, 0.98, -0.06, 0.16],
            [0.05, 1.12, 0.23, 0.15],
            [-0.08, 1.04, -0.22, 0.15],
          ]
        : [
            [0.61, 1.32, 0.12, 0.24],
            [-0.61, 1.24, -0.1, 0.24],
            [0.18, 1.44, 0.42, 0.21],
            [-0.2, 1.15, -0.41, 0.22],
          ];

  const dropGeo = new THREE.OctahedronGeometry(
    type === 'golem' ? 0.11 : 0.075,
    0
  );

  woundCoords.forEach(([wx, wy, wz, size], idx) => {
    // Splatter wound mark hugging the body
    const stain = new THREE.Mesh(
      new THREE.DodecahedronGeometry(size, 0),
      idx % 2 === 0 ? woundMat : freshBloodMat
    );
    stain.scale.set(1.0, 1.35, 0.55);
    stain.position.set(wx, wy, wz);
    bleedGroup.add(stain);

    // Animated falling crimson droplet originating at this wound
    const dropMesh = new THREE.Mesh(dropGeo, freshBloodMat);
    bleedGroup.add(dropMesh);
    drops.push({
      mesh: dropMesh,
      origin: new THREE.Vector3(wx * 1.08, wy - 0.05, wz * 1.08),
      phase: (idx * 0.29) % 1,
      fallDist: type === 'golem' ? 1.1 : type === 'soldier' ? 0.85 : 0.52,
    });
  });

  return { bleedGroup, drops };
}

/**
 * 灵狐妖 (Agile Ink-Wash Spirit Fox Demon)
 */
function buildFoxDemon(
  parent: THREE.Group,
  flashMats: THREE.MeshToonMaterial[]
): (time: number, walkCycle: number) => void {
  const furMat = createInkToonMaterial(0xe7dec9); // Rice-paper white fur
  const inkTipMat = createInkToonMaterial(INK_PALETTE.inkDark);
  const ribbonMat = createInkToonMaterial(INK_PALETTE.cinnabar);
  flashMats.push(furMat, inkTipMat);

  // Sleek torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.4, 0.92), furMat);
  torso.position.set(0, 0.54, 0);
  torso.castShadow = true;
  addInkOutline(torso, 1.07);
  parent.add(torso);

  // Crimson spirit scarf around neck
  const scarf = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.06, 6, 12),
    ribbonMat
  );
  scarf.position.set(0, 0.64, 0.36);
  scarf.rotation.x = Math.PI / 2.6;
  parent.add(scarf);

  // Head & pointed snout
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.78, 0.5);
  parent.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.4), furMat);
  cranium.castShadow = true;
  addInkOutline(cranium, 1.08);
  headGroup.add(cranium);

  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.32, 4), inkTipMat);
  snout.rotation.x = Math.PI / 2;
  snout.rotation.y = Math.PI / 4;
  snout.position.set(0, -0.04, 0.3);
  headGroup.add(snout);

  // Tall pointed ink-tipped fox ears
  [-0.14, 0.14].forEach((x) => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.32, 4), inkTipMat);
    ear.position.set(x, 0.28, -0.02);
    ear.rotation.z = x > 0 ? -0.18 : 0.18;
    addInkOutline(ear, 1.1);
    headGroup.add(ear);
  });

  // Glowing vermilion demon eyes
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xe6452e });
  [-0.11, 0.11].forEach((x) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), eyeMat);
    eye.position.set(x, 0.04, 0.2);
    headGroup.add(eye);
  });

  // Four nimble ink-dipped legs
  const legs: THREE.Mesh[] = [];
  const legCoords: Array<[number, number]> = [
    [-0.16, 0.3],
    [0.16, 0.3],
    [-0.16, -0.32],
    [0.16, -0.32],
  ];
  legCoords.forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.04, 0.42, 6),
      inkTipMat
    );
    leg.position.set(lx, 0.22, lz);
    leg.castShadow = true;
    parent.add(leg);
    legs.push(leg);
  });

  // Flowing multi-part brush-tail (墨尾)
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 0.64, -0.44);
  parent.add(tailGroup);

  const tailBase = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.72, 6), furMat);
  tailBase.rotation.x = -Math.PI * 0.36;
  tailBase.position.set(0, 0.14, -0.26);
  addInkOutline(tailBase, 1.08);
  tailGroup.add(tailBase);

  const tailTip = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.45, 6),
    inkTipMat
  );
  tailTip.rotation.x = Math.PI * 0.64;
  tailTip.position.set(0, 0.34, -0.58);
  tailGroup.add(tailTip);

  return (_time: number, walkCycle: number) => {
    const stride = walkCycle * 9.5;
    parent.position.y = Math.abs(Math.sin(stride)) * 0.14;
    parent.rotation.x = Math.cos(stride) * 0.08;
    legs[0].rotation.x = Math.sin(stride) * 0.65;
    legs[3].rotation.x = Math.sin(stride) * 0.65;
    legs[1].rotation.x = -Math.sin(stride) * 0.65;
    legs[2].rotation.x = -Math.sin(stride) * 0.65;
    tailGroup.rotation.y = Math.sin(stride * 0.8) * 0.42;
    tailGroup.rotation.x = Math.cos(stride) * 0.15;
  };
}

/**
 * 墨甲兵 (Ancient Conical-Hat Spectral Ink Soldier)
 */
function buildInkSoldier(
  parent: THREE.Group,
  flashMats: THREE.MeshToonMaterial[]
): (time: number, walkCycle: number) => void {
  const armorMat = createInkToonMaterial(INK_PALETTE.inkDark);
  const robeMat = createInkToonMaterial(INK_PALETTE.inkMedium);
  const hatMat = createInkToonMaterial(0xcab993); // Woven bamboo hat (斗笠)
  const cinnabarMat = createInkToonMaterial(INK_PALETTE.cinnabar);
  const bladeMat = createInkToonMaterial(INK_PALETTE.stoneLight);
  flashMats.push(armorMat, robeMat, hatMat);

  // Flowing lower ink robe
  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.44, 0.78, 7),
    robeMat
  );
  skirt.position.y = 0.44;
  skirt.castShadow = true;
  addInkOutline(skirt, 1.07);
  parent.add(skirt);

  // Armored chest & crimson sash
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.42), armorMat);
  chest.position.y = 1.05;
  chest.castShadow = true;
  addInkOutline(chest, 1.07);
  parent.add(chest);

  const sash = new THREE.Mesh(
    new THREE.BoxGeometry(0.66, 0.14, 0.46),
    cinnabarMat
  );
  sash.position.y = 0.82;
  parent.add(sash);

  // Head hidden under wide conical bamboo hat (斗笠)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), armorMat);
  head.position.y = 1.5;
  parent.add(head);

  // Glowing spectral eyes beneath the hat brim
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xe66a45 });
  [-0.07, 0.07].forEach((x) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), eyeMat);
    eye.position.set(x, 1.49, 0.18);
    parent.add(eye);
  });

  const douliHat = new THREE.Mesh(new THREE.ConeGeometry(0.66, 0.34, 10), hatMat);
  douliHat.position.y = 1.72;
  douliHat.castShadow = true;
  addInkOutline(douliHat, 1.06);
  parent.add(douliHat);

  // Left arm & right spear arm
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.4, 1.24, 0);
  const leftSleeve = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.52, 0.2),
    armorMat
  );
  leftSleeve.position.y = -0.22;
  addInkOutline(leftSleeve, 1.09);
  leftArm.add(leftSleeve);
  parent.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.4, 1.24, 0);
  const rightSleeve = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.52, 0.2),
    armorMat
  );
  rightSleeve.position.y = -0.22;
  addInkOutline(rightSleeve, 1.09);
  rightArm.add(rightSleeve);

  // Ancient Chinese Halberd / Spear (长戈)
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 1.95, 5),
    createInkToonMaterial(INK_PALETTE.woodDark)
  );
  shaft.rotation.x = Math.PI * 0.28;
  shaft.position.set(0.06, -0.1, 0.45);
  rightArm.add(shaft);

  const spearTip = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.36, 4), bladeMat);
  spearTip.rotation.x = Math.PI * 0.28;
  spearTip.position.set(0.06, 0.58, 1.22);
  rightArm.add(spearTip);

  const tassel = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), cinnabarMat);
  tassel.position.set(0.06, 0.42, 1.04);
  rightArm.add(tassel);

  parent.add(rightArm);

  return (_time: number, walkCycle: number) => {
    const march = walkCycle * 6.5;
    parent.position.y = Math.abs(Math.sin(march)) * 0.08;
    parent.rotation.z = Math.sin(march) * 0.06;
    leftArm.rotation.x = Math.sin(march) * 0.45;
    rightArm.rotation.x = -Math.sin(march) * 0.35;
  };
}

/**
 * 玄铁巨妖 (Heavy Horned Ancient Stone-and-Ink Demon)
 */
function buildIronGolemDemon(
  parent: THREE.Group,
  flashMats: THREE.MeshToonMaterial[]
): (time: number, walkCycle: number) => void {
  const ironMat = createInkToonMaterial(0x282d33);
  const stoneMat = createInkToonMaterial(INK_PALETTE.inkWash);
  const hornMat = createInkToonMaterial(0xd8cfb8);
  const coreMat = createInkToonMaterial(INK_PALETTE.cinnabar, {
    emissive: INK_PALETTE.cinnabar,
    emissiveIntensity: 0.45,
  });
  flashMats.push(ironMat, stoneMat);

  // Heavy stomping legs
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.72, 0.4), ironMat);
  leftLeg.position.set(-0.34, 0.36, 0);
  leftLeg.castShadow = true;
  addInkOutline(leftLeg, 1.07);
  parent.add(leftLeg);

  const rightLeg = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.72, 0.4),
    ironMat
  );
  rightLeg.position.set(0.34, 0.36, 0);
  rightLeg.castShadow = true;
  addInkOutline(rightLeg, 1.07);
  parent.add(rightLeg);

  // Broad hulking torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.08, 0.78), ironMat);
  torso.position.y = 1.24;
  torso.castShadow = true;
  addInkOutline(torso, 1.05);
  parent.add(torso);

  // Glowing cinnabar demon seal core embedded in chest
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), coreMat);
  core.position.set(0, 1.26, 0.4);
  parent.add(core);

  // Massive carved stone shoulder pauldrons
  [-0.78, 0.78].forEach((x) => {
    const pauldron = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.38, 0),
      stoneMat
    );
    pauldron.position.set(x, 1.64, 0);
    pauldron.castShadow = true;
    addInkOutline(pauldron, 1.07);
    parent.add(pauldron);
  });

  // Horned demon head (牛首魔面)
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.54, 0.54), ironMat);
  head.position.set(0, 2.02, 0.08);
  head.castShadow = true;
  addInkOutline(head, 1.07);
  parent.add(head);

  // Curved demon horns
  [-1, 1].forEach((dir) => {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.62, 6), hornMat);
    horn.position.set(dir * 0.42, 2.28, 0.08);
    horn.rotation.z = -dir * 0.65;
    horn.rotation.x = 0.2;
    addInkOutline(horn, 1.09);
    parent.add(horn);
  });

  // Glowing fiery eyes
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff5a36 });
  [-0.14, 0.14].forEach((x) => {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.06), eyeMat);
    eye.position.set(x, 2.05, 0.36);
    parent.add(eye);
  });

  // Heavy swinging fists
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.82, 1.48, 0);
  const leftFist = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.92, 0.36),
    stoneMat
  );
  leftFist.position.y = -0.44;
  leftFist.castShadow = true;
  addInkOutline(leftFist, 1.07);
  leftArm.add(leftFist);
  parent.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.82, 1.48, 0);
  const rightFist = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.92, 0.36),
    stoneMat
  );
  rightFist.position.y = -0.44;
  rightFist.castShadow = true;
  addInkOutline(rightFist, 1.07);
  rightArm.add(rightFist);
  parent.add(rightArm);

  return (time: number, walkCycle: number) => {
    const stomp = walkCycle * 4.2;
    parent.position.y = Math.abs(Math.sin(stomp)) * 0.07;
    parent.rotation.z = Math.sin(stomp) * 0.05;
    leftLeg.rotation.x = Math.sin(stomp) * 0.4;
    rightLeg.rotation.x = -Math.sin(stomp) * 0.4;
    leftArm.rotation.x = -Math.sin(stomp) * 0.38;
    rightArm.rotation.x = Math.sin(stomp) * 0.38;
    core.rotation.y = time * 1.8;
    const pulse = 1 + Math.sin(time * 4.0) * 0.1;
    core.scale.setScalar(pulse);
  };
}
