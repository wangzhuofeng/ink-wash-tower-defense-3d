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
  createFrostShardMesh,
} from './effects';
import { INK_PALETTE } from './inkMaterials';
import { MAP_DEFINITIONS } from './maps';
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
  AtmosphereId,
  AtmosphereMode,
  DIFFICULTY_CONFIGS,
  DifficultyId,
  ENEMY_CONFIGS,
  EnemyType,
  GAME_SPEED_STEPS,
  GameSnapshot,
  GameSpeed,
  GraphicsQuality,
  INITIAL_LIVES,
  MapId,
  ScrollBannerEvent,
  TOWER_CONFIGS,
  TowerLevelStats,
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
  level: number; // 1..3
  totalInvested: number;
  kills: number;
  cooldown: number;
  recoilAmount: number;
  visual: TowerVisual;
  hitMesh: THREE.Mesh;
}

interface EnemyEntity {
  id: number;
  type: EnemyType;
  hp: number;
  maxHp: number;
  speed: number;
  reward: number;
  baseDamage: number;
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
  shockTimer: number;
  shockDuration: number;
  shockStrength: number;
  shockSparkTimer: number;
  lastDamagedBy: TowerEntity | null;
  alive: boolean;
  visual: EnemyVisual;
}

interface ProjectileEntity {
  kind: 'arrow' | 'cannon' | 'frost';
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
}

