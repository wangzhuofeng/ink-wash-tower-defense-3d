import * as THREE from 'three';
import {
  INK_PALETTE,
  addInkOutline,
  createBuildPadTexture,
  createInkToonMaterial,
} from '../inkMaterials';
import { TowerType } from '../types';

export interface TowerVisual {
  root: THREE.Group;
  turretHead: THREE.Group;
  recoilPart: THREE.Object3D;
  muzzleLocalPos: THREE.Vector3;
  levelDecorGroup: THREE.Group;
  setLevel: (level: number) => void;
  updateIdle?: (time: number, recoilAmount: number) => void;
}

let sharedPadTex: THREE.CanvasTexture | null = null;

/**
 * Builds an octagonal ancient stone build pad (八卦石基阵位) on the terrain.
 */
export function createBuildPadMesh(padId: string): {
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
} {
  if (!sharedPadTex) {
    sharedPadTex = createBuildPadTexture();
  }
  const group = new THREE.Group();

  const plinthGeo = new THREE.CylinderGeometry(1.42, 1.58, 0.24, 8);
  const plinthMat = createInkToonMaterial(INK_PALETTE.stoneLight);
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.position.y = 0.12;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  addInkOutline(plinth, 1.04, true);
  group.add(plinth);

  // Top Bagua/Seal disc
  const topDisc = new THREE.Mesh(
    new THREE.CircleGeometry(1.36, 24),
    new THREE.MeshBasicMaterial({
      map: sharedPadTex,
      transparent: true,
    })
  );
  topDisc.rotation.x = -Math.PI / 2;
  topDisc.position.y = 0.255;
  group.add(topDisc);

  // Hover/selection highlight ring
  const ringMesh = new THREE.Mesh(
    new THREE.RingGeometry(1.48, 1.72, 24),
    new THREE.MeshBasicMaterial({
      color: INK_PALETTE.cinnabar,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
    })
  );
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = 0.27;
  group.add(ringMesh);

  // Invisible generous raycast target for easy clicking from any angle
  const hitMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1.72, 1.72, 1.0, 12),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.y = 0.5;
  hitMesh.userData = { kind: 'pad', padId };
  group.add(hitMesh);

  return { group, hitMesh, ringMesh };
}

/**
 * Factory for ancient Chinese 3D towers:
 * 'archer' (飞檐箭楼), 'frost' (寒玉冰阁), 'cannon' (霹雳炮台),
 * 'lightning' (九霄雷坛), 'bagua' (八卦符阵), 'furnace' (业火焚炉).
 */
export function createTowerVisual(
  type: TowerType,
  isGhost = false
): TowerVisual {
  const visual =
    type === 'archer'
      ? buildArcherWatchtower()
      : type === 'frost'
        ? buildFrostPavilion()
        : type === 'cannon'
          ? buildThunderCannonTower()
          : type === 'lightning'
            ? buildLightningAltar()
            : type === 'bagua'
              ? buildBaguaAuraTower()
              : buildHellfireFurnaceTower();

  if (isGhost) {
    visual.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.userData.isOutline) {
          obj.visible = false;
          return;
        }
        obj.castShadow = false;
        obj.receiveShadow = false;
        const makeGhostMat = (mat: THREE.Material): THREE.Material => {
          const m = mat.clone();
          if ('transparent' in m) {
            (m as THREE.MeshToonMaterial).transparent = true;
            (m as THREE.MeshToonMaterial).opacity = 0.52;
          }
          return m;
        };
        obj.material = Array.isArray(obj.material)
          ? obj.material.map(makeGhostMat)
          : makeGhostMat(obj.material);
      }
    });
  }

  return visual;
}

/**
 * 飞檐箭楼 (Ancient Chinese Archery Watchtower)
 */
