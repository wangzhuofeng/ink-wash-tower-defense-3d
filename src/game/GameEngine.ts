import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  ATMOSPHERE_ORDER,
  ATMOSPHERE_PRESETS,
  InterpolatedAtmosphere,
  createAtmosphereState,
  getAutoAtmosphereForWave,
  lerpAtmosphereToward,
} from './atmosphere';
import { InkAudio } from './audio';
import {
  InkEffectsManager,
  createArrowProjectileMesh,
  createCannonBallMesh,
  createFireOrbMesh,
  createFrostShardMesh,
} from './effects';
import { INK_PALETTE } from './inkMaterials';
import { MAP_DEFINITIONS, MAP_ORDER } from './maps';
import { createChibiEnvironment } from './models/chibiEnvironment';
import { createDunhuangEnvironment } from './models/dunhuangEnvironment';
import { EnvironmentHandles, createInkEnvironment } from './models/environment';
import { createJianmenEnvironment } from './models/jianmenEnvironment';
import { createTaohuaEnvironment } from './models/taohuaEnvironment';
import { createWestLakeEnvironment } from './models/westlakeEnvironment';
import { EnemyVisual, createEnemyVisual } from './models/enemies';
import {
  TowerVisual,
  createBuildPadMesh,
  createTowerVisual,
} from './models/towers';
import {
  ActiveBossSnapshot,
  AtmosphereId,
  AtmosphereMode,
  BattleRecap,
  DIFFICULTY_CONFIGS,
  DifficultyId,
  ENEMY_CONFIGS,
  EnemyType,
  GAME_SPEED_STEPS,
  GameSnapshot,
  GameSpeed,
  GraphicsQuality,
  INITIAL_LIVES,
  LeaderboardEntry,
  MapId,
  STRATAGEM_CONFIGS,
  STRATAGEM_ORDER,
  SavedRunState,
  ScrollBannerEvent,
  StratagemId,
  TOWER_CONFIGS,
  TargetMode,
  TowerAuraBuff,
  TowerLevelStats,
  TowerOverlayMetric,
  TowerSnapshot,
  TowerType,
  WaveDefinition,
} from './types';
import {
  generateWaveDefinition,
  getScaledEnemyStats,
  getTowerLevelStats,
  toChineseNumeral,
} from './waveRules';

interface BuildPadRuntime {
  id: string;
  position: THREE.Vector3;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  tower: TowerEntity | null;
}

interface TowerEntity {
  id: string;
  pad: BuildPadRuntime;
  type: TowerType;
  level: number; // 1..∞
  totalInvested: number;
  kills: number;
  damageDealt: number;
  targetMode: TargetMode;
  cooldown: number;
  stunTimer: number;
  recoilAmount: number;
  visual: TowerVisual;
  hitMesh: THREE.Mesh;
}

interface BurnEffectEntry {
  tower: TowerEntity;
  timer: number;
  dps: number;
  percentHp: number;
}

interface EnemyEntity {
  id: number;
  type: EnemyType;
  bossTitle?: string;
  hp: number;
  maxHp: number;
  speed: number;
  reward: number;
  baseDamage: number;
  flying: boolean;
  flyStart?: THREE.Vector3;
  flyEnd?: THREE.Vector3;
  flyTotalDist: number;
  flyDist: number;
  stealth: boolean;
  revealedTimer: number;
  isCurrentlyStealthed: boolean;
  isBoss: boolean;
  bossPhase2: boolean;
  bossRoarTimer: number;
  laneIndex: number;
  segmentIndex: number;
  segmentDist: number;
  totalProgress: number;
  walkCycle: number;
  hitFlashTimer: number;
  hitFlashColor: number;
  bleeding: boolean;
  bleedDripTimer: number;
  chillTimer: number;
  chillFactor: number;
  burnEffects: Map<string, BurnEffectEntry>;
  burnEmberTimer: number;
  shockTimer: number;
  shockDuration: number;
  shockStrength: number;
  shockSparkTimer: number;
  lastDamagedBy: TowerEntity | null;
  alive: boolean;
  visual: EnemyVisual;
}

interface ProjectileEntity {
  kind: 'arrow' | 'cannon' | 'frost' | 'fire';
  mesh: THREE.Group;
  sourceTower: TowerEntity;
  level: number;
  startPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  lateralCurve: THREE.Vector3;
  targetOffset: THREE.Vector3;
  targetEnemy: EnemyEntity | null;
  damage: number;
  splashRadius: number;
  slowFactor: number;
  slowDuration: number;
  burnDps: number;
  burnPercentHp: number;
  burnDuration: number;
  elapsed: number;
  duration: number;
  arcHeight: number;
  playImpactAudio: boolean;
}

interface SpawnTicket {
  type: EnemyType;
  spawnTime: number;
}

export interface EngineCallbacks {
  onStateChange: (snapshot: GameSnapshot) => void;
  onNotice: (text: string, tone?: 'info' | 'warn' | 'good') => void;
  onScrollBanner?: (event: ScrollBannerEvent) => void;
  onTowerBadgesFrame?: (badges: TowerOverlayMetric[]) => void;
}

const DEFAULT_CAM_POS = new THREE.Vector3(-4, 24, 29);
const DEFAULT_CAM_TARGET = new THREE.Vector3(0.5, 0.5, -1.0);
const BLEED_HP_THRESHOLD = 1 / 3;
const BLEED_SPEED_MULTIPLIER = 0.65; // 35% movement slowdown while bleeding
const BLEED_DPS_RATIO = 0.025; // 2.5% maxHp/sec gentle bleeding damage
const AUTOSAVE_STORAGE_KEY = 'ink_td_autosave_v1';
const LEADERBOARD_STORAGE_KEY = 'ink_td_leaderboard_v1';
const BEST_WAVES_STORAGE_KEY = 'ink_td_best_waves_v2';
const ALL_TOWER_TYPES: readonly TowerType[] = [
  'archer',
  'frost',
  'cannon',
  'lightning',
  'bagua',
  'furnace',
];