const DEFAULT_CAM_POS = new THREE.Vector3(-4, 24, 29);
const DEFAULT_CAM_TARGET = new THREE.Vector3(0.5, 0.5, -1.0);
const BLEED_HP_THRESHOLD = 1 / 3;
const BLEED_SPEED_MULTIPLIER = 0.65; // 35% movement slowdown while bleeding
const BLEED_DPS_RATIO = 0.025; // 2.5% maxHp/sec gentle bleeding damage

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
  private readonly keysPressed = new Set<string>();

  // Visual overlays in 3D space
  private readonly rangeRing: THREE.Mesh;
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
  private currentWaveDef: WaveDefinition = generateWaveDefinition(1, 'normal');
  private waveActive = false;
  private waveElapsed = 0;
  private autoWave = false;
  private autoWaveTimer: number | null = null;
  private gameSpeed: GameSpeed = 1;
  private paused = false;
  private status: 'ready' | 'playing' | 'defeat' = 'ready';
  private kills = 0;

  private selectedBuildType: TowerType | null = 'archer';
  private selectedTower: TowerEntity | null = null;
  private hoveredPad: BuildPadRuntime | null = null;

  private nextEnemyId = 1;
  private nextTowerId = 1;
  private totalElapsed = 0;
  private lastFrameTime = performance.now();
  private rafId = 0;

  // Pointer drag distinction & WYSIWYG click-lock so hovered ghost tower always confirms cleanly
  private pointerDownPos: {
    x: number;
    y: number;
    button: number;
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

    this.ghostVisuals = {
      archer: createTowerVisual('archer', true),
      frost: createTowerVisual('frost', true),
      cannon: createTowerVisual('cannon', true),
      lightning: createTowerVisual('lightning', true),
    };
    (Object.values(this.ghostVisuals) as TowerVisual[]).forEach((v) => {
      v.root.visible = false;
      this.ghostGroup.add(v.root);
    });
    this.ghostGroup.visible = false;
    this.scene.add(this.ghostGroup);

    // 8. Load persisted difficulty & best wave record, bind listeners & start loop
    this.difficulty = this.loadDifficulty();
    this.gold = DIFFICULTY_CONFIGS[this.difficulty].initialGold;
    this.currentWaveDef = generateWaveDefinition(1, this.difficulty);
    this.bestWave = this.loadBestWave();
    this.bindEvents();
    this.emitState();
    this.lastFrameTime = performance.now();
    this.loop();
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

  private loadBestWave(): number {
    try {
      const raw = window.localStorage.getItem('ink_td_best_wave');
      const parsed = raw ? parseInt(raw, 10) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  }

  private saveBestWave(wave: number): void {
    if (wave <= this.bestWave) return;
    this.bestWave = wave;
    try {
      window.localStorage.setItem('ink_td_best_wave', String(wave));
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
    }
    this.updateSelectionVisuals();
    this.emitState();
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
    this.audio.playWaveStart();

    // Update dynamic time-of-day & trigger traditional ink scroll banner on milestone or weather shift
    const prevAtmo = this.activeAtmosphere;
    this.syncActiveAtmosphere(false);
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
    this.selectedTower = null;
    this.selectedBuildType = 'archer';
    this.hoveredPad = null;
    this.syncActiveAtmosphere(false);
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
    this.audio.playUpgrade();
    this.callbacks.onNotice(
      `${TOWER_CONFIGS[tower.type].name} 升至${toChineseNumeral(tower.level)}阶`,
      'good'
    );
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
    this.updateSelectionVisuals();
    this.emitState();
  }

  public setDifficulty(nextDiff: DifficultyId): void {
    if (nextDiff === this.difficulty) return;
    this.difficulty = nextDiff;
    this.saveDifficulty(nextDiff);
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
    this.selectedTower = null;
    this.selectedBuildType = 'archer';
    this.hoveredPad = null;

    this.syncActiveAtmosphere(false);
    this.updateSelectionVisuals();
    this.resetCamera();

    const mapDef = MAP_DEFINITIONS[nextMapId];
    const diffCfg = DIFFICULTY_CONFIGS[this.difficulty];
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
    this.selectedTower = null;
    this.selectedBuildType = 'archer';
    this.hoveredPad = null;
    this.syncActiveAtmosphere(false);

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
    } else if (key === 'escape') {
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
      hoveredEmptyPad,
    };
  };

  private handlePointerMove = (e: PointerEvent): void => {
    this.updatePointerNdc(e);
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
    if (!this.pointerDownPos) return;
    const dist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y
    );
    const btn = this.pointerDownPos.button;
    const downEmptyPad = this.pointerDownPos.hoveredEmptyPad;
    this.pointerDownPos = null;

    // Ignore drags (camera orbit/pan)
    if (dist > 10 || btn !== 0) return;

    this.updatePointerNdc(e);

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
    const visual = createTowerVisual(type, false);
    visual.root.position.copy(pad.position);
    this.scene.add(visual.root);

    const id = `tower-${this.nextTowerId++}`;
    const hitMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.28, 3.6, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.position.y = 1.8;
    hitMesh.userData = { kind: 'tower', towerId: id };
    visual.root.add(hitMesh);

    const tower: TowerEntity = {
      id,
      pad,
      type,
      level: 1,
      totalInvested: cfg.cost,
      kills: 0,
      cooldown: 0.15,
      recoilAmount: 0,
      visual,
      hitMesh,
    };

    pad.tower = tower;
    this.towers.push(tower);
    this.effects.spawnBuildFlourish(pad.position);
    this.audio.playBuild();
    this.callbacks.onNotice(`已筑起 ${cfg.name}`, 'good');
    this.updateSelectionVisuals();
    this.emitState();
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
      this.rangeRing.visible = true;
      this.rangeRing.position.set(
        this.selectedTower.pad.position.x,
        this.selectedTower.pad.position.y + 0.26,
        this.selectedTower.pad.position.z
      );
      this.rangeRing.scale.setScalar(stats.range);
      (this.rangeRing.material as THREE.MeshBasicMaterial).color.setHex(
        INK_PALETTE.ochreGold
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
      this.updateWaveSpawner(simDt);
      this.updateEnemies(simDt);
      this.updateTowers(simDt);
      this.updateProjectiles(simDt);
    }

    // Billboard enemy HP bars toward the active camera at all times
    for (const enemy of this.enemies) {
      if (enemy.alive && enemy.visual.hpBarGroup.visible) {
        enemy.visual.hpBarGroup.quaternion.copy(this.camera.quaternion);
      }
    }

    this.effects.update(simDt > 0 ? simDt : rawDt * 0.3, this.totalElapsed);
    this.renderer.render(this.scene, this.camera);
  };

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

      this.callbacks.onNotice(
        `第 ${completedWave.waveNumber} 波已清剿，赏银 +${completedWave.bonusGold}${milestoneMsg}`,
        'good'
      );
      this.emitState();
    } else if (spawnedAny) {
      this.emitState();
    }
  }

  private spawnEnemy(type: EnemyType): void {
    const scaled = getScaledEnemyStats(type, this.waveNumber, this.difficulty);

    const laneCount = Math.max(1, this.pathLanes.length);
    const laneIndex = this.nextLaneCursor % laneCount;
    this.nextLaneCursor += 1;
    const lane = this.pathLanes[laneIndex];

    const visual = createEnemyVisual(type);
    const start = lane[0];
    visual.root.position.copy(start);

    // Orient toward first segment
    const next = lane[1] ?? start;
    visual.root.lookAt(next.x, start.y, next.z);
    this.scene.add(visual.root);

    this.enemies.push({
      id: this.nextEnemyId++,
      type,
      hp: scaled.maxHp,
      maxHp: scaled.maxHp,
      speed: scaled.speed,
      reward: scaled.reward,
      baseDamage: scaled.baseDamage,
      laneIndex,
      segmentIndex: 0,
      segmentDist: 0,
      totalProgress: 0,
      walkCycle: Math.random() * 10,
      hitFlashTimer: 0,
      hitFlashColor: INK_PALETTE.cinnabarBright,
      bleeding: false,
      bleedDripTimer: 0,
      chillTimer: 0,
      chillFactor: 0,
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

      // Frost chill slow decay
      if (e.chillTimer > 0) {
        e.chillTimer -= dt;
        if (e.chillTimer <= 0) {
          e.chillTimer = 0;
          e.chillFactor = 0;
          e.visual.setChilled(false);
        }
      }

      // Advance along path (bleeding slow & frost chill stack smoothly without hard plateau)
      const bleedScale = e.bleeding ? BLEED_SPEED_MULTIPLIER : 1.0;
      const chillScale = e.chillTimer > 0 ? 1 - e.chillFactor : 1.0;
      const moveScale = Math.max(0.15, bleedScale * chillScale);
      let step = e.speed * moveScale * dt;
      e.totalProgress += step;
      e.walkCycle += dt * moveScale;

      const lane = this.pathLanes[e.laneIndex] ?? this.pathLanes[0];
      const segLengths =
        this.laneSegmentLengths[e.laneIndex] ?? this.laneSegmentLengths[0];

      let leaked = false;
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

      if (leaked) {
        e.alive = false;
        this.scene.remove(e.visual.root);
        this.enemies.splice(i, 1);
        this.lives = Math.max(0, this.lives - e.baseDamage);
        this.audio.playLeak();
        this.callbacks.onNotice(
          `${ENEMY_CONFIGS[e.type].name}冲入城门！城防 -${e.baseDamage}`,
          'warn'
        );
        if (this.lives <= 0) {
          this.status = 'defeat';
          this.waveActive = false;
          this.audio.playDefeat();
        }
        stateDirty = true;
        continue;
      }

      // Position & smooth heading interpolation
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

      e.visual.animate(this.totalElapsed, e.walkCycle);
    }

    if (stateDirty) {
      this.emitState();
    }
  }

  private updateTowers(dt: number): void {
    for (const tower of this.towers) {
      const stats = getTowerLevelStats(tower.type, tower.level);

      // Recover weapon recoil faster as attack speed increases
      if (tower.recoilAmount > 0) {
        const recoverSpeed = 3.8 + stats.fireRate * 2.4;
        tower.recoilAmount = Math.max(0, tower.recoilAmount - dt * recoverSpeed);
        if (tower.type === 'archer' || tower.type === 'cannon') {
          const kick =
            tower.type === 'cannon'
              ? 0.36 + Math.min(0.14, (tower.level - 1) * 0.035)
              : 0.3;
          tower.visual.recoilPart.position.z =
            (tower.type === 'cannon' ? 0.08 : 0) - tower.recoilAmount * kick;
        }
      }

      // Idle magical rotation for Frost Pavilion crystal & Lightning Altar armillary rings
      tower.visual.updateIdle?.(this.totalElapsed, tower.recoilAmount);

      if (tower.cooldown > 0) {
        tower.cooldown -= dt;
      }

      const bestTarget = this.selectTowerTarget(tower, stats.range);

      if (bestTarget) {
        const dx = bestTarget.visual.root.position.x - tower.pad.position.x;
        const dz = bestTarget.visual.root.position.z - tower.pad.position.z;
        const desiredYaw = Math.atan2(dx, dz);
        const turnSpeed = 10 + stats.fireRate * 2.5;
        if (tower.type === 'archer' || tower.type === 'cannon') {
          tower.visual.turretHead.rotation.y = lerpAngle(
            tower.visual.turretHead.rotation.y,
            desiredYaw,
            Math.min(1, dt * turnSpeed)
          );
        }

        if (tower.cooldown <= 0) {
          this.fireTower(tower, bestTarget, stats);
          tower.cooldown = 1 / stats.fireRate;
          tower.recoilAmount = 1;
        }
      }
    }
  }

  /**
   * Selects the optimal enemy within `range`:
   * - Frost Pavilion (`frost`): prioritizes un-chilled targets (skipping enemies already slowed
   *   or with a frost shard already mid-air toward them), picking the furthest-along un-chilled
   *   enemy first so expired slows at the front are immediately re-applied. Only when every enemy
   *   in range is already slowed does it fall back to refreshing the enemy closest to thawing.
   * - All other towers: classic "First" targeting (furthest progress along the path).
   */
  private selectTowerTarget(
    tower: TowerEntity,
    range: number
  ): EnemyEntity | null {
    const tx = tower.pad.position.x;
    const tz = tower.pad.position.z;
    const rangeSq = range * range;

    if (tower.type !== 'frost') {
      let bestTarget: EnemyEntity | null = null;
      let bestProgress = -1;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const dx = e.visual.root.position.x - tx;
        const dz = e.visual.root.position.z - tz;
        if (dx * dx + dz * dz <= rangeSq && e.totalProgress > bestProgress) {
          bestProgress = e.totalProgress;
          bestTarget = e;
        }
      }
      return bestTarget;
    }

    // Frost smart-chill targeting
    let bestUnchilled: EnemyEntity | null = null;
    let bestUnchilledProgress = -1;

    let bestSoonestThaw: EnemyEntity | null = null;
    let lowestChillTime = Infinity;
    let soonestThawProgress = -1;

    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.visual.root.position.x - tx;
      const dz = e.visual.root.position.z - tz;
      if (dx * dx + dz * dz > rangeSq) continue;

      const hasIncomingFrost = this.projectiles.some(
        (p) => p.kind === 'frost' && p.targetEnemy === e
      );
      const isEffectivelyChilled = e.chillTimer > 0 || hasIncomingFrost;

      if (!isEffectivelyChilled) {
        if (e.totalProgress > bestUnchilledProgress) {
          bestUnchilledProgress = e.totalProgress;
          bestUnchilled = e;
        }
      } else {
        // Fallback: if all enemies in range are already slowed (or have frost mid-air),
        // refresh whoever will thaw soonest without double-firing at a mid-air shard
        const effectiveRemaining = e.chillTimer > 0 ? e.chillTimer : 99;
        if (
          effectiveRemaining < lowestChillTime - 0.05 ||
          (Math.abs(effectiveRemaining - lowestChillTime) <= 0.05 &&
            e.totalProgress > soonestThawProgress)
        ) {
          lowestChillTime = effectiveRemaining;
          soonestThawProgress = e.totalProgress;
          bestSoonestThaw = e;
        }
      }
    }

    return bestUnchilled ?? bestSoonestThaw;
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

      // Arrows & frost shards home onto moving enemies; cannonballs lead slightly
      if (p.targetEnemy && p.targetEnemy.alive) {
        if (p.kind === 'arrow' || p.kind === 'frost') {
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

      // Orient arrow/frost shard along tangent velocity
      if (
        (p.kind === 'arrow' || p.kind === 'frost') &&
        nextPos.distanceToSquared(prevPos) > 0.00001
      ) {
        p.mesh.lookAt(nextPos.clone().add(nextPos.clone().sub(prevPos)));
        if (p.kind === 'frost') {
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

  private damageEnemy(
    enemy: EnemyEntity,
    amount: number,
    sourceTower: TowerEntity,
    flashColor = INK_PALETTE.cinnabarBright
  ): void {
    if (!enemy.alive) return;
    enemy.hp -= amount;
    enemy.hitFlashTimer = 0.14;
    enemy.hitFlashColor = flashColor;
    enemy.lastDamagedBy = sourceTower;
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
    deathPos.y += 0.9;
    this.effects.spawnEnemyDeath(deathPos, enemy.type === 'golem');
    this.emitState();
  }

  // ---- Snapshot Broadcast ----

  private toTowerSnapshot(t: TowerEntity): TowerSnapshot {
    return {
      id: t.id,
      padId: t.pad.id,
      type: t.type,
      level: t.level,
      stats: getTowerLevelStats(t.type, t.level),
      totalInvested: t.totalInvested,
      sellValue: Math.floor(t.totalInvested * 0.72),
      kills: t.kills,
    };
  }

  private emitState(): void {
    this.updateSelectionVisuals();
    this.callbacks.onStateChange({
      gold: this.gold,
      lives: this.lives,
      maxLives: INITIAL_LIVES,
      waveNumber: this.waveNumber,
      wavesCleared: this.wavesCleared,
      bestWave: this.bestWave,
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
      muted: this.audio.muted,
      volume: this.audio.volume,
      kills: this.kills,
      atmosphereMode: this.atmosphereMode,
      activeAtmosphere: this.activeAtmosphere,
      quality: this.quality,
      mapId: this.mapId,
      difficulty: this.difficulty,
    });
  }
}

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}