function buildArcherWatchtower(): TowerVisual {
  const root = new THREE.Group();
  const stoneMat = createInkToonMaterial(INK_PALETTE.stoneLight);
  const stoneDarkMat = createInkToonMaterial(INK_PALETTE.stoneMid);
  const woodMat = createInkToonMaterial(INK_PALETTE.woodWarm);
  const darkWoodMat = createInkToonMaterial(INK_PALETTE.woodDark);
  const cinnabarMat = createInkToonMaterial(INK_PALETTE.cinnabar);
  const roofMat = createInkToonMaterial(INK_PALETTE.inkDark);
  const goldMat = createInkToonMaterial(INK_PALETTE.ochreGold);
  const bowMat = createInkToonMaterial(INK_PALETTE.inkDeep);

  // Tapered stone tower base
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.24, 1.15, 8),
    stoneMat
  );
  base.position.y = 0.8;
  base.castShadow = true;
  base.receiveShadow = true;
  addInkOutline(base, 1.04);
  root.add(base);

  // Stone collar band
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(1.06, 1.02, 0.22, 8),
    stoneDarkMat
  );
  collar.position.y = 1.44;
  collar.castShadow = true;
  addInkOutline(collar, 1.05);
  root.add(collar);

  // Four vermilion timber watchtower pillars
  const pillarOffsets: Array<[number, number]> = [
    [-0.64, -0.64],
    [0.64, -0.64],
    [0.64, 0.64],
    [-0.64, 0.64],
  ];
  pillarOffsets.forEach(([px, pz]) => {
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.11, 2.0, 7),
      cinnabarMat
    );
    pillar.position.set(px, 2.52, pz);
    pillar.castShadow = true;
    addInkOutline(pillar, 1.09);
    root.add(pillar);
  });

  // Elevated timber platform deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.18, 1.75), woodMat);
  deck.position.y = 2.42;
  deck.castShadow = true;
  addInkOutline(deck, 1.04);
  root.add(deck);

  // Traditional wooden lattice battlements (木护栏)
  const railConfigs: Array<[number, number, number, number]> = [
    [0, 0.84, 1.65, 0.1],
    [0, -0.84, 1.65, 0.1],
    [0.84, 0, 0.1, 1.65],
    [-0.84, 0, 0.1, 1.65],
  ];
  railConfigs.forEach(([rx, rz, rw, rd]) => {
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(rw, 0.34, rd),
      darkWoodMat
    );
    rail.position.set(rx, 2.68, rz);
    addInkOutline(rail, 1.06);
    root.add(rail);
  });

  // Upturned Chinese sweeping eaves roof (飞檐亭顶)
  const roofMain = new THREE.Mesh(
    new THREE.ConeGeometry(1.75, 1.05, 4),
    roofMat
  );
  roofMain.rotation.y = Math.PI / 4;
  roofMain.position.y = 4.02;
  roofMain.castShadow = true;
  addInkOutline(roofMain, 1.04);
  root.add(roofMain);

  // Four upturned eave tips (翘角)
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.5), roofMat);
    tip.position.set(Math.cos(ang) * 1.18, 3.62, Math.sin(ang) * 1.18);
    tip.rotation.y = -ang + Math.PI / 2;
    tip.rotation.x = -0.42;
    root.add(tip);
  }

  // Roof finial (宝顶)
  const finial = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 8, 8),
    goldMat
  );
  finial.position.y = 4.62;
  addInkOutline(finial, 1.1);
  root.add(finial);

  // Rotating Ancient Crossbow / Archer Turret inside the watchtower deck
  const turretHead = new THREE.Group();
  turretHead.position.y = 2.86;
  root.add(turretHead);

  const recoilPart = new THREE.Group();
  turretHead.add(recoilPart);

  // Swivel pedestal
  const swivel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.24, 0.42, 8),
    darkWoodMat
  );
  swivel.position.y = -0.1;
  turretHead.add(swivel);

  // Crossbow stock pointing along +Z
  const stock = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.16, 1.35),
    woodMat
  );
  stock.position.set(0, 0.12, 0.18);
  addInkOutline(stock, 1.08);
  recoilPart.add(stock);

  // Curved composite bow arms (强弩弓臂), symmetrically spanning X and bowing forward toward +Z
  const bowArc = new THREE.Mesh(
    new THREE.TorusGeometry(0.56, 0.052, 6, 14, Math.PI * 0.8),
    bowMat
  );
  bowArc.rotation.set(Math.PI / 2, -Math.PI * 0.1, 0);
  bowArc.position.set(0, 0.14, 0.16);
  recoilPart.add(bowArc);

  // Taut bowstring spanning between the two bow tips
  const bowString = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 1.06, 4),
    createInkToonMaterial(INK_PALETTE.paperWarm)
  );
  bowString.rotation.z = Math.PI / 2;
  bowString.position.set(0, 0.14, 0.34);
  recoilPart.add(bowString);

  // Loaded ink-feathered bamboo bolts container (rebuilt per level: 1 -> 2 -> 3 -> 4 bolts)
  const loadedBoltsGroup = new THREE.Group();
  recoilPart.add(loadedBoltsGroup);

  const rebuildLoadedBolts = (level: number) => {
    loadedBoltsGroup.clear();
    const count = level >= 6 ? 4 : Math.min(3, level);
    const radius = 0.026 + Math.min(level - 1, 5) * 0.006;
    const tipMat = level >= 3 ? cinnabarMat : goldMat;

    for (let i = 0; i < count; i++) {
      const offsetNorm = count === 1 ? 0 : (i / (count - 1)) * 2 - 1; // -1..1
      const xOff = offsetNorm * (count === 2 ? 0.095 : 0.16);
      const yaw = offsetNorm * (count >= 3 ? 0.08 : 0.03);

      const boltGroup = new THREE.Group();
      boltGroup.position.set(xOff, 0.21, 0.36);
      boltGroup.rotation.y = yaw;

      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, 1.15, 5),
        level >= 2 ? bowMat : goldMat
      );
      shaft.rotation.x = Math.PI / 2;
      boltGroup.add(shaft);

      const tip = new THREE.Mesh(
        new THREE.ConeGeometry(radius * 2.1, 0.2, 4),
        tipMat
      );
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 0.62;
      boltGroup.add(tip);

      loadedBoltsGroup.add(boltGroup);
    }

    // Visually thicken bow limbs as attack power climbs
    const limbBoost = Math.min(0.32, (level - 1) * 0.08);
    bowArc.scale.set(1 + limbBoost * 0.45, 1 + limbBoost * 0.45, 1 + limbBoost * 1.3);
  };
  rebuildLoadedBolts(1);

  // Level upgrade decorations container
  const levelDecorGroup = new THREE.Group();
  root.add(levelDecorGroup);

  const setLevel = (level: number) => {
    rebuildLoadedBolts(level);
    levelDecorGroup.clear();
    if (level >= 2) {
      // Hanging red palace lanterns on the 4 corners
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2 + Math.PI / 4;
        const lantern = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 7, 7),
          new THREE.MeshBasicMaterial({ color: 0xe35238 })
        );
        lantern.scale.set(0.85, 1.25, 0.85);
        lantern.position.set(Math.cos(ang) * 1.05, 3.25, Math.sin(ang) * 1.05);
        levelDecorGroup.add(lantern);
      }
      // Gold eaves trim ring
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(1.12, 1.12, 0.1, 8),
        goldMat
      );
      band.position.y = 1.54;
      levelDecorGroup.add(band);
    }
    if (level >= 3) {
      // Double-tier pagoda crown roof (重檐金顶)
      const crown = new THREE.Mesh(
        new THREE.ConeGeometry(1.15, 0.78, 4),
        roofMat
      );
      crown.rotation.y = Math.PI / 4;
      crown.position.y = 4.78;
      crown.castShadow = true;
      addInkOutline(crown, 1.05);
      levelDecorGroup.add(crown);

      const spire = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 0.55, 6),
        goldMat
      );
      spire.position.y = 5.38;
      levelDecorGroup.add(spire);
    }
    if (level >= 4) {
      // Endless refinement halo rings (淬炼金环/朱砂印环)
      const haloColor = level >= 6 ? INK_PALETTE.cinnabarBright : INK_PALETTE.ochreGold;
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(1.18, 0.045, 6, 24),
        new THREE.MeshBasicMaterial({ color: haloColor })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 4.65;
      levelDecorGroup.add(halo);
    }
  };

  return {
    root,
    turretHead,
    recoilPart,
    muzzleLocalPos: new THREE.Vector3(0, 2.98, 0.9),
    levelDecorGroup,
    setLevel,
  };
}