export class GameEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: EngineCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private env!: EnvironmentHandles;
  private readonly effects: InkEffectsManager;
  private readonly audio = new InkAudio();

  private readonly fog: THREE.FogExp2;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;

  private mapId: MapId = 'valley';
  private difficulty: DifficultyId = 'normal';
  private atmosphereMode: AtmosphereMode = 'auto';
  private activeAtmosphere: AtmosphereId = 'dawn';
  private readonly currentAtmo: InterpolatedAtmosphere = createAtmosphereState('dawn');
  private quality: GraphicsQuality = 'high';

  private readonly pads: BuildPadRuntime[] = [];
  private readonly towers: TowerEntity[] = [];
  private readonly enemies: EnemyEntity[] = [];
  private readonly projectiles: ProjectileEntity[] = [];
  private readonly spawnQueue: SpawnTicket[] = [];

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly badgeProjVec = new THREE.Vector3();
  private readonly keysPressed = new Set<string>();

  // Visual overlays in 3D space
  private readonly rangeRing: THREE.Mesh;
  private readonly stratagemReticle: THREE.Mesh;
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.25);
  private readonly ghostGroup = new THREE.Group();
  private readonly ghostVisuals: Record<TowerType, TowerVisual>;

  // Camera smooth transition state
  private camAnim: {
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
    t: number;
    duration: number;
  } | null = null;

  // Game state
  private gold = DIFFICULTY_CONFIGS.normal.initialGold;
  private lives = INITIAL_LIVES;
  private waveNumber = 1; // 1-based current/next wave
  private wavesCleared = 0;
  private bestWave = 0;
  private bestWaveRecords: Record<string, number> = {};
  private currentWaveDef: WaveDefinition = generateWaveDefinition(1, 'normal');
  private waveActive = false;
  private waveElapsed = 0;
  private autoWave = false;
  private autoWaveTimer: number | null = null;
  private gameSpeed: GameSpeed = 1;
  private paused = false;
  private status: 'ready' | 'playing' | 'defeat' = 'ready';
  private kills = 0;
  private totalDamageDealt = 0;
  private damageByType: Record<TowerType, number> = {
    archer: 0,
    frost: 0,
    cannon: 0,
    lightning: 0,
    bagua: 0,
    furnace: 0,
  };
  private lastRecap: BattleRecap | null = null;
  private savedRun: SavedRunState | null = null;

  private selectedBuildType: TowerType | null = 'archer';
  private selectedTower: TowerEntity | null = null;
  private hoveredPad: BuildPadRuntime | null = null;

  // Stratagem active skills state (#4)
  private activeStratagemTarget: StratagemId | null = null;
  private stratagemCooldowns: Record<StratagemId, number> = {
    ink_rain: 0,
    war_drums: 0,
    fortify: 0,
  };
  private warDrumsTimer = 0;
  private lastHudTickSecond = -1;

  private nextEnemyId = 1;
  private nextTowerId = 1;
  private totalElapsed = 0;
  private lastFrameTime = performance.now();
  private rafId = 0;

  // Pointer drag distinction, multi-touch gesture guard & WYSIWYG click-lock
  private readonly activePointers = new Set<number>();
  private hadMultiTouchGesture = false;
  private pointerDownPos: {
    x: number;
    y: number;
    button: number;
    pointerType: string;
    hoveredEmptyPad: BuildPadRuntime | null;
  } | null = null;

  // Precomputed multi-lane path segments (rebuilt when switching maps)
  private pathLanes: THREE.Vector3[][] = [];
  private laneSegmentLengths: number[][] = [];
  private nextLaneCursor = 0;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    // 1. Renderer
    this.quality = this.loadQuality();
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, this.quality === 'high' ? 2 : 1.25)
    );
    const initW = canvas.clientWidth || window.innerWidth;
    const initH = canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(initW, initH, false);
    this.renderer.shadowMap.enabled = this.quality === 'high';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    // 2. Scene & Ink-wash Fog (留白远山雾气)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(INK_PALETTE.paperBg);
    this.fog = new THREE.FogExp2(INK_PALETTE.paperBg, 0.0115);
    this.scene.fog = this.fog;

    // 3. Camera & Free 360° OrbitControls
    this.camera = new THREE.PerspectiveCamera(44, initW / initH, 0.3, 260);
    this.camera.position.copy(DEFAULT_CAM_POS);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.copy(DEFAULT_CAM_TARGET);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enableRotate = true;
    this.controls.enableZoom = true;
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = false;
    this.controls.minDistance = 4.5;
    this.controls.maxDistance = 68;
    this.controls.minPolarAngle = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.rotateSpeed = 0.85;
    this.controls.panSpeed = 0.9;
    this.controls.zoomSpeed = 1.05;
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    this.controls.update();

    // Cancel camera tween if user starts dragging manually
    this.controls.addEventListener('start', () => {
      this.camAnim = null;
    });

    // 4. Lighting (Dynamic time-of-day ink-wash daylight, sunset, and moonlight)
    this.hemiLight = new THREE.HemisphereLight(0xfaf4e6, 0x8d897c, 1.05);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5e2, 1.45);
    this.sunLight.position.set(22, 34, 18);
    this.sunLight.castShadow = this.quality === 'high';
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 95;
    const d = 28;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x9fb8b3, 0.42);
    this.rimLight.position.set(-25, 16, -20);
    this.scene.add(this.rimLight);

    // 5. Effects & Initial Map Environment + Build Pads
    this.effects = new InkEffectsManager(this.scene);
    this.mountMapGeometry(this.mapId);

    // 7. Range Indicator Ring & Ghost Preview
    const rangeGeo = new THREE.RingGeometry(0.965, 1.0, 64);
    const rangeMat = new THREE.MeshBasicMaterial({
      color: INK_PALETTE.cinnabar,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    this.rangeRing = new THREE.Mesh(rangeGeo, rangeMat);
    this.rangeRing.rotation.x = -Math.PI / 2;
    this.rangeRing.position.y = 0.24;
    this.rangeRing.visible = false;
    this.scene.add(this.rangeRing);

    const reticleGeo = new THREE.RingGeometry(5.65, 6.2, 48);
    const reticleMat = new THREE.MeshBasicMaterial({
      color: 0x45c4ba,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    this.stratagemReticle = new THREE.Mesh(reticleGeo, reticleMat);
    this.stratagemReticle.rotation.x = -Math.PI / 2;
    this.stratagemReticle.position.y = 0.32;
    this.stratagemReticle.visible = false;
    this.scene.add(this.stratagemReticle);

    this.ghostVisuals = {
      archer: createTowerVisual('archer', true),
      frost: createTowerVisual('frost', true),
      cannon: createTowerVisual('cannon', true),
      lightning: createTowerVisual('lightning', true),
      bagua: createTowerVisual('bagua', true),
      furnace: createTowerVisual('furnace', true),
    };
    (Object.values(this.ghostVisuals) as TowerVisual[]).forEach((v) => {
      v.root.visible = false;
      this.ghostGroup.add(v.root);
    });
    this.ghostGroup.visible = false;
    this.scene.add(this.ghostGroup);

    // 8. Load persisted difficulty, per-stage best wave records & autosave, bind listeners & start loop
    this.difficulty = this.loadDifficulty();
    this.gold = DIFFICULTY_CONFIGS[this.difficulty].initialGold;
    this.currentWaveDef = generateWaveDefinition(1, this.difficulty);
    this.savedRun = this.loadAutosave();
    this.bestWaveRecords = this.loadBestWaveRecords();
    this.syncCurrentBestWave();
    this.syncMusicState();
    this.bindEvents();
    this.emitState();
    this.lastFrameTime = performance.now();
    this.loop();
  }

  private syncMusicState(): void {
    const intensity = !this.waveActive
      ? 'prep'
      : this.currentWaveDef.isMilestone
        ? 'milestone'
        : 'battle';
    this.audio.setMusicState(intensity, this.activeAtmosphere);
  }

  private resetDamageStats(): void {
    this.totalDamageDealt = 0;
    this.lastRecap = null;
    for (const t of ALL_TOWER_TYPES) {
      this.damageByType[t] = 0;
    }
  }

  private loadAutosave(): SavedRunState | null {
    try {
      const raw = window.localStorage.getItem(AUTOSAVE_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as SavedRunState;
      if (
        !parsed ||
        parsed.version !== 1 ||
        !MAP_DEFINITIONS[parsed.mapId] ||
        !DIFFICULTY_CONFIGS[parsed.difficulty] ||
        !Array.isArray(parsed.towers)
      ) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  private persistAutosave(): void {
    if (this.status === 'defeat' || this.waveActive) return;
    if (this.towers.length === 0 && this.waveNumber <= 1) return;
    const payload: SavedRunState = {
      version: 1,
      mapId: this.mapId,
      difficulty: this.difficulty,
      gold: this.gold,
      lives: this.lives,
      waveNumber: this.waveNumber,
      wavesCleared: this.wavesCleared,
      kills: this.kills,
      totalDamageDealt: Math.round(this.totalDamageDealt),
      damageByType: { ...this.damageByType },
      towers: this.towers.map((t) => ({
        padId: t.pad.id,
        type: t.type,
        level: t.level,
        totalInvested: t.totalInvested,
        kills: t.kills,
        damageDealt: Math.round(t.damageDealt),
        targetMode: t.targetMode,
      })),
      savedAt: Date.now(),
    };
    this.savedRun = payload;
    try {
      window.localStorage.setItem(AUTOSAVE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage failures
    }
  }

  public clearSavedRun(): void {
    this.savedRun = null;
    try {
      window.localStorage.removeItem(AUTOSAVE_STORAGE_KEY);
    } catch {
      // Ignore storage failures
    }
    this.emitState();
  }

  private loadLeaderboard(): LeaderboardEntry[] {
    try {
      const raw = window.localStorage.getItem(LEADERBOARD_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as LeaderboardEntry[]).slice(0, 5) : [];
    } catch {
      return [];
    }
  }

  private recordLeaderboardAndBuildRecap(): BattleRecap {
    const total = Math.max(1, Math.round(this.totalDamageDealt));
    const breakdown = ALL_TOWER_TYPES.map((type) => ({
      type,
      damage: Math.round(this.damageByType[type] ?? 0),
      share: Math.round(((this.damageByType[type] ?? 0) / total) * 100),
    }))
      .filter((item) => item.damage > 0)
      .sort((a, b) => b.damage - a.damage);

    let mvpTower: TowerEntity | null = null;
    for (const t of this.towers) {
      if (
        !mvpTower ||
        t.damageDealt > mvpTower.damageDealt ||
        (t.damageDealt === mvpTower.damageDealt && t.kills > mvpTower.kills)
      ) {
        mvpTower = t;
      }
    }
    const mvp =
      mvpTower && (mvpTower.damageDealt > 0 || mvpTower.kills > 0)
        ? {
            type: mvpTower.type,
            level: mvpTower.level,
            kills: mvpTower.kills,
            damageDealt: Math.round(mvpTower.damageDealt),
          }
        : null;

    const entry: LeaderboardEntry = {
      mapId: this.mapId,
      difficulty: this.difficulty,
      wavesCleared: this.wavesCleared,
      kills: this.kills,
      totalDamage: Math.round(this.totalDamageDealt),
      mvpName: mvp
        ? `${TOWER_CONFIGS[mvp.type].name}·${toChineseNumeral(mvp.level)}阶`
        : '—',
      timestamp: Date.now(),
    };

    const board = [...this.loadLeaderboard(), entry]
      .sort(
        (a, b) =>
          b.wavesCleared - a.wavesCleared ||
          b.kills - a.kills ||
          b.totalDamage - a.totalDamage
      )
      .slice(0, 5);
    try {
      window.localStorage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(board));
    } catch {
      // Ignore storage failures
    }

    return {
      totalDamage: Math.round(this.totalDamageDealt),
      damageByType: breakdown,
      mvp,
      leaderboard: board,
    };
  }

  public resumeSavedRun(): boolean {
    const save = this.savedRun ?? this.loadAutosave();
    if (!save) return false;

    this.difficulty = save.difficulty;
    this.saveDifficulty(save.difficulty);
    const needRemount = save.mapId !== this.mapId;
    this.mapId = save.mapId;
    this.atmosphereMode = 'auto';

    this.enemies.forEach((e) => this.scene.remove(e.visual.root));
    this.enemies.length = 0;
    this.projectiles.forEach((p) => this.scene.remove(p.mesh));
    this.projectiles.length = 0;
    this.towers.forEach((t) => {
      this.scene.remove(t.visual.root);
      t.pad.tower = null;
    });
    this.towers.length = 0;
    this.spawnQueue.length = 0;
    this.effects.clearDynamic();

    if (needRemount) {
      this.mountMapGeometry(save.mapId);
    }

    this.gold = save.gold;
    this.lives = Math.max(1, Math.min(INITIAL_LIVES, save.lives));
    this.waveNumber = Math.max(1, save.waveNumber);
    this.wavesCleared = Math.max(0, save.wavesCleared);
    this.kills = Math.max(0, save.kills);
    this.resetDamageStats();
    this.totalDamageDealt = Math.max(0, save.totalDamageDealt || 0);
    for (const t of ALL_TOWER_TYPES) {
      this.damageByType[t] = Math.max(0, save.damageByType?.[t] ?? 0);
    }
    this.currentWaveDef = generateWaveDefinition(this.waveNumber, this.difficulty);
    this.waveActive = false;
    this.waveElapsed = 0;
    this.autoWaveTimer = null;
    this.nextLaneCursor = 0;
    this.paused = false;
    this.status = this.waveNumber > 1 ? 'playing' : 'ready';
    this.selectedTower = null;
    this.selectedBuildType = 'archer';
    this.hoveredPad = null;

    for (const rec of save.towers) {
      const pad = this.pads.find((p) => p.id === rec.padId);
      if (!pad || pad.tower || !TOWER_CONFIGS[rec.type]) continue;
      this.spawnTowerOnPad(
        pad,
        rec.type,
        Math.max(1, rec.level),
        rec.totalInvested,
        rec.kills,
        rec.damageDealt,
        rec.targetMode
      );
    }

    this.syncCurrentBestWave();
    this.syncActiveAtmosphere(false);
    this.syncMusicState();
    this.updateSelectionVisuals();
    this.resetCamera();

    const mapDef = MAP_DEFINITIONS[this.mapId];
    this.audio.unlock();
    this.audio.playWaveStart();
    this.callbacks.onScrollBanner?.({
      seal: '续',
      title: `续守前局 · ${mapDef.name}`,
      subtitle: `第 ${this.waveNumber} 波待发 · 已恢复 ${this.towers.length} 座古塔阵型`,
      tone: 'atmosphere',
    });
    this.callbacks.onNotice(
      `已恢复「${mapDef.name}」第 ${this.waveNumber} 波进度`,
      'good'
    );
    this.emitState();
    return true;
  }

  private loadDifficulty(): DifficultyId {
    try {
      const saved = window.localStorage.getItem('ink_td_difficulty');
      if (saved === 'easy' || saved === 'normal' || saved === 'hard') {
        return saved;
      }
      return 'normal';
    } catch {
      return 'normal';
    }
  }

  private saveDifficulty(diff: DifficultyId): void {
    try {
      window.localStorage.setItem('ink_td_difficulty', diff);
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }

  private getBestWaveKey(mapId: MapId, difficulty: DifficultyId): string {
    return `${mapId}:${difficulty}`;
  }

  private loadBestWaveRecords(): Record<string, number> {
    const records: Record<string, number> = {};
    let loadedV2 = false;
    try {
      const raw = window.localStorage.getItem(BEST_WAVES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        if (parsed && typeof parsed === 'object') {
          for (const [k, v] of Object.entries(parsed)) {
            if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
              records[k] = Math.floor(v);
            }
          }
          loadedV2 = true;
        }
      }
    } catch {
      // Ignore storage failures
    }

    // One-time backfill from existing per-map leaderboard entries & active autosave (never copies a global number to unplayed maps!)
    if (!loadedV2) {
      for (const row of this.loadLeaderboard()) {
        if (row.wavesCleared > 0 && MAP_DEFINITIONS[row.mapId]) {
          const key = this.getBestWaveKey(row.mapId, row.difficulty);
          records[key] = Math.max(records[key] ?? 0, row.wavesCleared);
        }
      }
      if (this.savedRun && this.savedRun.wavesCleared > 0) {
        const key = this.getBestWaveKey(
          this.savedRun.mapId,
          this.savedRun.difficulty
        );
        records[key] = Math.max(records[key] ?? 0, this.savedRun.wavesCleared);
      }
      if (Object.keys(records).length > 0) {
        try {
          window.localStorage.setItem(
            BEST_WAVES_STORAGE_KEY,
            JSON.stringify(records)
          );
        } catch {
          // Ignore storage failures
        }
      }
    }

    return records;
  }

  private syncCurrentBestWave(): void {
    const key = this.getBestWaveKey(this.mapId, this.difficulty);
    this.bestWave = this.bestWaveRecords[key] ?? 0;
  }

  private saveBestWave(wave: number): void {
    const key = this.getBestWaveKey(this.mapId, this.difficulty);
    const prev = this.bestWaveRecords[key] ?? 0;
    if (wave <= prev) {
      this.bestWave = prev;
      return;
    }
    this.bestWaveRecords[key] = wave;
    this.bestWave = wave;
    try {
      window.localStorage.setItem(
        BEST_WAVES_STORAGE_KEY,
        JSON.stringify(this.bestWaveRecords)
      );
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }

  private loadQuality(): GraphicsQuality {
    try {
      const saved = window.localStorage.getItem('ink_td_quality');
      return saved === 'smooth' ? 'smooth' : 'high';
    } catch {
      return 'high';
    }
  }

  private saveQuality(q: GraphicsQuality): void {
    try {
      window.localStorage.setItem('ink_td_quality', q);
    } catch {
      // Ignore storage failures
    }
  }

  private syncActiveAtmosphere(announceScroll = false): void {
    const mapStartAtmo = MAP_DEFINITIONS[this.mapId].defaultAtmosphere;
    const nextId: AtmosphereId =
      this.atmosphereMode === 'auto'
        ? getAutoAtmosphereForWave(this.waveNumber, mapStartAtmo)
        : this.atmosphereMode;
    const changed = nextId !== this.activeAtmosphere;
    this.activeAtmosphere = nextId;
    this.syncMusicState();
    if (changed && announceScroll) {
      const preset = ATMOSPHERE_PRESETS[nextId];
      this.callbacks.onScrollBanner?.({
        seal: preset.sealText,
        title: `天时流转 · ${preset.name}`,
        subtitle: preset.poetry,
        tone: 'atmosphere',
      });
    }
  }

  private mountMapGeometry(mapId: MapId): void {
    // Remove previous environment & build pads if switching maps
    if (this.env) {
      this.scene.remove(this.env.group);
    }
    for (const pad of this.pads) {
      this.scene.remove(pad.group);
    }
    this.pads.length = 0;

    const mapDef = MAP_DEFINITIONS[mapId];
    this.pathLanes = mapDef.paths.map((lane) =>
      lane.map((p) => new THREE.Vector3(p.x, p.y, p.z))
    );
    this.laneSegmentLengths = this.pathLanes.map((lane) => {
      const lengths: number[] = [];
      for (let i = 0; i < lane.length - 1; i++) {
        lengths.push(lane[i].distanceTo(lane[i + 1]));
      }
      return lengths;
    });
    this.nextLaneCursor = 0;

    switch (mapId) {
      case 'westlake':
        this.env = createWestLakeEnvironment();
        break;
      case 'jianmen':
        this.env = createJianmenEnvironment();
        break;
      case 'chibi':
        this.env = createChibiEnvironment();
        break;
      case 'taohua':
        this.env = createTaohuaEnvironment();
        break;
      case 'dunhuang':
        this.env = createDunhuangEnvironment();
        break;
      case 'valley':
      default:
        this.env = createInkEnvironment();
        break;
    }
    this.scene.add(this.env.group);

    mapDef.buildPads.forEach((padDef) => {
      const py = padDef.y ?? 0;
      const { group, hitMesh, ringMesh } = createBuildPadMesh(padDef.id);
      group.position.set(padDef.x, py, padDef.z);
      this.scene.add(group);
      this.pads.push({
        id: padDef.id,
        position: new THREE.Vector3(padDef.x, py, padDef.z),
        group,
        hitMesh,
        ringMesh,
        tower: null,
      });
    });
  }

  // ---- Public API for HUD ----

  public selectBuildType(type: TowerType | null): void {
    this.selectedBuildType = type;
    if (type !== null) {
      this.selectedTower = null;
      this.activeStratagemTarget = null;
      this.stratagemReticle.visible = false;
    }
    this.updateSelectionVisuals();
    this.emitState();
  }

  public activateStratagem(id: StratagemId): void {
    if (this.status === 'defeat') return;
    const cfg = STRATAGEM_CONFIGS[id];
    const cd = this.stratagemCooldowns[id];
    if (cd > 0.05) {
      this.callbacks.onNotice(
        `「${cfg.name}」冷却中（还剩 ${Math.ceil(cd)} 秒）`,
        'warn'
      );
      return;
    }
    if (cfg.cost > 0 && this.gold < cfg.cost) {
      this.callbacks.onNotice(
        `银两不足！「${cfg.name}」需 ${cfg.cost} 银两`,
        'warn'
      );
      return;
    }

    this.audio.unlock();

    if (cfg.needsTarget) {
      // Toggle target reticle mode for Ink Rain
      if (this.activeStratagemTarget === id) {
        this.activeStratagemTarget = null;
        this.stratagemReticle.visible = false;
        this.emitState();
        return;
      }
      this.activeStratagemTarget = id;
      this.selectedBuildType = null;
      this.selectedTower = null;
      this.stratagemReticle.visible = true;
      this.updateSelectionVisuals();
      this.callbacks.onNotice(
        '请在战场上点击释放「天降墨雨」（按 Esc 取消）',
        'info'
      );
      this.emitState();
      return;
    }

    if (id === 'war_drums') {
      this.stratagemCooldowns.war_drums = cfg.cooldown;
      this.warDrumsTimer = 8.0;
      this.audio.playWarDrumsSkill();
      for (const t of this.towers) {
        this.effects.spawnPulseRing(t.pad.position, 2.6, INK_PALETTE.ochreGold);
      }
      this.callbacks.onScrollBanner?.({
        seal: '鼓',
        title: '兵法锦囊 · 急鼓催军',
        subtitle: '三通战鼓雷动！全图古塔攻速提升 +50%（持续 8 秒）',
        tone: 'milestone',
      });
      this.callbacks.onNotice('急鼓催军！全图防御塔攻速 +50%（8 秒）', 'good');
      this.emitState();
      return;
    }

    if (id === 'fortify') {
      this.gold -= cfg.cost;
      this.stratagemCooldowns.fortify = cfg.cooldown;
      const beforeLives = this.lives;
      this.lives = Math.min(INITIAL_LIVES, this.lives + 3);
      const healed = this.lives - beforeLives;

      // Raise a golden barricade shockwave at the citadel gate slowing nearby enemies
      const gatePos =
        this.pathLanes[0]?.[this.pathLanes[0].length - 1] ??
        new THREE.Vector3(19, 0.3, 0);
      this.effects.spawnPulseRing(gatePos, 11.5, INK_PALETTE.ochreGold);
      let slowedCount = 0;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        if (e.visual.root.position.distanceTo(gatePos) <= 16) {
          e.chillFactor = Math.max(e.chillFactor, 0.45);
          e.chillTimer = Math.max(e.chillTimer, 4.5);
          e.visual.setChilled(true);
          slowedCount += 1;
        }
      }
      this.audio.playVictory();
      const healMsg = healed > 0 ? `城防修缮 +${healed}` : '城防已满';
      const slowMsg = slowedCount > 0 ? `，震滞 ${slowedCount} 只逼近妖魔` : '';
      this.callbacks.onNotice(`固守城关！${healMsg}${slowMsg}`, 'good');
      this.persistAutosave();
      this.emitState();
    }
  }

  public castInkRainAt(targetPos: THREE.Vector3): void {
    const cfg = STRATAGEM_CONFIGS.ink_rain;
    if (this.stratagemCooldowns.ink_rain > 0.05) return;

    this.activeStratagemTarget = null;
    this.stratagemReticle.visible = false;
    this.stratagemCooldowns.ink_rain = cfg.cooldown;

    const radius = 6.2;
    const damage = Math.round(
      115 * Math.pow(Math.max(1, this.currentWaveDef.hpMultiplier), 0.58)
    );
    this.effects.spawnInkRainStrike(targetPos, radius);
    this.audio.playFrostHit();
    this.audio.playCannonExplosion();

    let hits = 0;
    const rSq = radius * radius;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.visual.root.position.x - targetPos.x;
      const dz = e.visual.root.position.z - targetPos.z;
      if (dx * dx + dz * dz <= rSq) {
        hits += 1;
        if (e.stealth) {
          e.revealedTimer = Math.max(e.revealedTimer, 5.0);
        }
        e.chillFactor = Math.max(e.chillFactor, 0.45);
        e.chillTimer = Math.max(e.chillTimer, 4.0);
        e.visual.setChilled(true);
        this.damageEnemy(e, damage, null, 0x76ebe2);
      }
    }

    this.callbacks.onNotice(
      hits > 0
        ? `天降墨雨命中 ${hits} 只妖魔（每只 ${damage} 伤害并强力减速）`
        : '天降墨雨已落下',
      'good'
    );
    this.emitState();
  }

  private resetStratagems(): void {
    this.activeStratagemTarget = null;
    this.stratagemReticle.visible = false;
    this.stratagemCooldowns.ink_rain = 0;
    this.stratagemCooldowns.war_drums = 0;
    this.stratagemCooldowns.fortify = 0;
    this.warDrumsTimer = 0;
  }

  public startNextWave(): void {
    if (this.status === 'defeat') return;
    if (this.waveActive) return;

    const waveDef = this.currentWaveDef;
    this.spawnQueue.length = 0;
    let cursorTime = 0.25;
    for (const group of waveDef.groups) {
      if (group.delayBefore) cursorTime += group.delayBefore;
      for (let i = 0; i < group.count; i++) {
        this.spawnQueue.push({
          type: group.type,
          spawnTime: cursorTime,
        });
        cursorTime += group.interval;
      }
    }

    this.waveActive = true;
    this.waveElapsed = 0;
    this.autoWaveTimer = null;
    this.status = 'playing';
    this.paused = false;
    this.audio.unlock();
    this.audio.playWaveStart();

    // Update dynamic time-of-day, BGM intensity & scroll banner
    const prevAtmo = this.activeAtmosphere;
    this.syncActiveAtmosphere(false);
    this.syncMusicState();
    const atmoPreset = ATMOSPHERE_PRESETS[this.activeAtmosphere];

    if (waveDef.isMilestone) {
      this.callbacks.onScrollBanner?.({
        seal: '阵',
        title: `第 ${waveDef.waveNumber} 波 · ${waveDef.name}`,
        subtitle: `${atmoPreset.name} · ${waveDef.subtitle}`,
        tone: 'milestone',
      });
    } else if (this.activeAtmosphere !== prevAtmo) {
      this.callbacks.onScrollBanner?.({
        seal: atmoPreset.sealText,
        title: `天时流转 · ${atmoPreset.name}`,
        subtitle: `${atmoPreset.poetry} · 第 ${waveDef.waveNumber} 波来袭`,
        tone: 'atmosphere',
      });
    }

    this.callbacks.onNotice(
      `第 ${waveDef.waveNumber} 波 · ${waveDef.name}`,
      waveDef.isMilestone ? 'warn' : 'info'
    );
    this.emitState();
  }

  public cycleAtmosphereMode(): void {
    const modes: AtmosphereMode[] = ['auto', ...ATMOSPHERE_ORDER];
    const idx = modes.indexOf(this.atmosphereMode);
    this.atmosphereMode = modes[(idx + 1) % modes.length];
    this.syncActiveAtmosphere(false);
    const preset = ATMOSPHERE_PRESETS[this.activeAtmosphere];
    this.callbacks.onNotice(
      this.atmosphereMode === 'auto'
        ? `天时已切回自动流转（当前：${preset.name}）`
        : `天时已定格：${preset.name} · ${preset.poetry}`,
      'info'
    );
    this.emitState();
  }

  public toggleQuality(): void {
    this.quality = this.quality === 'high' ? 'smooth' : 'high';
    this.saveQuality(this.quality);

    const isHigh = this.quality === 'high';
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, isHigh ? 2 : 1.25));
    this.renderer.shadowMap.enabled = isHigh;
    this.sunLight.castShadow = isHigh;
    this.renderer.shadowMap.needsUpdate = true;

    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);

    this.callbacks.onNotice(
      isHigh ? '已切换至高画质（柔光阴影 · 宫灯点光 · 宣纸肌理）' : '已切换至流畅模式（精简阴影与粒子，适合高波次同屏）',
      'info'
    );
    this.emitState();
  }

  public toggleAutoWave(): void {
    this.autoWave = !this.autoWave;
    if (this.autoWave && !this.waveActive && this.status === 'playing') {
      this.autoWaveTimer = 2.5;
    } else if (!this.autoWave) {
      this.autoWaveTimer = null;
    }
    this.emitState();
  }

  public togglePause(): void {
    if (this.status === 'defeat') return;
    this.paused = !this.paused;
    this.emitState();
  }

  public setPaused(paused: boolean): void {
    if (this.status === 'defeat') return;
    if (this.paused === paused) return;
    this.paused = paused;
    this.emitState();
  }

  public hasActiveProgress(): boolean {
    return (
      this.status === 'playing' ||
      this.towers.length > 0 ||
      this.waveNumber > 1
    );
  }

  /**
   * Cleanly tears down the active battle so the player returns to the FrontPage
   * Stage Select screen with zero background wave activity.
   */
  public exitToFrontPage(): void {
    this.enemies.forEach((e) => this.scene.remove(e.visual.root));
    this.enemies.length = 0;
    this.projectiles.forEach((p) => this.scene.remove(p.mesh));
    this.projectiles.length = 0;
    this.towers.forEach((t) => {
      this.scene.remove(t.visual.root);
      t.pad.tower = null;
    });
    this.towers.length = 0;
    this.spawnQueue.length = 0;
    this.effects.clearDynamic();

    this.gold = DIFFICULTY_CONFIGS[this.difficulty].initialGold;
    this.lives = INITIAL_LIVES;
    this.waveNumber = 1;
    this.wavesCleared = 0;
    this.currentWaveDef = generateWaveDefinition(1, this.difficulty);
    this.waveActive = false;
    this.waveElapsed = 0;
    this.autoWaveTimer = null;
    this.nextLaneCursor = 0;
    this.gameSpeed = 1;
    this.paused = false;
    this.status = 'ready';
    this.kills = 0;
    this.resetDamageStats();
    this.resetStratagems();
    this.selectedTower = null;
    this.selectedBuildType = 'archer';
    this.hoveredPad = null;
    this.syncActiveAtmosphere(false);
    this.syncMusicState();
    this.updateSelectionVisuals();
    this.resetCamera();
    this.emitState();
  }

  public toggleSpeed(): void {
    const idx = GAME_SPEED_STEPS.indexOf(this.gameSpeed);
    this.gameSpeed = GAME_SPEED_STEPS[(idx + 1) % GAME_SPEED_STEPS.length];
    this.emitState();
  }

  public toggleMute(): void {
    this.audio.muted = !this.audio.muted;
    this.emitState();
  }

  public setVolume(value: number): void {
    this.audio.volume = value;
    this.emitState();
  }

  public toggleBgmMute(): void {
    this.audio.bgmMuted = !this.audio.bgmMuted;
    this.emitState();
  }

  public setBgmVolume(value: number): void {
    this.audio.bgmVolume = value;
    this.emitState();
  }

  public setSelectedTowerTargetMode(mode: TargetMode): void {
    const tower = this.selectedTower;
    if (!tower || tower.type === 'bagua') return;
    tower.targetMode = mode;
    this.persistAutosave();
    this.emitState();
  }

  public upgradeSelectedTower(): void {
    const tower = this.selectedTower;
    if (!tower) return;
    const stats = getTowerLevelStats(tower.type, tower.level);
    if (this.gold < stats.upgradeCost) {
      this.callbacks.onNotice('银两不足，无法进阶此塔', 'warn');
      return;
    }

    this.gold -= stats.upgradeCost;
    tower.totalInvested += stats.upgradeCost;
    tower.level += 1;
    tower.visual.setLevel(tower.level);
    this.effects.spawnBuildFlourish(tower.pad.position);
    if (tower.type === 'bagua') {
      this.audio.playBaguaPulse();
    } else {
      this.audio.playUpgrade();
    }
    this.callbacks.onNotice(
      `${TOWER_CONFIGS[tower.type].name} 升至${toChineseNumeral(tower.level)}阶`,
      'good'
    );
    this.persistAutosave();
    this.updateSelectionVisuals();
    this.emitState();
  }

  public sellSelectedTower(): void {
    const tower = this.selectedTower;
    if (!tower) return;

    const refund = Math.floor(tower.totalInvested * 0.72);
    this.gold += refund;
    this.scene.remove(tower.visual.root);
    tower.pad.tower = null;
    const idx = this.towers.indexOf(tower);
    if (idx !== -1) this.towers.splice(idx, 1);

    this.selectedTower = null;
    this.audio.playSell();
    this.callbacks.onNotice(`已拆除，返还 ${refund} 银两`, 'info');
    this.persistAutosave();
    this.updateSelectionVisuals();
    this.emitState();
  }

  public setDifficulty(nextDiff: DifficultyId): void {
    if (nextDiff === this.difficulty) return;
    this.difficulty = nextDiff;
    this.saveDifficulty(nextDiff);
    this.syncCurrentBestWave();
    const cfg = DIFFICULTY_CONFIGS[nextDiff];

    // Difficulty is selected on the FrontPage (clean ready state); safely sync starting gold & wave 1
    if (this.status === 'ready' && this.towers.length === 0) {
      this.gold = cfg.initialGold;
      this.currentWaveDef = generateWaveDefinition(1, this.difficulty);
      this.emitState();
    }
  }

  public selectMap(nextMapId: MapId): void {
    const needRemount = nextMapId !== this.mapId;
    this.mapId = nextMapId;
    this.atmosphereMode = 'auto';

    // Tear down any lingering combat entities before starting the chosen stage
    this.enemies.forEach((e) => this.scene.remove(e.visual.root));
    this.enemies.length = 0;
    this.projectiles.forEach((p) => this.scene.remove(p.mesh));
    this.projectiles.length = 0;
    this.towers.forEach((t) => {
      this.scene.remove(t.visual.root);
      t.pad.tower = null;
    });
    this.towers.length = 0;
    this.spawnQueue.length = 0;
    this.effects.clearDynamic();

    if (needRemount) {
      this.mountMapGeometry(nextMapId);
    }

    this.gold = DIFFICULTY_CONFIGS[this.difficulty].initialGold;
    this.lives = INITIAL_LIVES;
    this.waveNumber = 1;
    this.wavesCleared = 0;
    this.currentWaveDef = generateWaveDefinition(1, this.difficulty);
    this.waveActive = false;
    this.waveElapsed = 0;
    this.autoWaveTimer = null;
    this.nextLaneCursor = 0;
    this.paused = false;
    this.status = 'ready';
    this.kills = 0;
    this.resetDamageStats();
    this.resetStratagems();
    this.selectedTower = null;
    this.selectedBuildType = 'archer';
    this.hoveredPad = null;

    this.syncCurrentBestWave();
    this.syncActiveAtmosphere(false);
    this.syncMusicState();
    this.updateSelectionVisuals();
    this.resetCamera();

    const mapDef = MAP_DEFINITIONS[nextMapId];
    const diffCfg = DIFFICULTY_CONFIGS[this.difficulty];
    this.audio.unlock();
    this.audio.playWaveStart();
    this.callbacks.onScrollBanner?.({
      seal: mapDef.sealText,
      title: `启阵 · ${mapDef.name}`,
      subtitle: `${diffCfg.name}难度（${diffCfg.summary}）· ${mapDef.story}`,
      tone: 'atmosphere',
    });
    this.callbacks.onNotice(
      `已进入「${mapDef.name}」（${diffCfg.name} · ${diffCfg.tierLabel}），请择位建塔布防`,
      'info'
    );
    this.emitState();
  }

  public focusSelectedTower(): void {
    if (!this.selectedTower) return;
    const pos = this.selectedTower.pad.position;
    this.animateCameraTo(
      new THREE.Vector3(pos.x + 6.5, pos.y + 6.2, pos.z + 7.5),
      new THREE.Vector3(pos.x, pos.y + 1.8, pos.z),
      0.55
    );
  }

  public resetCamera(): void {
    const mapDef = MAP_DEFINITIONS[this.mapId];
    const camPos = new THREE.Vector3(...mapDef.defaultCamPos);
    const camTarget = new THREE.Vector3(...mapDef.defaultCamTarget);
    this.animateCameraTo(camPos, camTarget, 0.6);
  }

  public restartGame(): void {
    // Clear enemies
    this.enemies.forEach((e) => this.scene.remove(e.visual.root));
    this.enemies.length = 0;

    // Clear projectiles
    this.projectiles.forEach((p) => this.scene.remove(p.mesh));
    this.projectiles.length = 0;

    // Clear towers
    this.towers.forEach((t) => {
      this.scene.remove(t.visual.root);
      t.pad.tower = null;
    });
    this.towers.length = 0;

    this.spawnQueue.length = 0;
    this.effects.clearDynamic();

    this.gold = DIFFICULTY_CONFIGS[this.difficulty].initialGold;
    this.lives = INITIAL_LIVES;
    this.waveNumber = 1;
    this.wavesCleared = 0;
    this.currentWaveDef = generateWaveDefinition(1, this.difficulty);
    this.waveActive = false;
    this.waveElapsed = 0;
    this.autoWaveTimer = null;
    this.nextLaneCursor = 0;
    this.gameSpeed = 1;
    this.paused = false;
    this.status = 'ready';
    this.kills = 0;
    this.resetDamageStats();
    this.resetStratagems();
    this.selectedTower = null;
    this.selectedBuildType = 'archer';
    this.hoveredPad = null;
    this.syncActiveAtmosphere(false);
    this.syncMusicState();

    this.updateSelectionVisuals();
    this.resetCamera();
    this.callbacks.onNotice('阵局已重置，请择位建塔布防', 'info');
    this.emitState();
  }

  /**
   * Instantly positions the camera & atmosphere for scenic 3D snapshot capture
   * (zero tweening, immediate lighting + environment update).
   */
  public snapScenicView(
    mapId: MapId,
    camPos: [number, number, number],
    camTarget: [number, number, number],
    atmo?: AtmosphereId
  ): void {
    if (mapId !== this.mapId) {
      this.mapId = mapId;
      this.mountMapGeometry(mapId);
    }
    this.camAnim = null;
    this.camera.position.set(camPos[0], camPos[1], camPos[2]);
    this.controls.target.set(camTarget[0], camTarget[1], camTarget[2]);
    this.controls.update();

    const targetAtmo = atmo ?? MAP_DEFINITIONS[mapId].defaultAtmosphere;
    this.atmosphereMode = targetAtmo;
    this.activeAtmosphere = targetAtmo;
    lerpAtmosphereToward(this.currentAtmo, targetAtmo, 1);
    this.applyAtmosphereToScene();
    this.env.update(1.2, 0.016, this.currentAtmo, 'high');
    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointercancel', this.handlePointerCancel);
    this.audio.dispose();
    this.controls.dispose();
    this.renderer.dispose();
  }

  // ---- Input & Raycasting ----

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointercancel', this.handlePointerCancel);
  }

  private handleResize = (): void => {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const key = e.key.toLowerCase();
    this.keysPressed.add(key);

    if (key === '1') {
      this.selectBuildType('archer');
    } else if (key === '2') {
      this.selectBuildType('frost');
    } else if (key === '3') {
      this.selectBuildType('cannon');
    } else if (key === '4') {
      this.selectBuildType('lightning');
    } else if (key === '5') {
      this.selectBuildType('bagua');
    } else if (key === '6') {
      this.selectBuildType('furnace');
    } else if (key === 'z') {
      this.activateStratagem('ink_rain');
    } else if (key === 'x') {
      this.activateStratagem('war_drums');
    } else if (key === 'c') {
      this.activateStratagem('fortify');
    } else if (key === 'escape') {
      this.activeStratagemTarget = null;
      this.stratagemReticle.visible = false;
      this.selectedBuildType = null;
      this.selectedTower = null;
      this.updateSelectionVisuals();
      this.emitState();
    } else if (key === 'r') {
      this.resetCamera();
    } else if (key === 'f' && this.selectedTower) {
      this.focusSelectedTower();
    } else if (key === ' ') {
      e.preventDefault();
      this.togglePause();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysPressed.delete(e.key.toLowerCase());
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    this.activePointers.add(e.pointerId);
    if (this.activePointers.size > 1) {
      this.hadMultiTouchGesture = true;
      this.pointerDownPos = null;
      return;
    }

    this.updatePointerNdc(e);
    const padHit = this.raycastPads();
    if (padHit !== this.hoveredPad) {
      this.hoveredPad = padHit;
      this.updateSelectionVisuals();
    }
    const hoveredEmptyPad =
      this.selectedBuildType && this.hoveredPad && !this.hoveredPad.tower
        ? this.hoveredPad
        : null;
    this.pointerDownPos = {
      x: e.clientX,
      y: e.clientY,
      button: e.button,
      pointerType: e.pointerType,
      hoveredEmptyPad,
    };
  };

  private handlePointerCancel = (e: PointerEvent): void => {
    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size === 0) {
      this.hadMultiTouchGesture = false;
    }
    this.pointerDownPos = null;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (e.pointerType === 'touch' && this.activePointers.size > 1) return;
    this.updatePointerNdc(e);

    if (this.activeStratagemTarget === 'ink_rain') {
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      const hitPt = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.groundPlane, hitPt)) {
        this.stratagemReticle.position.set(hitPt.x, 0.32, hitPt.z);
        this.stratagemReticle.visible = true;
      }
      this.canvas.style.cursor = 'crosshair';
      return;
    }

    const padHit = this.raycastPads();
    if (padHit !== this.hoveredPad) {
      this.hoveredPad = padHit;
      this.updateSelectionVisuals();
    }
    const overInteractive =
      (padHit && (!padHit.tower ? this.selectedBuildType !== null : true)) ||
      this.raycastTowers() !== null;
    this.canvas.style.cursor = overInteractive ? 'pointer' : 'grab';
  };

  private handlePointerUp = (e: PointerEvent): void => {
    this.activePointers.delete(e.pointerId);
    if (this.hadMultiTouchGesture) {
      if (this.activePointers.size === 0) {
        this.hadMultiTouchGesture = false;
      }
      this.pointerDownPos = null;
      return;
    }
    if (!this.pointerDownPos) return;
    const dist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y
    );
    const btn = this.pointerDownPos.button;
    const tapThreshold = this.pointerDownPos.pointerType === 'touch' ? 16 : 10;
    const downEmptyPad = this.pointerDownPos.hoveredEmptyPad;
    this.pointerDownPos = null;

    if (dist > tapThreshold || (btn !== 0 && e.pointerType === 'mouse')) return;

    this.updatePointerNdc(e);

    // 0. If Ink Rain stratagem reticle is armed, cast immediately at clicked battlefield point!
    if (this.activeStratagemTarget === 'ink_rain') {
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      const hitPt = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.groundPlane, hitPt)) {
        this.castInkRainAt(hitPt);
      }
      return;
    }

    // 1. WYSIWYG priority in build mode: if the ghost tower is shown on an empty pad,
    // clicking ALWAYS confirms that exact pad (never stolen by a neighboring tower hitbox
    // or micro click-jitter!).
    if (this.selectedBuildType) {
      const targetEmptyPad =
        downEmptyPad && !downEmptyPad.tower
          ? downEmptyPad
          : (() => {
              const p = this.raycastPads();
              return p && !p.tower ? p : null;
            })();
      if (targetEmptyPad) {
        this.tryBuildTower(targetEmptyPad, this.selectedBuildType);
        return;
      }
    }

    // 2. Check click on existing towers
    const clickedTower = this.raycastTowers();
    if (clickedTower) {
      this.selectedTower = clickedTower;
      this.selectedBuildType = null;
      this.updateSelectionVisuals();
      this.emitState();
      return;
    }

    // 3. Check click on build pads (selecting an occupied pad or hinting build mode)
    const clickedPad = this.raycastPads();
    if (clickedPad) {
      if (clickedPad.tower) {
        this.selectedTower = clickedPad.tower;
        this.selectedBuildType = null;
        this.updateSelectionVisuals();
        this.emitState();
      } else if (this.selectedBuildType) {
        this.tryBuildTower(clickedPad, this.selectedBuildType);
      } else {
        this.callbacks.onNotice('请先在下方选择要建造的防御塔', 'info');
      }
      return;
    }

    // 4. Clicked empty terrain: clear selected tower inspector
    if (this.selectedTower) {
      this.selectedTower = null;
      this.updateSelectionVisuals();
      this.emitState();
    }
  };

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private raycastPads(): BuildPadRuntime | null {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hitMeshes = this.pads.map((p) => p.hitMesh);
    const hits = this.raycaster.intersectObjects(hitMeshes, false);
    if (hits.length === 0) return null;
    const padId = hits[0].object.userData.padId as string;
    return this.pads.find((p) => p.id === padId) ?? null;
  }

  private raycastTowers(): TowerEntity | null {
    if (this.towers.length === 0) return null;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hitMeshes = this.towers.map((t) => t.hitMesh);
    const hits = this.raycaster.intersectObjects(hitMeshes, false);
    if (hits.length === 0) return null;
    const towerId = hits[0].object.userData.towerId as string;
    return this.towers.find((t) => t.id === towerId) ?? null;
  }

  // ---- Tower Placement ----

  private spawnTowerOnPad(
    pad: BuildPadRuntime,
    type: TowerType,
    level: number,
    totalInvested: number,
    kills = 0,
    damageDealt = 0,
    targetMode?: TargetMode
  ): TowerEntity {
    const visual = createTowerVisual(type, false);
    visual.root.position.copy(pad.position);
    visual.setLevel(level);
    this.scene.add(visual.root);

    const id = `tower-${this.nextTowerId++}`;
    const hitMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.28, 3.6, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.position.y = 1.8;
    hitMesh.userData = { kind: 'tower', towerId: id };
    visual.root.add(hitMesh);

    const defaultMode: TargetMode =
      type === 'frost'
        ? 'smart_frost'
        : type === 'furnace'
          ? 'smart_burn'
          : 'first';
    const tower: TowerEntity = {
      id,
      pad,
      type,
      level,
      totalInvested,
      kills,
      damageDealt,
      targetMode: targetMode ?? defaultMode,
      cooldown: 0.15,
      stunTimer: 0,
      recoilAmount: 0,
      visual,
      hitMesh,
    };

    pad.tower = tower;
    this.towers.push(tower);
    return tower;
  }

  private tryBuildTower(pad: BuildPadRuntime, type: TowerType): void {
    if (this.status === 'defeat') return;
    const cfg = TOWER_CONFIGS[type];
    if (this.gold < cfg.cost) {
      this.callbacks.onNotice(
        `银两不足！建造${cfg.name}需 ${cfg.cost} 银两`,
        'warn'
      );
      return;
    }

    this.gold -= cfg.cost;
    this.spawnTowerOnPad(pad, type, 1, cfg.cost);
    this.effects.spawnBuildFlourish(pad.position);
    if (type === 'bagua') {
      this.audio.playBaguaPulse();
    } else {
      this.audio.playBuild();
    }
    this.callbacks.onNotice(`已筑起 ${cfg.name}`, 'good');
    this.persistAutosave();
    this.updateSelectionVisuals();
    this.emitState();
  }

  private computeTowerAuraBuff(tower: TowerEntity): TowerAuraBuff {
    if (tower.type === 'bagua') {
      return { damageBonus: 0, rateBonus: 0, rangeBonus: 0 };
    }
    let damageBonus = 0;
    let rateBonus = 0;
    let rangeBonus = 0;
    const tx = tower.pad.position.x;
    const tz = tower.pad.position.z;
    for (const other of this.towers) {
      if (other.type !== 'bagua') continue;
      const stats = getTowerLevelStats('bagua', other.level);
      const dx = other.pad.position.x - tx;
      const dz = other.pad.position.z - tz;
      if (dx * dx + dz * dz <= stats.range * stats.range) {
        damageBonus = Math.max(damageBonus, stats.auraDamageBonus ?? 0);
        rateBonus = Math.max(rateBonus, stats.auraRateBonus ?? 0);
        rangeBonus = Math.max(rangeBonus, stats.auraRangeBonus ?? 0);
      }
    }
    return { damageBonus, rateBonus, rangeBonus };
  }

  private countBuffedAllies(baguaTower: TowerEntity): number {
    const stats = getTowerLevelStats('bagua', baguaTower.level);
    const rSq = stats.range * stats.range;
    const bx = baguaTower.pad.position.x;
    const bz = baguaTower.pad.position.z;
    let count = 0;
    for (const other of this.towers) {
      if (other === baguaTower || other.type === 'bagua') continue;
      const dx = other.pad.position.x - bx;
      const dz = other.pad.position.z - bz;
      if (dx * dx + dz * dz <= rSq) count += 1;
    }
    return count;
  }

  private updateSelectionVisuals(): void {
    // Pad ring highlights
    for (const pad of this.pads) {
      const mat = pad.ringMesh.material as THREE.MeshBasicMaterial;
      if (this.selectedTower && this.selectedTower.pad === pad) {
        mat.color.setHex(INK_PALETTE.ochreGold);
        mat.opacity = 0.85;
      } else if (
        this.hoveredPad === pad &&
        !pad.tower &&
        this.selectedBuildType
      ) {
        const canAfford = this.gold >= TOWER_CONFIGS[this.selectedBuildType].cost;
        mat.color.setHex(
          canAfford ? INK_PALETTE.mineralTeal : INK_PALETTE.cinnabar
        );
        mat.opacity = 0.82;
      } else if (!pad.tower && this.selectedBuildType) {
        mat.color.setHex(INK_PALETTE.inkMedium);
        mat.opacity = 0.25;
      } else {
        mat.opacity = 0;
      }
    }

    // Ghost preview & range ring
    if (this.selectedTower) {
      this.ghostGroup.visible = false;
      const stats = getTowerLevelStats(
        this.selectedTower.type,
        this.selectedTower.level
      );
      const aura = this.computeTowerAuraBuff(this.selectedTower);
      const effectiveRange = stats.range * (1 + aura.rangeBonus);
      this.rangeRing.visible = true;
      this.rangeRing.position.set(
        this.selectedTower.pad.position.x,
        this.selectedTower.pad.position.y + 0.26,
        this.selectedTower.pad.position.z
      );
      this.rangeRing.scale.setScalar(effectiveRange);
      (this.rangeRing.material as THREE.MeshBasicMaterial).color.setHex(
        this.selectedTower.type === 'bagua'
          ? INK_PALETTE.mineralTeal
          : INK_PALETTE.ochreGold
      );
    } else if (
      this.hoveredPad &&
      !this.hoveredPad.tower &&
      this.selectedBuildType
    ) {
      const cfg = TOWER_CONFIGS[this.selectedBuildType];
      const range = cfg.levels[0].range;
      this.ghostGroup.visible = true;
      this.ghostGroup.position.copy(this.hoveredPad.position);
      (Object.keys(this.ghostVisuals) as TowerType[]).forEach((key) => {
        this.ghostVisuals[key].root.visible = key === this.selectedBuildType;
      });

      this.rangeRing.visible = true;
      this.rangeRing.position.set(
        this.hoveredPad.position.x,
        this.hoveredPad.position.y + 0.26,
        this.hoveredPad.position.z
      );
      this.rangeRing.scale.setScalar(range);
      const canAfford = this.gold >= cfg.cost;
      (this.rangeRing.material as THREE.MeshBasicMaterial).color.setHex(
        canAfford ? INK_PALETTE.mineralTeal : INK_PALETTE.cinnabar
      );
    } else {
      this.ghostGroup.visible = false;
      this.rangeRing.visible = false;
    }
  }

  // ---- Main Loop ----

  private loop = (): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const now = performance.now();
    const rawDt = Math.min((now - this.lastFrameTime) / 1000, 0.05);
    this.lastFrameTime = now;

    this.totalElapsed += rawDt;

    // Camera controls & keyboard pan always work smoothly even when paused!
    this.updateCameraControls(rawDt);

    // Smoothly interpolate time-of-day lighting, fog, sky, lanterns & rain
    lerpAtmosphereToward(
      this.currentAtmo,
      this.activeAtmosphere,
      Math.min(1, rawDt * 1.45)
    );
    this.applyAtmosphereToScene();
    this.env.update(this.totalElapsed, rawDt, this.currentAtmo, this.quality);
    this.effects.setAtmosphereMotes(this.currentAtmo.moteColor, this.quality);

    // Simulation step
    const simDt =
      this.paused || this.status === 'defeat' ? 0 : rawDt * this.gameSpeed;

    if (simDt > 0) {
      // Tick active stratagem cooldowns & War Drums buff timer
      let stratagemDirty = false;
      for (const sid of STRATAGEM_ORDER) {
        if (this.stratagemCooldowns[sid] > 0) {
          this.stratagemCooldowns[sid] = Math.max(
            0,
            this.stratagemCooldowns[sid] - simDt
          );
          stratagemDirty = true;
        }
      }
      if (this.warDrumsTimer > 0) {
        this.warDrumsTimer = Math.max(0, this.warDrumsTimer - simDt);
        stratagemDirty = true;
      }

      this.updateWaveSpawner(simDt);
      this.updateEnemies(simDt);
      this.updateTowers(simDt);
      this.updateProjectiles(simDt);

      // Periodic 0.5s HUD sync for smooth cooldown countdowns & Boss HP bar
      const tickHalfSec = Math.floor(this.totalElapsed * 2);
      const hasLiveBoss = this.enemies.some((e) => e.alive && e.isBoss);
      if ((stratagemDirty || hasLiveBoss) && tickHalfSec !== this.lastHudTickSecond) {
        this.lastHudTickSecond = tickHalfSec;
        this.emitState();
      }
    }

    // Billboard enemy HP bars toward the active camera at all times
    for (const enemy of this.enemies) {
      if (enemy.alive && enemy.visual.hpBarGroup.visible) {
        enemy.visual.hpBarGroup.quaternion.copy(this.camera.quaternion);
      }
    }

    this.effects.update(simDt > 0 ? simDt : rawDt * 0.3, this.totalElapsed);
    this.renderer.render(this.scene, this.camera);
    this.emitTowerBadgesFrame();
  };

  private emitTowerBadgesFrame(): void {
    const cb = this.callbacks.onTowerBadgesFrame;
    if (!cb) return;
    if (this.towers.length === 0) {
      cb([]);
      return;
    }

    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const items: TowerOverlayMetric[] = [];

    for (const t of this.towers) {
      const crownHeight =
        t.type === 'archer'
          ? 5.05
          : t.type === 'lightning'
            ? 5.25
            : t.type === 'frost'
              ? 4.65
              : t.type === 'bagua'
                ? 4.55
                : t.type === 'furnace'
                  ? 4.35
                  : 4.15;
      this.badgeProjVec.set(
        t.pad.position.x,
        t.pad.position.y + crownHeight,
        t.pad.position.z
      );
      this.badgeProjVec.project(this.camera);

      const inFront =
        this.badgeProjVec.z >= -1 &&
        this.badgeProjVec.z <= 1 &&
        this.badgeProjVec.x >= -1.08 &&
        this.badgeProjVec.x <= 1.08 &&
        this.badgeProjVec.y >= -1.08 &&
        this.badgeProjVec.y <= 1.08;

      const screenX = (this.badgeProjVec.x * 0.5 + 0.5) * w;
      const screenY = (-this.badgeProjVec.y * 0.5 + 0.5) * h;

      items.push({
        id: t.id,
        type: t.type,
        kills: t.kills,
        damageDealt: Math.round(t.damageDealt),
        buffedAlliesCount: t.type === 'bagua' ? this.countBuffedAllies(t) : 0,
        screenX,
        screenY,
        visible: inFront,
      });
    }

    cb(items);
  }

  private applyAtmosphereToScene(): void {
    const a = this.currentAtmo;
    (this.scene.background as THREE.Color).copy(a.fogColor);
    this.fog.color.copy(a.fogColor);
    this.fog.density = a.fogDensity;

    this.hemiLight.color.copy(a.hemiSky);
    this.hemiLight.groundColor.copy(a.hemiGround);
    this.hemiLight.intensity = a.hemiIntensity;

    this.sunLight.color.copy(a.sunColor);
    this.sunLight.intensity = a.sunIntensity;
    this.sunLight.position.copy(a.sunPos);

    this.rimLight.color.copy(a.rimColor);
    this.rimLight.intensity = a.rimIntensity;

    this.renderer.toneMappingExposure = a.exposure;
  }

  private updateCameraControls(dt: number): void {
    // Smooth camera preset animation
    if (this.camAnim) {
      this.camAnim.t += dt / this.camAnim.duration;
      const ease = 1 - Math.pow(1 - Math.min(1, this.camAnim.t), 3);
      this.camera.position.lerpVectors(
        this.camAnim.fromPos,
        this.camAnim.toPos,
        ease
      );
      this.controls.target.lerpVectors(
        this.camAnim.fromTarget,
        this.camAnim.toTarget,
        ease
      );
      if (this.camAnim.t >= 1) {
        this.camAnim = null;
      }
    }

    // WASD / Arrow keyboard panning relative to current camera yaw
    const panForward =
      (this.keysPressed.has('w') || this.keysPressed.has('arrowup') ? 1 : 0) -
      (this.keysPressed.has('s') || this.keysPressed.has('arrowdown') ? 1 : 0);
    const panRight =
      (this.keysPressed.has('d') || this.keysPressed.has('arrowright') ? 1 : 0) -
      (this.keysPressed.has('a') || this.keysPressed.has('arrowleft') ? 1 : 0);

    if (panForward !== 0 || panRight !== 0) {
      this.camAnim = null;
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      forward.y = 0;
      forward.normalize();

      const right = new THREE.Vector3()
        .crossVectors(forward, THREE.Object3D.DEFAULT_UP)
        .normalize();

      const panSpeed = 16 * dt;
      const delta = new THREE.Vector3()
        .addScaledVector(forward, panForward * panSpeed)
        .addScaledVector(right, panRight * panSpeed);

      this.controls.target.add(delta);
      this.camera.position.add(delta);
    }

    // Soft clamp target inside the scenic valley so user never gets lost in the void
    this.controls.target.x = THREE.MathUtils.clamp(
      this.controls.target.x,
      -26,
      26
    );
    this.controls.target.z = THREE.MathUtils.clamp(
      this.controls.target.z,
      -20,
      20
    );
    this.controls.target.y = THREE.MathUtils.clamp(
      this.controls.target.y,
      0,
      8
    );

    this.controls.update();
  }

  private animateCameraTo(
    toPos: THREE.Vector3,
    toTarget: THREE.Vector3,
    duration = 0.6
  ): void {
    this.camAnim = {
      fromPos: this.camera.position.clone(),
      toPos,
      fromTarget: this.controls.target.clone(),
      toTarget,
      t: 0,
      duration,
    };
  }

  // ---- Combat & Wave Simulation ----

  private updateWaveSpawner(dt: number): void {
    if (!this.waveActive) {
      // Optional auto-wave countdown between waves
      if (this.autoWave && this.status === 'playing' && this.autoWaveTimer !== null) {
        const prevSec = Math.ceil(this.autoWaveTimer);
        this.autoWaveTimer -= dt;
        if (this.autoWaveTimer <= 0) {
          this.startNextWave();
        } else if (Math.ceil(this.autoWaveTimer) !== prevSec) {
          this.emitState();
        }
      }
      return;
    }

    this.waveElapsed += dt;

    let spawnedAny = false;
    while (
      this.spawnQueue.length > 0 &&
      this.spawnQueue[0].spawnTime <= this.waveElapsed
    ) {
      const ticket = this.spawnQueue.shift()!;
      this.spawnEnemy(ticket.type);
      spawnedAny = true;
    }

    // Wave completion check — seamlessly generates the next endless wave!
    if (this.spawnQueue.length === 0 && this.enemies.length === 0) {
      const completedWave = this.currentWaveDef;
      this.gold += completedWave.bonusGold;
      this.wavesCleared = completedWave.waveNumber;
      this.saveBestWave(this.wavesCleared);

      let milestoneMsg = '';
      if (completedWave.isMilestone) {
        if (this.lives < INITIAL_LIVES) {
          this.lives = Math.min(INITIAL_LIVES, this.lives + 1);
          milestoneMsg = ' · 城防修缮 +1';
        }
        this.audio.playVictory();
      } else {
        this.audio.playUpgrade();
      }

      this.waveActive = false;
      this.waveNumber += 1;
      this.currentWaveDef = generateWaveDefinition(this.waveNumber, this.difficulty);
      this.autoWaveTimer = this.autoWave ? 3.5 : null;
      this.syncMusicState();
      this.persistAutosave();

      this.callbacks.onNotice(
        `第 ${completedWave.waveNumber} 波已清剿，赏银 +${completedWave.bonusGold}${milestoneMsg}（已自动存档）`,
        'good'
      );
      this.emitState();
    } else if (spawnedAny) {
      this.emitState();
    }
  }

  private spawnEnemy(
    type: EnemyType,
    overrideSpawn?: { laneIndex: number; segmentIndex: number; segmentDist: number }
  ): void {
    const scaled = getScaledEnemyStats(type, this.waveNumber, this.difficulty);
    const cfg = ENEMY_CONFIGS[type];

    const laneCount = Math.max(1, this.pathLanes.length);
    const laneIndex = overrideSpawn
      ? overrideSpawn.laneIndex
      : this.nextLaneCursor++ % laneCount;
    const lane = this.pathLanes[laneIndex] ?? this.pathLanes[0];

    const visual = createEnemyVisual(type);
    const flying = Boolean(cfg.flying);
    const stealth = Boolean(cfg.stealth);
    const isBoss = Boolean(cfg.isBoss);

    let flyStart: THREE.Vector3 | undefined;
    let flyEnd: THREE.Vector3 | undefined;
    let flyTotalDist = 0;

    if (flying) {
      const startGround = lane[0];
      const endGround = lane[lane.length - 1];
      const altitude = Math.max(startGround.y, endGround.y) + 3.2;
      flyStart = new THREE.Vector3(startGround.x, altitude, startGround.z);
      flyEnd = new THREE.Vector3(endGround.x, altitude, endGround.z);
      flyTotalDist = Math.max(1, flyStart.distanceTo(flyEnd));
      visual.root.position.copy(flyStart);
      visual.root.lookAt(flyEnd.x, altitude, flyEnd.z);
    } else if (overrideSpawn) {
      const a = lane[overrideSpawn.segmentIndex] ?? lane[0];
      const b = lane[overrideSpawn.segmentIndex + 1] ?? a;
      const segLen =
        this.laneSegmentLengths[laneIndex]?.[overrideSpawn.segmentIndex] ?? 1;
      const frac = segLen > 0 ? overrideSpawn.segmentDist / segLen : 0;
      visual.root.position.lerpVectors(a, b, frac);
      visual.root.lookAt(b.x, visual.root.position.y, b.z);
    } else {
      const start = lane[0];
      visual.root.position.copy(start);
      const next = lane[1] ?? start;
      visual.root.lookAt(next.x, start.y, next.z);
    }

    if (stealth) {
      visual.setStealth(true);
    }

    this.scene.add(visual.root);

    let bossTitle: string | undefined;
    if (isBoss) {
      const bossNames = ['镇岳墨蛟王', '九尾玄狐皇', '焚天饕餮尊', '冥海鲲鹏王'];
      const tierIdx = Math.max(0, Math.floor(this.waveNumber / 10) - 1);
      bossTitle = bossNames[tierIdx % bossNames.length];
      this.audio.playBossRoar();
      this.callbacks.onScrollBanner?.({
        seal: '王',
        title: `山海巨妖 · ${bossTitle}`,
        subtitle: `第 ${this.waveNumber} 波 Boss 降临！半血召唤妖仆并周期震晕古塔`,
        tone: 'milestone',
      });
    }

    this.enemies.push({
      id: this.nextEnemyId++,
      type,
      bossTitle,
      hp: scaled.maxHp,
      maxHp: scaled.maxHp,
      speed: scaled.speed,
      reward: scaled.reward,
      baseDamage: scaled.baseDamage,
      flying,
      flyStart,
      flyEnd,
      flyTotalDist,
      flyDist: 0,
      stealth,
      revealedTimer: 0,
      isCurrentlyStealthed: stealth,
      isBoss,
      bossPhase2: false,
      bossRoarTimer: 7.5,
      laneIndex,
      segmentIndex: overrideSpawn?.segmentIndex ?? 0,
      segmentDist: overrideSpawn?.segmentDist ?? 0,
      totalProgress: 0,
      walkCycle: Math.random() * 10,
      hitFlashTimer: 0,
      hitFlashColor: INK_PALETTE.cinnabarBright,
      bleeding: false,
      bleedDripTimer: 0,
      chillTimer: 0,
      chillFactor: 0,
      burnEffects: new Map(),
      burnEmberTimer: 0,
      shockTimer: 0,
      shockDuration: 0.6,
      shockStrength: 0,
      shockSparkTimer: 0,
      lastDamagedBy: null,
      alive: true,
      visual,
    });
  }

  private updateEnemies(dt: number): void {
    let stateDirty = false;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) {
        this.scene.remove(e.visual.root);
        this.enemies.splice(i, 1);
        stateDirty = true;
        continue;
      }

      // Hit flash & residual electric shock highlight
      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
      }

      // Residual crackling lightning arcs ("丝丝雷") on struck demons
      if (e.shockTimer > 0) {
        e.shockTimer = Math.max(0, e.shockTimer - dt);
        const ratio = e.shockDuration > 0 ? e.shockTimer / e.shockDuration : 0;
        const activeStrength =
          e.shockTimer > 0 ? e.shockStrength * Math.min(1, ratio * 1.45) : 0;
        e.visual.setShocked(activeStrength);

        e.shockSparkTimer -= dt;
        if (e.shockTimer > 0 && e.shockSparkTimer <= 0) {
          e.shockSparkTimer = 0.14 + Math.random() * 0.09;
          const sparkPos = e.visual.root.position.clone();
          sparkPos.y += e.type === 'golem' ? 1.35 : e.type === 'soldier' ? 1.05 : 0.62;
          this.effects.spawnShockCrackle(sparkPos, e.shockStrength > 1.05);
        }
      }

      // Apply emissive highlight: crisp hit flash takes priority, else subtle electric crackle shimmer
      if (e.hitFlashTimer > 0) {
        for (const m of e.visual.hitFlashMaterials) {
          m.emissive.setHex(e.hitFlashColor);
          m.emissiveIntensity = 0.58;
        }
      } else if (e.shockTimer > 0) {
        const pulse = 0.22 + 0.24 * (0.5 + 0.5 * Math.sin(this.totalElapsed * 55));
        for (const m of e.visual.hitFlashMaterials) {
          m.emissive.setHex(0xffe885);
          m.emissiveIntensity = pulse;
        }
      } else {
        for (const m of e.visual.hitFlashMaterials) {
          if (m.emissiveIntensity !== 0) {
            m.emissive.setHex(0x000000);
            m.emissiveIntensity = 0;
          }
        }
      }

      // Bleeding DoT & dripping crimson blood trail
      if (e.bleeding) {
        const bleedDmg = e.maxHp * BLEED_DPS_RATIO * dt;
        e.hp -= bleedDmg;
        this.recordDamage(bleedDmg, e.lastDamagedBy);
        e.visual.setHpRatio(e.hp / e.maxHp);
        if (e.hp <= 0) {
          this.killEnemy(e, e.lastDamagedBy);
          this.scene.remove(e.visual.root);
          this.enemies.splice(i, 1);
          stateDirty = true;
          continue;
        }

        e.bleedDripTimer -= dt;
        if (e.bleedDripTimer <= 0) {
          e.bleedDripTimer = 0.24 + Math.random() * 0.12;
          const bodyPos = e.visual.root.position.clone();
          const groundY = bodyPos.y;
          bodyPos.y += e.type === 'golem' ? 1.2 : e.type === 'soldier' ? 0.95 : 0.55;
          this.effects.spawnBloodDrip(bodyPos, groundY, e.type === 'golem');
        }
      }

      // Hellfire Burning DoT: each Furnace maintains its own independent burn instance
      // (same tower refreshes its own timer; multiple Furnaces stack concurrently!)
      if (e.burnEffects.size > 0) {
        let diedFromBurn = false;
        for (const [towerId, b] of e.burnEffects) {
          b.timer -= dt;
          const burnDmg = (b.dps + e.maxHp * b.percentHp) * dt;
          e.hp -= burnDmg;
          this.recordDamage(burnDmg, b.tower);
          if (b.timer <= 0) {
            e.burnEffects.delete(towerId);
          }
          if (e.hp <= 0) {
            e.visual.setHpRatio(0);
            this.killEnemy(e, b.tower);
            this.scene.remove(e.visual.root);
            this.enemies.splice(i, 1);
            stateDirty = true;
            diedFromBurn = true;
            break;
          }
        }
        if (diedFromBurn) continue;

        e.visual.setHpRatio(e.hp / e.maxHp);
        if (!e.bleeding && e.hp / e.maxHp <= BLEED_HP_THRESHOLD) {
          e.bleeding = true;
          e.bleedDripTimer = 0.08;
          e.visual.setBleeding(true);
        }

        e.burnEmberTimer -= dt;
        if (e.burnEmberTimer <= 0) {
          e.burnEmberTimer = Math.max(
            0.1,
            (0.2 + Math.random() * 0.12) / Math.min(2.5, e.burnEffects.size)
          );
          const emberPos = e.visual.root.position.clone();
          emberPos.y += e.type === 'golem' ? 1.35 : e.type === 'soldier' ? 1.0 : 0.6;
          this.effects.spawnBurnEmber(
            emberPos,
            e.type === 'golem' || e.burnEffects.size > 1
          );
        }
        if (e.burnEffects.size === 0) {
          e.visual.setBurning(false);
        }
      }

      // Frost chill slow decay
      if (e.chillTimer > 0) {
        e.chillTimer -= dt;
        if (e.chillTimer <= 0) {
          e.chillTimer = 0;
          e.chillFactor = 0;
          e.visual.setChilled(false);
        }
      }

      // Stealth detection for 画皮魅影 (revealed by Bagua Aura, close tower proximity, or Ink Rain/AoE)
      if (e.stealth) {
        if (e.revealedTimer > 0) {
          e.revealedTimer = Math.max(0, e.revealedTimer - dt);
        }
        let detected = e.revealedTimer > 0;
        if (!detected) {
          const ex = e.visual.root.position.x;
          const ez = e.visual.root.position.z;
          for (const t of this.towers) {
            const dx = t.pad.position.x - ex;
            const dz = t.pad.position.z - ez;
            const detectR =
              t.type === 'bagua'
                ? getTowerLevelStats('bagua', t.level).range
                : 4.6;
            if (dx * dx + dz * dz <= detectR * detectR) {
              detected = true;
              break;
            }
          }
        }
        const shouldBeStealthed = !detected;
        if (shouldBeStealthed !== e.isCurrentlyStealthed) {
          e.isCurrentlyStealthed = shouldBeStealthed;
          e.visual.setStealth(shouldBeStealthed);
        }
      }

      // Boss Phase 2 (50% HP summon) & periodic tower-stunning roar
      if (e.isBoss) {
        if (!e.bossPhase2 && e.hp <= e.maxHp * 0.5) {
          e.bossPhase2 = true;
          this.audio.playBossRoar();
          this.effects.spawnPulseRing(
            e.visual.root.position,
            7.5,
            INK_PALETTE.cinnabarBright
          );
          this.callbacks.onNotice(
            `${e.bossTitle ?? '山海巨妖'}狂暴！召唤灵狐与画皮魅影突袭！`,
            'warn'
          );
          const posHint = {
            laneIndex: e.laneIndex,
            segmentIndex: e.segmentIndex,
            segmentDist: e.segmentDist,
          };
          this.spawnEnemy('fox', posHint);
          this.spawnEnemy('fox', posHint);
          this.spawnEnemy('phantom', posHint);
          stateDirty = true;
        }
        e.bossRoarTimer -= dt;
        if (e.bossRoarTimer <= 0) {
          e.bossRoarTimer = 9.0;
          this.audio.playBossRoar();
          this.effects.spawnPulseRing(e.visual.root.position, 6.8, 0x9c2824);
          let nearestTower: TowerEntity | null = null;
          let bestDistSq = 6.8 * 6.8;
          for (const t of this.towers) {
            if (t.type === 'bagua') continue;
            const dx = t.pad.position.x - e.visual.root.position.x;
            const dz = t.pad.position.z - e.visual.root.position.z;
            const dSq = dx * dx + dz * dz;
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              nearestTower = t;
            }
          }
          if (nearestTower) {
            nearestTower.stunTimer = Math.max(nearestTower.stunTimer, 2.2);
            this.effects.spawnPulseRing(
              nearestTower.pad.position,
              2.2,
              INK_PALETTE.cinnabar
            );
            this.callbacks.onNotice(
              `${e.bossTitle ?? '妖王'}怒吼震晕了一座${TOWER_CONFIGS[nearestTower.type].name}！`,
              'warn'
            );
          }
        }
      }

      // Advance along path (flying kites soar in a straight aerial vector directly to the citadel!)
      const bleedScale = e.bleeding ? BLEED_SPEED_MULTIPLIER : 1.0;
      const chillScale = e.chillTimer > 0 ? 1 - e.chillFactor : 1.0;
      const moveScale = Math.max(0.15, bleedScale * chillScale);
      let step = e.speed * moveScale * dt;
      e.totalProgress += step;
      e.walkCycle += dt * moveScale;

      let leaked = false;
      if (e.flying && e.flyStart && e.flyEnd) {
        e.flyDist += step;
        if (e.flyDist >= e.flyTotalDist) {
          leaked = true;
        } else {
          const frac = e.flyDist / e.flyTotalDist;
          e.visual.root.position.lerpVectors(e.flyStart, e.flyEnd, frac);
          const targetYaw = Math.atan2(
            e.flyEnd.x - e.flyStart.x,
            e.flyEnd.z - e.flyStart.z
          );
          e.visual.root.rotation.y = lerpAngle(
            e.visual.root.rotation.y,
            targetYaw,
            Math.min(1, dt * 10)
          );
        }
      } else {
        const lane = this.pathLanes[e.laneIndex] ?? this.pathLanes[0];
        const segLengths =
          this.laneSegmentLengths[e.laneIndex] ?? this.laneSegmentLengths[0];

        while (step > 0) {
          const segLen = segLengths[e.segmentIndex];
          const remaining = segLen - e.segmentDist;
          if (step >= remaining) {
            step -= remaining;
            e.segmentIndex += 1;
            e.segmentDist = 0;
            if (e.segmentIndex >= segLengths.length) {
              leaked = true;
              break;
            }
          } else {
            e.segmentDist += step;
            step = 0;
          }
        }

        if (!leaked) {
          const a = lane[e.segmentIndex];
          const b = lane[e.segmentIndex + 1];
          const segLen = segLengths[e.segmentIndex];
          const frac = segLen > 0 ? e.segmentDist / segLen : 0;

          e.visual.root.position.lerpVectors(a, b, frac);

          const targetYaw = Math.atan2(b.x - a.x, b.z - a.z);
          e.visual.root.rotation.y = lerpAngle(
            e.visual.root.rotation.y,
            targetYaw,
            Math.min(1, dt * 10)
          );
        }
      }

      if (leaked) {
        e.alive = false;
        this.scene.remove(e.visual.root);
        this.enemies.splice(i, 1);
        this.lives = Math.max(0, this.lives - e.baseDamage);
        this.audio.playLeak();
        this.callbacks.onNotice(
          `${e.bossTitle ?? ENEMY_CONFIGS[e.type].name}冲入城门！城防 -${e.baseDamage}`,
          'warn'
        );
        if (this.lives <= 0) {
          this.status = 'defeat';
          this.waveActive = false;
          this.syncMusicState();
          this.clearSavedRun();
          this.lastRecap = this.recordLeaderboardAndBuildRecap();
          this.audio.playDefeat();
        }
        stateDirty = true;
        continue;
      }

      e.visual.animate(this.totalElapsed, e.walkCycle);
    }

    if (stateDirty) {
      this.emitState();
    }
  }

  private updateTowers(dt: number): void {
    for (const tower of this.towers) {
      const baseStats = getTowerLevelStats(tower.type, tower.level);

      // Bagua Aura Altar is pure support: only animates its rotating Taiji disc & talismans
      if (tower.type === 'bagua') {
        tower.visual.updateIdle?.(this.totalElapsed, 0);
        continue;
      }

      if (tower.stunTimer > 0) {
        tower.stunTimer = Math.max(0, tower.stunTimer - dt);
        continue;
      }

      const aura = this.computeTowerAuraBuff(tower);
      const drumsBoost = this.warDrumsTimer > 0 ? 0.5 : 0;
      const effectiveRange = baseStats.range * (1 + aura.rangeBonus);
      const effectiveFireRate =
        baseStats.fireRate * (1 + aura.rateBonus + drumsBoost);
      const effectiveStats: TowerLevelStats =
        aura.damageBonus > 0 || aura.rateBonus > 0 || aura.rangeBonus > 0
          ? {
              ...baseStats,
              damage: Math.round(baseStats.damage * (1 + aura.damageBonus)),
              range: effectiveRange,
              fireRate: effectiveFireRate,
              burnDps: baseStats.burnDps
                ? Math.round(baseStats.burnDps * (1 + aura.damageBonus))
                : undefined,
            }
          : baseStats;

      if (tower.recoilAmount > 0) {
        const recoverSpeed = 3.8 + effectiveFireRate * 2.4;
        tower.recoilAmount = Math.max(0, tower.recoilAmount - dt * recoverSpeed);
        if (
          tower.type === 'archer' ||
          tower.type === 'cannon' ||
          tower.type === 'furnace'
        ) {
          const kick =
            tower.type === 'cannon'
              ? 0.36 + Math.min(0.14, (tower.level - 1) * 0.035)
              : 0.28;
          tower.visual.recoilPart.position.z =
            (tower.type === 'cannon' ? 0.08 : 0) - tower.recoilAmount * kick;
        }
      }

      tower.visual.updateIdle?.(this.totalElapsed, tower.recoilAmount);

      if (tower.cooldown > 0) {
        tower.cooldown -= dt;
      }

      const bestTarget = this.selectTowerTarget(tower, effectiveRange);

      if (bestTarget) {
        const dx = bestTarget.visual.root.position.x - tower.pad.position.x;
        const dz = bestTarget.visual.root.position.z - tower.pad.position.z;
        const desiredYaw = Math.atan2(dx, dz);
        const turnSpeed = 10 + effectiveFireRate * 2.5;
        if (
          tower.type === 'archer' ||
          tower.type === 'cannon' ||
          tower.type === 'furnace'
        ) {
          tower.visual.turretHead.rotation.y = lerpAngle(
            tower.visual.turretHead.rotation.y,
            desiredYaw,
            Math.min(1, dt * turnSpeed)
          );
        }

        if (tower.cooldown <= 0) {
          this.fireTower(tower, bestTarget, effectiveStats);
          tower.cooldown = 1 / Math.max(0.1, effectiveFireRate);
          tower.recoilAmount = 1;
        }
      }
    }
  }

  private selectTowerTarget(
    tower: TowerEntity,
    range: number
  ): EnemyEntity | null {
    const tx = tower.pad.position.x;
    const tz = tower.pad.position.z;
    const rangeSq = range * range;

    const canHitEnemy = (e: EnemyEntity): boolean => {
      if (!e.alive) return false;
      if (e.stealth && e.isCurrentlyStealthed) return false;
      // Ground cannon bombards cannot target flying Paper Kites
      if (e.flying && tower.type === 'cannon') return false;
      return true;
    };

    if (tower.targetMode === 'smart_frost' || tower.targetMode === 'smart_burn') {
      const isBurnMode = tower.targetMode === 'smart_burn';
      let bestUntagged: EnemyEntity | null = null;
      let bestUntaggedProgress = -1;
      let bestSoonestExpire: EnemyEntity | null = null;
      let lowestRemainTime = Infinity;
      let soonestExpireProgress = -1;

      for (const e of this.enemies) {
        if (!canHitEnemy(e)) continue;
        const dx = e.visual.root.position.x - tx;
        const dz = e.visual.root.position.z - tz;
        if (dx * dx + dz * dz > rangeSq) continue;

        const hasIncoming = this.projectiles.some((p) =>
          isBurnMode
            ? p.kind === 'fire' && p.sourceTower === tower && p.targetEnemy === e
            : p.kind === 'frost' && p.targetEnemy === e
        );
        const timer = isBurnMode
          ? (e.burnEffects.get(tower.id)?.timer ?? 0)
          : e.chillTimer;
        const isEffectivelyTagged = timer > 0 || hasIncoming;

        if (!isEffectivelyTagged) {
          if (e.totalProgress > bestUntaggedProgress) {
            bestUntaggedProgress = e.totalProgress;
            bestUntagged = e;
          }
        } else {
          const effectiveRemaining = timer > 0 ? timer : 99;
          if (
            effectiveRemaining < lowestRemainTime - 0.05 ||
            (Math.abs(effectiveRemaining - lowestRemainTime) <= 0.05 &&
              e.totalProgress > soonestExpireProgress)
          ) {
            lowestRemainTime = effectiveRemaining;
            soonestExpireProgress = e.totalProgress;
            bestSoonestExpire = e;
          }
        }
      }
      return bestUntagged ?? bestSoonestExpire;
    }

    let bestTarget: EnemyEntity | null = null;
    let bestMetric =
      tower.targetMode === 'weakest' || tower.targetMode === 'closest'
        ? Infinity
        : -Infinity;
    let bestTieBreak = -1;

    for (const e of this.enemies) {
      if (!canHitEnemy(e)) continue;
      const dx = e.visual.root.position.x - tx;
      const dz = e.visual.root.position.z - tz;
      const dSq = dx * dx + dz * dz;
      if (dSq > rangeSq) continue;

      if (tower.targetMode === 'first') {
        if (e.totalProgress > bestMetric) {
          bestMetric = e.totalProgress;
          bestTarget = e;
        }
      } else if (tower.targetMode === 'strongest') {
        if (
          e.hp > bestMetric + 0.5 ||
          (Math.abs(e.hp - bestMetric) <= 0.5 && e.totalProgress > bestTieBreak)
        ) {
          bestMetric = e.hp;
          bestTieBreak = e.totalProgress;
          bestTarget = e;
        }
      } else if (tower.targetMode === 'weakest') {
        if (
          e.hp < bestMetric - 0.5 ||
          (Math.abs(e.hp - bestMetric) <= 0.5 && e.totalProgress > bestTieBreak)
        ) {
          bestMetric = e.hp;
          bestTieBreak = e.totalProgress;
          bestTarget = e;
        }
      } else if (tower.targetMode === 'closest') {
        if (dSq < bestMetric) {
          bestMetric = dSq;
          bestTarget = e;
        }
      }
    }
    return bestTarget;
  }

  private fireTower(
    tower: TowerEntity,
    target: EnemyEntity,
    stats: TowerLevelStats
  ): void {
    const yaw = tower.visual.turretHead.rotation.y;
    const baseMuzzle = tower.visual.muzzleLocalPos.clone();
    baseMuzzle.applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
    baseMuzzle.add(tower.pad.position);

    const rightVec = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const count = stats.projectileCount;
    const perShotDamage = stats.damage / count;

    if (tower.type === 'archer') {
      this.audio.playArrowShot();
      this.effects.spawnMuzzleFlash(baseMuzzle, 'arrow', tower.level);

      const arrowSpeed = 24 + stats.fireRate * 3.8;
      for (let i = 0; i < count; i++) {
        const norm = count === 1 ? 0 : (i / (count - 1)) * 2 - 1; // -1..1
        const startPos = baseMuzzle
          .clone()
          .addScaledVector(rightVec, norm * (count === 2 ? 0.16 : 0.24));
        const targetPos = target.visual.root.position.clone();
        targetPos.y += target.type === 'golem' ? 1.25 : 0.85;

        const dist = startPos.distanceTo(targetPos);
        const lateralCurve = rightVec
          .clone()
          .multiplyScalar(norm * (count === 2 ? 0.42 : 0.72));
        const mesh = createArrowProjectileMesh(stats.projectileScale, tower.level);
        mesh.position.copy(startPos);
        this.scene.add(mesh);

        // Slight stagger on outer volley arrows for crisp multi-arrow visual read
        const flightTime = Math.max(0.12, dist / arrowSpeed) + Math.abs(norm) * 0.032;

        this.projectiles.push({
          kind: 'arrow',
          mesh,
          sourceTower: tower,
          level: tower.level,
          startPos,
          targetPos,
          lateralCurve,
          targetOffset: new THREE.Vector3(0, 0, 0),
          targetEnemy: target,
          damage: perShotDamage,
          splashRadius: 0,
          slowFactor: 0,
          slowDuration: 0,
          burnDps: 0,
          burnPercentHp: 0,
          burnDuration: 0,
          elapsed: 0,
          duration: flightTime,
          arcHeight: Math.min(2.2, dist * 0.14) + Math.abs(norm) * 0.25,
          playImpactAudio: i === 0,
        });
      }
      return;
    }

    if (tower.type === 'frost') {
      this.audio.playFrostCast();
      this.effects.spawnMuzzleFlash(baseMuzzle, 'frost', tower.level);

      const targetPos = target.visual.root.position.clone();
      targetPos.y += target.type === 'golem' ? 1.15 : 0.78;
      const dist = baseMuzzle.distanceTo(targetPos);
      const mesh = createFrostShardMesh(stats.projectileScale, tower.level);
      mesh.position.copy(baseMuzzle);
      this.scene.add(mesh);

      const frostSpeed = 19 + stats.fireRate * 3.5;
      this.projectiles.push({
        kind: 'frost',
        mesh,
        sourceTower: tower,
        level: tower.level,
        startPos: baseMuzzle,
        targetPos,
        lateralCurve: new THREE.Vector3(0, 0, 0),
        targetOffset: new THREE.Vector3(0, 0, 0),
        targetEnemy: target,
        damage: stats.damage,
        splashRadius: stats.splashRadius,
        slowFactor: stats.slowFactor ?? 0.32,
        slowDuration: stats.slowDuration ?? 2.4,
        burnDps: 0,
        burnPercentHp: 0,
        burnDuration: 0,
        elapsed: 0,
        duration: Math.max(0.15, dist / frostSpeed),
        arcHeight: Math.min(1.6, dist * 0.1),
        playImpactAudio: true,
      });
      return;
    }

    if (tower.type === 'lightning') {
      this.effects.spawnMuzzleFlash(baseMuzzle, 'lightning', tower.level);

      const maxTargets = stats.chainCount ?? 2;
      const chainRangeSq = (stats.chainRange ?? 4.5) ** 2;
      const hitSet = new Set<EnemyEntity>();
      const chainPoints: THREE.Vector3[] = [baseMuzzle.clone()];

      let current: EnemyEntity | null = target;
      let jumpIndex = 0;

      while (current && hitSet.size < maxTargets) {
        hitSet.add(current);
        const strikePt = current.visual.root.position.clone();
        strikePt.y += current.type === 'golem' ? 1.35 : 0.92;
        chainPoints.push(strikePt);

        // Gentle 12% falloff per chain hop so primary hit feels crisp & chains stay impactful
        const hopDmg = Math.max(
          1,
          Math.round(stats.damage * Math.pow(0.88, jumpIndex))
        );
        const isPrimaryStrike = jumpIndex === 0;
        const shockDuration = isPrimaryStrike ? 0.72 : 0.56;
        current.shockTimer = Math.max(current.shockTimer, shockDuration);
        current.shockDuration = Math.max(current.shockDuration, shockDuration);
        current.shockStrength = Math.max(
          current.shockStrength,
          isPrimaryStrike ? 1.25 : 0.92
        );
        current.shockSparkTimer = 0.06;
        current.visual.setShocked(current.shockStrength);
        this.damageEnemy(current, hopDmg, tower, 0xfff0a0);

        // Find nearest alive un-hit demon within chainRange
        let nextTarget: EnemyEntity | null = null;
        let bestDistSq = chainRangeSq;
        const cx = current.visual.root.position.x;
        const cz = current.visual.root.position.z;

        for (const candidate of this.enemies) {
          if (!candidate.alive || hitSet.has(candidate)) continue;
          const dx = candidate.visual.root.position.x - cx;
          const dz = candidate.visual.root.position.z - cz;
          const dSq = dx * dx + dz * dz;
          if (dSq <= bestDistSq) {
            bestDistSq = dSq;
            nextTarget = candidate;
          }
        }

        current = nextTarget;
        jumpIndex += 1;
      }

      this.effects.spawnLightningChain(chainPoints, tower.level);
      this.audio.playLightningStrike(hitSet.size > 1);
      return;
    }

    if (tower.type === 'furnace') {
      this.audio.playFireCast();
      this.effects.spawnMuzzleFlash(baseMuzzle, 'fire', tower.level);

      const targetPos = target.visual.root.position.clone();
      targetPos.y += target.type === 'golem' ? 1.1 : 0.72;
      const dist = baseMuzzle.distanceTo(targetPos);
      const mesh = createFireOrbMesh(stats.projectileScale, tower.level);
      mesh.position.copy(baseMuzzle);
      this.scene.add(mesh);

      const fireSpeed = 16.5 + stats.fireRate * 3.5;
      this.projectiles.push({
        kind: 'fire',
        mesh,
        sourceTower: tower,
        level: tower.level,
        startPos: baseMuzzle,
        targetPos,
        lateralCurve: new THREE.Vector3(0, 0, 0),
        targetOffset: new THREE.Vector3(0, 0, 0),
        targetEnemy: target,
        damage: stats.damage,
        splashRadius: stats.splashRadius,
        slowFactor: 0,
        slowDuration: 0,
        burnDps: stats.burnDps ?? 14,
        burnPercentHp: stats.burnPercentHp ?? 0.018,
        burnDuration: stats.burnDuration ?? 3.5,
        elapsed: 0,
        duration: Math.max(0.18, dist / fireSpeed),
        arcHeight: Math.min(2.6, 0.9 + dist * 0.14),
        playImpactAudio: true,
      });
      return;
    }

    // Cannon (single heavy thunder-bomb with expanding AoE blast radius)
    this.audio.playCannonFire();
    this.effects.spawnMuzzleFlash(baseMuzzle, 'cannon', tower.level);

    const orbSpeed = 12.5 + stats.fireRate * 4.5;
    for (let i = 0; i < count; i++) {
      const norm = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
      const startPos = baseMuzzle
        .clone()
        .addScaledVector(rightVec, norm * 0.22);
      const targetOffset = rightVec.clone().multiplyScalar(norm * 0.65);
      const targetPos = target.visual.root.position.clone().add(targetOffset);

      const dist = startPos.distanceTo(targetPos);
      const lateralCurve = rightVec.clone().multiplyScalar(norm * 0.85);
      const mesh = createCannonBallMesh(stats.projectileScale, tower.level);
      mesh.position.copy(startPos);
      this.scene.add(mesh);

      const flightTime = Math.max(0.28, dist / orbSpeed) + Math.abs(norm) * 0.055;

      this.projectiles.push({
        kind: 'cannon',
        mesh,
        sourceTower: tower,
        level: tower.level,
        startPos,
        targetPos,
        lateralCurve,
        targetOffset,
        targetEnemy: target,
        damage: perShotDamage,
        splashRadius: stats.splashRadius,
        slowFactor: 0,
        slowDuration: 0,
        burnDps: 0,
        burnPercentHp: 0,
        burnDuration: 0,
        elapsed: 0,
        duration: flightTime,
        arcHeight: Math.min(5.0, 1.8 + dist * 0.28) + (i % 2) * 0.45,
        playImpactAudio: i === 0,
      });
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.elapsed += dt;

      // Arrows, frost shards & fire orbs home onto moving enemies; cannonballs lead slightly
      if (p.targetEnemy && p.targetEnemy.alive) {
        if (p.kind === 'arrow' || p.kind === 'frost' || p.kind === 'fire') {
          p.targetPos.copy(p.targetEnemy.visual.root.position);
          p.targetPos.y += p.targetEnemy.type === 'golem' ? 1.25 : 0.85;
        } else if (p.elapsed / p.duration < 0.55) {
          const desired = p.targetEnemy.visual.root.position
            .clone()
            .add(p.targetOffset);
          p.targetPos.lerp(desired, dt * 3.5);
        }
      }

      const t = Math.min(1, p.elapsed / p.duration);
      const prevPos = p.mesh.position.clone();
      const sinArc = Math.sin(t * Math.PI);

      const nextPos = new THREE.Vector3().lerpVectors(p.startPos, p.targetPos, t);
      nextPos.y += sinArc * p.arcHeight;
      nextPos.addScaledVector(p.lateralCurve, sinArc);
      p.mesh.position.copy(nextPos);

      // Orient arrow/frost/fire projectile along tangent velocity
      if (
        (p.kind === 'arrow' || p.kind === 'frost' || p.kind === 'fire') &&
        nextPos.distanceToSquared(prevPos) > 0.00001
      ) {
        p.mesh.lookAt(nextPos.clone().add(nextPos.clone().sub(prevPos)));
        if (p.kind === 'frost' || p.kind === 'fire') {
          p.mesh.rotateZ(p.elapsed * 9);
        }
      } else if (p.kind === 'cannon') {
        p.mesh.rotation.x += dt * 7;
        p.mesh.rotation.z += dt * 5;
      }

      if (t >= 1) {
        this.resolveProjectileImpact(p);
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private resolveProjectileImpact(p: ProjectileEntity): void {
    if (p.kind === 'arrow') {
      if (p.targetEnemy && p.targetEnemy.alive) {
        this.damageEnemy(p.targetEnemy, p.damage, p.sourceTower);
        if (p.playImpactAudio) {
          this.audio.playArrowHit();
        }
      }
      this.effects.spawnArrowImpact(p.targetPos, p.level);
    } else if (p.kind === 'frost') {
      this.effects.spawnFrostBurst(p.targetPos, p.splashRadius, p.level);
      this.audio.playFrostHit();

      const rSq = p.splashRadius * p.splashRadius;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const dx = e.visual.root.position.x - p.targetPos.x;
        const dz = e.visual.root.position.z - p.targetPos.z;
        if (dx * dx + dz * dz <= rSq) {
          // Apply or refresh frost chill slow (keep strongest chill factor)
          e.chillFactor = Math.max(e.chillFactor, p.slowFactor);
          e.chillTimer = Math.max(e.chillTimer, p.slowDuration);
          e.visual.setChilled(true);
          const dmg = e === p.targetEnemy ? p.damage : Math.max(1, Math.round(p.damage * 0.65));
          this.damageEnemy(e, dmg, p.sourceTower);
        }
      }
    } else if (p.kind === 'fire') {
      this.effects.spawnFireBurst(p.targetPos, p.splashRadius, p.level);
      this.audio.playFireImpact();

      const rSq = p.splashRadius * p.splashRadius;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const dx = e.visual.root.position.x - p.targetPos.x;
        const dz = e.visual.root.position.z - p.targetPos.z;
        if (dx * dx + dz * dz <= rSq) {
          const existing = e.burnEffects.get(p.sourceTower.id);
          if (existing) {
            existing.timer = Math.max(existing.timer, p.burnDuration);
            existing.dps = Math.max(existing.dps, p.burnDps);
            existing.percentHp = Math.max(existing.percentHp, p.burnPercentHp);
          } else {
            e.burnEffects.set(p.sourceTower.id, {
              tower: p.sourceTower,
              timer: p.burnDuration,
              dps: p.burnDps,
              percentHp: p.burnPercentHp,
            });
          }
          e.burnEmberTimer = 0.06;
          e.visual.setBurning(true);
          const dmg =
            e === p.targetEnemy ? p.damage : Math.max(1, Math.round(p.damage * 0.72));
          this.damageEnemy(e, dmg, p.sourceTower, 0xff7a30);
        }
      }
    } else {
      // AoE splash damage for Thunder Cannon
      this.effects.spawnCannonExplosion(p.targetPos, p.splashRadius, p.level);
      if (p.playImpactAudio) {
        this.audio.playCannonExplosion();
      }

      const rSq = p.splashRadius * p.splashRadius;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const dx = e.visual.root.position.x - p.targetPos.x;
        const dz = e.visual.root.position.z - p.targetPos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq <= rSq) {
          // Slight falloff near edge, full damage near center
          const distRatio = Math.sqrt(dSq) / p.splashRadius;
          const dmg = Math.max(1, Math.round(p.damage * (1 - distRatio * 0.35)));
          this.damageEnemy(e, dmg, p.sourceTower);
        }
      }
    }
  }

  private recordDamage(amount: number, sourceTower: TowerEntity | null): void {
    if (amount <= 0) return;
    this.totalDamageDealt += amount;
    if (sourceTower) {
      sourceTower.damageDealt += amount;
      this.damageByType[sourceTower.type] =
        (this.damageByType[sourceTower.type] ?? 0) + amount;
    }
  }

  private damageEnemy(
    enemy: EnemyEntity,
    amount: number,
    sourceTower: TowerEntity | null,
    flashColor = INK_PALETTE.cinnabarBright
  ): void {
    if (!enemy.alive) return;
    if (enemy.stealth) {
      enemy.revealedTimer = Math.max(enemy.revealedTimer, 3.5);
    }
    const actualDamage = Math.min(enemy.hp, Math.max(0, amount));
    this.recordDamage(actualDamage, sourceTower);
    enemy.hp -= amount;
    enemy.hitFlashTimer = 0.14;
    enemy.hitFlashColor = flashColor;
    if (sourceTower) {
      enemy.lastDamagedBy = sourceTower;
    }
    const hpRatio = enemy.hp / enemy.maxHp;
    enemy.visual.setHpRatio(hpRatio);

    if (enemy.hp <= 0) {
      this.killEnemy(enemy, sourceTower);
      return;
    }

    // Trigger bleeding state once HP drops to <= 1/3
    if (!enemy.bleeding && hpRatio <= BLEED_HP_THRESHOLD) {
      enemy.bleeding = true;
      enemy.bleedDripTimer = 0.08;
      enemy.visual.setBleeding(true);
      const burstPos = enemy.visual.root.position.clone();
      burstPos.y += enemy.type === 'golem' ? 1.25 : 0.85;
      this.effects.spawnBleedTriggerBurst(burstPos, enemy.type === 'golem');
    }
  }

  private killEnemy(
    enemy: EnemyEntity,
    creditTower: TowerEntity | null
  ): void {
    if (!enemy.alive) return;
    enemy.alive = false;
    this.gold += enemy.reward;
    this.kills += 1;
    if (creditTower) {
      creditTower.kills += 1;
    }

    const deathPos = enemy.visual.root.position.clone();
    deathPos.y += enemy.isBoss ? 1.8 : 0.9;
    this.effects.spawnEnemyDeath(deathPos, enemy.type === 'golem' || enemy.isBoss);
    if (enemy.isBoss) {
      const before = this.lives;
      this.lives = Math.min(INITIAL_LIVES, this.lives + 2);
      const healed = this.lives - before;
      this.audio.playVictory();
      this.callbacks.onNotice(
        `斩杀山海巨妖「${enemy.bossTitle ?? '妖王'}」！赏银 +${enemy.reward}${healed > 0 ? ` · 城防 +${healed}` : ''}`,
        'good'
      );
    }
    this.emitState();
  }

  // ---- Snapshot Broadcast ----

  private toTowerSnapshot(t: TowerEntity): TowerSnapshot {
    const auraBuff = this.computeTowerAuraBuff(t);
    const buffedAlliesCount =
      t.type === 'bagua' ? this.countBuffedAllies(t) : 0;
    return {
      id: t.id,
      padId: t.pad.id,
      type: t.type,
      level: t.level,
      stats: getTowerLevelStats(t.type, t.level),
      auraBuff,
      buffedAlliesCount,
      targetMode: t.targetMode,
      totalInvested: t.totalInvested,
      sellValue: Math.floor(t.totalInvested * 0.72),
      kills: t.kills,
      damageDealt: Math.round(t.damageDealt),
    };
  }

  private emitState(): void {
    this.updateSelectionVisuals();
    const bestWavesByMap: Partial<Record<MapId, number>> = {};
    for (const id of MAP_ORDER) {
      const val =
        this.bestWaveRecords[this.getBestWaveKey(id, this.difficulty)] ?? 0;
      if (val > 0) bestWavesByMap[id] = val;
    }

    this.callbacks.onStateChange({
      gold: this.gold,
      lives: this.lives,
      maxLives: INITIAL_LIVES,
      waveNumber: this.waveNumber,
      wavesCleared: this.wavesCleared,
      bestWave: this.bestWave,
      bestWavesByMap,
      currentWave: this.currentWaveDef,
      waveActive: this.waveActive,
      autoWave: this.autoWave,
      autoWaveCountdown:
        this.autoWaveTimer !== null ? Math.ceil(this.autoWaveTimer) : null,
      enemiesRemaining: this.enemies.length + this.spawnQueue.length,
      gameSpeed: this.gameSpeed,
      paused: this.paused,
      status: this.status,
      selectedBuildType: this.selectedBuildType,
      selectedTower: this.selectedTower
        ? this.toTowerSnapshot(this.selectedTower)
        : null,
      activeStratagemTarget: this.activeStratagemTarget,
      stratagems: STRATAGEM_ORDER.map((id) => ({
        id,
        cooldownRemaining: Number(this.stratagemCooldowns[id].toFixed(1)),
        maxCooldown: STRATAGEM_CONFIGS[id].cooldown,
        activeRemaining:
          id === 'war_drums' ? Number(this.warDrumsTimer.toFixed(1)) : 0,
      })),
      warDrumsRemaining: Number(this.warDrumsTimer.toFixed(1)),
      activeBoss: this.getActiveBossSnapshot(),
      muted: this.audio.muted,
      volume: this.audio.volume,
      bgmMuted: this.audio.bgmMuted,
      bgmVolume: this.audio.bgmVolume,
      kills: this.kills,
      atmosphereMode: this.atmosphereMode,
      activeAtmosphere: this.activeAtmosphere,
      quality: this.quality,
      mapId: this.mapId,
      difficulty: this.difficulty,
      savedRunSummary: this.savedRun
        ? {
            mapId: this.savedRun.mapId,
            difficulty: this.savedRun.difficulty,
            waveNumber: this.savedRun.waveNumber,
            towerCount: this.savedRun.towers.length,
            gold: this.savedRun.gold,
          }
        : null,
      recap: this.lastRecap,
    });
  }
  private getActiveBossSnapshot(): ActiveBossSnapshot | null {
    const boss = this.enemies.find((e) => e.alive && e.isBoss);
    if (!boss) return null;
    return {
      name: boss.bossTitle ?? ENEMY_CONFIGS.boss.name,
      title: `第 ${this.waveNumber} 波 · 山海巨妖`,
      hp: Math.max(0, Math.round(boss.hp)),
      maxHp: Math.round(boss.maxHp),
      phase2Triggered: boss.bossPhase2,
    };
  }
}

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}
