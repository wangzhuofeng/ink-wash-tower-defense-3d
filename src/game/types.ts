export type TowerType =
  | 'archer'
  | 'frost'
  | 'cannon'
  | 'lightning'
  | 'bagua'
  | 'furnace';

export type TargetMode =
  | 'first'
  | 'strongest'
  | 'weakest'
  | 'closest'
  | 'smart_frost'
  | 'smart_burn';

export type EnemyType =
  | 'fox'
  | 'soldier'
  | 'golem'
  | 'kite'
  | 'phantom'
  | 'boss';

export type StratagemId = 'ink_rain' | 'war_drums' | 'fortify';

export interface StratagemConfig {
  id: StratagemId;
  name: string;
  sealText: string;
  hotkey: string;
  cooldown: number; // seconds
  cost: number; // silver cost (0 = free)
  needsTarget: boolean;
  description: string;
}

export const STRATAGEM_ORDER: readonly StratagemId[] = [
  'ink_rain',
  'war_drums',
  'fortify',
];

export const STRATAGEM_CONFIGS: Record<StratagemId, StratagemConfig> = {
  ink_rain: {
    id: 'ink_rain',
    name: '天降墨雨',
    sealText: '雨',
    hotkey: 'Z',
    cooldown: 26,
    cost: 0,
    needsTarget: true,
    description: '择地降下大范围水墨寒雨，造成范围伤害、强力减速并显形画皮魅影（可击中飞行妖）。',
  },
  war_drums: {
    id: 'war_drums',
    name: '急鼓催军',
    sealText: '鼓',
    hotkey: 'X',
    cooldown: 32,
    cost: 0,
    needsTarget: false,
    description: '擂响三通战鼓，8 秒内全图友方防御塔攻速大幅提升 +50%。',
  },
  fortify: {
    id: 'fortify',
    name: '固守城关',
    sealText: '守',
    hotkey: 'C',
    cooldown: 38,
    cost: 65,
    needsTarget: false,
    description: '消耗 65 银两紧急修缮城防 +3，并震退迟缓城门附近来犯妖魔。',
  },
};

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
  auraDamageBonus?: number; // fractional attack damage boost to nearby towers (bagua altar)
  auraRateBonus?: number; // fractional fire-rate boost to nearby towers (bagua altar)
  auraRangeBonus?: number; // fractional range boost to nearby towers (bagua altar)
  burnDps?: number; // flat burning damage per second (hellfire furnace)
  burnPercentHp?: number; // max-HP fractional damage per second (e.g. 0.02 = 2%/s)
  burnDuration?: number; // seconds of burn DoT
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
  flying?: boolean;
  stealth?: boolean;
  isBoss?: boolean;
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
  bagua: {
    type: 'bagua',
    name: '八卦符阵',
    subtitle: '太极台 · 光环增幅',
    sealText: '卦',
    cost: 95,
    description: '八角青石太极阵台，悬浮旋转八卦金盘与符纸。不直接攻敌，为阵域内所有友方古塔加持攻击力、攻速与射程光环。',
    levels: [
      { damage: 0, range: 7.4, fireRate: 0, splashRadius: 0, upgradeCost: 105, projectileCount: 0, projectileScale: 1.0, auraDamageBonus: 0.2, auraRateBonus: 0.16, auraRangeBonus: 0.08 },
      { damage: 0, range: 8.4, fireRate: 0, splashRadius: 0, upgradeCost: 170, projectileCount: 0, projectileScale: 1.0, auraDamageBonus: 0.28, auraRateBonus: 0.24, auraRangeBonus: 0.12 },
      { damage: 0, range: 9.4, fireRate: 0, splashRadius: 0, upgradeCost: 265, projectileCount: 0, projectileScale: 1.0, auraDamageBonus: 0.36, auraRateBonus: 0.32, auraRangeBonus: 0.16 },
    ],
  },
  furnace: {
    type: 'furnace',
    name: '业火焚炉',
    subtitle: '饕餮鼎 · 灼烧百分比',
    sealText: '火',
    cost: 100,
    description: '青铜饕餮三足古鼎，默认优先锁定本塔未灼烧目标，喷吐朱砂墨焰范围灼烧（含最大气血百分比伤害；同塔命中刷新时长，多座焚炉的灼烧可独立叠加），专克高波次玄铁巨妖。',
    levels: [
      { damage: 22, range: 8.2, fireRate: 0.72, splashRadius: 2.3, upgradeCost: 110, projectileCount: 1, projectileScale: 1.0, burnDps: 14, burnPercentHp: 0.018, burnDuration: 3.5 },
      { damage: 30, range: 8.9, fireRate: 0.82, splashRadius: 2.65, upgradeCost: 175, projectileCount: 1, projectileScale: 1.2, burnDps: 22, burnPercentHp: 0.024, burnDuration: 4.0 },
      { damage: 40, range: 9.6, fireRate: 0.92, splashRadius: 3.0, upgradeCost: 275, projectileCount: 1, projectileScale: 1.4, burnDps: 32, burnPercentHp: 0.03, burnDuration: 4.5 },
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
  kite: {
    type: 'kite',
    name: '纸鸢羽妖',
    title: '凌空纸妖',
    maxHp: 115,
    speed: 3.1,
    reward: 16,
    baseDamage: 2,
    scale: 1.0,
    flying: true,
    description: '借风低空直扑城楼的墨羽纸鸢，无视曲折道路；霹雳炮台无法对空，宜以箭楼、雷坛、冰阁拦截。',
  },
  phantom: {
    type: 'phantom',
    name: '画皮魅影',
    title: '隐墨幽魂',
    maxHp: 130,
    speed: 3.05,
    reward: 18,
    baseDamage: 2,
    scale: 1.0,
    stealth: true,
    description: '行进间隐匿于淡墨虚影，普通古塔难以锁定；进入八卦符阵范围、贴近防御塔或受天降墨雨波及即显形。',
  },
  boss: {
    type: 'boss',
    name: '镇岳墨蛟王',
    title: '山海巨妖 Boss',
    maxHp: 1650,
    speed: 1.18,
    reward: 120,
    baseDamage: 8,
    scale: 1.0,
    isBoss: true,
    description: '每 10 波降临的山海巨妖！半血时召唤妖仆突袭，并周期性怒吼震晕邻近古塔，击杀赏丰厚银两并修缮城防 +2。',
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

export interface TowerAuraBuff {
  damageBonus: number;
  rateBonus: number;
  rangeBonus: number;
}

export interface TowerOverlayMetric {
  id: string;
  type: TowerType;
  kills: number;
  damageDealt: number;
  buffedAlliesCount: number;
  screenX: number;
  screenY: number;
  visible: boolean;
}

export interface TowerSnapshot {
  id: string;
  padId: string;
  type: TowerType;
  level: number; // 1..∞
  stats: TowerLevelStats;
  auraBuff: TowerAuraBuff;
  buffedAlliesCount: number; // for bagua aura altar
  targetMode: TargetMode;
  totalInvested: number;
  sellValue: number;
  kills: number;
  damageDealt: number;
}

export interface SavedTowerRecord {
  padId: string;
  type: TowerType;
  level: number;
  totalInvested: number;
  kills: number;
  damageDealt: number;
  targetMode: TargetMode;
}

export interface SavedRunState {
  version: 1;
  mapId: MapId;
  difficulty: DifficultyId;
  gold: number;
  lives: number;
  waveNumber: number;
  wavesCleared: number;
  kills: number;
  totalDamageDealt: number;
  damageByType: Partial<Record<TowerType, number>>;
  towers: SavedTowerRecord[];
  savedAt: number;
}

export interface LeaderboardEntry {
  mapId: MapId;
  difficulty: DifficultyId;
  wavesCleared: number;
  kills: number;
  totalDamage: number;
  mvpName: string;
  timestamp: number;
}

export interface BattleRecap {
  totalDamage: number;
  damageByType: Array<{ type: TowerType; damage: number; share: number }>;
  mvp: {
    type: TowerType;
    level: number;
    kills: number;
    damageDealt: number;
  } | null;
  leaderboard: LeaderboardEntry[];
}

export interface ActiveBossSnapshot {
  name: string;
  title: string;
  hp: number;
  maxHp: number;
  phase2Triggered: boolean;
}

export interface StratagemRuntimeSnapshot {
  id: StratagemId;
  cooldownRemaining: number;
  maxCooldown: number;
  activeRemaining: number;
}

export interface GameSnapshot {
  gold: number;
  lives: number;
  maxLives: number;
  waveNumber: number; // 1-based current/next wave
  wavesCleared: number;
  bestWave: number;
  bestWavesByMap: Partial<Record<MapId, number>>;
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
  activeStratagemTarget: StratagemId | null;
  stratagems: StratagemRuntimeSnapshot[];
  warDrumsRemaining: number;
  activeBoss: ActiveBossSnapshot | null;
  muted: boolean;
  volume: number; // 0..1 SFX volume
  bgmMuted: boolean;
  bgmVolume: number; // 0..1 BGM volume
  kills: number;
  atmosphereMode: AtmosphereMode;
  activeAtmosphere: AtmosphereId;
  quality: GraphicsQuality;
  mapId: MapId;
  difficulty: DifficultyId;
  savedRunSummary: {
    mapId: MapId;
    difficulty: DifficultyId;
    waveNumber: number;
    towerCount: number;
    gold: number;
  } | null;
  recap: BattleRecap | null;
}