/**
 * 霹雳炮台 (Ancient Chinese Bronze Thunder-Bombard Tower)
 */
function buildThunderCannonTower(): TowerVisual {
  const root = new THREE.Group();
  const stoneMat = createInkToonMaterial(INK_PALETTE.stoneMid);
  const stoneLightMat = createInkToonMaterial(INK_PALETTE.stoneLight);
  const bronzeMat = createInkToonMaterial(0x3a4946); // Ancient patina bronze-ink
  const darkInkMat = createInkToonMaterial(INK_PALETTE.inkDeep);
  const goldMat = createInkToonMaterial(INK_PALETTE.ochreGold);
  const cinnabarMat = createInkToonMaterial(INK_PALETTE.cinnabar, {
    emissive: INK_PALETTE.cinnabar,
    emissiveIntensity: 0.25,
  });

  // Heavy octagonal fortified stone drum base
  const drum = new THREE.Mesh(
    new THREE.CylinderGeometry(1.16, 1.36, 1.48, 8),
    stoneMat
  );
  drum.position.y = 0.96;
  drum.castShadow = true;
  drum.receiveShadow = true;
  addInkOutline(drum, 1.04);
  root.add(drum);

  // Decorative top stone battlement rim
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(1.26, 1.2, 0.26, 8),
    stoneLightMat
  );
  rim.position.y = 1.78;
  rim.castShadow = true;
  addInkOutline(rim, 1.04);
  root.add(rim);

  // Four low fortress merlons around the rim
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2;
    const merlon = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.34, 0.26),
      stoneLightMat
    );
    merlon.position.set(Math.cos(ang) * 1.08, 2.02, Math.sin(ang) * 1.08);
    merlon.rotation.y = -ang + Math.PI / 2;
    addInkOutline(merlon, 1.06);
    root.add(merlon);
  }

  // Rotating Bronze Bombard Turret
  const turretHead = new THREE.Group();
  turretHead.position.y = 2.02;
  root.add(turretHead);

  // Heavy timber-and-iron gun carriage
  const carriage = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.36, 1.15),
    darkInkMat
  );
  carriage.position.y = 0.22;
  carriage.castShadow = true;
  addInkOutline(carriage, 1.06);
  turretHead.add(carriage);

  // Side cheek brackets
  [-0.42, 0.42].forEach((x) => {
    const cheek = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.48, 0.92),
      createInkToonMaterial(INK_PALETTE.woodDark)
    );
    cheek.position.set(x, 0.5, -0.05);
    addInkOutline(cheek, 1.08);
    turretHead.add(cheek);
  });

  // Recoiling ancient bronze thunder cannon barrel (青铜震天雷炮)
  const recoilPart = new THREE.Group();
  recoilPart.position.set(0, 0.66, 0.08);
  recoilPart.rotation.x = -0.26; // Elevated mortar angle
  turretHead.add(recoilPart);

  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.38, 1.52, 10),
    bronzeMat
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.z = 0.25;
  barrel.castShadow = true;
  addInkOutline(barrel, 1.06);
  recoilPart.add(barrel);

  // Decorative bronze hoop rings along barrel
  [-0.25, 0.22, 0.72].forEach((zPos, idx) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.37 - idx * 0.035, 0.055, 6, 12),
      goldMat
    );
    ring.position.z = zPos;
    recoilPart.add(ring);
  });

  // Dark muzzle bore
  const bore = new THREE.Mesh(
    new THREE.CircleGeometry(0.22, 10),
    new THREE.MeshBasicMaterial({ color: 0x101113 })
  );
  bore.position.z = 1.02;
  recoilPart.add(bore);

  // Glowing cinnabar thunder orb / ember fuse at the breech
  const fuseGlow = new THREE.Mesh(
    new THREE.SphereGeometry(0.17, 8, 8),
    cinnabarMat
  );
  fuseGlow.position.set(0, 0.28, -0.42);
  recoilPart.add(fuseGlow);

  // Level upgrade decorations
  const levelDecorGroup = new THREE.Group();
  root.add(levelDecorGroup);

  const setLevel = (level: number) => {
    levelDecorGroup.clear();

    // Visually thicken & empower the bronze cannon barrel as attack power climbs
    const barrelBeef = Math.min(0.32, (level - 1) * 0.08);
    recoilPart.scale.set(
      1 + barrelBeef,
      1 + barrelBeef,
      1 + barrelBeef * 0.45
    );
    fuseGlow.scale.setScalar(1 + Math.min(0.65, (level - 1) * 0.18));
    if (level >= 2) {
      // Cinnabar talisman braziers on 4 corners of the stone drum
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2 + Math.PI / 4;
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.1, 0.72, 6),
          darkInkMat
        );
        post.position.set(Math.cos(ang) * 1.15, 2.15, Math.sin(ang) * 1.15);
        levelDecorGroup.add(post);

        const ember = new THREE.Mesh(
          new THREE.SphereGeometry(0.13, 7, 7),
          new THREE.MeshBasicMaterial({ color: 0xe65336 })
        );
        ember.position.set(Math.cos(ang) * 1.15, 2.55, Math.sin(ang) * 1.15);
        levelDecorGroup.add(ember);
      }
    }
    if (level >= 3) {
      // Gilded thunder-seal ring hovering gracefully around the base
      const sealRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.42, 0.06, 6, 24),
        goldMat
      );
      sealRing.rotation.x = Math.PI / 2;
      sealRing.position.y = 1.82;
      levelDecorGroup.add(sealRing);

      // Vermilion seal crest on the front of the drum
      const crest = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.5, 0.14),
        cinnabarMat
      );
      crest.position.set(0, 1.05, 1.24);
      addInkOutline(crest, 1.08);
      levelDecorGroup.add(crest);
    }
    if (level >= 4) {
      const haloColor = level >= 6 ? INK_PALETTE.cinnabarBright : INK_PALETTE.mineralTeal;
      const outerSeal = new THREE.Mesh(
        new THREE.TorusGeometry(1.62, 0.048, 6, 24),
        new THREE.MeshBasicMaterial({ color: haloColor })
      );
      outerSeal.rotation.x = Math.PI / 2;
      outerSeal.position.y = 2.08;
      levelDecorGroup.add(outerSeal);
    }
  };

  return {
    root,
    turretHead,
    recoilPart,
    muzzleLocalPos: new THREE.Vector3(0, 2.95, 1.05),
    levelDecorGroup,
    setLevel,
  };
}

