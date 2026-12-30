export type TowerType = 'archer' | 'frost' | 'cannon' | 'lightning';

export type EnemyType = 'fox' | 'soldier' | 'golem';

export type GameSpeed = 1 | 1.25 | 1.5 | 2;

export const GAME_SPEED_STEPS: readonly GameSpeed[] = [1, 1.25, 1.5, 2];

export type AtmosphereId = 'dawn' | 'rain' | 'dusk' | 'night';
export type AtmosphereMode = 'auto' | AtmosphereId;
export type GraphicsQuality = 'high' | 'smooth';
export type DifficultyId = 'easy' | 'normal' | 'hard';
export type MapId =
  | 'valley'
  | 'westlake'
  | 'jianmen'
  | 'chibi'
  | 'taohua'
  | 'dunhuang';

export interface ScrollBannerEvent {
  seal: string;
  title: string;
  subtitle: string;
  tone: 'milestone' | 'atmosphere';
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface TowerLevelStats {
  damage: number;
  range: number;
  fireRate: number; // shots per second
  splashRadius: number; // 0 for single-target
  upgradeCost: number; // cost to reach NEXT level
  projectileCount: number; // visual & volley projectile count per shot (1, 2, 3...)
  projectileScale: number; // thickness / size multiplier for projectiles
  slowFactor?: number; // 0..0.7 speed reduction applied on hit (frost tower)
  slowDuration?: number; // seconds of chill slow
  chainCount?: number; // number of chained targets per strike (lightning tower)
  chainRange?: number; // max jump radius between chained targets
}

export interface TowerConfig {
  type: TowerType;
  name: string;
  subtitle: string;
  sealText: string;
  cost: number;
  description: string;
  levels: [TowerLevelStats, TowerLevelStats, TowerLevelStats];
}

export interface EnemyConfig {
  type: EnemyType;
  name: string;
  title: string;
  maxHp: number;
  speed: number; // units per second
  reward: number; // silver coins on defeat
  baseDamage: number; // damage to citadel gate if it leaks
  scale: number;
  description: string;
}

export interface WaveGroup {
  type: EnemyType;
  count: number;
  interval: number; // seconds between spawns
  delayBefore?: number; // seconds before group starts
}

export interface WaveDefinition {
  waveNumber: number;
  name: string;
  subtitle: string;
  bonusGold: number;
  isMilestone: boolean;
  hpMultiplier: number;
  speedMultiplier: number;
  rewardMultiplier: number;
  groups: WaveGroup[];
}

export interface BuildPadDef {
  id: string;
  x: number;
  y?: number;
  z: number;
}

export interface DifficultyConfig {
  id: DifficultyId;
  name: string;
  tierLabel: string;
  sealText: string;
  initialGold: number;
  goldMultiplier: number; // Applied to both enemy kill rewards and wave clear bonuses
  summary: string;
}

export const DIFFICULTY_ORDER: readonly DifficultyId[] = [
  'easy',
  'normal',
  'hard',
];

export const DIFFICULTY_CONFIGS: Record<DifficultyId, DifficultyConfig> = {
  easy: {
    id: 'easy',
    name: '惬意',
    tierLabel: '简单',
    sealText: '闲',
    initialGold: 300,
    goldMultiplier: 1.35,
    summary: '初始 300 银 · 赏银 +35%',
  },
  normal: {
    id: 'normal',
    name: '问道',
    tierLabel: '普通',
    sealText: '道',
    initialGold: 200,
    goldMultiplier: 1.0,
    summary: '初始 200 银 · 标准赏银',
  },
  hard: {
    id: 'hard',
    name: '修罗',
    tierLabel: '困难',
    sealText: '煞',
    initialGold: 150,
    goldMultiplier: 0.75,
    summary: '初始 150 银 · 赏银 -25%',
  },
};

export const INITIAL_GOLD = DIFFICULTY_CONFIGS.normal.initialGold;
export const INITIAL_LIVES = 15;

export const TOWER_CONFIGS: Record<TowerType, TowerConfig> = {
  archer: {
    type: 'archer',
    name: '飞檐箭楼',
    subtitle: '弓箭塔 · 疾射连珠',
    sealText: '箭',
    cost: 50,
    description: '高耸飞檐木楼，急射墨羽竹箭。进阶全面提升攻击力、攻速与射程，箭矢愈粗并化作多箭齐发。',
    levels: [
      { damage: 20, range: 9.4, fireRate: 1.45, splashRadius: 0, upgradeCost: 65, projectileCount: 1, projectileScale: 1.0 },
      { damage: 26, range: 10.1, fireRate: 1.62, splashRadius: 0, upgradeCost: 105, projectileCount: 2, projectileScale: 1.18 },
      { damage: 34, range: 10.8, fireRate: 1.80, splashRadius: 0, upgradeCost: 165, projectileCount: 3, projectileScale: 1.35 },
    ],
  },
  frost: {
    type: 'frost',
    name: '寒玉冰阁',
    subtitle: '冰霜亭 · 减速控场',
    sealText: '霜',
    cost: 70,
    description: '六角白玉石青寒亭，凝射冰玉符刃。命中绽放霜雾使妖魔迟缓，进阶持续提升射程、减速与寒气范围。',
    levels: [
      { damage: 16, range: 8.6, fireRate: 1.05, splashRadius: 2.2, upgradeCost: 80, projectileCount: 1, projectileScale: 1.0, slowFactor: 0.32, slowDuration: 2.4 },
      { damage: 22, range: 9.3, fireRate: 1.18, splashRadius: 2.55, upgradeCost: 130, projectileCount: 1, projectileScale: 1.2, slowFactor: 0.39, slowDuration: 2.7 },
      { damage: 30, range: 10.0, fireRate: 1.32, splashRadius: 2.95, upgradeCost: 205, projectileCount: 1, projectileScale: 1.4, slowFactor: 0.46, slowDuration: 3.0 },
    ],
  },
  cannon: {
    type: 'cannon',
    name: '霹雳炮台',
    subtitle: '雷火炮 · 范围震荡',
    sealText: '炮',
    cost: 85,
    description: '玄石青铜古炮，抛射朱砂震天雷。进阶持续提升攻击力、攻速、射程与爆炸范围，炮弹愈发炽重。',
    levels: [
      { damage: 42, range: 8.0, fireRate: 0.58, splashRadius: 2.8, upgradeCost: 95, projectileCount: 1, projectileScale: 1.0 },
      { damage: 54, range: 8.6, fireRate: 0.65, splashRadius: 3.3, upgradeCost: 155, projectileCount: 1, projectileScale: 1.22 },
      { damage: 68, range: 9.2, fireRate: 0.73, splashRadius: 3.85, upgradeCost: 245, projectileCount: 1, projectileScale: 1.42 },
    ],
  },
  lightning: {
    type: 'lightning',
    name: '九霄雷坛',
    subtitle: '符箓坛 · 连锁天雷',
    sealText: '雷',
    cost: 110,
    description: '青铜浑天引雷高坛，瞬降墨金天雷并在妖群间弹跳连锁。进阶持续提升雷威、攻速、射程与连锁数。',
    levels: [
      { damage: 34, range: 8.8, fireRate: 0.82, splashRadius: 0, upgradeCost: 120, projectileCount: 1, projectileScale: 1.0, chainCount: 2, chainRange: 4.4 },
      { damage: 45, range: 9.5, fireRate: 0.92, splashRadius: 0, upgradeCost: 195, projectileCount: 1, projectileScale: 1.25, chainCount: 3, chainRange: 4.8 },
      { damage: 58, range: 10.2, fireRate: 1.02, splashRadius: 0, upgradeCost: 305, projectileCount: 1, projectileScale: 1.5, chainCount: 4, chainRange: 5.2 },
    ],
  },
};

export const ENEMY_CONFIGS: Record<EnemyType, EnemyConfig> = {
  fox: {
    type: 'fox',
    name: '灵狐妖',
    title: '疾风轻妖',
    maxHp: 62,
    speed: 4.1,
    reward: 9,
    baseDamage: 1,
    scale: 1.0,
    description: '身姿迅捷的山林墨狐，虽血薄却善突袭。',
  },
  soldier: {
    type: 'soldier',
    name: '墨甲兵',
    title: '荒冢卒俑',
    maxHp: 145,
    speed: 2.55,
    reward: 14,
    baseDamage: 2,
    scale: 1.0,
    description: '头戴斗笠、执戈前行的古冢墨兵，攻守均衡。',
  },
  golem: {
    type: 'golem',
    name: '玄铁巨妖',
    title: '镇墓重魔',
    maxHp: 450,
    speed: 1.55,
    reward: 32,
    baseDamage: 4,
    scale: 1.0,
    description: '身披玄石重甲的巨角妖魔，步履沉重但极其耐打。',
  },
};

export const PATH_WAYPOINTS: Vec3[] = [
  { x: -19.2, y: 0, z: -10.0 },
  { x: -10.0, y: 0, z: -10.0 },
  { x: -10.0, y: 0, z: 6.0 },
  { x: -2.8, y: 0, z: 6.0 },
  { x: 0.0, y: 0.62, z: 6.0 }, // Stone arch bridge crest
  { x: 2.8, y: 0, z: 6.0 },
  { x: 5.5, y: 0, z: 6.0 },
  { x: 5.5, y: 0, z: -7.0 },
  { x: 13.5, y: 0, z: -7.0 },
  { x: 13.5, y: 0, z: 3.0 },
  { x: 19.6, y: 0, z: 3.0 },
];

export const BUILD_PADS: BuildPadDef[] = [
  { id: 'pad-1', x: -14.0, z: -6.0 },
  { id: 'pad-2', x: -14.0, z: 1.5 },
  { id: 'pad-3', x: -6.2, z: -5.5 },
  { id: 'pad-4', x: -6.2, z: 2.0 },
  { id: 'pad-5', x: -6.2, z: 10.0 },
  { id: 'pad-6', x: 2.4, z: -1.5 },
  { id: 'pad-7', x: 9.5, z: -2.5 },
  { id: 'pad-8', x: 9.5, z: 3.5 },
  { id: 'pad-9', x: 9.5, z: -11.0 },
  { id: 'pad-10', x: 17.0, z: -2.5 },
];

export interface TowerSnapshot {
  id: string;
  padId: string;
  type: TowerType;
  level: number; // 1..∞
  stats: TowerLevelStats;
  totalInvested: number;
  sellValue: number;
  kills: number;
}

export interface GameSnapshot {
  gold: number;
  lives: number;
  maxLives: number;
  waveNumber: number; // 1-based current/next wave
  wavesCleared: number;
  bestWave: number;
  currentWave: WaveDefinition;
  waveActive: boolean;
  autoWave: boolean;
  autoWaveCountdown: number | null;
  enemiesRemaining: number;
  gameSpeed: GameSpeed;
  paused: boolean;
  status: 'ready' | 'playing' | 'defeat';
  selectedBuildType: TowerType | null;
  selectedTower: TowerSnapshot | null;
  muted: boolean;
  volume: number; // 0..1 effective output gain
  kills: number;
  atmosphereMode: AtmosphereMode;
  activeAtmosphere: AtmosphereId;
  quality: GraphicsQuality;
  mapId: MapId;
  difficulty: DifficultyId;
}
