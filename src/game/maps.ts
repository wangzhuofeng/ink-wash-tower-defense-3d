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
  /** One or more enemy lanes (multi-lane maps alternate enemy spawns across lanes). */
  paths: Vec3[][];
  buildPads: BuildPadDef[];
  defaultCamPos: [number, number, number];
  defaultCamTarget: [number, number, number];
}

export const MAP_ORDER: readonly MapId[] = [
  'valley',
  'westlake',
  'jianmen',
  'chibi',
  'taohua',
  'dunhuang',
];

export const MAP_DEFINITIONS: Record<MapId, MapDefinition> = {
  valley: {
    id: 'valley',
    name: '溪桥古道',
    subtitle: '桂林山水 · 曲径石拱桥',
    sealText: '溪',
    story: '群峰环抱的水墨山谷，古道蜿蜒越过石拱桥直通镇山城楼。',
    defaultAtmosphere: 'dawn',
    paths: [PATH_WAYPOINTS],
    buildPads: BUILD_PADS,
    defaultCamPos: [-4, 24, 29],
    defaultCamTarget: [0.5, 0.5, -1.0],
  },

  westlake: {
    id: 'westlake',
    name: '断桥残雪',
    subtitle: '杭州西湖 · 双堤合流雷峰塔',
    sealText: '湖',
    story: '南北双柳堤妖潮并进，于湖心孤岛汇合后越过残雪断桥直逼雷峰古塔。',
    defaultAtmosphere: 'rain',
    paths: [
      // Lane 0: North Willow Causeway -> Central Island -> Broken Bridge -> Leifeng Pagoda
      [
        { x: -19.5, y: 0.25, z: -8.0 },
        { x: -11.5, y: 0.25, z: -8.0 },
        { x: -6.2, y: 0.35, z: -4.2 },
        { x: -2.0, y: 0.45, z: 0.0 },
        { x: 2.2, y: 0.45, z: 0.0 },
        { x: 5.5, y: 1.05, z: 0.0 }, // Broken Bridge arch crest
        { x: 8.8, y: 0.45, z: 0.0 },
        { x: 13.8, y: 0.45, z: 0.0 },
        { x: 19.2, y: 0.65, z: 0.0 }, // Leifeng Pagoda base
      ],
      // Lane 1: South Willow Causeway -> Central Island -> Broken Bridge -> Leifeng Pagoda
      [
        { x: -19.5, y: 0.25, z: 8.0 },
        { x: -11.5, y: 0.25, z: 8.0 },
        { x: -6.2, y: 0.35, z: 4.2 },
        { x: -2.0, y: 0.45, z: 0.0 },
        { x: 2.2, y: 0.45, z: 0.0 },
        { x: 5.5, y: 1.05, z: 0.0 }, // Broken Bridge arch crest
        { x: 8.8, y: 0.45, z: 0.0 },
        { x: 13.8, y: 0.45, z: 0.0 },
        { x: 19.2, y: 0.65, z: 0.0 },
      ],
    ],
    buildPads: [
      { id: 'wl-1', x: -15.5, y: 0.35, z: -4.0 },
      { id: 'wl-2', x: -15.5, y: 0.35, z: 4.0 },
      { id: 'wl-3', x: -11.2, y: 0.35, z: -12.0 },
      { id: 'wl-4', x: -11.2, y: 0.35, z: 12.0 },
      { id: 'wl-5', x: -8.0, y: 0.4, z: 0.0 },   // Inner lake islet between dual causeways
      { id: 'wl-6', x: -0.5, y: 0.55, z: -4.6 }, // Central Island North pavilion pad
      { id: 'wl-7', x: -0.5, y: 0.55, z: 4.6 },  // Central Island South pavilion pad
      { id: 'wl-8', x: 11.4, y: 0.52, z: -4.4 }, // East bank north of Broken Bridge
      { id: 'wl-9', x: 11.4, y: 0.52, z: 4.4 },  // East bank south of Broken Bridge
      { id: 'wl-10', x: 16.0, y: 0.6, z: -4.8 }, // Leifeng Pagoda guard terrace
    ],
    defaultCamPos: [-4, 25, 30],
    defaultCamTarget: [0.0, 0.5, 0.0],
  },

  jianmen: {
    id: 'jianmen',
    name: '剑门蜀道',
    subtitle: '川北天险 · 立体盘山栈道',
    sealText: '剑',
    story: '一夫当关，万夫莫开。妖潮自谷底沿绝壁栈道盘旋攀升，直扑山巅剑门雄关。',
    defaultAtmosphere: 'dusk',
    paths: [
      [
        { x: -18.5, y: 0.2, z: 10.5 },  // Canyon floor spawn archway
        { x: -9.0, y: 0.9, z: 10.5 },   // Lower stone canyon
        { x: -9.0, y: 1.9, z: -6.5 },   // Plankway tier 1 ascending north
        { x: 0.5, y: 2.9, z: -6.5 },    // Cliffside bridge east
        { x: 0.5, y: 3.9, z: 6.5 },     // Switchback tier 2 south
        { x: 9.5, y: 4.9, z: 6.5 },     // High plankway east
        { x: 9.5, y: 5.8, z: -3.5 },    // Final cliff ascent north
        { x: 17.5, y: 6.4, z: -3.5 },   // Jianmen Summit Fortress Gate
      ],
    ],
    buildPads: [
      { id: 'jm-1', x: -13.6, y: 1.2, z: 5.5 },
      { id: 'jm-2', x: -13.6, y: 2.1, z: -2.2 },
      { id: 'jm-3', x: -4.2, y: 2.3, z: -1.8 },  // Mid cliff terrace covering tier 1 & 2
      { id: 'jm-4', x: -4.2, y: 3.2, z: 5.2 },
      { id: 'jm-5', x: -4.2, y: 2.6, z: -10.8 },
      { id: 'jm-6', x: 5.0, y: 4.2, z: 0.5 },    // High central crag (3-sided overlook!)
      { id: 'jm-7', x: 5.0, y: 3.8, z: -10.2 },
      { id: 'jm-8', x: 5.0, y: 4.8, z: 10.6 },
      { id: 'jm-9', x: 13.8, y: 5.9, z: 1.5 },   // Upper bastion flank
      { id: 'jm-10', x: 14.0, y: 6.4, z: -7.8 }, // Summit cliff guard post
    ],
    defaultCamPos: [-10, 27, 32],
    defaultCamTarget: [0.5, 3.0, 0.5],
  },

  chibi: {
    id: 'chibi',
    name: '赤壁烽火',
    subtitle: '三国水寨 · 铁索连船跨江',
    sealText: '赤',
    story: '长江赤壁古战场，妖潮踏铁索连舟跨江抢滩，直扑崖顶中军帅营。',
    defaultAtmosphere: 'night',
    paths: [
      [
        { x: -19.0, y: 0.72, z: -7.5 },
        { x: -12.0, y: 0.68, z: -7.5 },
        { x: -12.0, y: 0.68, z: 4.5 },
        { x: -4.0, y: 0.68, z: 4.5 },
        { x: -4.0, y: 0.68, z: -4.5 },
        { x: 3.8, y: 0.55, z: -4.5 },
        { x: 6.6, y: 0.25, z: -4.5 },
        { x: 6.6, y: 0.25, z: 5.5 },
        { x: 13.8, y: 0.5, z: 5.5 },
        { x: 13.8, y: 0.62, z: -1.5 },
        { x: 19.6, y: 0.62, z: -1.5 },
      ],
    ],
    buildPads: [
      { id: 'cb-1', x: -15.8, y: 0.62, z: -1.5 },
      { id: 'cb-2', x: -8.0, y: 0.62, z: -1.5 },
      { id: 'cb-3', x: -8.0, y: 0.62, z: -10.0 },
      { id: 'cb-4', x: -8.0, y: 0.62, z: 8.8 },
      { id: 'cb-5', x: 0.2, y: 0.62, z: 0.2 },
      { id: 'cb-6', x: 0.2, y: 0.62, z: -9.2 },
      { id: 'cb-7', x: 2.2, y: 0.62, z: 9.0 },
      { id: 'cb-8', x: 10.2, y: 0.52, z: 0.8 },
      { id: 'cb-9', x: 10.2, y: 0.78, z: -8.6 },
      { id: 'cb-10', x: 17.2, y: 0.72, z: 2.8 },
    ],
    defaultCamPos: [-5, 25, 30],
    defaultCamTarget: [0.2, 0.8, -0.5],
  },

  taohua: {
    id: 'taohua',
    name: '桃花源记',
    subtitle: '武陵桃林 · 穿洞分流双环',
    sealText: '桃',
    story: '林尽水源，山有小口。妖魔穿洞闯入世外桃源后分流左右花径，围攻桃源古祠。',
    defaultAtmosphere: 'dawn',
    paths: [
      // Lane 0: Cave entry -> North Peach Ring -> Village Shrine
      [
        { x: -19.5, y: 0.0, z: 0.0 },
        { x: -11.5, y: 0.0, z: 0.0 }, // Single-choke mountain cave tunnel
        { x: -5.5, y: 0.0, z: 0.0 },  // Emerges into Peach Blossom Valley
        { x: -2.0, y: 0.0, z: -7.5 }, // North flower path
        { x: 8.5, y: 0.0, z: -7.5 },
        { x: 13.0, y: 0.0, z: 0.0 },  // Reunites before Shrine
        { x: 19.2, y: 0.2, z: 0.0 },  // Peach Blossom Ancestral Shrine
      ],
      // Lane 1: Cave entry -> South Peach Ring -> Village Shrine
      [
        { x: -19.5, y: 0.0, z: 0.0 },
        { x: -11.5, y: 0.0, z: 0.0 },
        { x: -5.5, y: 0.0, z: 0.0 },
        { x: -2.0, y: 0.0, z: 7.5 },  // South flower path
        { x: 8.5, y: 0.0, z: 7.5 },
        { x: 13.0, y: 0.0, z: 0.0 },
        { x: 19.2, y: 0.2, z: 0.0 },
      ],
    ],
    buildPads: [
      { id: 'th-1', x: -15.5, y: 0.0, z: -4.2 }, // Cave entrance north flank
      { id: 'th-2', x: -15.5, y: 0.0, z: 4.2 },  // Cave entrance south flank
      { id: 'th-3', x: -7.5, y: 0.0, z: -4.6 },  // Cave exit north
      { id: 'th-4', x: -7.5, y: 0.0, z: 4.6 },   // Cave exit south
      { id: 'th-5', x: 3.2, y: 0.35, z: 0.0 },   // Central lotus pond islet (covers both rings!)
      { id: 'th-6', x: 3.2, y: 0.0, z: -11.6 },  // Outer north orchard
      { id: 'th-7', x: 3.2, y: 0.0, z: 11.6 },   // Outer south orchard
      { id: 'th-8', x: 9.2, y: 0.0, z: -3.2 },   // Inner east north
      { id: 'th-9', x: 9.2, y: 0.0, z: 3.2 },    // Inner east south
      { id: 'th-10', x: 15.8, y: 0.1, z: -4.4 }, // Shrine guard post
    ],
    defaultCamPos: [-3, 24, 29],
    defaultCamTarget: [1.0, 0.4, 0.0],
  },

  dunhuang: {
    id: 'dunhuang',
    name: '敦煌月牙',
    subtitle: '大漠丝路 · 环泉 270° 回环',
    sealText: '敦',
    story: '鸣沙山环抱翡翠月牙泉，妖潮沿大漠古道绕泉回旋，直指边塞阳关。',
    defaultAtmosphere: 'dusk',
    paths: [
      [
        { x: -19.2, y: 0.1, z: -9.0 }, // Mogao Cliff Rift Spawn
        { x: -11.5, y: 0.1, z: -9.0 },
        { x: -11.5, y: 0.1, z: 8.5 },  // West crescent arc down
        { x: 4.5, y: 0.1, z: 10.5 },   // South oasis loop
        { x: 12.2, y: 0.15, z: 3.2 },  // East crescent sweep
        { x: 10.5, y: 0.15, z: -8.2 }, // North oasis curve
        { x: 16.5, y: 0.3, z: -8.2 },  // Final desert charge
        { x: 20.2, y: 0.35, z: -2.0 }, // Yangguan Rammed-Earth Pass
      ],
    ],
    buildPads: [
      { id: 'dh-1', x: -15.5, y: 0.15, z: -4.0 },
      { id: 'dh-2', x: -15.5, y: 0.15, z: 4.8 },
      { id: 'dh-3', x: -6.8, y: 0.15, z: -4.8 },
      { id: 'dh-4', x: -6.8, y: 0.15, z: 4.2 },
      { id: 'dh-5', x: 0.2, y: 0.38, z: -0.6 },   // Golden Crescent Oasis inner peninsula!
      { id: 'dh-6', x: 6.2, y: 0.2, z: -2.2 },    // East crescent inner bend
      { id: 'dh-7', x: 4.5, y: 0.15, z: -11.8 },  // North sand dune flank
      { id: 'dh-8', x: -2.0, y: 0.15, z: 13.6 },  // South dune lookout
      { id: 'dh-9', x: 16.4, y: 0.25, z: 3.2 },   // South approach to Yangguan
      { id: 'dh-10', x: 15.8, y: 0.3, z: -12.0 }, // North Han beacon ridge
    ],
    defaultCamPos: [-3, 25, 31],
    defaultCamTarget: [0.8, 0.5, -0.5],
  },
};