/**
 * 寒玉冰阁 (Ancient Hexagonal White-Jade & Mineral-Teal Frost Pavilion)
 */
function buildFrostPavilion(): TowerVisual {
  const root = new THREE.Group();
  const jadeWhiteMat = createInkToonMaterial(0xe3eae6);
  const tealRoofMat = createInkToonMaterial(INK_PALETTE.mineralTeal);
  const iceCyanMat = createInkToonMaterial(0x7cc4be, {
    emissive: 0x4ca6a0,
    emissiveIntensity: 0.35,
  });
  const crystalCoreMat = createInkToonMaterial(0xb4f0eb, {
    emissive: 0x58c4be,
    emissiveIntensity: 0.5,
  });
  const darkInkMat = createInkToonMaterial(INK_PALETTE.inkDark);

  // Hexagonal stepped white-jade plinth
  const baseLower = new THREE.Mesh(
    new THREE.CylinderGeometry(1.18, 1.38, 0.72, 6),
    jadeWhiteMat
  );
  baseLower.position.y = 0.58;
  baseLower.castShadow = true;
  baseLower.receiveShadow = true;
  addInkOutline(baseLower, 1.04);
  root.add(baseLower);

  const baseUpper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.96, 1.08, 0.42, 6),
    createInkToonMaterial(INK_PALETTE.jadeLight)
  );
  baseUpper.position.y = 1.14;
  baseUpper.castShadow = true;
  addInkOutline(baseUpper, 1.05);
  root.add(baseUpper);

  // Six slender frost-jade pavilion columns
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.09, 2.05, 6),
      jadeWhiteMat
    );
    col.position.set(Math.cos(ang) * 0.82, 2.34, Math.sin(ang) * 0.82);
    col.castShadow = true;
    addInkOutline(col, 1.09);
    root.add(col);
  }

  // Sweeping hexagonal mineral-teal frost roof (六角青绿攒尖顶)
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(1.52, 1.05, 6),
    tealRoofMat
  );
  roof.position.y = 3.82;
  roof.castShadow = true;
  addInkOutline(roof, 1.04);
  root.add(roof);

  // Upturned frost-jade corner eaves
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.12, 0.36, 4),
      iceCyanMat
    );
    tip.position.set(Math.cos(ang) * 1.24, 3.38, Math.sin(ang) * 1.24);
    tip.rotation.z = -Math.cos(ang) * 0.6;
    tip.rotation.x = Math.sin(ang) * 0.6;
    root.add(tip);
  }

  // Lotus jade finial
  const finial = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.24, 0),
    crystalCoreMat
  );
  finial.position.y = 4.52;
  addInkOutline(finial, 1.09);
  root.add(finial);

  // Hovering spinning Frost Crystal Core inside the open pavilion
  const turretHead = new THREE.Group();
  turretHead.position.y = 2.42;
  root.add(turretHead);

  const recoilPart = new THREE.Group();
  turretHead.add(recoilPart);

  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42, 0),
    crystalCoreMat
  );
  crystal.scale.set(0.82, 1.38, 0.82);
  addInkOutline(crystal, 1.08);
  recoilPart.add(crystal);

  const frostRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.58, 0.045, 6, 18),
    iceCyanMat
  );
  frostRing.rotation.x = Math.PI / 2.4;
  recoilPart.add(frostRing);

  const levelDecorGroup = new THREE.Group();
  root.add(levelDecorGroup);

  let currentLevel = 1;
  const setLevel = (level: number) => {
    currentLevel = level;
    levelDecorGroup.clear();
    const crystalScale = 1 + Math.min(0.45, (level - 1) * 0.11);
    crystal.scale.set(0.82 * crystalScale, 1.38 * crystalScale, 0.82 * crystalScale);

    if (level >= 2) {
      // Hanging ice-jade chimes around the eaves
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const icicle = new THREE.Mesh(
          new THREE.ConeGeometry(0.07, 0.34, 4),
          crystalCoreMat
        );
        icicle.rotation.x = Math.PI;
        icicle.position.set(Math.cos(ang) * 1.02, 3.12, Math.sin(ang) * 1.02);
        levelDecorGroup.add(icicle);
      }
    }
    if (level >= 3) {
      // Second upper frost crown + dark ink collar band
      const crown = new THREE.Mesh(
        new THREE.ConeGeometry(0.95, 0.68, 6),
        tealRoofMat
      );
      crown.position.y = 4.65;
      addInkOutline(crown, 1.05);
      levelDecorGroup.add(crown);

      const secondRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.76, 0.038, 6, 20),
        new THREE.MeshBasicMaterial({ color: 0xa6f2eb })
      );
      secondRing.rotation.x = Math.PI / 2;
      secondRing.position.y = 2.42;
      levelDecorGroup.add(secondRing);
    }
    if (level >= 4) {
      const aura = new THREE.Mesh(
        new THREE.TorusGeometry(1.36, 0.045, 6, 24),
        new THREE.MeshBasicMaterial({
          color: level >= 6 ? 0xd2fffb : 0x6dd6ce,
        })
      );
      aura.rotation.x = Math.PI / 2;
      aura.position.y = 1.38;
      levelDecorGroup.add(aura);

      // Subtle dark ink seal collar
      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(1.04, 1.04, 0.09, 6),
        darkInkMat
      );
      collar.position.y = 1.36;
      levelDecorGroup.add(collar);
    }
  };

  const updateIdle = (time: number, recoilAmount: number) => {
    const spinBoost = 1 + recoilAmount * 3.5 + (currentLevel - 1) * 0.2;
    crystal.rotation.y = time * 1.6 * spinBoost;
    crystal.position.y = Math.sin(time * 2.8) * 0.1 + recoilAmount * 0.16;
    frostRing.rotation.z = time * 2.1 * spinBoost;
    frostRing.rotation.y = -time * 1.1;
    const pulse = 1 + recoilAmount * 0.25;
    frostRing.scale.setScalar(pulse);
  };

  return {
    root,
    turretHead,
    recoilPart,
    muzzleLocalPos: new THREE.Vector3(0, 2.48, 0.45),
    levelDecorGroup,
    setLevel,
    updateIdle,
  };
}

