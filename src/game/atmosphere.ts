import * as THREE from 'three';
import { AtmosphereId } from './types';

export interface AtmospherePreset {
  id: AtmosphereId;
  name: string;
  poetry: string;
  sealText: string;
  fogColor: number;
  fogDensity: number;
  skyTint: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  rimColor: number;
  rimIntensity: number;
  waterTint: number;
  lanternGlow: number; // 0..1 intensity for palace & stone lanterns
  rainIntensity: number; // 0..1 slanted rain + river ripples
  moonOpacity: number; // 0..1 pale ink moon in sky
  moteColor: number;
  exposure: number;
  vignetteColor: string;
}

export const ATMOSPHERE_ORDER: readonly AtmosphereId[] = [
  'dawn',
  'rain',
  'dusk',
  'night',
];

export const ATMOSPHERE_PRESETS: Record<AtmosphereId, AtmospherePreset> = {
  dawn: {
    id: 'dawn',
    name: '晨雾微曦',
    poetry: '远山含黛 · 宣纸初明',
    sealText: '晨',
    fogColor: 0xebe3d2,
    fogDensity: 0.0115,
    skyTint: 0xffffff,
    hemiSky: 0xfaf4e6,
    hemiGround: 0x8d897c,
    hemiIntensity: 1.05,
    sunColor: 0xfff5e2,
    sunIntensity: 1.45,
    sunPos: [22, 34, 18],
    rimColor: 0x9fb8b3,
    rimIntensity: 0.42,
    waterTint: 0xffffff,
    lanternGlow: 0.12,
    rainIntensity: 0.0,
    moonOpacity: 0.0,
    moteColor: 0x3b4046,
    exposure: 1.05,
    vignetteColor: 'rgba(34, 38, 42, 0.14)',
  },
  rain: {
    id: 'rain',
    name: '烟雨江南',
    poetry: '细雨斜织 · 溪桥起烟',
    sealText: '雨',
    fogColor: 0xd0dad6,
    fogDensity: 0.0155,
    skyTint: 0xc5d2cf,
    hemiSky: 0xdde8e6,
    hemiGround: 0x6f7c79,
    hemiIntensity: 1.08,
    sunColor: 0xd9e9e7,
    sunIntensity: 0.92,
    sunPos: [14, 38, 12],
    rimColor: 0x7ba39e,
    rimIntensity: 0.55,
    waterTint: 0xcde0dc,
    lanternGlow: 0.42,
    rainIntensity: 1.0,
    moonOpacity: 0.0,
    moteColor: 0x6c8582,
    exposure: 1.0,
    vignetteColor: 'rgba(32, 52, 50, 0.22)',
  },
  dusk: {
    id: 'dusk',
    name: '残阳暮色',
    poetry: '朱砂染岫 · 落日熔金',
    sealText: '暮',
    fogColor: 0xdfc2a4,
    fogDensity: 0.013,
    skyTint: 0xf2ba8e,
    hemiSky: 0xffd7b0,
    hemiGround: 0x735b4c,
    hemiIntensity: 0.98,
    sunColor: 0xffa76c,
    sunIntensity: 1.55,
    sunPos: [-26, 19, 14],
    rimColor: 0xc86a4b,
    rimIntensity: 0.52,
    waterTint: 0xe8c4a6,
    lanternGlow: 0.78,
    rainIntensity: 0.0,
    moonOpacity: 0.12,
    moteColor: 0xb84a2a,
    exposure: 1.02,
    vignetteColor: 'rgba(68, 32, 20, 0.22)',
  },
  night: {
    id: 'night',
    name: '孤月夜战',
    poetry: '寒月临关 · 宫灯照墨',
    sealText: '夜',
    fogColor: 0x26313d,
    fogDensity: 0.0145,
    skyTint: 0x3a4a5e,
    hemiSky: 0x8ea9c8,
    hemiGround: 0x2c3440,
    hemiIntensity: 0.72,
    sunColor: 0xb4cde6,
    sunIntensity: 0.85,
    sunPos: [-18, 30, -16],
    rimColor: 0x5f7fa3,
    rimIntensity: 0.58,
    waterTint: 0x627c92,
    lanternGlow: 1.0,
    rainIntensity: 0.0,
    moonOpacity: 1.0,
    moteColor: 0xf0d692,
    exposure: 0.98,
    vignetteColor: 'rgba(10, 15, 24, 0.42)',
  },
};

