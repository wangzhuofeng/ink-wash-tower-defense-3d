import {
  DIFFICULTY_CONFIGS,
  DifficultyId,
  ENEMY_CONFIGS,
  EnemyType,
  TOWER_CONFIGS,
  TowerLevelStats,
  TowerType,
  WaveDefinition,
  WaveGroup,
} from './types';

export interface WaveScalingMetrics {
  waveNumber: number;
  hpMultiplier: number;
  speedMultiplier: number;
  rewardMultiplier: number;
  intervalScale: number;
  totalEnemies: number;
  isMilestone: boolean;
}

const ORDINAL_THEMES = [
  {
    name: '妖风初起',
    endlessNames: ['墨云压城', '黑雾翻涌', '残垣惊鸦', '夜幕垂关'],
    subtitle: '墨甲兵列阵试探，灵狐妖游弋侧翼',
  },
  {
    name: '狐影疾袭',
    endlessNames: ['群狐奔雷', '疾风掠野', '赤瞳穿梭', '幽林狂奔'],
    subtitle: '大批灵狐妖高速突袭，考验飞檐箭楼火力',
  },
  {
    name: '玄石压境',
    endlessNames: ['铁甲崩山', '巨魔踏关', '镇墓苏醒', '重煞破阵'],
    subtitle: '玄铁巨妖重甲推进，宜以霹雳炮台轰杀',
  },
  {
    name: '墨潮混编',
    endlessNames: ['三妖齐驱', '漫山墨浪', '合围孤关', '狂澜怒涛'],
    subtitle: '三类妖魔交替混编，箭炮协同方能稳守',
  },
  {
    name: '百妖夜行',
    endlessNames: ['百妖夜行', '万魔临关', '血月总攻', '山河决战'],
    subtitle: '大阵总攻！玄铁巨妖领衔，击退可获丰厚赏银并修补城防',
  },
] as const;

/**
 * Pure mathematical scaling formula for any wave number w >= 1.
 * - Enemy count grows sub-linearly and caps at 64 so late waves stay crisp & 60fps.
 * - Enemy HP compounds smoothly so difficulty rises forever without sudden walls.
 * - Speed & spawn cadence tighten gradually up to fair playability caps.
 */
export function getWaveScaling(waveNumber: number): WaveScalingMetrics {
  const w = Math.max(1, Math.floor(waveNumber));
  const n = w - 1;
  const isMilestone = w % 5 === 0;

  // Compound HP scaling: steady early pressure, relentless endless climb
  const rawHpMult = (1 + 0.18 * n) * Math.pow(1.135, n);
  const hpMultiplier = Number((isMilestone ? rawHpMult * 1.12 : rawHpMult).toFixed(2));

  // Gentle speed boost capped at 1.55x so pathing & targeting remain readable
  const speedMultiplier = Number(Math.min(1.55, 1 + 0.024 * n).toFixed(3));

  // Restrained silver reward scaling so upgrades stay a meaningful strategic choice
  const rewardMultiplier = Number((1 + 0.05 * n).toFixed(2));

  // Spawn intervals shorten gradually, bounded at 0.36x
  const intervalScale = Number(Math.max(0.36, 1 / (1 + 0.055 * n)).toFixed(3));

  // Sub-linear total enemy count capped at 64 (milestone waves +18% enemies)
  const baseCount = Math.round(6 + 3.6 * Math.pow(w, 0.76));
  const totalEnemies = Math.min(64, isMilestone ? Math.round(baseCount * 1.18) : baseCount);

  return {
    waveNumber: w,
    hpMultiplier,
    speedMultiplier,
    rewardMultiplier,
    intervalScale,
    totalEnemies,
    isMilestone,
  };
}

/**
 * Generates a deterministic, balanced WaveDefinition for ANY wave w >= 1.
 */
