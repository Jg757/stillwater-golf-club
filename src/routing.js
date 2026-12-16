import { inward } from './inward.js'
// Each station along the tee-to-pin line gives the fairway centre, half width,
// left and right shorelines and the playing height. Distances in metres except
// for the first column (fraction of hole length) and card yardages.
const outward = [
  {
    name: 'Pine Landing',
    par: 4,
    yards: 382,
    note: 'Favor the broad left side. A pond guards the approach on the right.',
    route: [
      [0, 0, 7, -30, 20, 12],
      [0.14, -4, 12, -32, 9, 6],
      [0.35, -9, 20, -33, 18, 4.8],
      [0.61, -14, 24, -48, 15, 4.5],
      [0.73, -13, 22, -40, 12, 4.2],
      [0.86, -6, 14, -38, 6, 3.2],
      [1, 0, 12, -38, 19, 3.1],
    ],
    traps: [
      [-34, 0.54, 5, 9, 0.38],
      [9, 0.66, 4.1, 8, 0.12],
      [-18, 0.966, 5, 8.3, -0.65],
    ],
    green: [14.8, 11.1, -1.4, 0.9, 0.22],
    slope: [0.004, -0.01],
    seed: 11,
    club: 10,
  },
  {
    name: 'Heron Bend',
    par: 4,
    yards: 417,
    note: 'Follow the right bank past the cove. Three small bunkers climb the right side of a long green.',
    route: [
      [0, 0, 6, -18, 36, 10.1],
      [0.14, 9, 13, -7, 40, 4],
      [0.31, 28, 17, 6, 62, 3.8],
      [0.5, 37, 20, 13, 73, 4.5],
      [0.625, 36, 22, 11, 68, 5.4],
      [0.74, 30, 17, 8, 60, 4.5],
      [0.88, 12, 14, -5, 52, 4.1],
      [1, 0, 12, -24, 37, 4.6],
    ],
    traps: [
      [17, 0.56, 5, 8, 0.32],
      [52, 0.69, 6, 10, -0.35],
      [14, 0.98164, 4, 6, 0.5],
      [17, 1.00787, 3.6, 3.8, 0.2],
      [15, 1.03147, 3.1, 4.1, -0.43],
    ],
    green: [10.2, 16.2, 1.6, 1.8, -0.36],
    slope: [-0.012, 0.006],
    seed: 27,
    club: 10,
  },
  {
    name: 'The Narrows',
    par: 3,
    yards: 165,
    original: true,
    note: 'Play downhill across the inlet. The middle of the green leaves room on both sides.',
    seed: 0,
    club: 3,
  },
  {
    name: 'Twin Creeks',
    par: 5,
    yards: 548,
    note: 'Play left, then cross the second creek to the right shelf. The last shot must clear a wide front bunker.',
    route: [
      [0, 0, 7, -21, 24, 14],
      [0.14, -4, 12, -46, 27, 5],
      [0.31, -20, 20, -63, 9, 4.1],
      [0.47, -23, 23, -59, 7, 5.4],
      [0.57, -15, 19, -43, 8, 4.3],
      [0.63, 0, 12, -37, 25, 3.4],
      [0.72, 18, 18, -9, 47, 4],
      [0.83, 21, 20, -7, 55, 6.4],
      [0.94, 7, 11, -26, 42, 5.7],
      [1, 0, 13, -29, 35, 5],
    ],
    cuts: [
      [0.215, 7, 0.09],
      [0.634, 8, -0.15],
    ],
    traps: [
      [-43, 0.454, 5.2, 9, -0.2],
      [-2, 0.525, 4.8, 7, 0.72],
      [1, 0.765, 6.4, 8, 0.51],
      [37, 0.854, 6.5, 10, 0.27],
      [-3, 0.96807, 9.2, 4.1, 0.12],
      [20.5, 1.0205, 4.3, 5.3, -0.49],
    ],
    green: [17.7, 9.6, 0.4, 0, -0.09],
    slope: [0.008, -0.013],
    seed: 44,
    club: 10,
  },
  {
    name: 'Cedar Point',
    par: 4,
    yards: 336,
    note: 'Play left with a wood or carry the inlet with driver. A long bunker catches pitches that run through.',
    route: [
      [0, 0, 6, -25, 28, 7],
      [0.15, -13, 14, -49, 20, 4.1],
      [0.37, -25, 17, -65, -2, 3.1],
      [0.55, -31, 21, -67, -8, 4.8],
      [0.69, -26, 18, -62, -5, 3.9],
      [0.78, -20, 13, -43, 7, 3.4],
      [0.89, -6, 11, -31, 19, 3.2],
      [1, 0, 10, -24, 19, 2.8],
    ],
    traps: [
      [-10, 0.68, 4.4, 8, -0.5],
      [-38, 0.765, 6.4, 7, 0.29],
      [0, 1.04882, 10, 3.6, 0.2],
    ],
    green: [13.9, 9.1, -2, -1.8, 0.31],
    slope: [-0.009, 0.011],
    seed: 59,
    club: 11,
  },
  {
    name: 'Granite Run',
    par: 4,
    yards: 442,
    note: 'Keep right of the fairway bunkers on the drive. The narrow approach climbs to a raised green.',
    route: [
      [0, 0, 6, -20, 25, 13],
      [0.14, 0, 10, -17, 33, 5.4],
      [0.28, 9, 15, -16, 40, 4.2],
      [0.5, 14, 21, -17, 51, 4.4],
      [0.61, 13, 20, -13, 49, 5.2],
      [0.76, 6, 15, -16, 27, 4.8],
      [0.9, -6, 12, -30, 13, 6],
      [1, 0, 12, -34, 24, 7],
    ],
    traps: [
      [-5, 0.512, 5.6, 7.6, 0.29],
      [-3, 0.563, 4.8, 9.2, -0.11],
      [31, 0.678, 6.1, 9.2, -0.4],
      [-18.1, 1.00247, 4.3, 10.8, -0.22],
      [11, 0.96041, 4.8, 6, 0.43],
    ],
    green: [11.2, 16.7, -1, 1, 0.24],
    slope: [0.012, -0.009],
    seed: 64,
    club: 10,
  },
  {
    name: 'Loon Island',
    par: 3,
    yards: 192,
    note: 'Carry the channel to the wide island green. Take an extra club into a headwind.',
    route: [
      [0, 0, 7, -33, 29, 9.5],
      [0.21, 0, 7, -23, 18, 4],
      [0.42, 0, 9, -21, 19, 3],
      [0.68, 0, 6, -22, 24, 2.3],
      [0.9, -2, 12, -21, 19, 2.4],
      [1, 0, 13, -29, 31, 2.54],
    ],
    island: true,
    traps: [
      [-12, 0.915, 5, 3.4, 0.32],
      [17, 0.9943, 3.5, 5.7, 0.45],
      [-3, 1.07974, 5.9, 2.9, 0.18],
    ],
    green: [16.5, 10.9, -1.8, -0.7, 0.16],
    slope: [-0.008, -0.006],
    seed: 70,
    club: 0,
  },
  {
    name: 'West Ridge',
    par: 4,
    yards: 403,
    note: 'Shape the drive toward the left ridge. The green runs across the slope, with a pair of traps high on the left.',
    route: [
      [0, 0, 6, -25, 28, 12],
      [0.17, 9, 14, -25, 44, 7.3],
      [0.33, -3, 16, -32, 25, 6.5],
      [0.47, -21, 15, -48, 14, 7.5],
      [0.61, -34, 21, -58, -4, 8.6],
      [0.72, -32, 20, -59, 0, 7.8],
      [0.84, -13, 12, -35, 14, 5.4],
      [0.93, -2, 10, -27, 24, 4.6],
      [1, 0, 11, -20, 30, 3.8],
    ],
    traps: [
      [-52, 0.556, 5.5, 9, 0.3],
      [-49, 0.7, 5.8, 7, -0.7],
      [-11, 0.733, 4.5, 9, -0.25],
      [-18, 1.01357, 3.7, 5.2, 0.06],
      [-13, 1.03799, 5.3, 3, 0.45],
    ],
    green: [11, 15.5, 1.1, -0.8, 0.61],
    slope: [0.01, 0.012],
    seed: 86,
    club: 10,
  },
  {
    name: 'Eagle Bay',
    par: 5,
    yards: 516,
    note: 'Drive to the right shelf. Carry the bay in two or follow the bank to set up a wedge.',
    route: [
      [0, 0, 7, -19, 46, 15.8],
      [0.13, 8, 11, -20, 38, 5.4],
      [0.28, 14, 18, -15, 47, 5.1],
      [0.49, 19, 24, -10, 55, 5.8],
      [0.56, 24, 19, -3, 59, 5.6],
      [0.655, 45, 12, 20, 72, 3.8],
      [0.75, 52, 16, 29, 78, 4.2],
      [0.822, 43, 20, 19, 72, 4.4],
      [0.902, 21, 13, 4, 50, 3.6],
      [1, 0, 12, -21, 33, 2.7],
    ],
    traps: [
      [-1, 0.482, 5, 9, -0.23],
      [40, 0.526, 5, 8, 0.6],
      [35, 0.784, 5, 9, 0.42],
      [55, 0.854, 5.4, 9, 0.1],
      [16, 0.97881, 4.8, 8, -0.55],
    ],
    green: [14.1, 14, 0.7, 0.4, -0.24],
    slope: [-0.008, -0.008],
    seed: 97,
    club: 10,
  },
].map((h, i) => ({
  ...h,
  no: i + 1,
  championship: [410, 441, 180, 580, 356, 470, 204, 428, 531][i],
  // Tee-to-pin compass bearings. With 57 yd walks between holes this
  // counterclockwise loop closes within 10 yards of the first tee.
  heading: [65, 32, 0, 315, 274, 235, 195, 158, 123][i],
  stations: [[233], [235], [], [240, 405], [188], [246], [], [236], [250, 381]][i],
}))
export const holes = [...outward, ...inward.map((h, i) => ({ ...h, no: outward.length + i + 1 }))]
export const nines = [holes.slice(0, 9), holes.slice(9)]
export const clubhouseYards = 350
export function cardTotals(group) {
  return group.reduce(
    (sum, h) => ({
      par: sum.par + h.par,
      regular: sum.regular + h.yards,
      championship: sum.championship + h.championship,
    }),
    { par: 0, regular: 0, championship: 0 },
  )
}
const total = cardTotals(holes)
export const yardage = total.regular
export const backYardage = total.championship
export const tees = {
  regular: { name: 'Regular', yards: yardage },
  championship: { name: 'Championship', yards: backYardage },
}
export const compass = (a) =>
  ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round((a + 720) / 45) % 8]
export const parTotal = total.par

function loop(name, group) {
  return {
    name,
    first: group[0].no,
    last: group[group.length - 1].no,
    count: group.length,
    ...cardTotals(group),
  }
}
export const rounds = {
  full: loop('18 holes', holes),
  front: loop('Front nine', nines[0]),
  back: loop('Back nine', nines[1]),
}
