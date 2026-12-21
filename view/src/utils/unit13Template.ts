import type { TourPrimitive, TourSceneConfig } from '../types/tour'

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

const curtain = (x1: number, x2: number, d: number, z1: number, z2: number, waves: number, mat = 'curtain'): TourPrimitive =>
  ({ type: 'curtain', x1, x2, d, z1, z2, waves, mat, toggleId: 'curtains' })

/**
 * 1:1 复刻 Unit13_3D_Interactive_Tour 的程序化场景配置（拆分方案 A / 方案 B 两个独立项目模板）。
 * 图片 assetKey 与 Unit13_3D_Interactive_Tour.zip 中的实景图文件名一致，上传即可直接匹配。
 */
function buildUnit13Base(variant: 'A' | 'B'): TourSceneConfig {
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
    box(-1475, -250, 690, -25, 0, CEIL_H, 'wallCream', { cutTop: true }),
    box(690, -250, 1425, 0, 0, CEIL_H, 'wallCream', { cutTop: true }),
    box(1425, -250, 2325, 0, 2100, CEIL_H, 'wallCream', { cutTop: true }),
    box(2325, -250, 5150, 0, 0, CEIL_H, 'wallCream', { cutTop: true }),
    box(4900, 0, 5150, 5565, 0, CEIL_H, 'wallCream', { cutTop: true }),
    box(-1475, -25, -1375, 1830, 0, CEIL_H, 'wallCream', { cutTop: true }),
    box(-1375, 1650, -1200, 1830, 0, CEIL_H, 'wallCream', { cutTop: true }),
    win(-1200, 1650, -650, 1830, 1050, 2200, 'H'),
    box(-650, 1650, 0, 1830, 0, CEIL_H, 'wallCream', { cutTop: true }),
    box(-250, 1830, 0, 2125, 0, CEIL_H, 'wallCream', { cutTop: true }),
    box(-250, 2125, 0, 2450, 0, CEIL_H, 'wallCream', { cutTop: true }),
    box(0, 2125, 80, 2450, 0, CEIL_H, 'microcement', { cutTop: true }),
    box(80, 2160, 102, 2410, 2120, 2370, 'charcoal'),
    ...[2145, 2177, 2209, 2241, 2273, 2305, 2337].map((fz) => box(98, 2180, 107, 2390, fz, fz + 11, 'cabCream', { castShadow: false })),
    win(-250, 2450, 0, 3100, 1200, 2200, 'V'),
    box(-250, 3100, 0, 4150, 0, CEIL_H, 'wallCream', { cutTop: true }),
    win(-250, 4150, 0, 4800, 800, 2200, 'V'),
    box(-250, 4800, 0, 6465, 0, CEIL_H, 'wallCream', { cutTop: true }),
    box(0, 6315, 350, 6465, 0, CEIL_H, 'wallCream', { cutTop: true }),
    win(350, 6315, 1650, 6465, 600, 2200, 'H'),
    box(1650, 6315, 2000, 6465, 0, CEIL_H, 'wallCream', { cutTop: true }),
    box(2000, 5415, 2210, 6465, 0, CEIL_H, 'wallCream', { cutTop: true }),
    box(2210, 5415, 2300, 5565, 0, CEIL_H, 'wallCream', { cutTop: true }),
    win(2300, 5415, 4850, 5565, 500, 2300, 'H'),
    box(4850, 5415, 4900, 5565, 0, CEIL_H, 'wallCream', { cutTop: true }),

    // Partition walls (85 mm)
    box(690, -25, 775, 600, 0, CEIL_H, 'wallCream', { cutTop: true }),
    box(0, 1650, 1280, 1735, 0, CEIL_H, 'wallCream', { cutTop: true }),
    box(1280, 1650, 1950, 1735, 2100, CEIL_H, 'wallCream', { cutTop: true }),
    box(1950, 1650, 2085, 1735, 0, CEIL_H, 'wallCream', { cutTop: true }),
    box(2000, 1735, 2085, 3205, 0, CEIL_H, 'wallCream', { cutTop: true }),
    box(0, 3205, 2085, 3290, 0, CEIL_H, 'wallCream', { cutTop: true }),
    box(2000, 3290, 2085, 4090, 2100, CEIL_H, 'wallCream', { cutTop: true }),
    box(2000, 4090, 2085, 5415, 0, CEIL_H, 'wallCream', { cutTop: true }),

    // Doors
    door(1425, 0, 880, 45, 2080, 0, -42, 'walnut'),
    door(1950, 1735, 650, 40, 2080, 180, 132, 'doorWhite'),
    box(1272, 1645, 1300, 1740, 0, 2115, 'blackGold'),
    box(1930, 1645, 1958, 1740, 0, 2115, 'blackGold'),
    box(1272, 1645, 1958, 1740, 2088, 2118, 'blackGold'),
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
    box(-1365, 530, -770, 1120, 5, 815, 'ceramic', { round: 6, povId: 'kitchen_cook' }),
    cyl(-765, 825, 394, 426, 195, 'charcoal', { rotZ: 90, povId: 'kitchen_cook' }),
    cyl(-762, 825, 392, 428, 145, 'smokedGlass', { rotZ: 90 }),
    box(-460, 65, 20, 465, 855, 870, 'charcoal', { round: 2 }),
    cyl(-220, 55, 855, 1130, 13, 'charcoal'),
    box(115, -20, 685, 555, 0, 1780, 'fridgeSteel', { round: 6 }),
    box(110, -25, 690, 555, 1850, CEIL_H, 'doorWhite', { round: 4 }),

    // Bathroom
    box(0, 1735, 1280, 1742, 0, 2690, 'microcement'),
    box(1993, 1735, 2000, 3205, 0, 2690, 'microcement'),
    box(0, 3198, 2000, 3205, 0, 2690, 'microcement'),
    box(0, 1735, 7, 2125, 0, 2690, 'microcement'),
    box(0, 1735, 780, 3025, 0, 45, 'microcement', { povId: 'bath_shower' }),
    box(772, 1735, 788, 3025, 45, 2100, 'glass', { castShadow: false }),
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
    box(1350, 2745, 2000, 3205, 820, 855, 'ceramic', { round: 4, povId: 'bath_vanity' }),
    cyl(1675, 2980, 855, 920, 185, 'ceramic', { povId: 'bath_vanity' }),
    box(1350, 3025, 2000, 3205, 1150, 2150, 'doorWhite', { round: 4 }),
    box(1356, 3015, 1994, 3025, 1158, 2142, 'mirror', { povId: 'bath_vanity' }),

    // Master Bedroom
    box(0, 3290, 900, 3840, 0, CEIL_H, 'cabCream', { round: 4 }),
    box(900, 3290, 1150, 3845, 0, CEIL_H, 'walnut', { round: 4 }),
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
    box(20, 4825, 1380, 6305, 425, 540, 'bedDuvet', { round: 48, povId: 'bed_lying' }),
    box(1240, 4825, 1430, 6305, 465, 555, 'bedSheet', { round: 35, povId: 'bed_lying' }),
    box(1510, 4920, 1875, 5510, 445, 595, 'bedSheet', { round: 52, rotZ: 14, povId: 'bed_lying' }),
    box(1510, 5620, 1875, 6210, 445, 595, 'bedSheet', { round: 52, rotZ: 14, povId: 'bed_lying' }),

    // Foyer & Dining (shared by Plan A & Plan B)
    box(775, 0, 1425, 600, 0, 680, 'cabCream', { round: 4 }),
    box(775, 25, 820, 575, 680, 2120, 'walnut'),
    box(775, 0, 1425, 25, 680, 2120, 'walnut'),
    box(775, 575, 1425, 600, 680, 2120, 'cabCream'),
    box(775, 0, 1425, 600, 2120, CEIL_H, 'cabCream', { round: 4 }),
    box(2400, 0, 3500, 350, 150, CEIL_H, 'cabCream', { round: 4 }),
    box(2415, 20, 3485, 60, 130, 150, 'ledWarm', { castShadow: false }),
    box(3500, 0, 4900, 350, 0, CEIL_H, 'walnut', { round: 4 }),
    box(4550, 350, 4900, 2250, 0, 880, 'cabCream', { round: 4 }),
    box(4548, 350, 4900, 2250, 880, 905, 'charcoal'),
    box(4840, 350, 4900, 2250, 905, 1580, 'charcoal'),
    box(4560, 380, 4840, 2220, 1340, 1580, 'smokedGlass', { round: 2 }),
    box(4550, 350, 4900, 2250, 1580, CEIL_H, 'cabCream', { round: 4 }),
    box(4615, 860, 4815, 1100, 905, 1210, 'charcoal', { round: 8, povId: 'dining_seat' }),
    cyl(4725, 1290, 905, 1110, 68, 'charcoal'),
    box(4630, 1500, 4810, 1780, 905, 1085, 'charcoal', { round: 4 }),
    box(4550, 2250, 4900, 2900, 0, CEIL_H, 'walnut', { round: 4 }),
    box(4542, 2265, 4560, 2885, 30, CEIL_H - 20, 'smokedGlass', { castShadow: false }),
    box(3350, 860, 4550, 1560, 715, 750, 'charcoal', { round: 40, povId: 'dining_seat' }),
    cyl(3950, 1210, 0, 715, 165, 'walnut'),
    box(3620, 1080, 3920, 1340, 750, 765, 'book', { round: 1, rotY: 8 }),
    cyl(4150, 1200, 750, 815, 52, 'ceramic'),
    ...[
      [3710, 440, 4150, 845, 3710, 440, 4150, 500],
      [3710, 1575, 4150, 1980, 3710, 1920, 4150, 1980],
      [2930, 990, 3335, 1430, 2930, 990, 2990, 1430],
    ].flatMap(([cx1, cd1, cx2, cd2, bx1, bd1, bx2, bd2]) => [
      box(cx1, cd1, cx2, cd2, 430, 475, 'charcoal', { round: 14, povId: 'dining_seat' }),
      box(bx1, bd1, bx2, bd2, 475, 815, 'charcoal', { round: 14, povId: 'dining_seat' }),
      cyl(cx1 + 35, cd1 + 35, 0, 430, 13, 'walnut'),
      cyl(cx2 - 35, cd1 + 35, 0, 430, 13, 'walnut'),
      cyl(cx1 + 35, cd2 - 35, 0, 430, 13, 'walnut'),
      cyl(cx2 - 35, cd2 - 35, 0, 430, 13, 'walnut'),
    ]),

    // Double-layer curtains
    curtain(2310, 2760, 5380, 20, 2660, 5, 'curtain'),
    curtain(2290, 2560, 5325, 20, 2660, 3, 'curtainLinen'),
    curtain(4310, 4545, 5380, 20, 2660, 3, 'curtain'),
    curtain(4365, 4545, 5325, 20, 2660, 2, 'curtainLinen'),
    curtain(15, 390, 6260, 20, 2660, 4, 'curtain'),

    // Hidden 3000K LED strips
    box(4620, 2040, 4645, 2680, 2645, 2665, 'ledWarm', { castShadow: false }),
    box(4640, 380, 4665, 1960, 1555, 1575, 'ledWarm', { castShadow: false }),
    box(1365, 3160, 1985, 3185, 1135, 1150, 'ledWarm', { castShadow: false }),
    box(795, 3160, 1335, 3185, 1435, 1450, 'ledWarm', { castShadow: false }),
    box(-1320, 290, 60, 315, 1535, 1550, 'ledWarm', { castShadow: false }),
  ]

  const ceiling: TourPrimitive[] = [
    box(-1475, -250, 690, 1650, CEIL_H, CEIL_H + 80, 'ceiling', { castShadow: false }),
    box(690, -250, 5150, 5565, CEIL_H, CEIL_H + 80, 'ceiling', { castShadow: false }),
    box(-250, 1650, 2000, 3290, CEIL_H, CEIL_H + 80, 'ceiling', { castShadow: false }),
    box(-250, 3290, 2210, 6465, CEIL_H, CEIL_H + 80, 'ceiling', { castShadow: false }),
  ]

  const planA: TourPrimitive[] = [
    box(4500, 2900, 4900, 5415, 120, 320, 'walnut', { round: 4 }),
    box(4500, 2900, 4900, 5415, 320, 560, 'cabCream', { round: 4 }),
    box(4550, 2900, 4900, 3420, 560, 1860, 'cabCream', { round: 4 }),
    box(4840, 3420, 4900, 4980, 560, 1860, 'cabCream'),
    box(4550, 4980, 4900, 5415, 560, 1860, 'cabCream', { round: 4 }),
    box(4550, 2900, 4900, 5415, 1860, CEIL_H, 'cabCream', { round: 4 }),
    { type: 'screen', pos: [4795, 4200, 820], width: 1400, height: 800, rotY: -90, frame: true, toggleId: 'screen' },
    box(4760, 3640, 4785, 5380, 465, 485, 'ledWarm', { castShadow: false }),
    box(2240, 4020, 4180, 5360, 0, 14, 'rug', { round: 4, castShadow: false }),
    ...[[2140, 4160], [2840, 4160], [2140, 5350], [2840, 5350]].map(([lx, ld]) => cyl(lx, ld, 0, 125, 14, 'charcoal')),
    box(2105, 4120, 2885, 5390, 125, 325, 'sofaLeather', { round: 26, povId: 'living_sofa' }),
    box(2105, 4120, 2295, 5390, 315, 790, 'sofaLeather', { round: 36, povId: 'living_sofa' }),
    box(2270, 4140, 2890, 4752, 320, 460, 'sofaLeather', { round: 44, povId: 'living_sofa' }),
    box(2270, 4758, 2890, 5370, 320, 460, 'sofaLeather', { round: 44, povId: 'living_sofa' }),
    box(2420, 4280, 2590, 4570, 460, 710, 'pillowSand', { round: 52, rotY: -14, rotZ: -14, povId: 'living_sofa' }),
    box(2420, 4950, 2590, 5230, 460, 710, 'bedSheet', { round: 52, rotY: 12, rotZ: -14, povId: 'living_sofa' }),
    cyl(3520, 4820, 345, 390, 280, 'charcoal', { segs: 48 }),
    cyl(3520, 4820, 0, 345, 115, 'charcoal', { segs: 36 }),
    cyl(3820, 4390, 425, 465, 200, 'walnut', { segs: 48 }),
    cyl(3820, 4390, 0, 425, 80, 'walnut', { segs: 36 }),
    box(3400, 4740, 3620, 4920, 390, 415, 'book', { round: 2, rotY: -14 }),
  ]

  const planBShared: TourPrimitive[] = [
    box(4520, 2900, 4900, 5415, 1520, CEIL_H, 'cabCream', { round: 4 }),
    box(4520, 2900, 4900, 5415, 1485, 1520, 'walnut', { round: 2 }),
    box(4520, 2900, 4900, 5415, 1180, 1215, 'walnut', { round: 2 }),
    box(4865, 2900, 4900, 5415, 1215, 1485, 'walnut'),
    ...[2900, 3740, 4580, 5390].map((nd) => box(4520, nd, 4900, nd + 25, 1215, 1485, 'walnut')),
    box(4545, 2920, 4575, 5390, 1170, 1185, 'ledWarm', { castShadow: false }),
    box(2085, 4105, 4900, 4140, CEIL_H - 35, CEIL_H, 'charcoal'),
    box(2450, 4180, 4750, 5340, 0, 14, 'rug', { round: 4, castShadow: false }),
  ]

  const planBStage2: TourPrimitive[] = [
    box(2950, 4280, 4900, 5180, 0, 310, 'charcoal', { round: 14 }),
    box(2970, 4300, 4880, 5160, 310, 520, 'bedSheet', { round: 32 }),
    box(4800, 4280, 4900, 5180, 310, 960, 'sofaLeather', { round: 20 }),
    box(4420, 4430, 4780, 5030, 520, 645, 'pillowSand', { round: 44 }),
    box(2960, 4290, 3550, 5170, 515, 550, 'charcoal', { round: 16 }),
    cyl(2380, 2950, 0, 45, 210, 'cabCream', { segs: 36 }),
    cyl(2380, 2950, 45, 1220, 22, 'cabCream', { segs: 20 }),
    box(2355, 2610, 2405, 3290, 920, 1340, 'cabCream', { round: 8 }),
    { type: 'screen', pos: [2408, 2950, 940], width: 640, height: 380, rotY: 90, frame: false },
    // 3-panel fluted-glass sliding door
    { type: 'slidingPanel', width: 950, z: 4122, openX: 4420 },
    { type: 'slidingPanel', width: 950, z: 4110, openX: 3480 },
    { type: 'slidingPanel', width: 950, z: 4134, openX: 3510, closedX: 2560, toggleId: 'planB_door' },
  ]

  const isB = variant === 'B'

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
        { id: 'bird_se', name: '东南主鸟瞰视角', tag: '全景', pos: [4.8, 9.8, 12.2], target: [1.75, 0.5, 3.1], isBird: true, desc: '全屋东南鸟瞰视角' },
        { id: 'bird_nw', name: '西北反鸟瞰视角', tag: '全景', pos: [-3.4, 9.6, -4.6], target: [1.95, 0.5, 3.3], isBird: true, desc: '全屋西北鸟瞰视角' },
      ],
      entry: [
        { id: 'entry_pov', name: '刚推开入户大门', tag: 'Walk 1.65m', pos: [1.85, 1.65, 0.45], target: [3.2, 1.4, 3.4], desc: '入户第一视角' },
        { id: 'entry_kit', name: '玄关回望开放式厨房', tag: 'Walk 1.65m', pos: [1.65, 1.65, 1.15], target: [-0.45, 1.25, 0.75], desc: '玄关看厨房视角' },
      ],
      living: [
        { id: 'living_sofa', name: '🛋️ 坐在真皮沙发上', tag: '坐姿 1.05m', pos: [2.52, 1.05, 4.72], target: [4.66, 1.0, 4.55], desc: '沙发坐姿视角' },
        { id: 'living_win', name: '窗边回望客餐厅', tag: '站姿 1.65m', pos: [3.95, 1.65, 5.05], target: [2.55, 1.3, 1.8], desc: '南窗望客餐厅视角' },
      ],
      dining: [
        { id: 'dining_seat', name: '🍽️ 坐在餐椅上（看水吧台）', tag: '坐姿 1.10m', pos: [3.93, 1.1, 1.72], target: [4.35, 1.05, 1.15], desc: '餐桌入座视角' },
        { id: 'dining_stand', name: '餐厅站立看玄关', tag: '站姿 1.65m', pos: [3.65, 1.65, 2.35], target: [2.1, 1.35, 0.45], desc: '餐厅望玄关视角' },
      ],
      kitchen: [
        { id: 'kitchen_cook', name: '🍳 站在灶台前', tag: '站姿 1.60m', pos: [-0.35, 1.6, 0.85], target: [-1.25, 1.18, 0.82], desc: '下厨操作视角' },
        { id: 'kitchen_out', name: '厨房内望向客餐厅', tag: '站姿 1.60m', pos: [-0.45, 1.6, 1.15], target: [2.85, 1.35, 1.75], desc: '厨房互动视野' },
      ],
      bath: [
        { id: 'bath_vanity', name: '🪞 站在洗手台前', tag: '站姿 1.62m', pos: [1.65, 1.62, 2.25], target: [1.67, 1.55, 3.15], desc: '镜柜洗漱视角' },
        { id: 'bath_wc', name: '🚽 坐在马桶上', tag: '坐姿 1.02m', pos: [1.07, 1.02, 2.75], target: [1.07, 1.05, 1.85], desc: '马桶坐姿视角' },
        { id: 'bath_shower', name: '🚿 站在淋浴间内', tag: '站姿 1.65m', pos: [0.4, 1.65, 2.38], target: [0.4, 1.35, 3.1], desc: '淋浴站立视角' },
      ],
      bedroom: [
        { id: 'bed_desk', name: '💄 坐在梳妆台圆凳上', tag: '坐姿 1.05m', pos: [0.64, 1.05, 4.48], target: [0.1, 0.95, 4.48], desc: '梳妆／书桌坐姿视角' },
        { id: 'bed_lying', name: '🛏️ 躺在双人床上', tag: '躺姿 0.72m', pos: [1.62, 0.72, 5.55], target: [0.35, 1.05, 4.65], desc: '床上躺卧视角' },
        { id: 'bed_door', name: '主卧门口走入', tag: '站姿 1.65m', pos: [1.82, 1.65, 3.75], target: [0.65, 1.15, 5.2], desc: '主卧入室视角' },
      ],
    },
    hotspots: [
      { povId: 'entry_pov', label: '🚪 入户大门 Walk', pos: [1.85, 1.3, 0.35] },
      { povId: 'living_sofa', label: '🛋️ 坐沙发看电视', pos: [2.55, 0.95, 4.75] },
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
      { xMin: 1.35, xMax: 1.88, zMin: 1.45, zMax: 1.95 },
    ],
    roomPhotos: isB
      ? [
          { assetKey: 'unit13_3d_photoreal_planB_view1.jpg', label: '✨ 【方案 B】全屋东南鸟瞰实景图', room: 'birdseye' },
          { assetKey: 'interior_photoreal_planB_stage2.jpg', label: '✨ 【方案 B】90cm 单人床＋长虹玻璃移门实景', room: 'entry' },
          { assetKey: 'room_photoreal_dining.jpg', label: '✨ 玄关通顶镜柜＆餐厅鸟瞰图', room: 'dining' },
          { assetKey: 'interior_photoreal_09_entry_shoecab_mirror_open.jpg', label: '✨ 北墙通顶全身镜鞋柜＆圆角餐桌实景', povId: 'dining_seat' },
          { assetKey: 'room_photoreal_planB_living_stage2.jpg', label: '✨ 【方案 B】次卧 90cm 单人床鸟瞰图', room: 'living' },
          { assetKey: 'room_photoreal_kitchen.jpg', label: '✨ 开放式厨房＆次净衣区鸟瞰图', room: 'kitchen' },
          { assetKey: 'interior_photoreal_04_kitchen.jpg', label: '✨ 开放式厨房 1:1 实景图', povId: 'kitchen_cook' },
          { assetKey: 'room_photoreal_bath.jpg', label: '✨ 浴室鸟瞰图', room: 'bath' },
          { assetKey: 'interior_photoreal_06_bath_vanity.jpg', label: '✨ 浴室胡桃木洗手台＆背光镜实景', povId: 'bath_vanity' },
          { assetKey: 'interior_photoreal_05_bath.jpg', label: '✨ 浴室黑框推拉淋浴门实景', povId: 'bath_shower' },
          { assetKey: 'interior_photoreal_05_bath.jpg', label: '✨ 浴室黑框推拉淋浴门实景', povId: 'bath_wc' },
          { assetKey: 'room_photoreal_bedroom.jpg', label: '✨ 主卧室鸟瞰图', room: 'bedroom' },
          { assetKey: 'interior_photoreal_07_bedroom_door.jpg', label: '✨ 主卧门口望南窗实景图', povId: 'bed_door' },
          { assetKey: 'interior_photoreal_08_bedroom_west.jpg', label: '✨ 主卧西窗、胡桃木化妆桌＆展示柜实景', povId: 'bed_desk' },
          { assetKey: 'interior_photoreal_08_bedroom_west.jpg', label: '✨ 主卧西窗、胡桃木化妆桌＆展示柜实景', povId: 'bed_lying' },
        ]
      : [
          { assetKey: 'unit13_3d_photoreal_view1.jpg', label: '✨ 全屋东南鸟瞰实景图', room: 'birdseye' },
          { assetKey: 'unit13_3d_photoreal_view2.jpg', label: '✨ 全屋西北鸟瞰实景图', povId: 'bird_nw' },
          { assetKey: 'interior_photoreal_01_entry.jpg', label: '✨ 入户玄关→客餐厅实景图', room: 'entry' },
          { assetKey: 'room_photoreal_dining.jpg', label: '✨ 玄关通顶镜柜＆餐厅鸟瞰图', room: 'dining' },
          { assetKey: 'interior_photoreal_09_entry_shoecab_mirror_open.jpg', label: '✨ 北墙通顶全身镜鞋柜＆圆角餐桌实景', povId: 'dining_seat' },
          { assetKey: 'room_photoreal_living.jpg', label: '✨ 客厅电视墙＆手办展示柜鸟瞰图', room: 'living' },
          { assetKey: 'interior_photoreal_01_entry.jpg', label: '✨ 客餐厅嵌入式电视＆展示柜实景', povId: 'living_sofa' },
          { assetKey: 'room_photoreal_kitchen.jpg', label: '✨ 开放式厨房＆次净衣区鸟瞰图', room: 'kitchen' },
          { assetKey: 'interior_photoreal_04_kitchen.jpg', label: '✨ 开放式厨房 1:1 实景图', povId: 'kitchen_cook' },
          { assetKey: 'room_photoreal_bath.jpg', label: '✨ 浴室鸟瞰图', room: 'bath' },
          { assetKey: 'interior_photoreal_06_bath_vanity.jpg', label: '✨ 浴室胡桃木洗手台＆背光镜实景', povId: 'bath_vanity' },
          { assetKey: 'interior_photoreal_05_bath.jpg', label: '✨ 浴室黑框推拉淋浴门实景', povId: 'bath_shower' },
          { assetKey: 'interior_photoreal_05_bath.jpg', label: '✨ 浴室黑框推拉淋浴门实景', povId: 'bath_wc' },
          { assetKey: 'room_photoreal_bedroom.jpg', label: '✨ 主卧室鸟瞰图', room: 'bedroom' },
          { assetKey: 'interior_photoreal_07_bedroom_door.jpg', label: '✨ 主卧门口望南窗实景图', povId: 'bed_door' },
          { assetKey: 'interior_photoreal_08_bedroom_west.jpg', label: '✨ 主卧西窗、胡桃木化妆桌＆展示柜实景', povId: 'bed_desk' },
          { assetKey: 'interior_photoreal_08_bedroom_west.jpg', label: '✨ 主卧西窗、胡桃木化妆桌＆展示柜实景', povId: 'bed_lying' },
        ],
    gallerySections: isB
      ? [
          {
            title: '方案 B：未来改两房鸟瞰与实景',
            items: [
              { assetKey: 'unit13_3d_photoreal_planB_view1.jpg', caption: '✨ 【方案 B】全屋东南鸟瞰' },
              { assetKey: 'room_photoreal_planB_living_stage2.jpg', caption: '🛏️ 未来：90cm 单人床＋长虹玻璃移门' },
              { assetKey: 'interior_photoreal_planB_stage2.jpg', caption: '📷 定版实景：未来改两房移门' },
              { assetKey: 'room_photoreal_kitchen.jpg', caption: '🍳 共用空间：开放式厨房' },
              { assetKey: 'room_photoreal_bath.jpg', caption: '🚿 共用空间：浴室' },
              { assetKey: 'room_photoreal_bedroom.jpg', caption: '🛏️ 共用空间：主卧室' },
              { assetKey: 'room_photoreal_dining.jpg', caption: '🍽️ 共用空间：玄关＆餐厅' },
              { assetKey: 'interior_photoreal_04_kitchen.jpg', caption: '📷 实景：开放式厨房' },
              { assetKey: 'interior_photoreal_09_entry_shoecab_mirror_open.jpg', caption: '📷 实景：北墙全身镜鞋柜＆餐桌' },
              { assetKey: 'interior_photoreal_05_bath.jpg', caption: '📷 实景：浴室推拉淋浴门' },
              { assetKey: 'interior_photoreal_06_bath_vanity.jpg', caption: '📷 实景：浴室胡桃木洗手台' },
              { assetKey: 'interior_photoreal_07_bedroom_door.jpg', caption: '📷 实景：主卧门口望南窗' },
              { assetKey: 'interior_photoreal_08_bedroom_west.jpg', caption: '📷 实景：主卧西窗＆胡桃木化妆桌' },
            ],
          },
        ]
      : [
          {
            title: '方案 A：全屋鸟瞰与定版实景',
            items: [
              { assetKey: 'unit13_3d_photoreal_view1.jpg', caption: '🏠 全屋东南主视角' },
              { assetKey: 'unit13_3d_photoreal_view2.jpg', caption: '🏠 全屋西北反视角' },
              { assetKey: 'room_photoreal_living.jpg', caption: '🛋️ 客厅（嵌入式电视＋手办展示櫃）' },
              { assetKey: 'room_photoreal_dining.jpg', caption: '🍽️ 玄关＆餐厅' },
              { assetKey: 'room_photoreal_kitchen.jpg', caption: '🍳 开放式厨房' },
              { assetKey: 'room_photoreal_bath.jpg', caption: '🚿 浴室' },
              { assetKey: 'room_photoreal_bedroom.jpg', caption: '🛏️ 主卧室' },
              { assetKey: 'interior_photoreal_01_entry.jpg', caption: '📷 实景：入户玄关 → 客餐厅' },
              { assetKey: 'interior_photoreal_04_kitchen.jpg', caption: '📷 实景：开放式厨房' },
              { assetKey: 'interior_photoreal_04b_foyer_kitchen.jpg', caption: '📷 实景：入户大门＆次净衣区 → 厨房' },
              { assetKey: 'interior_photoreal_09_entry_shoecab_mirror_open.jpg', caption: '📷 实景：北墙全身镜鞋柜＆餐桌' },
              { assetKey: 'interior_photoreal_05_bath.jpg', caption: '📷 实景：浴室推拉淋浴门' },
              { assetKey: 'interior_photoreal_06_bath_vanity.jpg', caption: '📷 实景：浴室胡桃木洗手台' },
              { assetKey: 'interior_photoreal_07_bedroom_door.jpg', caption: '📷 实景：主卧门口望南窗' },
              { assetKey: 'interior_photoreal_08_bedroom_west.jpg', caption: '📷 实景：主卧西窗＆胡桃木化妆桌' },
            ],
          },
        ],
    minimap: {
      bounds: { xMin: -1.45, xMax: 5.15, zMin: -0.25, zMax: 6.465 },
      rooms: [
        { room: 'kitchen', label: '厨房', x: -1.375, z: 0, w: 2.065, d: 1.65, color: '#2e3a3d' },
        { room: 'bath', label: '浴室', x: 0, z: 1.735, w: 2.0, d: 1.47, color: '#333b3f' },
        { room: 'bedroom', label: '主卧', x: 0, z: 3.29, w: 2.0, d: 3.025, color: '#3d3730' },
        { room: 'dining', label: '玄关/餐', x: 0.775, z: 0, w: 4.125, d: 1.65, color: '#343230' },
        { room: 'living', label: isB ? '次卧' : '客厅', x: 2.085, z: 1.65, w: 2.815, d: 3.765, color: '#343230' },
      ],
    },
    guidedTourSeq: ['entry_pov', 'dining_seat', 'living_sofa', 'kitchen_cook', 'bath_vanity', 'bed_desk', 'bed_lying', 'bird_se'],
    toggles: [
      ...(isB
        ? [{ id: 'planB_door', label: '🪟 长虹玻璃移门开合', kind: 'animation' as const, defaultOn: true }]
        : [{ id: 'screen', label: '📺 内嵌平板电视开关', kind: 'animation' as const, defaultOn: true }]),
      { id: 'doors', label: '🚪 房门开合（检验防撞）', kind: 'animation', defaultOn: true },
      { id: 'curtains', label: '🪟 柔白纱帘闭合', kind: 'animation', defaultOn: false },
    ],
    interiorLights: [
      { pos: [3.4, 2.4, 4.4], color: '#ffd199', distance: 6.5 },
      { pos: [3.6, 2.4, 1.3], color: '#ffd6a3', distance: 5.5 },
      { pos: [-0.3, 2.35, 0.9], color: '#ffe4c4', distance: 4.5 },
      { pos: [1.1, 2.35, 2.45], color: '#ffdfb8', distance: 4.0 },
      { pos: [1.1, 2.35, 4.9], color: '#ffcfa0', distance: 5.0 },
      { pos: [0.15, 1.08, 4.265], color: '#ffc478', distance: 2.4 },
    ],
    lighting: { default: 'day' },
    geometry: {
      units: 'mm',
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