export function generateWaveDefinition(
  waveNumber: number,
  difficulty: DifficultyId = 'normal'
): WaveDefinition {
  const w = Math.max(1, Math.floor(waveNumber));
  const metrics = getWaveScaling(w);
  const patternIdx = (w - 1) % 5; // 0..4
  const cycle = Math.floor((w - 1) / 5);
  const theme = ORDINAL_THEMES[patternIdx];

  const themeTitle =
    w % 10 === 0
      ? '山海巨妖临关'
      : cycle === 0
        ? theme.name
        : theme.endlessNames[(cycle - 1) % theme.endlessNames.length];
  const milestoneTag =
    w % 10 === 0 ? '（妖王 Boss）' : metrics.isMilestone ? '（大阵）' : '';
  const name = `第${toChineseNumeral(w)}阵 · ${themeTitle}${milestoneTag}`;

  // Determine enemy type ratios based on wave number & tactical pattern
  let foxRatio: number;
  let soldierRatio: number;
  let golemRatio: number;

  if (w === 1) {
    foxRatio = 0.4;
    soldierRatio = 0.6;
    golemRatio = 0.0;
  } else if (w === 2) {
    foxRatio = 0.65;
    soldierRatio = 0.35;
    golemRatio = 0.0;
  } else {
    // Golem presence gradually rises with wave depth, capped at 36%
    const golemFloor = Math.min(0.24, 0.1 + (w - 3) * 0.012);
    switch (patternIdx) {
      case 0: // Balanced vanguard
        foxRatio = 0.36;
        golemRatio = golemFloor;
        soldierRatio = 1 - foxRatio - golemRatio;
        break;
      case 1: // Fast fox blitz
        foxRatio = 0.56;
        golemRatio = Math.max(0.08, golemFloor * 0.75);
        soldierRatio = 1 - foxRatio - golemRatio;
        break;
      case 2: // Heavy golem push
        golemRatio = Math.min(0.36, golemFloor + 0.11);
        soldierRatio = 0.42;
        foxRatio = 1 - golemRatio - soldierRatio;
        break;
      case 3: // Mixed-arms assault
        foxRatio = 0.38;
        soldierRatio = 0.36;
        golemRatio = 1 - foxRatio - soldierRatio;
        break;
      default: // Milestone surge (every 5th wave)
        golemRatio = Math.min(0.36, golemFloor + 0.12);
        foxRatio = 0.36;
        soldierRatio = 1 - golemRatio - foxRatio;
        break;
    }
  }

  const total = metrics.totalEnemies;
  const golemCount = w < 3 ? 0 : Math.max(1, Math.round(total * golemRatio));
  const foxCount = Math.max(2, Math.round(total * foxRatio));
  const soldierCount = Math.max(2, total - golemCount - foxCount);

  const baseInterval = (type: EnemyType): number => {
    const raw =
      type === 'fox'
        ? 0.74
        : type === 'soldier'
          ? 1.18
          : type === 'kite'
            ? 1.15
            : type === 'phantom'
              ? 1.25
              : type === 'boss'
                ? 2.0
                : 2.35;
    return Number(Math.max(0.26, raw * metrics.intervalScale).toFixed(2));
  };

  // Inject flying Paper Kites (Wave 4+) and stealthed Phantoms (Wave 6+) into waves
  const kiteCount =
    w >= 4 && (w % 2 === 0 || w % 5 === 0)
      ? Math.min(14, Math.max(2, Math.round(total * 0.22)))
      : 0;
  const phantomCount =
    w >= 6 && (w % 3 === 0 || w % 5 === 0)
      ? Math.min(12, Math.max(2, Math.round(total * 0.18)))
      : 0;
  const hasBoss = w % 10 === 0;

  const groups: WaveGroup[] = [];
  const pushGroup = (type: EnemyType, count: number, delayBefore = 0) => {
    if (count <= 0) return;
    groups.push({
      type,
      count,
      interval: baseInterval(type),
      delayBefore: groups.length === 0 ? 0 : delayBefore,
    });
  };

  // Arrange groups in distinct tactical formations per pattern
  if (patternIdx === 0) {
    pushGroup('soldier', Math.ceil(soldierCount * 0.6));
    pushGroup('fox', foxCount, 0.9);
    pushGroup('kite', kiteCount, 0.6);
    pushGroup('golem', golemCount, 0.8);
    pushGroup('phantom', phantomCount, 0.6);
    pushGroup('soldier', Math.floor(soldierCount * 0.4), 0.7);
  } else if (patternIdx === 1) {
    pushGroup('fox', Math.ceil(foxCount * 0.55));
    pushGroup('kite', kiteCount, 0.5);
    pushGroup('soldier', soldierCount, 0.8);
    pushGroup('phantom', phantomCount, 0.6);
    pushGroup('golem', golemCount, 0.7);
    pushGroup('fox', Math.floor(foxCount * 0.45), 0.6);
  } else if (patternIdx === 2) {
    pushGroup('golem', Math.ceil(golemCount * 0.5));
    pushGroup('soldier', soldierCount, 0.75);
    pushGroup('phantom', phantomCount, 0.5);
    pushGroup('kite', kiteCount, 0.5);
    pushGroup('golem', Math.floor(golemCount * 0.5), 0.9);
    pushGroup('fox', foxCount, 0.6);
  } else if (patternIdx === 3) {
    pushGroup('soldier', Math.ceil(soldierCount * 0.5));
    pushGroup('kite', kiteCount, 0.45);
    pushGroup('fox', Math.ceil(foxCount * 0.5), 0.6);
    pushGroup('phantom', phantomCount, 0.5);
    pushGroup('golem', golemCount, 0.7);
    pushGroup('fox', Math.floor(foxCount * 0.5), 0.5);
    pushGroup('soldier', Math.floor(soldierCount * 0.5), 0.5);
  } else {
    // Milestone 5-part assault (+ Boss on every 10th wave!)
    pushGroup('fox', Math.ceil(foxCount * 0.5));
    if (hasBoss) {
      pushGroup('boss', 1, 0.8);
    }
    pushGroup('golem', Math.ceil(golemCount * 0.45), 0.6);
    pushGroup('kite', kiteCount, 0.5);
    pushGroup('soldier', soldierCount, 0.6);
    pushGroup('phantom', phantomCount, 0.5);
    pushGroup('golem', Math.floor(golemCount * 0.55), 0.75);
    pushGroup('fox', Math.floor(foxCount * 0.5), 0.45);
  }

  // Wave clear silver bonus grows moderately (+35% on milestone waves), scaled by difficulty economy
  const goldMult = DIFFICULTY_CONFIGS[difficulty].goldMultiplier;
  const baseBonus = Math.round(18 + w * 6 + Math.pow(w, 1.2) * 1.4);
  const rawBonus = hasBoss
    ? Math.round(baseBonus * 1.65)
    : metrics.isMilestone
      ? Math.round(baseBonus * 1.35)
      : baseBonus;
  const bonusGold = Math.max(10, Math.round(rawBonus * goldMult));

  const subtitle = hasBoss
    ? '山海巨妖 Boss 亲临！半血召唤妖仆并震晕古塔，速调重兵与锦囊应对'
    : kiteCount > 0 && phantomCount > 0
      ? '纸鸢羽妖凌空突袭，画皮魅影潜行逼近！'
      : kiteCount > 0
        ? '纸鸢羽妖凌空直扑城楼，请布置箭楼/雷坛/冰阁防空'
        : phantomCount > 0
          ? '画皮魅影潜行匿踪，可用八卦符阵或天降墨雨显形'
          : theme.subtitle;

  return {
    waveNumber: w,
    name,
    subtitle,
    bonusGold,
    isMilestone: metrics.isMilestone,
    hpMultiplier: metrics.hpMultiplier,
    speedMultiplier: metrics.speedMultiplier,
    rewardMultiplier: metrics.rewardMultiplier,
    groups,
  };
}