/**
 * 九霄雷坛 (Ancient Taoist Thunder Altar & Spinning Bronze Armillary Spire)
 */
function buildLightningAltar(): TowerVisual {
  const root = new THREE.Group();
  const altarStoneMat = createInkToonMaterial(0x30363c);
  const stoneLightMat = createInkToonMaterial(INK_PALETTE.stoneMid);
  const bronzeMat = createInkToonMaterial(0x4a4538);
  const goldMat = createInkToonMaterial(INK_PALETTE.ochreGold, {
    emissive: 0x8c6322,
    emissiveIntensity: 0.25,
  });
  const cinnabarMat = createInkToonMaterial(INK_PALETTE.cinnabar, {
    emissive: INK_PALETTE.cinnabar,
    emissiveIntensity: 0.25,
  });
  const orbMat = new THREE.MeshBasicMaterial({ color: 0xffe082 });

  // Tiered octagonal dark ritual altar base
  const tier1 = new THREE.Mesh(
    new THREE.CylinderGeometry(1.24, 1.44, 0.76, 8),
    altarStoneMat
  );
  tier1.position.y = 0.6;
  tier1.castShadow = true;
  tier1.receiveShadow = true;
  addInkOutline(tier1, 1.04);
  root.add(tier1);

  const tier2 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.12, 0.56, 8),
    stoneLightMat
  );
  tier2.position.y = 1.24;
  tier2.castShadow = true;
  addInkOutline(tier2, 1.04);
  root.add(tier2);

  // Four ancient Taoist talisman stele pillars (符箓石柱)
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const stele = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 1.7, 0.24),
      altarStoneMat
    );
    stele.position.set(Math.cos(ang) * 0.96, 1.95, Math.sin(ang) * 0.96);
    stele.rotation.y = -ang;
    stele.castShadow = true;
    addInkOutline(stele, 1.08);
    root.add(stele);

    // Vermilion talisman strip on outer face
    const talisman = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.85, 0.28),
      cinnabarMat
    );
    talisman.position.set(Math.cos(ang) * 0.96, 2.02, Math.sin(ang) * 0.96);
    talisman.rotation.y = -ang;
    root.add(talisman);
  }

  // Central Bronze Lightning Spire (引雷尖塔)
  const spireBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.42, 2.25, 8),
    bronzeMat
  );
  spireBase.position.y = 2.6;
  spireBase.castShadow = true;
  addInkOutline(spireBase, 1.06);
  root.add(spireBase);

  const spireNeedle = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.92, 6),
    goldMat
  );
  spireNeedle.position.y = 4.15;
  addInkOutline(spireNeedle, 1.08);
  root.add(spireNeedle);

  // Rotating Armillary Sphere / Thunder Orb Assembly at the Spire Crown
  const turretHead = new THREE.Group();
  turretHead.position.y = 4.35;
  root.add(turretHead);

  const recoilPart = new THREE.Group();
  turretHead.add(recoilPart);

  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.045, 6, 22),
    goldMat
  );
  recoilPart.add(outerRing);

  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.04, 6, 18),
    cinnabarMat
  );
  innerRing.rotation.x = Math.PI / 2;
  recoilPart.add(innerRing);

  const thunderOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 10, 10),
    orbMat
  );
  recoilPart.add(thunderOrb);

  const orbHalo = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 8, 8),
    new THREE.MeshBasicMaterial({
      color: 0xe6a832,
      transparent: true,
      opacity: 0.42,
    })
  );
  recoilPart.add(orbHalo);

  const levelDecorGroup = new THREE.Group();
  root.add(levelDecorGroup);

  let currentLevel = 1;
  const setLevel = (level: number) => {
    currentLevel = level;
    levelDecorGroup.clear();
    const orbScale = 1 + Math.min(0.55, (level - 1) * 0.13);
    thunderOrb.scale.setScalar(orbScale);
    orbHalo.scale.setScalar(orbScale * 1.12);

    if (level >= 2) {
      // Gilded bronze orbs atop the 4 talisman steles
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2 + Math.PI / 4;
        const cap = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.17, 0),
          goldMat
        );
        cap.position.set(Math.cos(ang) * 0.96, 2.94, Math.sin(ang) * 0.96);
        levelDecorGroup.add(cap);
      }
    }
    if (level >= 3) {
      // Floating gilded Bagua ring circling the middle spire
      const midRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.12, 0.052, 6, 24),
        goldMat
      );
      midRing.rotation.x = Math.PI / 2;
      midRing.position.y = 3.15;
      levelDecorGroup.add(midRing);
    }
    if (level >= 4) {
      const highRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.92, 0.042, 6, 24),
        new THREE.MeshBasicMaterial({
          color: level >= 6 ? 0xfff0a6 : INK_PALETTE.cinnabarBright,
        })
      );
      highRing.rotation.x = Math.PI / 2;
      highRing.position.y = 4.35;
      levelDecorGroup.add(highRing);
    }
  };

  const updateIdle = (time: number, recoilAmount: number) => {
    const surge = 1 + recoilAmount * 4.5 + (currentLevel - 1) * 0.18;
    outerRing.rotation.x = time * 1.3 * surge;
    outerRing.rotation.y = time * 1.8 * surge;
    innerRing.rotation.y = -time * 2.2 * surge;
    innerRing.rotation.z = time * 1.5;
    const flash = 1 + recoilAmount * 0.55 + Math.sin(time * 6) * 0.06;
    orbHalo.scale.setScalar(flash * (1 + Math.min(0.45, (currentLevel - 1) * 0.1)));
  };

  return {
    root,
    turretHead,
    recoilPart,
    muzzleLocalPos: new THREE.Vector3(0, 4.35, 0),
    levelDecorGroup,
    setLevel,
    updateIdle,
  };
}

