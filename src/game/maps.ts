import {
  AtmosphereId,
  BUILD_PADS,
  BuildPadDef,
  MapId,
  PATH_WAYPOINTS,
  Vec3,
} from './types';

export interface MapDefinition {
  id: MapId;
  name: string;
  subtitle: string;
  sealText: string;
  story: string;
  defaultAtmosphere: AtmosphereId;
  waypoints: Vec3[];
  buildPads: BuildPadDef[];
  defaultCamPos: [number, number, number];
  defaultCamTarget: [number, number, number];
}

export const MAP_ORDER: readonly MapId[] = ['valley', 'chibi'];

export const MAP_DEFINITIONS: Record<MapId, MapDefinition> = {
  valley: {
    id: 'valley',
    name: '溪桥古道',
    subtitle: '桂林山水 · 曲径石拱桥',
    sealText: '溪',
    story: '群峰环抱的水墨山谷，古道蜿蜒越过石拱桥直通镇山城楼。',
    defaultAtmosphere: 'dawn',
    waypoints: PATH_WAYPOINTS,
    buildPads: BUILD_PADS,
    defaultCamPos: [-4, 24, 29],
    defaultCamTarget: [0.5, 0.5, -1.0],
  },
  chibi: {
    id: 'chibi',
    name: '赤壁烽火',
    subtitle: '三国水寨 · 铁索连船跨江',
    sealText: '赤',
    story: '长江赤壁古战场，妖潮踏铁索连舟跨江抢滩，直扑崖顶中军帅营。',
    defaultAtmosphere: 'night',
    waypoints: [
      { x: -19.0, y: 0.72, z: -7.5 }, // Enemy flagship prow
      { x: -12.0, y: 0.68, z: -7.5 }, // Warship 1 (North deck)
      { x: -12.0, y: 0.68, z: 4.5 },  // Long boarding bridge -> Warship 2 (South deck)
      { x: -4.0, y: 0.68, z: 4.5 },   // Warship 3 (Central chained junk)
      { x: -4.0, y: 0.68, z: -4.5 },  // Warship 4 (Vanguard deck)
      { x: 3.8, y: 0.55, z: -4.5 },   // River beachhead timber pier
      { x: 6.6, y: 0.25, z: -4.5 },   // Red Cliffs rocky shore
      { x: 6.6, y: 0.25, z: 5.5 },    // Cliffside shore charge
      { x: 13.8, y: 0.5, z: 5.5 },    // Ascend slope toward camp rampart
      { x: 13.8, y: 0.62, z: -1.5 },  // Approach command camp gate
      { x: 19.6, y: 0.62, z: -1.5 },  // Command Camp Gate (Base)
    ],
    buildPads: [
      // Moored river gunboat/barge pads (江心艨艟船台)
      { id: 'cb-1', x: -15.8, y: 0.62, z: -1.5 },
      { id: 'cb-2', x: -8.0, y: 0.62, z: -1.5 },
      { id: 'cb-3', x: -8.0, y: 0.62, z: -10.0 },
      { id: 'cb-4', x: -8.0, y: 0.62, z: 8.8 },
      { id: 'cb-5', x: 0.2, y: 0.62, z: 0.2 },
      { id: 'cb-6', x: 0.2, y: 0.62, z: -9.2 },
      { id: 'cb-7', x: 2.2, y: 0.62, z: 9.0 },
      // Red Cliffs elevated shore & command rampart pads (赤壁高崖炮台)
      { id: 'cb-8', x: 10.2, y: 0.52, z: 0.8 },
      { id: 'cb-9', x: 10.2, y: 0.78, z: -8.6 },
      { id: 'cb-10', x: 17.2, y: 0.72, z: 2.8 },
    ],
    defaultCamPos: [-5, 25, 30],
    defaultCamTarget: [0.2, 0.8, -0.5],
  },
};