/**
 * Formula-driven infinite tower upgrade stats for any level >= 1.
 * Every upgrade strictly improves damage, fireRate, range, and each tower's
 * signature traits with no arbitrary hard ceilings.
 */
export function getTowerLevelStats(
  type: TowerType,
  level: number
): TowerLevelStats {
  const lv = Math.max(1, Math.floor(level));
  const cfg = TOWER_CONFIGS[type];

  if (lv <= 3) {
    return cfg.levels[lv - 1];
  }

  // Lv 4+ uncapped endless refinement: every single level yields a real increase
  const extra = lv - 3;
  const lv3 = cfg.levels[2];

  if (type === 'archer') {
    return {
      damage: Math.round(lv3.damage * Math.pow(1.24, extra)),
      range: Number((lv3.range + extra * 0.6).toFixed(2)),
      fireRate: Number((lv3.fireRate + extra * 0.14).toFixed(2)),
      splashRadius: 0,
      upgradeCost: Math.round(lv3.upgradeCost * Math.pow(1.62, extra)),
      projectileCount: 3 + Math.floor((extra + 1) / 2),
      projectileScale: Number((1.35 + Math.log1p(extra) * 0.24).toFixed(2)),
    };
  }

  if (type === 'frost') {
    const baseSlow = lv3.slowFactor ?? 0.46;
    // Smooth asymptotic slow growth: strictly rises every level without ever freezing at 100%
    const slowFactor = Number(
      (1 - (1 - baseSlow) * Math.pow(0.91, extra)).toFixed(3)
    );
    return {
      damage: Math.round(lv3.damage * Math.pow(1.24, extra)),
      range: Number((lv3.range + extra * 0.65).toFixed(2)),
      fireRate: Number((lv3.fireRate + extra * 0.11).toFixed(2)),
      splashRadius: Number((lv3.splashRadius + extra * 0.35).toFixed(2)),
      upgradeCost: Math.round(lv3.upgradeCost * Math.pow(1.63, extra)),
      projectileCount: 1,
      projectileScale: Number((1.4 + Math.log1p(extra) * 0.24).toFixed(2)),
      slowFactor,
      slowDuration: Number(((lv3.slowDuration ?? 3.0) + extra * 0.25).toFixed(2)),
    };
  }

  if (type === 'lightning') {
    return {
      damage: Math.round(lv3.damage * Math.pow(1.26, extra)),
      range: Number((lv3.range + extra * 0.6).toFixed(2)),
      fireRate: Number((lv3.fireRate + extra * 0.09).toFixed(2)),
      splashRadius: 0,
      upgradeCost: Math.round(lv3.upgradeCost * Math.pow(1.66, extra)),
      projectileCount: 1,
      projectileScale: Number((1.5 + Math.log1p(extra) * 0.26).toFixed(2)),
      chainCount: (lv3.chainCount ?? 4) + extra,
      chainRange: Number(((lv3.chainRange ?? 5.2) + extra * 0.35).toFixed(2)),
    };
  }

  if (type === 'bagua') {
    // Uncapped smooth aura growth: every refinement increases range, damage boost, rate boost & range boost
    return {
      damage: 0,
      range: Number((lv3.range + extra * 0.7).toFixed(2)),
      fireRate: 0,
      splashRadius: 0,
      upgradeCost: Math.round(lv3.upgradeCost * Math.pow(1.64, extra)),
      projectileCount: 0,
      projectileScale: 1.0,
      auraDamageBonus: Number(((lv3.auraDamageBonus ?? 0.36) + extra * 0.07).toFixed(3)),
      auraRateBonus: Number(((lv3.auraRateBonus ?? 0.32) + extra * 0.06).toFixed(3)),
      auraRangeBonus: Number(((lv3.auraRangeBonus ?? 0.16) + extra * 0.03).toFixed(3)),
    };
  }

  if (type === 'furnace') {
    // Endless hellfire furnace: scales direct impact, flat burn DPS, and max-HP% burn (asymptotic cap < 12%/s)
    const basePct = lv3.burnPercentHp ?? 0.03;
    const burnPercentHp = Number(
      (0.11 - (0.11 - basePct) * Math.pow(0.9, extra)).toFixed(4)
    );
    return {
      damage: Math.round(lv3.damage * Math.pow(1.24, extra)),
      range: Number((lv3.range + extra * 0.58).toFixed(2)),
      fireRate: Number((lv3.fireRate + extra * 0.08).toFixed(2)),
      splashRadius: Number((lv3.splashRadius + extra * 0.34).toFixed(2)),
      upgradeCost: Math.round(lv3.upgradeCost * Math.pow(1.64, extra)),
      projectileCount: 1,
      projectileScale: Number((1.4 + Math.log1p(extra) * 0.24).toFixed(2)),
      burnDps: Math.round((lv3.burnDps ?? 32) * Math.pow(1.28, extra)),
      burnPercentHp,
      burnDuration: Number(((lv3.burnDuration ?? 4.5) + extra * 0.3).toFixed(2)),
    };
  }

  return {
    damage: Math.round(lv3.damage * Math.pow(1.25, extra)),
    range: Number((lv3.range + extra * 0.55).toFixed(2)),
    fireRate: Number((lv3.fireRate + extra * 0.06).toFixed(2)),
    splashRadius: Number((lv3.splashRadius + extra * 0.48).toFixed(2)),
    upgradeCost: Math.round(lv3.upgradeCost * Math.pow(1.65, extra)),
    projectileCount: 1,
    projectileScale: Number((1.42 + Math.log1p(extra) * 0.26).toFixed(2)),
  };
}