let sharedBaguaTex: THREE.CanvasTexture | null = null;
function getBaguaDiscTexture(): THREE.CanvasTexture {
  if (sharedBaguaTex) return sharedBaguaTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  // Warm parchment-gold Bagua bronze disc
  ctx.fillStyle = '#e7d7b4';
  ctx.beginPath();
  ctx.arc(c, c, 122, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#24272b';
  ctx.lineWidth = 6;
  ctx.stroke();

  // Outer trigram ticks (八卦爻线)
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate((i * Math.PI) / 4);
    ctx.fillStyle = '#2b2e33';
    for (let row = 0; row < 3; row++) {
      const y = -104 + row * 11;
      const broken = ((i >> row) & 1) === 1;
      if (broken) {
        ctx.fillRect(-16, y, 13, 5);
        ctx.fillRect(3, y, 13, 5);
      } else {
        ctx.fillRect(-16, y, 32, 5);
      }
    }
    ctx.restore();
  }

  // Inner Taiji Yin-Yang symbol
  const r = 56;
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.fillStyle = '#f6eedb';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(c, c, r, -Math.PI / 2, Math.PI / 2);
  ctx.fillStyle = '#212529';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(c, c - r / 2, r / 2, 0, Math.PI * 2);
  ctx.fillStyle = '#212529';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(c, c + r / 2, r / 2, 0, Math.PI * 2);
  ctx.fillStyle = '#f6eedb';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(c, c - r / 2, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#f6eedb';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(c, c + r / 2, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#212529';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.strokeStyle = '#b48735';
  ctx.lineWidth = 4;
  ctx.stroke();

  sharedBaguaTex = new THREE.CanvasTexture(canvas);
  sharedBaguaTex.colorSpace = THREE.SRGBColorSpace;
  return sharedBaguaTex;
}

/**
 * 八卦符阵台 (Taoist Bagua Aura Altar — empowers nearby towers with damage, fire rate & range)
 */
function buildBaguaAuraTower(): TowerVisual {
  const root = new THREE.Group();
  const stoneMat = createInkToonMaterial(0xcbd1c7);
  const celadonMat = createInkToonMaterial(0x527d73);
  const goldMat = createInkToonMaterial(INK_PALETTE.ochreGold);
  const paperMat = createInkToonMaterial(0xf2d99a);
  const cinnabarMat = createInkToonMaterial(INK_PALETTE.cinnabar);

  // Two-tier octagonal stone Bagua dais
  const tier1 = new THREE.Mesh(
    new THREE.CylinderGeometry(1.26, 1.42, 0.72, 8),
    stoneMat
  );
  tier1.position.y = 0.56;
  tier1.castShadow = true;
  tier1.receiveShadow = true;
  addInkOutline(tier1, 1.04);
  root.add(tier1);

  const tier2 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.92, 1.12, 0.62, 8),
    celadonMat
  );
  tier2.position.y = 1.22;
  tier2.castShadow = true;
  addInkOutline(tier2, 1.05);
  root.add(tier2);

  // Eight tiny gilded Bagua corner bollards around the terrace
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4;
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.08, 0.42, 6),
      goldMat
    );
    post.position.set(Math.cos(ang) * 1.1, 1.12, Math.sin(ang) * 1.1);
    root.add(post);
  }

  // Central bronze lotus pedestal
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.36, 1.35, 8),
    createInkToonMaterial(0x3a4743)
  );
  stem.position.y = 2.18;
  stem.castShadow = true;
  addInkOutline(stem, 1.06);
  root.add(stem);

  // Levitating rotating Taiji / Bagua compass assembly
  const turretHead = new THREE.Group();
  turretHead.position.y = 3.15;
  root.add(turretHead);

  const recoilPart = new THREE.Group();
  turretHead.add(recoilPart);

  const baguaDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.98, 0.98, 0.1, 24),
    [
      goldMat,
      new THREE.MeshBasicMaterial({ map: getBaguaDiscTexture() }),
      new THREE.MeshBasicMaterial({ map: getBaguaDiscTexture() }),
    ]
  );
  baguaDisc.rotation.x = 0.22;
  recoilPart.add(baguaDisc);

  const goldHalo = new THREE.Mesh(
    new THREE.TorusGeometry(1.16, 0.05, 6, 28),
    goldMat
  );
  goldHalo.rotation.x = Math.PI / 2 + 0.22;
  recoilPart.add(goldHalo);

  // Four orbiting Taoist yellow-cinnabar talisman papers (飘动符纸)
  const talismanOrbit = new THREE.Group();
  talismanOrbit.position.y = 2.75;
  root.add(talismanOrbit);
  const talismans: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2;
    const talisman = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.54, 0.03),
      i % 2 === 0 ? paperMat : cinnabarMat
    );
    talisman.position.set(Math.cos(ang) * 1.15, 0, Math.sin(ang) * 1.15);
    talisman.rotation.y = -ang + Math.PI / 2;
    addInkOutline(talisman, 1.08);
    talismanOrbit.add(talisman);
    talismans.push(talisman);
  }

  // Soft pulsing golden aura ring on the ground
  const auraRingMat = new THREE.MeshBasicMaterial({
    color: INK_PALETTE.ochreGold,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(1.52, 1.72, 32),
    auraRingMat
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.28;
  root.add(auraRing);

  const levelDecorGroup = new THREE.Group();
  root.add(levelDecorGroup);

  let currentLevel = 1;
  const setLevel = (level: number) => {
    currentLevel = level;
    levelDecorGroup.clear();
    if (level >= 2) {
      const outerHalo = new THREE.Mesh(
        new THREE.TorusGeometry(1.36, 0.042, 6, 28),
        new THREE.MeshBasicMaterial({ color: 0x62c4b4 })
      );
      outerHalo.rotation.x = Math.PI / 2;
      outerHalo.position.y = 2.42;
      levelDecorGroup.add(outerHalo);
    }
    if (level >= 3) {
      const crownPearl = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        new THREE.MeshBasicMaterial({ color: 0xfff0aa })
      );
      crownPearl.position.y = 4.22;
      levelDecorGroup.add(crownPearl);
    }
    if (level >= 4) {
      const ascRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.86, 0.04, 6, 24),
        new THREE.MeshBasicMaterial({
          color: level >= 6 ? INK_PALETTE.cinnabarBright : INK_PALETTE.ochreGold,
        })
      );
      ascRing.rotation.x = Math.PI / 2;
      ascRing.position.y = 4.08;
      levelDecorGroup.add(ascRing);
    }
  };

  const updateIdle = (time: number) => {
    const speed = 1 + (currentLevel - 1) * 0.16;
    baguaDisc.rotation.y = time * 1.15 * speed;
    goldHalo.rotation.z = -time * 1.45 * speed;
    turretHead.position.y = 3.15 + Math.sin(time * 2.2) * 0.12;
    talismanOrbit.rotation.y = -time * 0.9 * speed;
    talismans.forEach((t, idx) => {
      t.position.y = Math.sin(time * 3.1 + idx * 1.57) * 0.22;
      t.rotation.z = Math.sin(time * 2.4 + idx) * 0.16;
    });
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.8);
    auraRing.scale.setScalar(0.98 + pulse * 0.12);
    auraRingMat.opacity = 0.22 + pulse * 0.22;
  };

  return {
    root,
    turretHead,
    recoilPart,
    muzzleLocalPos: new THREE.Vector3(0, 3.3, 0),
    levelDecorGroup,
    setLevel,
    updateIdle,
  };
}