/**
 * Cycles automatically through all 4 ink-wash atmospheres every 2 waves,
 * starting from the current map's signature atmosphere (`startId`).
 */
export function getAutoAtmosphereForWave(
  waveNumber: number,
  startId: AtmosphereId = 'dawn'
): AtmosphereId {
  const startIdx = Math.max(0, ATMOSPHERE_ORDER.indexOf(startId));
  const step = Math.floor((Math.max(1, waveNumber) - 1) / 2);
  return ATMOSPHERE_ORDER[(startIdx + step) % ATMOSPHERE_ORDER.length];
}

export interface InterpolatedAtmosphere {
  fogColor: THREE.Color;
  fogDensity: number;
  skyTint: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  sunColor: THREE.Color;
  sunIntensity: number;
  sunPos: THREE.Vector3;
  rimColor: THREE.Color;
  rimIntensity: number;
  waterTint: THREE.Color;
  lanternGlow: number;
  rainIntensity: number;
  moonOpacity: number;
  moteColor: THREE.Color;
  exposure: number;
}

export function createAtmosphereState(id: AtmosphereId): InterpolatedAtmosphere {
  const p = ATMOSPHERE_PRESETS[id];
  return {
    fogColor: new THREE.Color(p.fogColor),
    fogDensity: p.fogDensity,
    skyTint: new THREE.Color(p.skyTint),
    hemiSky: new THREE.Color(p.hemiSky),
    hemiGround: new THREE.Color(p.hemiGround),
    hemiIntensity: p.hemiIntensity,
    sunColor: new THREE.Color(p.sunColor),
    sunIntensity: p.sunIntensity,
    sunPos: new THREE.Vector3(...p.sunPos),
    rimColor: new THREE.Color(p.rimColor),
    rimIntensity: p.rimIntensity,
    waterTint: new THREE.Color(p.waterTint),
    lanternGlow: p.lanternGlow,
    rainIntensity: p.rainIntensity,
    moonOpacity: p.moonOpacity,
    moteColor: new THREE.Color(p.moteColor),
    exposure: p.exposure,
  };
}

export function lerpAtmosphereToward(
  current: InterpolatedAtmosphere,
  targetId: AtmosphereId,
  alpha: number
): void {
  const p = ATMOSPHERE_PRESETS[targetId];
  const tmpColor = new THREE.Color();
  const tmpVec = new THREE.Vector3(...p.sunPos);

  current.fogColor.lerp(tmpColor.setHex(p.fogColor), alpha);
  current.fogDensity = THREE.MathUtils.lerp(current.fogDensity, p.fogDensity, alpha);
  current.skyTint.lerp(tmpColor.setHex(p.skyTint), alpha);
  current.hemiSky.lerp(tmpColor.setHex(p.hemiSky), alpha);
  current.hemiGround.lerp(tmpColor.setHex(p.hemiGround), alpha);
  current.hemiIntensity = THREE.MathUtils.lerp(current.hemiIntensity, p.hemiIntensity, alpha);
  current.sunColor.lerp(tmpColor.setHex(p.sunColor), alpha);
  current.sunIntensity = THREE.MathUtils.lerp(current.sunIntensity, p.sunIntensity, alpha);
  current.sunPos.lerp(tmpVec, alpha);
  current.rimColor.lerp(tmpColor.setHex(p.rimColor), alpha);
  current.rimIntensity = THREE.MathUtils.lerp(current.rimIntensity, p.rimIntensity, alpha);
  current.waterTint.lerp(tmpColor.setHex(p.waterTint), alpha);
  current.lanternGlow = THREE.MathUtils.lerp(current.lanternGlow, p.lanternGlow, alpha);
  current.rainIntensity = THREE.MathUtils.lerp(current.rainIntensity, p.rainIntensity, alpha);
  current.moonOpacity = THREE.MathUtils.lerp(current.moonOpacity, p.moonOpacity, alpha);
  current.moteColor.lerp(tmpColor.setHex(p.moteColor), alpha);
  current.exposure = THREE.MathUtils.lerp(current.exposure, p.exposure, alpha);
}