/**
 * Computes scaled runtime stats for an enemy spawned in wave `waveNumber`.
 */
export function getScaledEnemyStats(
  type: EnemyType,
  waveNumber: number,
  difficulty: DifficultyId = 'normal'
) {
  const cfg = ENEMY_CONFIGS[type];
  const scaling = getWaveScaling(waveNumber);
  const goldMult = DIFFICULTY_CONFIGS[difficulty].goldMultiplier;
  return {
    maxHp: Math.round(cfg.maxHp * scaling.hpMultiplier),
    speed: Number((cfg.speed * scaling.speedMultiplier).toFixed(2)),
    reward: Math.max(1, Math.round(cfg.reward * scaling.rewardMultiplier * goldMult)),
    baseDamage: cfg.baseDamage,
  };
}

/**
 * Formats positive integers into classical Chinese numerals (一..九十九, 100+ fallback).
 */
export function toChineseNumeral(num: number): string {
  const digits = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  if (num <= 0) return '零';
  if (num < 10) return digits[num];
  if (num === 10) return '十';
  if (num < 20) return `十${digits[num % 10]}`;
  if (num < 100) {
    const tens = Math.floor(num / 10);
    const ones = num % 10;
    return `${digits[tens]}十${ones === 0 ? '' : digits[ones]}`;
  }
  return `${num}`;
}