/**
 * 业火焚炉 (Ancient Bronze Taotie Hellfire Cauldron — AoE burning + % max-HP damage)
 */
function buildHellfireFurnaceTower(): TowerVisual {
  const root = new THREE.Group();
  const basaltMat = createInkToonMaterial(0x404449);
  const bronzeMat = createInkToonMaterial(0x4c4239);
  const goldMat = createInkToonMaterial(INK_PALETTE.ochreGold);
  const emberMat = new THREE.MeshBasicMaterial({ color: 0xff6228 });
  const coreFlameMat = new THREE.MeshBasicMaterial({ color: 0xffc652 });

  // Heavy octagonal dark basalt hearth base
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(1.18, 1.38, 0.85, 8),
    basaltMat
  );
  base.position.y = 0.62;
  base.castShadow = true;
  base.receiveShadow = true;
  addInkOutline(base, 1.04);
  root.add(base);

  // Three sturdy bronze Ding cauldron legs (青铜三足鼎脚)
  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI * 2) / 3 + Math.PI / 6;
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.14, 1.05, 7),
      bronzeMat
    );
    leg.position.set(Math.cos(ang) * 0.72, 1.36, Math.sin(ang) * 0.72);
    leg.castShadow = true;
    addInkOutline(leg, 1.06);
    root.add(leg);
  }

  // Main bronze Taotie cauldron belly (饕餮鼎身)
  const belly = new THREE.Mesh(
    new THREE.CylinderGeometry(1.06, 0.84, 1.25, 10),
    bronzeMat
  );
  belly.position.y = 2.18;
  belly.castShadow = true;
  addInkOutline(belly, 1.04);
  root.add(belly);

  // Glowing cinnabar ember belt & gold Taotie collar band
  const emberBelt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.98, 0.94, 0.24, 10),
    emberMat
  );
  emberBelt.position.y = 2.18;
  root.add(emberBelt);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(1.02, 0.12, 7, 16),
    goldMat
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 2.82;
  addInkOutline(rim, 1.05);
  root.add(rim);

  // Twin upright bronze Ding handles (双鼎耳)
  for (const sx of [-1.06, 1.06]) {
    const ear = new THREE.Mesh(
      new THREE.TorusGeometry(0.26, 0.07, 6, 12, Math.PI),
      goldMat
    );
    ear.position.set(sx, 2.94, 0);
    ear.rotation.y = Math.PI / 2;
    addInkOutline(ear, 1.08);
    root.add(ear);
  }

  // Blazing fire core inside cauldron mouth
  const innerFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.62, 1.15, 7),
    emberMat
  );
  innerFlame.position.y = 3.22;
  root.add(innerFlame);

  const coreFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.36, 0.85, 6),
    coreFlameMat
  );
  coreFlame.position.y = 3.16;
  root.add(coreFlame);

  // Rotating bronze dragon-mouth fire spout turret
  const turretHead = new THREE.Group();
  turretHead.position.y = 2.88;
  root.add(turretHead);

  const recoilPart = new THREE.Group();
  turretHead.add(recoilPart);

  const spout = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.34, 1.15, 8),
    bronzeMat
  );
  spout.rotation.x = Math.PI / 2 - 0.25;
  spout.position.set(0, 0.16, 0.65);
  addInkOutline(spout, 1.06);
  recoilPart.add(spout);

  const spoutGlow = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 8, 8),
    coreFlameMat
  );
  spoutGlow.position.set(0, 0.29, 1.18);
  recoilPart.add(spoutGlow);

  const levelDecorGroup = new THREE.Group();
  root.add(levelDecorGroup);

  let currentLevel = 1;
  const setLevel = (level: number) => {
    currentLevel = level;
    levelDecorGroup.clear();
    if (level >= 2) {
      // Corner ember braziers around basalt base
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2 + Math.PI / 4;
        const brazier = new THREE.Mesh(
          new THREE.ConeGeometry(0.18, 0.42, 5),
          emberMat
        );
        brazier.position.set(Math.cos(ang) * 1.14, 1.24, Math.sin(ang) * 1.14);
        levelDecorGroup.add(brazier);
      }
    }
    if (level >= 3) {
      // Floating gilded fire-lotus ring above cauldron
      const fireRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.055, 6, 22),
        goldMat
      );
      fireRing.rotation.x = Math.PI / 2;
      fireRing.position.y = 3.68;
      levelDecorGroup.add(fireRing);
    }
    if (level >= 4) {
      const crownRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.045, 6, 20),
        new THREE.MeshBasicMaterial({ color: 0xff9a38 })
      );
      crownRing.rotation.x = Math.PI / 2;
      crownRing.position.y = 4.12;
      levelDecorGroup.add(crownRing);
    }
  };

  const updateIdle = (time: number, recoilAmount: number) => {
    const flick = 1 + Math.sin(time * 11) * 0.14 + recoilAmount * 0.4;
    const lvScale = 1 + Math.min(0.45, (currentLevel - 1) * 0.11);
    innerFlame.scale.set(lvScale, flick * lvScale, lvScale);
    innerFlame.rotation.y = time * 2.5;
    coreFlame.scale.set(lvScale * 0.9, (0.9 + Math.cos(time * 14) * 0.16) * lvScale, lvScale * 0.9);
    spoutGlow.scale.setScalar(0.85 + Math.sin(time * 9) * 0.18 + recoilAmount * 0.5);
  };

  return {
    root,
    turretHead,
    recoilPart,
    muzzleLocalPos: new THREE.Vector3(0, 3.16, 1.18),
    levelDecorGroup,
    setLevel,
    updateIdle,
  };
}
