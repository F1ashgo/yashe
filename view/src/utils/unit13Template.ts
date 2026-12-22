import type { TourPov, TourPrimitive, TourSceneConfig } from '../types/tour'

const CEIL_H = 2700

type BoxOpts = Omit<Extract<TourPrimitive, { type: 'box' }>, 'type' | 'bounds' | 'mat'>
type CylOpts = Omit<Extract<TourPrimitive, { type: 'cyl' }>, 'type' | 'cx' | 'cd' | 'z1' | 'z2' | 'r' | 'mat'>

const box = (x1: number, d1: number, x2: number, d2: number, z1: number, z2: number, mat: string, opts: BoxOpts = {}): TourPrimitive =>
  ({ type: 'box', bounds: [x1, d1, x2, d2, z1, z2], mat, ...opts })

const cyl = (cx: number, cd: number, z1: number, z2: number, r: number, mat: string, opts: CylOpts = {}): TourPrimitive =>
  ({ type: 'cyl', cx, cd, z1, z2, r, mat, ...opts })

const win = (x1: number, d1: number, x2: number, d2: number, sillZ: number, headZ: number, orient: 'H' | 'V'): TourPrimitive =>
  ({ type: 'window', bounds: [x1, d1, x2, d2], sillZ, headZ, orient })

const door = (hx: number, hd: number, width: number, thick: number, height: number, closedAngle: number, openAngle: number, mat: string): TourPrimitive =>
  ({ type: 'door', hx, hd, width, thick, height, closedAngle, openAngle, mat, toggleId: 'doors' })

const curtain = (x1: number, x2: number, d: number, z1: number, z2: number, waves: number, mat = 'curtain'): Extract<TourPrimitive, { type: 'curtain' }> =>
  ({ type: 'curtain', x1, x2, d, z1, z2, waves, mat, closedScale: mat === 'curtainLinen' ? 1 : 1.12, openScale: mat === 'curtainLinen' ? 1 : 0.24, toggleId: 'curtains' })

/**
 * 1:1 复刻 Unit13_3D_Interactive_Tour 的程序化场景配置（拆分方案 A / 方案 B 两个独立项目模板）。
 * 图片 assetKey 与 Unit13_3D_Interactive_Tour.zip 中的参考图文件名一致，上传即可直接匹配。
 */
function buildUnit13Base(variant: 'A' | 'B'): TourSceneConfig {
  const isB = variant === 'B'
  // Plan A: Unit 13 CAD openings, in mm from the west bedroom wall and entry wall.
  // Plan B keeps its original joinery and openings.
  const [entryL, entryR] = isB ? [1425, 2325] : [1575, 2545]
  const [bathL, bathR] = isB ? [1280, 1950] : [1126, 2000]
  const [kitchenL, kitchenR] = isB ? [-1200, -650] : [-1341, -590]
  const [bathStart, bathEnd] = isB ? [2450, 3100] : [2802, 3205]
  const [deskStart, deskEnd] = isB ? [4150, 4800] : [4037, 4740]
  const [bedL, bedR] = isB ? [350, 1650] : [204, 2000]
  const [livingL, livingR] = isB ? [2300, 4850] : [2638, 4787]
  const shoeL = entryR + 75
  const shoeR = shoeL + 1100
  const sofaCenter = (4100 + 5250) / 2 // clear span between the door and window trims, mm
  const focus = isB ? 'guest_bed' : 'living_sofa'
  // Repeated joinery details. All dimensions in millimetres.
  const bottle = (x: number, d: number, z: number, h: number, mat = 'amber') => [
    cyl(x, d, z, z + h * 0.78, h * 0.19, mat, { segs: 14 }),
    cyl(x, d, z + h * 0.78, z + h, h * 0.105, 'blackGold', { segs: 14 }),
    cyl(x, d, z + h * 0.27, z + h * 0.54, h * 0.193, 'book', { segs: 14 }),
  ]
  const grid = (n: number) => Array.from({ length: n }, (_, i) => i)
  const shared: TourPrimitive[] = [
    // Floors (800x800 matte greige tiles + bathroom microcement)
    box(-1475, -250, 690, 1650, -180, 0, 'floorTile', { castShadow: false }),
    box(-1475, 1650, -250, 1830, -180, 0, 'floorTile', { castShadow: false }),
    box(690, -250, 5150, 1650, -180, 0, 'floorTile', { castShadow: false }),
    box(-250, 1650, 2000, 3290, -180, 0, 'microcement', { castShadow: false }),
    box(2000, 1650, 5150, 3290, -180, 0, 'floorTile', { castShadow: false }),
    box(-250, 3290, 2210, 6465, -180, 0, 'floorTile', { castShadow: false }),
    box(2210, 3290, 5150, 5565, -180, 0, 'floorTile', { castShadow: false }),

    // Structural & exterior walls + windows
    { ...box(-1475, -250, 690, -25, 0, CEIL_H, 'wallCream', { cutTop: true }), cutaway: 'north' },
    { ...box(690, -250, entryL, 0, 0, CEIL_H, 'wallCream', { cutTop: true }), cutaway: 'north' },
    { ...box(entryL, -250, entryR, 0, 2100, CEIL_H, 'wallCream', { cutTop: true }), cutaway: 'north' },
    { ...box(entryR, -250, 5150, 0, 0, CEIL_H, 'wallCream', { cutTop: true }), cutaway: 'north' },
    { ...box(4900, 0, 5150, 5565, 0, CEIL_H, 'wallCream', { cutTop: true }), cutaway: 'east' },
    { ...box(-1475, -25, -1375, 1830, 0, CEIL_H, 'wallCream', { cutTop: true }), cutaway: 'west' },
    { ...box(-1375, 1650, kitchenL, 1830, 0, CEIL_H, 'wallCream', { cutTop: true }), cutaway: 'south' },
    { ...win(kitchenL, 1650, kitchenR, 1830, 1050, 2200, 'H'), cutaway: 'south' },
    { ...box(kitchenR, 1650, 0, 1830, 0, CEIL_H, 'wallCream', { cutTop: true }), cutaway: 'south' },
    { ...box(-250, 1830, 0, 2125, 0, CEIL_H, 'wallCream', { cutTop: true }), cutaway: 'west' },
    { ...box(-250, 2125, 0, bathStart, 0, CEIL_H, 'wallCream', { cutTop: true }), cutaway: 'west' },
    { ...box(0, 2125, 80, 2450, 0, CEIL_H, 'microcement', { cutTop: true }), cutaway: 'west' },
    { ...box(80, 2160, 102, 2410, 2120, 2370, 'charcoal'), cutaway: 'west' },
    ...[2145, 2177, 2209, 2241, 2273, 2305, 2337].map((fz) => box(98, 2180, 107, 2390, fz, fz + 11, 'cabCream', { castShadow: false })),
    { ...win(-250, bathStart, 0, bathEnd, 1200, 2200, 'V'), cutaway: 'west' },
    { ...box(-250, bathEnd, 0, deskStart, 0, CEIL_H, 'wallCream', { cutTop: true }), cutaway: 'west' },
    { ...win(-250, deskStart, 0, deskEnd, 800, 2200, 'V'), cutaway: 'west' },
    { ...box(-250, deskEnd, 0, 6465, 0, CEIL_H, 'wallCream', { cutTop: true }), cutaway: 'west' },
    { ...box(0, 6315, bedL, 6465, 0, CEIL_H, 'wallCream', { cutTop: true }), cutaway: 'south' },
    { ...win(bedL, 6315, bedR, 6465, 600, 2200, 'H'), cutaway: 'south' },
    ...(bedR < 2000 ? [{ ...box(bedR, 6315, 2000, 6465, 0, CEIL_H, 'wallCream', { cutTop: true }), cutaway: 'south' as const }] : []),
    { ...box(2000, 5415, 2210, 6465, 0, CEIL_H, 'wallCream', { cutTop: true }), cutaway: 'east' },
    { ...box(2210, 5415, livingL, 5565, 0, CEIL_H, 'wallCream', { cutTop: true }), cutaway: 'south' },
    { ...win(livingL, 5415, livingR, 5565, 500, 2300, 'H'), cutaway: 'south' },
    { ...box(livingR, 5415, 4900, 5565, 0, CEIL_H, 'wallCream', { cutTop: true }), cutaway: 'south' },

    // Partition walls (85 mm)
    box(690, -25, 775, 600, 0, CEIL_H, 'wallCream', { cutTop: true }),
    box(0, 1650, bathL, 1735, 0, CEIL_H, 'wallCream', { cutTop: true }),
    box(bathL, 1650, bathR, 1735, 2100, CEIL_H, 'wallCream', { cutTop: true }),
    box(bathR, 1650, 2085, 1735, 0, CEIL_H, 'wallCream', { cutTop: true }),
    box(2000, 1735, 2085, 3205, 0, CEIL_H, 'wallCream', { cutTop: true }),
    box(0, 3205, 2085, 3290, 0, CEIL_H, 'wallCream', { cutTop: true }),
    box(2000, 3290, 2085, 4090, 2100, CEIL_H, 'wallCream', { cutTop: true }),
    box(2000, 4090, 2085, 5415, 0, CEIL_H, 'wallCream', { cutTop: true }),

    // Doors
    ...(isB ? [
      door(1425, 0, 880, 45, 2080, 0, -42, 'walnut'),
      door(1950, 1735, 650, 40, 2080, 180, 132, 'doorWhite'),
      box(1272, 1645, 1300, 1740, 0, 2115, 'blackGold'),
      box(1930, 1645, 1958, 1740, 0, 2115, 'blackGold'),
      box(1272, 1645, 1958, 1740, 2088, 2118, 'blackGold'),
    ] : [
      // Leaves sit on the room side of the stops. Positive depth points into the flat.
      door(entryL + 48, -22, 899, 48, 2080, 0, -90, 'walnut'),
      box(entryL, -145, entryL + 48, -48, 0, 2100, 'walnut'),
      box(entryR - 36, -145, entryR, -48, 0, 2100, 'walnut'),
      box(entryL + 48, -145, entryR - 36, -48, 2082, 2100, 'walnut'),
      // Keep the handle clear of the 7 mm wall finish at full opening.
      door(bathR - 44, 1761, 899, 48, 2080, 180, 270, 'doorWhite'),
      box(bathL - 10, 1645, bathL + 20, 1735, 0, 2100, 'blackGold'),
      box(bathR - 20, 1645, bathR + 8, 1735, 0, 2100, 'blackGold'),
      box(bathL + 20, 1645, bathR - 20, 1735, 2080, 2100, 'blackGold'),
    ]),
    door(2000, 3290, 780, 40, 2080, -90, -142, 'cabCream'),

    // Open Kitchen
    box(-1375, -25, -1368, 1650, 850, 1560, 'floorTile', { castShadow: false }),
    box(-1368, -25, 110, -18, 850, 1560, 'floorTile', { castShadow: false }),
    box(-1375, 1125, -775, 1650, 0, 820, 'walnut', { round: 4, povId: 'kitchen_cook' }),
    box(-1375, -25, -775, 525, 0, 820, 'walnut', { round: 4 }),
    box(-1375, -25, -765, 1650, 820, 855, 'cabCream', { round: 3, povId: 'kitchen_cook' }),
    box(-775, -25, 110, 525, 0, 820, 'walnut', { round: 4 }),
    box(-775, -25, 110, 535, 820, 855, 'cabCream', { round: 3 }),
    box(-1375, -25, 110, 325, 1550, CEIL_H, 'doorWhite', { round: 4 }),
    box(-1375, 325, -1025, 1125, 1550, CEIL_H, 'doorWhite', { round: 4 }),
    box(-1375, 1125, -1025, 1650, 1650, CEIL_H, 'doorWhite', { round: 4 }),
    box(-1375, 1125, -1000, 1645, 1530, 1650, 'charcoal', { round: 3 }),
    box(-1290, 1155, -880, 1605, 855, 870, 'charcoal', { round: 2, povId: 'kitchen_cook' }),
    ...[[-1160, 1470, 99], [-1020, 1260, 78]].flatMap(([x, d, r]) => [
      cyl(x, d, 870, 871, r, 'hosSilver', { segs: 64, castShadow: false }),
      cyl(x, d, 871, 872, r - 2, 'charcoal', { segs: 64, castShadow: false }),
    ]),
    ...[0, 1, 2, 3].map(i => cyl(-922, 1420 + i * 36, 870, 872, 6, 'hosSilver')),
    box(-1365, 530, -770, 1120, 5, 815, 'ceramic', { round: 6, povId: 'kitchen_cook' }),
    cyl(-765, 825, 394, 426, 195, 'charcoal', { rotZ: 90, povId: 'kitchen_cook' }),
    cyl(-762, 825, 392, 428, 145, 'smokedGlass', { rotZ: 90 }),
    box(-460, 65, 20, 465, 855, 870, 'charcoal', { round: 2 }),
    cyl(-220, 55, 855, 1130, 13, 'charcoal'),
    box(-233, 50, -207, 242, 1105, 1131, 'charcoal', { round: 12 }),
    cyl(-220, 230, 1045, 1120, 13, 'charcoal'),
    box(-762, 550, -755, 1100, 690, 795, 'cabCream', { round: 3 }),
    box(-753, 590, -747, 764, 714, 778, 'charcoal'),
    cyl(-749, 862, 704, 740, 36, 'hosSilver', { rotZ: 90 }),
    box(-764, 264, -758, 270, 10, 817, 'blackGold'),
    box(113, 554, 685, 564, 635, 648, 'charcoal'),
    box(-1372, 318, 105, 337, 1528, 1551, 'ledWarm', { castShadow: false }),
    box(-1032, 326, -1008, 1125, 1528, 1550, 'ledWarm', { castShadow: false }),
    ...[-650, -270].map(x => box(x, 325, x + 4, 327, 1550, 2699, 'joint')),
    box(-1026, 720, -1023, 724, 1550, 2699, 'joint'),
    box(115, -20, 685, 555, 0, 1780, 'fridgeSteel', { round: 6 }),
    box(110, -25, 690, 555, 1850, CEIL_H, 'doorWhite', { round: 4 }),

    // Bathroom
    box(0, 1735, bathL, 1742, 0, 2690, 'microcement'),
    box(1993, 1735, 2000, 3205, 0, 2690, 'microcement'),
    box(0, 3198, 2000, 3205, 0, 2690, 'microcement'),
    box(0, 1735, 7, 2125, 0, 2690, 'microcement'),
    box(0, 1735, 780, 3025, 0, 45, 'microcement', { povId: 'bath_shower' }),
    box(772, 1742, 788, 3025, 72, 2060, 'showerGlass', { castShadow: false }),
    box(762, 1735, 798, 3025, 2060, 2110, 'charcoal'),
    box(764, 2360, 796, 2395, 45, 2060, 'charcoal'),
    box(764, 1735, 796, 3025, 45, 72, 'charcoal'),
    cyl(390, 1775, 1050, 2080, 12, 'charcoal'),
    box(378, 1775, 402, 1935, 2060, 2082, 'charcoal'),
    cyl(390, 1935, 2035, 2065, 95, 'charcoal'),
    box(0, 3025, 1350, 3205, 0, 1030, 'microcement', { round: 3 }),
    box(0, 3020, 1350, 3205, 1030, 1055, 'microcement', { round: 3 }),
    box(780, 3180, 1350, 3205, 1420, 1760, 'walnut'),
    box(785, 3030, 1345, 3185, 1575, 1595, 'charcoal'),
    box(780, 3025, 1062, 3205, 1760, CEIL_H, 'doorWhite', { round: 4 }),
    box(1068, 3025, 1350, 3205, 1760, CEIL_H, 'doorWhite', { round: 4 }),
    box(890, 2945, 1250, 3025, 0, 420, 'ceramic', { round: 10, povId: 'bath_wc' }),
    cyl(1070, 2740, 0, 380, 145, 'ceramic', { povId: 'bath_wc' }),
    box(910, 2480, 1230, 2955, 380, 445, 'ceramic', { round: 28, povId: 'bath_wc' }),
    box(1350, 2755, 2000, 3205, 180, 820, 'walnut', { round: 4, povId: 'bath_vanity' }),
    ...[[1350, 2745, 2000, 2790], [1350, 2790, 1480, 3060], [1870, 2790, 2000, 3060], [1350, 3060, 2000, 3205]]
      .map(([x1, d1, x2, d2]) => box(x1, d1, x2, d2, 820, 855, 'ceramic', { round: 2, povId: 'bath_vanity' })),
    box(1480, 2790, 1870, 3060, 820, 822, 'basin', { round: 1 }),
    cyl(1675, 2960, 822, 826, 22, 'hosSilver'),
    cyl(1675, 3110, 855, 1050, 20, 'charcoal'),
    box(1660, 2970, 1690, 3124, 998, 1024, 'charcoal', { round: 8 }),
    box(1352, 2753, 1998, 2756, 505, 517, 'blackGold'),
    ...bottle(1905, 3105, 855, 178),
    ...bottle(167, 3110, 1055, 218),
    ...bottle(280, 3110, 1055, 176, 'ceramic'),
    cyl(1420, 3120, 855, 965, 38, 'pillowSand'),
    box(799, 2356, 823, 2384, 827, 1157, 'charcoal', { round: 10 }),
    box(1360, 3008, 1990, 3025, 1160, 2140, 'ledWarm', { castShadow: false }),
    box(1350, 3025, 2000, 3205, 1150, 2150, 'doorWhite', { round: 4 }),
    box(1390, 2995, 1960, 3008, 1190, 2110, 'mirror', { povId: 'bath_vanity' }),

    // Master Bedroom
    box(0, 3290, 900, 3840, 0, CEIL_H, 'cabCream', { round: 4 }),
    box(900, 3290, 1150, 3610, 0, CEIL_H, 'walnut', { round: 4 }),
    box(900, 3608, 1150, 3845, 0, 780, 'walnut'),
    box(900, 3608, 1150, 3845, 2220, CEIL_H, 'walnut'),
    box(1132, 3610, 1150, 3845, 780, 2220, 'walnut'),
    box(900, 3610, 915, 3845, 780, 2220, 'smokedGlass', { castShadow: false }),
    ...[784, 1260, 1736].flatMap(h => [
      box(910, 3610, 1132, 3840, h, h + 17, 'bronze'),
      box(930, 3630, 942, 3644, h + 17, h + 473, 'ledWarm', { castShadow: false }),
      cyl(1020, 3725, h + 17, h + 178, 62, 'ceramic', { rTop: 32 }),
    ]),
    ...bottle(256, 4250, 845, 147), ...bottle(305, 4330, 845, 92, 'bronze'),
    ...bottle(116, 4325, 750, 205, 'pillowSand'),
    box(447, 3839, 451, 3843, 0, CEIL_H, 'joint'),
    box(915, 3840, 1135, 3855, 780, 2220, 'smokedGlass', { round: 2 }),
    box(0, 3845, 450, 4765, 585, 725, 'cabCream', { round: 4, povId: 'bed_desk' }),
    box(0, 3845, 450, 4765, 725, 750, 'walnut', { round: 4, povId: 'bed_desk' }),
    box(0, 3880, 28, 4180, 1080, 1680, 'charcoal', { round: 3 }),
    box(24, 3892, 32, 4168, 1092, 1668, 'mirror'),
    box(85, 4390, 125, 4690, 750, 1080, 'charcoal', { round: 4 }),
    box(122, 4405, 130, 4675, 765, 1065, 'mirror'),
    box(175, 4195, 360, 4350, 750, 845, 'charcoal', { round: 4 }),
    cyl(145, 4730, 750, 775, 42, 'charcoal'),
    cyl(145, 4730, 775, 935, 8, 'charcoal'),
    cyl(145, 4730, 925, 995, 72, 'charcoal', { rTop: 38 }),
    box(1980, 4815, 2000, 6315, 0, CEIL_H, 'walnut'),
    cyl(655, 4480, 405, 455, 175, 'bedSheet', { povId: 'bed_desk' }),
    ...[[580, 4410], [730, 4410], [580, 4550], [730, 4550]].map(([lx, ld]) => cyl(lx, ld, 0, 405, 15, 'walnut')),
    box(5, 4820, 1995, 6310, 0, 250, 'walnut', { round: 8, povId: 'bed_lying' }),
    box(1900, 4820, 1995, 6310, 250, 1030, 'bedSheet', { round: 32, povId: 'bed_lying' }),
    box(15, 4835, 1900, 6295, 250, 455, 'bedSheet', { round: 38, povId: 'bed_lying' }),
    box(1880, 4825, 1900, 6300, 1025, 1038, 'ledWarm', { castShadow: false }),

    // Foyer & Dining (shared by Plan A & Plan B)
    box(775, 0, 1425, 600, 0, 680, 'cabCream', { round: 4 }),
    box(775, 25, 820, 575, 680, 2120, 'walnut'),
    box(775, 0, 1425, 25, 680, 2120, 'walnut'),
    box(775, 575, 1425, 600, 680, 2120, 'cabCream'),
    box(775, 0, 1425, 600, 2120, CEIL_H, 'cabCream', { round: 4 }),
    box(shoeL, 0, shoeR, 350, 150, CEIL_H, 'cabCream', { round: 4 }),
    box(shoeL + 15, 20, shoeR - 15, 60, 130, 150, 'ledWarm', { castShadow: false }),
    box(shoeR, 0, 4900, 350, 0, CEIL_H, 'walnut', { round: 4 }),
    box(4550, 350, 4900, 2250, 0, 880, 'cabCream', { round: 4 }),
    box(4548, 350, 4900, 2250, 880, 905, 'charcoal'),
    box(4840, 350, 4900, 2250, 905, 1580, 'walnut'),
    box(4550, 350, 4840, 2250, 1320, 1340, 'walnut'),
    box(4552, 350, 4572, 2250, 1308, 1320, 'ledWarm', { castShadow: false }),
    ...grid(9).map(i => cyl(4730, 525 + i * 178, 1340, 1460 + (i % 3) * 42, 51, i % 2 ? 'bronze' : 'ceramic', { segs: 14 })),
    ...[825, 1300, 1775].flatMap(d => [
      box(4548, d, 4551, d + 4, 4, 880, 'joint'), box(4548, d, 4551, d + 4, 1580, 2699, 'joint'),
    ]),
    ...[shoeL + 366, shoeL + 733, shoeR, (shoeR + 4900) / 2].map(x => box(x, 349, x + 4, 352, 151, 2698, 'joint')),
    box(shoeL, 349, 4900, 352, 909, 914, 'joint'),
    box(4560, 380, 4840, 2220, 1340, 1580, 'smokedGlass', { round: 2 }),
    box(4550, 350, 4900, 2250, 1580, CEIL_H, 'cabCream', { round: 4 }),
    box(4615, 860, 4815, 1100, 905, 1210, 'charcoal', { round: 8, povId: 'dining_seat' }),
    box(4586, 884, 4617, 1080, 1160, 1190, 'hosSilver', { round: 6 }),
    box(4567, 875, 4617, 1085, 906, 921, 'hosSilver', { round: 4 }),
    cyl(4598, 982, 1098, 1162, 23, 'blackGold'),
    cyl(4608, 982, 921, 1010, 37, 'ceramic', { rTop: 46 }),
    ...[917, 964, 1011].map(d => cyl(4612, d, 1141, 1148, 8, 'brass', { rotZ: 90 })),
    cyl(4725, 1290, 905, 1110, 68, 'charcoal'),
    cyl(4725, 1290, 1109, 1130, 68, 'bronze', { rTop: 25 }),
    box(4630, 1500, 4810, 1780, 905, 1085, 'charcoal', { round: 4 }),
    box(4627, 1511, 4631, 1768, 922, 1068, 'bronze', { round: 2 }),
    ...[1545, 1734].map(d => cyl(4617, d, 1000, 1020, 21, 'brass', { rotZ: 90 })),
    ...grid(10).map(i => box(4623, 1585 + 11 * i, 4627, 1589 + 11 * i, 935, 1055, 'charcoal')),
    // Recessed walnut vitrine with smoked glass and lit ceramic displays.
    box(4845, 2250, 4900, 2900, 0, CEIL_H, 'walnut'),
    ...[2250, 2870].map(d => box(4550, d, 4900, d + 30, 0, CEIL_H, 'walnut')),
    ...grid(7).flatMap(i => {
      const h = 12 + i * 380
      return [
        box(4550, 2278, 4850, 2872, h, h + 18, 'walnut'),
        box(4590, 2290, 4610, 2860, h + 358, h + 369, 'ledWarm', { castShadow: false }),
        ...grid(3).flatMap(j => {
          const d = 2380 + j * 189
          const mat = ['bronze', 'ceramic', 'amber', 'bronze', 'terracotta'][(i * 2 + j) % 5]
          const height = 105 + (i * 79 + j * 60) % 112
          return [
            cyl(4710, d, h + 18, h + height, 48, mat, { rTop: 73, segs: 16 }),
            cyl(4710, d, h + height, h + height + 68, 73, mat, { rTop: 23, segs: 16 }),
          ]
        }),
      ]
    }),
    box(4550, 2250, 4900, 2900, 2668, CEIL_H, 'walnut'),
    box(4542, 2265, 4550, 2885, 25, CEIL_H - 20, 'displayGlass', { castShadow: false }),
    box(3350, 860, 4550, 1560, 715, 750, 'stone', { round: 140, povId: 'dining_seat' }),
    cyl(3950, 1210, 0, 715, 185, 'bronze', { rTop: 157, segs: 56 }),
    box(3620, 1080, 3920, 1340, 750, 764, 'book', { round: 3 }),
    box(3768, 1080, 3772, 1340, 764, 765, 'pillowSand'),
    box(3640, 1100, 3745, 1220, 764, 765, 'walnut'),
    box(3792, 1175, 3900, 1320, 764, 765, 'pillowSand'),
    ...grid(6).map(i => box(3793, 1100 + 9*i, 3890, 1103 + 9*i, 764, 765, 'joint')),
    cyl(4150, 1200, 750, 759, 86, 'ceramic'),
    cyl(4150, 1200, 759, 826, 31, 'ceramic', { rTop: 48 }),
    cyl(4150, 1200, 826, 827, 42, 'amber'),
    cyl(4204, 1200, 775, 810, 15, 'ceramic'),

    // Double-layer curtains
    { ...curtain(2265, 4550, 5380, 15, 2650, 26), closedScale: 1, cutaway: 'south' },
    { ...curtain(2250, 2430, 5305, 15, 2650, 3, 'curtainLinen'), cutaway: 'south' },
    { ...curtain(4370, 4550, 5305, 15, 2650, 3, 'curtainLinen'), cutaway: 'south' },
    { ...curtain(25, 1965, 6270, 440, 2660, 24), closedScale: 1, cutaway: 'south' },
    ...[30, 1630].map(x => ({ ...curtain(x, x + 315, 6200, 435, 2660, 5, 'curtainLinen'), cutaway: 'south' as const })),
    { ...box(2090, 5240, 4550, 5415, 2550, CEIL_H, 'walnut'), cutaway: 'south' },
    { ...box(2086, 5250, 2240, 5415, 0, 2550, 'walnut'), cutaway: 'south' },
    { ...box(2100, 5290, 4550, 5310, 2530, 2550, 'ledWarm', { castShadow: false }), cutaway: 'south' },
    box(0, 3890, 30, 6310, 2620, CEIL_H, 'ledWarm', { castShadow: false }),
    box(4, 6090, 1990, 6130, 2650, CEIL_H, 'ledWarm', { castShadow: false }),
    ...[3290, 4072].map(d => box(2086, d, 2099, d + 28, 0, 2120, 'walnut')),
    box(2086, 3290, 2099, 4100, 2070, 2120, 'walnut'),
    box(2086, 1735, 2098, 3288, 0, 66, 'pillowSand'),

    // Hidden 3000K LED strips
    box(4640, 380, 4665, 1960, 1555, 1575, 'ledWarm', { castShadow: false }),
    box(1365, 3010, 1985, 3030, 1135, 1150, 'ledWarm', { castShadow: false }),
    box(795, 3160, 1335, 3185, 1435, 1450, 'ledWarm', { castShadow: false }),
    box(-1320, 290, 60, 315, 1535, 1550, 'ledWarm', { castShadow: false }),
  ]

  const ceiling: TourPrimitive[] = [
    // Indoor views only. Neutral corridor scenery outside the measured apartment.
    ...(isB ? [] : [
      box(-1500, -1850, 5300, -250, -100, 0, 'microcement'),
      box(-1500, -1900, 5300, -1850, 0, CEIL_H, 'wallCream'),
      box(-1500, -1850, 5300, -1835, 0, 105, 'charcoal'),
      box(-1500, -1850, 5300, -1835, 940, 970, 'walnut'),
      box(-1500, -1850, 5300, -250, CEIL_H, CEIL_H + 80, 'ceiling'),
    ]),
    ...[[3880, 1050], [2880, 1230], [3850, 3060], [2800, 3050], [3650, 4590], [1120, 4520], [-360, 840], [1210, 2210]].flatMap(([x, d]) => [
      cyl(x, d, 2688, 2700, 49, 'charcoal', { castShadow: false }),
      cyl(x, d, 2686, 2689, 38, 'ledWarm', { castShadow: false }),
    ]),
    box(4180, 1780, 4230, 4040, 2692, 2700, 'charcoal', { castShadow: false }),
    box(-1475, -250, 690, 1650, CEIL_H, CEIL_H + 80, 'ceiling', { castShadow: false }),
    box(690, -250, 5150, 5565, CEIL_H, CEIL_H + 80, 'ceiling', { castShadow: false }),
    box(-250, 1650, 2000, 3290, CEIL_H, CEIL_H + 80, 'ceiling', { castShadow: false }),
    box(-250, 3290, 2210, 6465, CEIL_H, CEIL_H + 80, 'ceiling', { castShadow: false }),
  ]

  const planA: TourPrimitive[] = [
    box(4500, 2900, 4900, 5415, 120, 320, 'walnut', { round: 4 }),
    ...[2900, 3529, 4158, 4787].map(d => box(4500, d, 4900, d + 625, 320, 560, 'cabCream', { round: 3 })),
    box(4550, 2900, 4900, 3420, 560, 1860, 'cabCream', { round: 4 }),
    box(4840, 3420, 4900, 4980, 560, 1860, 'walnut'),
    ...[3420, 3940, 4460, 4980].map(d => box(4548, d, 4552, d + 4, 1860, 2699, 'joint')),
    box(4550, 4980, 4900, 5415, 560, 1860, 'cabCream', { round: 4 }),
    box(4550, 2900, 4900, 5415, 1860, CEIL_H, 'cabCream', { round: 4 }),
    { type: 'screen', pos: [4795, 4200, 820], width: 1400, height: 800, rotY: -90, frame: true, toggleId: 'screen' },
    box(4505, 2900, 4530, 5380, 100, 120, 'ledWarm', { castShadow: false }),
    box(2240, 3650, 4270, 5360, 0, 14, 'rug', { round: 4, castShadow: false }),
    cyl(3520, 4820, 345, 390, 280, 'charcoal', { segs: 48 }),
    ...[0, 1, 2].map(i => cyl(3520 + Math.cos(i*2*Math.PI/3)*135, 4820 + Math.sin(i*2*Math.PI/3)*135, 0, 345, 72, 'charcoal', { segs: 30 })),
    cyl(3820, 4390, 425, 465, 200, 'walnut', { segs: 48 }),
    cyl(3820, 4390, 465, 471, 96, 'ceramic'),
    cyl(3820, 4390, 471, 536, 31, 'charcoal', { rTop: 46 }),
    cyl(3820, 4390, 536, 537, 40, 'amber'),
    cyl(3820, 4390, 0, 425, 80, 'walnut', { segs: 36 }),
    box(3400, 4740, 3620, 4920, 390, 415, 'book', { round: 2, rotY: -14 }),
  ]

  const planBShared: TourPrimitive[] = [
    box(4520, 2900, 4900, 5415, 1520, CEIL_H, 'cabCream', { round: 4 }),
    box(4520, 2900, 4900, 5415, 1485, 1520, 'walnut', { round: 2 }),
    box(4520, 2900, 4900, 5415, 1180, 1215, 'walnut', { round: 2 }),
    box(4865, 2900, 4900, 5415, 1215, 1485, 'walnut'),
    ...[3200, 3430, 3940, 4220, 4790, 5010].flatMap((d, i) => [
      cyl(4700, d, 1215, 1340 + i % 3 * 32, 57, i % 2 ? 'ceramic' : 'bronze', { rTop: 24 }),
    ]),
    ...[2900, 3740, 4580, 5390].map((nd) => box(4520, nd, 4900, nd + 25, 1215, 1485, 'walnut')),
    box(4545, 2920, 4575, 5390, 1170, 1185, 'ledWarm', { castShadow: false }),
    box(2085, 4105, 4900, 4140, CEIL_H - 35, CEIL_H, 'charcoal'),
    box(2450, 4180, 4750, 5340, 0, 14, 'rug', { round: 4, castShadow: false }),
  ]

  const planBStage2: TourPrimitive[] = [
    box(2950, 4280, 4900, 5180, 0, 310, 'charcoal', { round: 14 }),
    box(2970, 4300, 4880, 5160, 310, 520, 'bedSheet', { round: 32, povId: focus }),
    box(4800, 4280, 4900, 5180, 310, 960, 'sofaLeather', { round: 20 }),
    cyl(2380, 2950, 0, 45, 210, 'cabCream', { segs: 36 }),
    cyl(2380, 2950, 45, 1220, 22, 'cabCream', { segs: 20 }),
    box(2355, 2610, 2405, 3290, 920, 1340, 'cabCream', { round: 8 }),
    { type: 'screen', pos: [2408, 2950, 940], width: 640, height: 380, rotY: 90, frame: false },
    // 3-panel fluted-glass sliding door
    { type: 'slidingPanel', width: 950, z: 4122, openX: 4420 },
    { type: 'slidingPanel', width: 950, z: 4110, openX: 3480 },
    { type: 'slidingPanel', width: 950, z: 4134, openX: 3510, closedX: 2560, toggleId: 'planB_door' },
  ]

  return {
    version: 1,
    startPovId: 'bird_se',
    rooms: [
      { key: 'birdseye', label: '🏠 3D 鸟瞰全景' },
      { key: 'entry', label: '🚪 入户门 Walk' },
      { key: 'living', label: isB ? '🛏️ 次卧（原客厅）' : '🛋️ 客厅' },
      { key: 'dining', label: '🍽️ 餐厅' },
      { key: 'kitchen', label: '🍳 厨房' },
      { key: 'bath', label: '🚿 浴室' },
      { key: 'bedroom', label: '🛏️ 主卧室' },
    ],
    povs: {
      birdseye: [
        { id: 'bird_se', name: '东南主鸟瞰视角', tag: '全景', pos: [4.35, 11.6, 10.1], target: [1.75, 0.5, 3.1], isBird: true, desc: '全屋东南鸟瞰视角' },
        { id: 'bird_nw', name: '西北反鸟瞰视角', tag: '全景', pos: [-3.4, 9.6, -4.6], target: [1.95, 0.5, 3.3], isBird: true, desc: '全屋西北鸟瞰视角' },
      ],
      entry: [
        { id: 'entry_pov', name: '玄关望向客餐厅', tag: '站姿 1.48m', pos: [isB ? 2.48 : 2.06, 1.48, 0.42], target: [4.12, 1.22, 4.82], desc: '入户第一视角' },
        { id: 'entry_kit', name: '玄关回望开放式厨房', tag: 'Walk 1.65m', pos: [1.65, 1.65, 1.15], target: [-0.45, 1.25, 0.75], desc: '玄关看厨房视角' },
        ...(isB ? [] : [
          { id: 'entry_return', name: '回望入户门与鞋柜', tag: '站姿 1.55m', pos: [2.65, 1.55, 1.94], target: [2.22, 1.12, 0], desc: '门框与鞋柜的相对位置' },
          { id: 'entry_bath', name: '玄关望向浴室门', tag: '站姿 1.55m', pos: [2.13, 1.55, 0.35], target: [1.56, 1.18, 1.72], desc: '浴室门向内开启' },
        ] satisfies TourPov[]),
      ],
      living: isB ? [
        { id: focus, name: '次卧入口看单人床', tag: '站姿 1.55m', pos: [2.46, 1.55, 4.36], target: [4.12, 0.84, 4.78], desc: '移门内看床头收纳与南窗' },
        { id: 'guest_rest', name: '床头回望移门', tag: '坐姿 1.12m', pos: [4.45, 1.12, 4.86], target: [2.62, 1.12, 4.05], desc: '次卧坐姿视角' },
      ] : [
        { id: 'living_overview', name: '客餐厅全景', tag: '站姿 1.52m', pos: [3.15, 1.52, 2.19], target: [3.51, 0.95, 4.75], desc: '从餐厅望向客厅与南窗' },
        { id: 'living_sofa', name: '🛋️ 坐在真皮沙发上', tag: '坐姿 1.05m', pos: [2.52, 1.05, sofaCenter / 1000], target: [4.66, 1.15, 4.2], desc: '沙发坐姿视角' },
        { id: 'living_win', name: '窗边回望客餐厅', tag: '站姿 1.65m', pos: [3.95, 1.65, 5.05], target: [2.55, 1.3, 1.8], desc: '南窗望客餐厅视角' },
      ],
      dining: [
        { id: 'dining_overview', name: '餐厅与水吧', tag: '站姿 1.45m', pos: [2.40, 1.45, 2.86], target: [3.97, 1.10, 1.19], desc: '餐桌、展示柜与水吧台' },
        { id: 'dining_seat', name: '🍽️ 坐在餐椅上（看水吧台）', tag: '坐姿 1.10m', pos: [3.93, 1.1, 1.72], target: [4.35, 1.05, 1.15], desc: '餐桌入座视角' },
        { id: 'dining_stand', name: '餐厅站立看玄关', tag: '站姿 1.65m', pos: [3.65, 1.65, 2.35], target: [2.1, 1.35, 0.45], desc: '餐厅望玄关视角' },
      ],
      kitchen: [
        { id: 'kitchen_overview', name: '厨房全景', tag: '站姿 1.44m', pos: [1.02, 1.44, 1.02], target: [-1.29, 1.02, 0.84], desc: '窗边灶台与洗衣机' },
        { id: 'kitchen_cook', name: '🍳 站在灶台前', tag: '站姿 1.60m', pos: [-0.28, 1.6, 0.77], target: [-1.06, 0.94, 1.28], desc: '下厨操作视角' },
        { id: 'kitchen_out', name: '厨房内望向客餐厅', tag: '站姿 1.60m', pos: [-0.45, 1.6, 1.15], target: [2.85, 1.35, 1.75], desc: '厨房互动视野' },
      ],
      bath: [
        { id: 'bath_vanity', name: '🪞 站在洗手台前', tag: '站姿 1.56m', pos: [1.48, 1.56, 1.89], target: [1.45, 1.23, 3.08], desc: '镜柜洗漱视角' },
        { id: 'bath_wc', name: '🚽 坐在马桶上', tag: '坐姿 1.02m', pos: [1.07, 1.02, 2.75], target: [1.07, 1.05, 1.85], desc: '马桶坐姿视角' },
        { id: 'bath_shower', name: '🚿 站在淋浴间内', tag: '站姿 1.65m', pos: [0.4, 1.65, 2.38], target: [0.4, 1.35, 3.1], desc: '淋浴站立视角' },
      ],
      bedroom: [
        { id: 'bed_south', name: '主卧全景', tag: '站姿 1.48m', pos: [1.75, 1.48, 3.92], target: [0.84, 1.02, 5.88], desc: '南窗、双人床和梳妆台' },
        { id: 'bed_desk', name: '💄 坐在梳妆台圆凳上', tag: '坐姿 1.05m', pos: [0.76, 1.05, 4.51], target: [0.18, 0.94, 4.24], desc: '梳妆／书桌坐姿视角' },
        { id: 'bed_lying', name: '🛏️ 躺在双人床上', tag: '躺姿 0.72m', pos: [1.62, 0.72, 5.55], target: [0.35, 1.05, 4.65], desc: '床上躺卧视角' },
        { id: 'bed_door', name: '主卧门口走入', tag: '站姿 1.65m', pos: [1.82, 1.65, 3.75], target: [0.65, 1.15, 5.2], desc: '主卧入室视角' },
      ],
    },
    hotspots: [
      { povId: 'entry_pov', label: '🚪 入户大门 Walk', pos: [isB ? 1.85 : 2.06, 1.3, 0.35] },
      { povId: focus, label: isB ? '次卧单人床' : '坐沙发看电视', pos: isB ? [3.76, 0.9, 4.74] : [2.55, 0.95, sofaCenter / 1000] },
      { povId: 'dining_seat', label: '🍽️ 餐桌入座', pos: [3.85, 0.95, 1.35] },
      { povId: 'kitchen_cook', label: '🍳 厨房下厨', pos: [-0.85, 1.1, 0.85] },
      { povId: 'bath_vanity', label: '🪞 浴室镜柜', pos: [1.67, 1.45, 2.9] },
      { povId: 'bath_wc', label: '🚽 马桶腿距体验', pos: [1.07, 0.75, 2.75] },
      { povId: 'bed_desk', label: '💄 坐梳妆台', pos: [0.45, 0.95, 4.48] },
      { povId: 'bed_lying', label: '🛏️ 躺床上体验', pos: [1.15, 0.75, 5.55] },
    ],
    walkableZones: [
      { xMin: 0.975, xMax: 4.7, zMin: 0.2, zMax: 1.45 },
      { xMin: 2.285, xMax: 4.7, zMin: 1.4, zMax: 5.215 },
      { xMin: -1.175, xMax: 0.49, zMin: 0.2, zMax: 1.45 },
      { xMin: 0.45, xMax: 1.05, zMin: 0.65, zMax: 1.55 },
      { xMin: 0.2, xMax: 1.8, zMin: 3.49, zMax: 6.115 },
      { xMin: 1.75, xMax: 2.35, zMin: 3.38, zMax: 4.0 },
      { xMin: 0.2, xMax: 1.8, zMin: 1.935, zMax: 3.005 },
      { xMin: isB ? 1.35 : 1.26, xMax: isB ? 1.88 : 1.82, zMin: 1.45, zMax: 1.95 },
    ],
    roomPhotos: isB
      ? [
          { assetKey: 'unit13_3d_photoreal_planB_view1.jpg', label: '✨ 【方案 B】全屋东南鸟瞰参考图', room: 'birdseye' },
          { assetKey: 'interior_photoreal_planB_stage2.jpg', label: '✨ 【方案 B】90cm 单人床＋长虹玻璃移门参考', room: 'entry' },
          { assetKey: 'interior_photoreal_04b_foyer_kitchen.jpg', label: '玄关望向厨房', povId: 'entry_kit' },
          { assetKey: 'room_photoreal_dining.jpg', label: '✨ 玄关通顶镜柜＆餐厅鸟瞰图', room: 'dining' },
          { assetKey: 'interior_photoreal_09_entry_shoecab_mirror_open.jpg', label: '✨ 北墙通顶全身镜鞋柜＆圆角餐桌参考', povId: 'dining_seat' },
          { assetKey: 'interior_photoreal_planB_stage2.jpg', label: '长虹玻璃移门与次卧', povId: 'guest_rest' },
          { assetKey: 'room_photoreal_planB_living_stage2.jpg', label: '✨ 【方案 B】次卧 90cm 单人床鸟瞰图', room: 'living' },
          { assetKey: 'interior_photoreal_04_kitchen.jpg', label: '厨房全景参考', povId: 'kitchen_overview' },
          { assetKey: 'interior_photoreal_07_bedroom_door.jpg', label: '主卧全景参考', povId: 'bed_south' },
          { assetKey: 'room_photoreal_kitchen.jpg', label: '✨ 开放式厨房＆次净衣区鸟瞰图', room: 'kitchen' },
          { assetKey: 'interior_photoreal_04_kitchen.jpg', label: '✨ 开放式厨房 1:1 参考图', povId: 'kitchen_cook' },
          { assetKey: 'room_photoreal_bath.jpg', label: '✨ 浴室鸟瞰图', room: 'bath' },
          { assetKey: 'interior_photoreal_06_bath_vanity.jpg', label: '✨ 浴室胡桃木洗手台＆背光镜参考', povId: 'bath_vanity', subject: [1.67, 3.05] },
          { assetKey: 'interior_photoreal_05_bath.jpg', label: '✨ 浴室黑框推拉淋浴门参考', povId: 'bath_shower', subject: [0.78, 2.63] },
          { assetKey: 'interior_photoreal_05_bath.jpg', label: '✨ 浴室黑框推拉淋浴门参考', povId: 'bath_wc' },
          { assetKey: 'room_photoreal_bedroom.jpg', label: '✨ 主卧室鸟瞰图', room: 'bedroom' },
          { assetKey: 'interior_photoreal_07_bedroom_door.jpg', label: '✨ 主卧门口望南窗参考图', povId: 'bed_door' },
          { assetKey: 'interior_photoreal_08_bedroom_west.jpg', label: '✨ 主卧西窗、胡桃木化妆桌＆展示柜参考', povId: 'bed_desk', subject: [0.15, 4.35] },
          { assetKey: 'interior_photoreal_08_bedroom_west.jpg', label: '✨ 主卧西窗、胡桃木化妆桌＆展示柜参考', povId: 'bed_lying' },
        ]
      : [
          { assetKey: 'unit13_3d_photoreal_view1.jpg', label: '✨ 全屋东南鸟瞰参考图', room: 'birdseye' },
          { assetKey: 'unit13_3d_photoreal_view2.jpg', label: '✨ 全屋西北鸟瞰参考图', povId: 'bird_nw' },
          { assetKey: 'interior_photoreal_01_entry.jpg', label: '✨ 入户玄关→客餐厅参考图', room: 'entry' },
          { assetKey: 'interior_photoreal_04b_foyer_kitchen.jpg', label: '玄关望向厨房', povId: 'entry_kit' },
          { assetKey: 'room_photoreal_dining.jpg', label: '✨ 玄关通顶镜柜＆餐厅鸟瞰图', room: 'dining' },
          { assetKey: 'interior_photoreal_09_entry_shoecab_mirror_open.jpg', label: '✨ 北墙通顶全身镜鞋柜＆圆角餐桌参考', povId: 'dining_seat' },
          { assetKey: 'interior_photoreal_01_entry.jpg', label: '客厅南窗与电视墙', povId: 'living_overview' },
          { assetKey: 'room_photoreal_living.jpg', label: '✨ 客厅电视墙＆手办展示柜鸟瞰图', room: 'living' },
          { assetKey: 'interior_photoreal_01_entry.jpg', label: '✨ 客餐厅嵌入式电视＆展示柜参考', povId: 'living_sofa' },
          { assetKey: 'interior_photoreal_04_kitchen.jpg', label: '厨房全景参考', povId: 'kitchen_overview' },
          { assetKey: 'interior_photoreal_07_bedroom_door.jpg', label: '主卧全景参考', povId: 'bed_south' },
          { assetKey: 'room_photoreal_kitchen.jpg', label: '✨ 开放式厨房＆次净衣区鸟瞰图', room: 'kitchen' },
          { assetKey: 'interior_photoreal_04_kitchen.jpg', label: '✨ 开放式厨房 1:1 参考图', povId: 'kitchen_cook' },
          { assetKey: 'room_photoreal_bath.jpg', label: '✨ 浴室鸟瞰图', room: 'bath' },
          { assetKey: 'interior_photoreal_06_bath_vanity.jpg', label: '✨ 浴室胡桃木洗手台＆背光镜参考', povId: 'bath_vanity', subject: [1.67, 3.05] },
          { assetKey: 'interior_photoreal_05_bath.jpg', label: '✨ 浴室黑框推拉淋浴门参考', povId: 'bath_shower', subject: [0.78, 2.63] },
          { assetKey: 'interior_photoreal_05_bath.jpg', label: '✨ 浴室黑框推拉淋浴门参考', povId: 'bath_wc' },
          { assetKey: 'room_photoreal_bedroom.jpg', label: '✨ 主卧室鸟瞰图', room: 'bedroom' },
          { assetKey: 'interior_photoreal_07_bedroom_door.jpg', label: '✨ 主卧门口望南窗参考图', povId: 'bed_door' },
          { assetKey: 'interior_photoreal_08_bedroom_west.jpg', label: '✨ 主卧西窗、胡桃木化妆桌＆展示柜参考', povId: 'bed_desk', subject: [0.15, 4.35] },
          { assetKey: 'interior_photoreal_08_bedroom_west.jpg', label: '✨ 主卧西窗、胡桃木化妆桌＆展示柜参考', povId: 'bed_lying' },
        ],
    gallerySections: isB
      ? [
          {
            title: '方案 B：未来改两房鸟瞰与参考',
            items: [
              { assetKey: 'unit13_3d_photoreal_planB_view1.jpg', caption: '✨ 【方案 B】全屋东南鸟瞰' },
              { assetKey: 'room_photoreal_planB_living_stage2.jpg', caption: '🛏️ 未来：90cm 单人床＋长虹玻璃移门' },
              { assetKey: 'interior_photoreal_planB_stage2.jpg', caption: '📷 定版参考：未来改两房移门' },
              { assetKey: 'room_photoreal_kitchen.jpg', caption: '🍳 共用空间：开放式厨房' },
              { assetKey: 'room_photoreal_bath.jpg', caption: '🚿 共用空间：浴室' },
              { assetKey: 'room_photoreal_bedroom.jpg', caption: '🛏️ 共用空间：主卧室' },
              { assetKey: 'room_photoreal_dining.jpg', caption: '🍽️ 共用空间：玄关＆餐厅' },
              { assetKey: 'interior_photoreal_04_kitchen.jpg', caption: '📷 参考：开放式厨房' },
              { assetKey: 'interior_photoreal_04b_foyer_kitchen.jpg', caption: '玄关望向厨房' },
              { assetKey: 'interior_photoreal_09_entry_shoecab_mirror_open.jpg', caption: '📷 参考：北墙全身镜鞋柜＆餐桌' },
              { assetKey: 'interior_photoreal_05_bath.jpg', caption: '📷 参考：浴室推拉淋浴门' },
              { assetKey: 'interior_photoreal_06_bath_vanity.jpg', caption: '📷 参考：浴室胡桃木洗手台' },
              { assetKey: 'interior_photoreal_07_bedroom_door.jpg', caption: '📷 参考：主卧门口望南窗' },
              { assetKey: 'interior_photoreal_08_bedroom_west.jpg', caption: '📷 参考：主卧西窗＆胡桃木化妆桌' },
            ],
          },
        ]
      : [
          {
            title: '方案 A：全屋鸟瞰与定版参考',
            items: [
              { assetKey: 'unit13_3d_photoreal_view1.jpg', caption: '🏠 全屋东南主视角' },
              { assetKey: 'unit13_3d_photoreal_view2.jpg', caption: '🏠 全屋西北反视角' },
              { assetKey: 'room_photoreal_living.jpg', caption: '🛋️ 客厅（嵌入式电视＋手办展示櫃）' },
              { assetKey: 'room_photoreal_dining.jpg', caption: '🍽️ 玄关＆餐厅' },
              { assetKey: 'room_photoreal_kitchen.jpg', caption: '🍳 开放式厨房' },
              { assetKey: 'room_photoreal_bath.jpg', caption: '🚿 浴室' },
              { assetKey: 'room_photoreal_bedroom.jpg', caption: '🛏️ 主卧室' },
              { assetKey: 'interior_photoreal_01_entry.jpg', caption: '📷 参考：入户玄关 → 客餐厅' },
              { assetKey: 'interior_photoreal_04_kitchen.jpg', caption: '📷 参考：开放式厨房' },
              { assetKey: 'interior_photoreal_04b_foyer_kitchen.jpg', caption: '玄关望向厨房' },
              { assetKey: 'interior_photoreal_04b_foyer_kitchen.jpg', caption: '📷 参考：入户大门＆次净衣区 → 厨房' },
              { assetKey: 'interior_photoreal_09_entry_shoecab_mirror_open.jpg', caption: '📷 参考：北墙全身镜鞋柜＆餐桌' },
              { assetKey: 'interior_photoreal_05_bath.jpg', caption: '📷 参考：浴室推拉淋浴门' },
              { assetKey: 'interior_photoreal_06_bath_vanity.jpg', caption: '📷 参考：浴室胡桃木洗手台' },
              { assetKey: 'interior_photoreal_07_bedroom_door.jpg', caption: '📷 参考：主卧门口望南窗' },
              { assetKey: 'interior_photoreal_08_bedroom_west.jpg', caption: '📷 参考：主卧西窗＆胡桃木化妆桌' },
            ],
          },
        ],
    minimap: {
      bounds: { xMin: -1.45, xMax: 5.15, zMin: -0.25, zMax: 6.465 },
      rooms: [
        { room: 'kitchen', label: '厨房', x: -1.375, z: isB ? 0 : -0.025, w: 2.065, d: isB ? 1.65 : 1.675, color: '#2e3a3d' },
        { room: 'bath', label: '浴室', x: 0, z: 1.735, w: 2.0, d: 1.47, color: '#333b3f' },
        { room: 'bedroom', label: '主卧', x: 0, z: 3.29, w: 2.0, d: 3.025, color: '#3d3730' },
        { room: 'entry', label: '玄关', x: 0.775, z: 0, w: 2.025, d: 1.65, color: '#393530' },
        { room: 'dining', label: '餐厅', x: 2.8, z: 0, w: 2.1, d: 1.65, color: '#343230' },
        { room: 'living', label: isB ? '次卧' : '客厅', x: 2.085, z: 1.65, w: 2.815, d: 3.765, color: '#343230' },
      ],
    },
    guidedTourSeq: ['entry_pov', 'dining_seat', focus, 'kitchen_cook', 'bath_vanity', 'bed_desk', 'bed_lying', 'bird_se'],
    toggles: [
      ...(isB
        ? [{ id: 'planB_door', label: '🪟 长虹玻璃移门开合', kind: 'animation' as const, defaultOn: true }]
        : [{ id: 'screen', label: '📺 内嵌平板电视开关', kind: 'animation' as const, defaultOn: false }]),
      { id: 'doors', label: '🚪 房门开合（检验防撞）', kind: 'animation', defaultOn: true },
      { id: 'curtains', label: '🪟 柔白纱帘闭合', kind: 'animation', defaultOn: true },
    ],
    interiorLights: [
      { pos: [3.4, 2.4, 4.4], color: '#ffd199', distance: 6.5 },
      { pos: [3.95, 2.39, 1.21], color: '#ffd6a3', distance: 5.5 },
      { pos: [-0.3, 2.35, 0.9], color: '#ffe4c4', distance: 4.5 },
      { pos: [1.1, 2.35, 2.45], color: '#ffdfb8', distance: 4.0 },
      { pos: [1.1, 2.35, 4.9], color: '#ffcfa0', distance: 5.0 },
      { pos: [0.15, 1.08, 4.265], color: '#ffc478', distance: 2.4 },
    ],
    lighting: { default: 'day' },
    geometry: {
      units: 'mm',
      exterior: true,
      liveMirrors: true,
      edgeShading: true,
      furnishings: [
        { model: 'chair', position: [3930, 0, 642], povId: 'dining_seat' },
        { model: 'chair', position: [3930, 0, 1780], yaw: 180, povId: 'dining_seat' },
        { model: 'chair', position: [3130, 0, 1210], yaw: 90, povId: 'dining_seat' },
        { model: 'double', position: [18, 455, 5565], povId: 'bed_lying' },
        isB ? { model: 'single', position: [2970, 520, 4730], povId: focus }
          : { model: 'sofa', position: [2505, 0, sofaCenter], povId: focus },
      ],
      contacts: [
        [3950, 1210, 2, 1600, 1300],
        [3930, 640, 2, 730, 640], [3930, 1775, 2, 730, 640], [3130, 1210, 2, 640, 730],
        isB ? [3900, 4730, 2, 2570, 1390] : [2505, sofaCenter, 16, 1350, 1500],
        [1100, 5550, 2, 2850, 1990],
      ],
      ceilingHeight: CEIL_H,
      shared: isB ? [...shared, ...planBShared, ...planBStage2] : [...shared, ...planA],
      ceiling,
    },
  }
}

export function buildUnit13PlanATemplate(): TourSceneConfig {
  return buildUnit13Base('A')
}

export function buildUnit13PlanBTemplate(): TourSceneConfig {
  return buildUnit13Base('B')
}
