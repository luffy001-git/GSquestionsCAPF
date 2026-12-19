export type GardenSpeciesId = 'sakura' | 'bonsai' | 'willow' | 'oak' | 'pine';

export type GardenThemeId = 'matcha' | 'sakura' | 'autumn' | 'winter' | 'terminal';

export type GardenSkyType = 'clouds' | 'fireflies' | 'snow' | 'stars';

export type GardenAudioScale = 'majorPent' | 'hirajoshi' | 'minorPent';

export interface GardenSpeciesConfig {
  id: GardenSpeciesId;
  name: string;
  short: string;
  maxDepth: number;
  trunkRatio: number;
  spread: number;
  curve: number;
  canopyDensity: number;
  droop: number;
  leafChars: readonly string[];
  petalChars: readonly string[];
}

export interface GardenThemePalette {
  id: GardenThemeId;
  name: string;
  short: string;
  isLight: boolean;
  bg: string;
  fg: string;
  dot: string;
  skyStops: readonly [string, string, string, string];
  hazeColor: string;
  shaftColor: readonly [number, number, number];
  shaftAlpha: number;
  hills: readonly [string, string];
  groundStops: readonly [string, string, string];
  groundGlyph: string;
  contactShadow: string;
  castShadow: string;
  barkShadow: string;
  barkMid: string;
  barkLit: string;
  leafShadow: string;
  leaves: readonly string[];
  leafRim: string;
  skyType: GardenSkyType;
  skyColor: readonly [number, number, number];
  grainAlpha: number;
  vignette: string;
  crtGlass: boolean;
  scale: GardenAudioScale;
  padRoot: number;
}

export interface GardenPresetResponse {
  species: GardenSpeciesId;
  speciesName: string;
  seed: number;
  theme: GardenThemeId;
  themeName: string;
  growthSpeed: number;
  windStrength: number;
  availableSpecies: ReadonlyArray<{ id: GardenSpeciesId; name: string; short: string }>;
  availableThemes: ReadonlyArray<{
    id: GardenThemeId;
    name: string;
    short: string;
    dot: string;
    isLight: boolean;
  }>;
}

export interface TreeNode {
  x: number;
  y: number;
  char: string;
  type: 'trunk' | 'branch' | 'leaf';
  colorIdx: number;
  depth: number;
  zLayer: 0 | 1 | 2;
  lit: number;
  ao: number;
  sway: number;
  order: number;
}

export interface GroundCell {
  x: number;
  y: number;
  char: string;
  shade: number;
}

export interface SkyParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  size: number;
  char: string;
}

export interface ForegroundMote {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
}

export interface BuiltAsciiTree {
  nodes: TreeNode[];
  treeHeight: number;
}

export const GARDEN_SPECIES_ORDER: readonly GardenSpeciesId[] = [
  'sakura',
  'bonsai',
  'willow',
  'oak',
  'pine',
] as const;

export const GARDEN_THEME_ORDER: readonly GardenThemeId[] = [
  'matcha',
  'sakura',
  'autumn',
  'winter',
  'terminal',
] as const;

export const GARDEN_SPECIES: Record<GardenSpeciesId, GardenSpeciesConfig> = {
  sakura: {
    id: 'sakura',
    name: 'Cherry Blossom',
    short: 'Sakura',
    maxDepth: 6,
    trunkRatio: 0.23,
    spread: 0.52,
    curve: 0.14,
    canopyDensity: 1.18,
    droop: 0.04,
    leafChars: ['@', '&', '*', '%', 'o', '+', '~', '.', ','],
    petalChars: ['*', '~', ',', '.', "'"],
  },
  bonsai: {
    id: 'bonsai',
    name: 'Bonsai',
    short: 'Bonsai',
    maxDepth: 5,
    trunkRatio: 0.17,
    spread: 0.68,
    curve: 0.32,
    canopyDensity: 1.38,
    droop: -0.02,
    leafChars: ['@', '#', '&', '%', 'o', '*', '~'],
    petalChars: ['*', '.', ',', '~'],
  },
  willow: {
    id: 'willow',
    name: 'Weeping Willow',
    short: 'Willow',
    maxDepth: 5,
    trunkRatio: 0.25,
    spread: 0.58,
    curve: 0.12,
    canopyDensity: 1.25,
    droop: 0.45,
    leafChars: ['|', ':', ';', ',', '.', '~', "'"],
    petalChars: ['|', ':', ',', '.', "'"],
  },
  oak: {
    id: 'oak',
    name: 'Ancient Oak',
    short: 'Oak',
    maxDepth: 6,
    trunkRatio: 0.22,
    spread: 0.62,
    curve: 0.1,
    canopyDensity: 1.42,
    droop: 0.0,
    leafChars: ['@', '#', '&', '%', 'W', 'M', '*', 'o', '+'],
    petalChars: ['*', '%', ',', '.'],
  },
  pine: {
    id: 'pine',
    name: 'Alpine Pine',
    short: 'Pine',
    maxDepth: 5,
    trunkRatio: 0.3,
    spread: 0.42,
    curve: 0.04,
    canopyDensity: 1.12,
    droop: 0.12,
    leafChars: ['^', '/', '\\', '*', '+', '#', '~'],
    petalChars: ['*', '.', "'", '~'],
  },
};

/**
 * Exact atmospheric 2D palettes ported from ASCII Tree — High-Craft 2D Photorealistic Garden.
 * Warm-lit vs. cool-desaturated shadow shifts give authentic meditative garden ambiance.
 */
export const GARDEN_THEMES: Record<GardenThemeId, GardenThemePalette> = {
  matcha: {
    id: 'matcha',
    name: 'Matcha Paper',
    short: 'Matcha',
    isLight: true,
    bg: '#f2efe6',
    fg: '#2c2722',
    dot: '#51765a',
    skyStops: ['#e9e4d7', '#f1ede2', '#f7f4eb', '#ede7d8'],
    hazeColor: 'rgba(255, 250, 238, 0.45)',
    shaftColor: [255, 248, 225],
    shaftAlpha: 0.16,
    hills: ['rgba(164, 158, 142, 0.24)', 'rgba(138, 134, 118, 0.32)'],
    groundStops: ['#d9d2c1', '#cbc3b0', '#bdb49f'],
    groundGlyph: '#7b7364',
    contactShadow: 'rgba(42, 37, 30, 0.36)',
    castShadow: 'rgba(54, 52, 44, 0.18)',
    barkShadow: '#2e2621',
    barkMid: '#524339',
    barkLit: '#7d6856',
    leafShadow: '#2f4539',
    leaves: ['#3d6149', '#52785c', '#6c9172', '#86a688', '#33523e'],
    leafRim: '#d7e3c5',
    skyType: 'clouds',
    skyColor: [120, 114, 102],
    grainAlpha: 0.055,
    vignette: 'rgba(72, 62, 48, 0.16)',
    crtGlass: false,
    scale: 'majorPent',
    padRoot: 146.83,
  },
  sakura: {
    id: 'sakura',
    name: 'Sakura Dusk',
    short: 'Sakura',
    isLight: false,
    bg: '#181318',
    fg: '#f3e9ec',
    dot: '#e895b4',
    skyStops: ['#161119', '#241b25', '#3a2a33', '#4f3840'],
    hazeColor: 'rgba(225, 170, 182, 0.16)',
    shaftColor: [252, 212, 198],
    shaftAlpha: 0.075,
    hills: ['rgba(30, 22, 32, 0.55)', 'rgba(24, 18, 26, 0.78)'],
    groundStops: ['#2b2025', '#20171c', '#151013'],
    groundGlyph: '#6b535b',
    contactShadow: 'rgba(10, 6, 9, 0.72)',
    castShadow: 'rgba(12, 8, 12, 0.42)',
    barkShadow: '#342529',
    barkMid: '#634947',
    barkLit: '#9e7a72',
    leafShadow: '#6b475a',
    leaves: ['#d882a3', '#e89bb9', '#f2bed2', '#f9dce6', '#c96f8e'],
    leafRim: '#fff0eb',
    skyType: 'fireflies',
    skyColor: [252, 218, 212],
    grainAlpha: 0.048,
    vignette: 'rgba(10, 6, 10, 0.45)',
    crtGlass: false,
    scale: 'hirajoshi',
    padRoot: 146.83,
  },
  autumn: {
    id: 'autumn',
    name: 'Autumn Ember',
    short: 'Autumn',
    isLight: false,
    bg: '#17110e',
    fg: '#f5eadf',
    dot: '#d4662a',
    skyStops: ['#161112', '#261b18', '#3e291f', '#573724'],
    hazeColor: 'rgba(235, 162, 95, 0.17)',
    shaftColor: [255, 206, 138],
    shaftAlpha: 0.095,
    hills: ['rgba(38, 24, 20, 0.52)', 'rgba(28, 18, 15, 0.78)'],
    groundStops: ['#2e2018', '#221711', '#160f0b'],
    groundGlyph: '#725645',
    contactShadow: 'rgba(10, 6, 4, 0.76)',
    castShadow: 'rgba(14, 8, 5, 0.46)',
    barkShadow: '#2d1f19',
    barkMid: '#593e2e',
    barkLit: '#8f674c',
    leafShadow: '#592324',
    leaves: ['#b83728', '#d46326', '#e08b2c', '#ebb24d', '#a13122'],
    leafRim: '#ffe4a8',
    skyType: 'fireflies',
    skyColor: [252, 206, 128],
    grainAlpha: 0.05,
    vignette: 'rgba(10, 6, 4, 0.48)',
    crtGlass: false,
    scale: 'minorPent',
    padRoot: 130.81,
  },
  winter: {
    id: 'winter',
    name: 'Winter Frost',
    short: 'Winter',
    isLight: false,
    bg: '#0e1624',
    fg: '#e4ecf5',
    dot: '#8cc2e8',
    skyStops: ['#0b1220', '#132036', '#1e324d', '#2b4361'],
    hazeColor: 'rgba(178, 212, 238, 0.14)',
    shaftColor: [212, 232, 252],
    shaftAlpha: 0.08,
    hills: ['rgba(20, 32, 50, 0.56)', 'rgba(14, 24, 38, 0.80)'],
    groundStops: ['#233246', '#192536', '#111a27'],
    groundGlyph: '#6d829c',
    contactShadow: 'rgba(6, 11, 20, 0.74)',
    castShadow: 'rgba(9, 16, 28, 0.44)',
    barkShadow: '#263140',
    barkMid: '#4c5c70',
    barkLit: '#899db5',
    leafShadow: '#334d6b',
    leaves: ['#8ebde0', '#b4d6ee', '#d4e8f7', '#eef6fc', '#79a8cf'],
    leafRim: '#ffffff',
    skyType: 'snow',
    skyColor: [224, 240, 255],
    grainAlpha: 0.045,
    vignette: 'rgba(6, 10, 18, 0.48)',
    crtGlass: false,
    scale: 'majorPent',
    padRoot: 164.81,
  },
  terminal: {
    id: 'terminal',
    name: 'Classic Terminal',
    short: 'Terminal',
    isLight: false,
    bg: '#0a120d',
    fg: '#96d9a8',
    dot: '#5ab374',
    skyStops: ['#080f0b', '#0d1812', '#122118', '#16291e'],
    hazeColor: 'rgba(116, 198, 140, 0.08)',
    shaftColor: [164, 232, 180],
    shaftAlpha: 0.05,
    hills: ['rgba(16, 34, 24, 0.55)', 'rgba(11, 24, 17, 0.80)'],
    groundStops: ['#122419', '#0d1b13', '#08120c'],
    groundGlyph: '#346144',
    contactShadow: 'rgba(3, 8, 5, 0.82)',
    castShadow: 'rgba(4, 11, 7, 0.52)',
    barkShadow: '#163322',
    barkMid: '#2a5c3d',
    barkLit: '#549669',
    leafShadow: '#1c472c',
    leaves: ['#3c8554', '#55a66e', '#76c28b', '#9ad9a8', '#2e6e44'],
    leafRim: '#d4f5db',
    skyType: 'stars',
    skyColor: [148, 222, 168],
    grainAlpha: 0.06,
    vignette: 'rgba(2, 6, 4, 0.62)',
    crtGlass: true,
    scale: 'majorPent',
    padRoot: 110.0,
  },
};

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function mixRgb(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number
): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

export function rgbStr(rgb: readonly [number, number, number], alpha = 1): string {
  return alpha >= 0.999
    ? `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`
    : `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha.toFixed(3)})`;
}

const SIN_LUT_SIZE = 256;
const SIN_LUT_MASK = SIN_LUT_SIZE - 1;
const TWO_PI = Math.PI * 2;
const RAD_TO_LUT = SIN_LUT_SIZE / TWO_PI;

export const SIN_LUT_256: Float32Array = (() => {
  const table = new Float32Array(SIN_LUT_SIZE);
  for (let i = 0; i < SIN_LUT_SIZE; i++) {
    table[i] = Math.sin((i / SIN_LUT_SIZE) * TWO_PI);
  }
  return table;
})();

/** Zero-allocation fast sine using a 256-entry Float32Array lookup table. */
export function fastSin(rad: number): number {
  const idx = ((rad * RAD_TO_LUT) | 0) & SIN_LUT_MASK;
  return SIN_LUT_256[idx];
}

/** Precompute a quantized RGBA string table so animation frames never allocate strings. */
export function buildAlphaLut(rgb: readonly [number, number, number], steps = 64): string[] {
  const lut = new Array<string>(steps);
  const denom = Math.max(1, steps - 1);
  for (let i = 0; i < steps; i++) {
    lut[i] = rgbStr(rgb, i / denom);
  }
  return lut;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a calm, deterministic daily tree preset from the UTC date and optional overrides.
 */
export function buildDailyGardenPreset(options?: {
  species?: GardenSpeciesId;
  seed?: number;
  theme?: GardenThemeId;
  date?: Date;
}): GardenPresetResponse {
  const date = options?.date ?? new Date();
  const dayKey =
    date.getUTCFullYear() * 10000 + (date.getUTCMonth() + 1) * 100 + date.getUTCDate();
  const rng = mulberry32(dayKey ^ 0x5f3759df);
  const autoSpecies = GARDEN_SPECIES_ORDER[Math.floor(rng() * GARDEN_SPECIES_ORDER.length)];
  const autoSeed = 100000 + Math.floor(rng() * 899999);

  const species =
    options?.species && options.species in GARDEN_SPECIES ? options.species : autoSpecies;
  const seed =
    typeof options?.seed === 'number' &&
    Number.isInteger(options.seed) &&
    options.seed >= 100000 &&
    options.seed <= 999999
      ? options.seed
      : autoSeed;
  const theme: GardenThemeId =
    options?.theme && options.theme in GARDEN_THEMES ? options.theme : 'sakura';

  return {
    species,
    speciesName: GARDEN_SPECIES[species].name,
    seed,
    theme,
    themeName: GARDEN_THEMES[theme].name,
    growthSpeed: 1.0,
    windStrength: 1.0,
    availableSpecies: GARDEN_SPECIES_ORDER.map((id) => ({
      id,
      name: GARDEN_SPECIES[id].name,
      short: GARDEN_SPECIES[id].short,
    })),
    availableThemes: GARDEN_THEME_ORDER.map((id) => ({
      id,
      name: GARDEN_THEMES[id].name,
      short: GARDEN_THEMES[id].short,
      dot: GARDEN_THEMES[id].dot,
      isLight: GARDEN_THEMES[id].isLight,
    })),
  };
}

export function buildGroundCells(
  cols: number,
  rows: number,
  groundRow: number,
  seed: number
): GroundCell[] {
  const rand = mulberry32((seed || 1337) + 99);
  const groundChars = ['_', '_', '.', '~', '^', "'", ',', ' '];
  const cells: GroundCell[] = [];
  for (let x = 0; x < cols; x++) {
    const ch = groundChars[Math.floor(rand() * groundChars.length)];
    if (ch !== ' ') {
      cells.push({ x, y: groundRow, char: ch, shade: 0.65 + rand() * 0.35 });
    }
    if (rand() < 0.28 && groundRow + 1 < rows) {
      cells.push({
        x,
        y: groundRow + 1,
        char: rand() < 0.5 ? '.' : '`',
        shade: 0.45 + rand() * 0.3,
      });
    }
  }
  return cells;
}

export function buildSkyParticles(
  cols: number,
  rows: number,
  groundRow: number,
  seed: number
): SkyParticle[] {
  const rand = mulberry32((seed || 1337) + 313);
  const count = Math.min(34, Math.max(10, Math.floor((cols * rows) / 145)));
  const chars = ['.', '*', '+', '~', '·'];
  const particles: SkyParticle[] = [];
  for (let i = 0; i < count; i++) {
    particles.push({
      x: rand() * cols,
      y: rand() * Math.max(4, groundRow - 4),
      vx: (rand() - 0.5) * 0.35,
      vy: rand() * 0.28 + 0.14,
      phase: rand() * Math.PI * 2,
      size: 1.2 + rand() * 2.0,
      char: chars[Math.floor(rand() * chars.length)],
    });
  }
  return particles;
}

export function buildForegroundMotes(
  width: number,
  height: number,
  seed: number
): ForegroundMote[] {
  const rand = mulberry32((seed || 1337) + 701);
  const motes: ForegroundMote[] = [];
  for (let i = 0; i < 12; i++) {
    motes.push({
      x: rand() * Math.max(320, width),
      y: rand() * Math.max(320, height) * 0.85,
      r: 1.5 + rand() * 2.8,
      phase: rand() * Math.PI * 2,
      speed: 6 + rand() * 10,
    });
  }
  return motes;
}

/**
 * Pure procedural ASCII tree generator with depth layering, ambient occlusion,
 * and 35° directional top-left lighting.
 */
export function buildAsciiTreeNodes(params: {
  seed: number;
  speciesId: GardenSpeciesId;
  cols: number;
  rows: number;
  groundRow: number;
  rootX: number;
}): BuiltAsciiTree {
  const { seed, speciesId, cols, rows, groundRow, rootX } = params;
  const rand = mulberry32(seed);
  const sp = GARDEN_SPECIES[speciesId];
  const nodes: TreeNode[] = [];
  const safeCols = Math.max(1, cols);
  const occupied = new Int32Array(safeCols * (groundRow + 2));
  occupied.fill(-1);

  const treeHeight = Math.max(12, Math.min(groundRow - 4, Math.floor(rows * 0.68)));
  const invTreeHeight = 1 / Math.max(1, treeHeight);
  const baseLen = treeHeight * sp.trunkRatio;
  let orderCounter = 0;

  // Precompute Math.pow(h / treeHeight, 1.45) once per vertical row instead of per node
  const rowSwayBase = new Float32Array(groundRow + 2);
  for (let y = 0; y <= groundRow + 1; y++) {
    const h = Math.max(0, groundRow - y);
    rowSwayBase[y] = Math.pow(h * invTreeHeight, 1.45);
  }

  function addCell(
    gx: number,
    gy: number,
    char: string,
    type: TreeNode['type'],
    colorIdx: number,
    depth: number,
    nx = 0,
    ny = -1,
    zLayer: 0 | 1 | 2 = 1
  ): void {
    const ix = Math.round(gx);
    const iy = Math.round(gy);
    if (ix < 1 || ix >= cols - 1 || iy < 1 || iy > groundRow) return;
    const flatIdx = iy * safeCols + ix;
    const existingIdx = occupied[flatIdx];
    if (existingIdx !== -1 && nodes[existingIdx].type !== 'leaf' && type === 'leaf') {
      return;
    }

    const dirLightRaw = 0.5 + (-0.819 * nx - 0.574 * ny) * 0.55;
    const lit = dirLightRaw < 0 ? 0 : dirLightRaw > 1 ? 1 : dirLightRaw;
    const hRaw = (groundRow - iy) * invTreeHeight;
    const hNorm = hRaw < 0 ? 0 : hRaw > 1 ? 1 : hRaw;
    let ao = 0.45 + hNorm * 0.45 + (zLayer === 0 ? -0.18 : zLayer === 2 ? 0.14 : 0);
    if (type === 'trunk' && hNorm < 0.18) ao *= 0.68;
    if (type === 'leaf' && depth < sp.maxDepth) ao *= 0.82;
    if (ao < 0.18) ao = 0.18;
    else if (ao > 1.0) ao = 1.0;

    const sway = rowSwayBase[iy] * (type === 'leaf' ? 1.25 : 0.7);
    occupied[flatIdx] = nodes.length;
    nodes.push({
      x: ix,
      y: iy,
      char,
      type,
      colorIdx,
      depth,
      zLayer,
      lit,
      ao,
      sway,
      order: orderCounter++,
    });
  }

  const BARK_HEAVY = ['#', 'M', 'W', '%'] as const;
  const BARK_MED = ['|', 'H', 'I', '#'] as const;

  function getBarkChar(angle: number, thickness: number): string {
    if (thickness >= 2.2) return BARK_HEAVY[(rand() * 4) | 0];
    if (thickness >= 1.3) return BARK_MED[(rand() * 4) | 0];
    const deg = angle * 57.29577951308232;
    if (deg < -105) return '\\';
    if (deg > -75) return '/';
    return rand() < 0.6 ? '|' : ':';
  }

  function growPineBough(x: number, y: number, span: number, dir: -1 | 1, depth: number): void {
    const steps = Math.max(2, Math.ceil(span));
    let cx = x;
    let cy = y;
    for (let i = 1; i <= steps; i++) {
      cx += dir * 1.25;
      cy += 0.22;
      const ch = sp.leafChars[Math.floor(rand() * sp.leafChars.length)];
      const zLayer: 0 | 1 | 2 = rand() < 0.3 ? 0 : rand() < 0.7 ? 1 : 2;
      addCell(cx, cy, ch, 'leaf', Math.floor(rand() * 5), depth, dir * 0.5, -0.4, zLayer);
      if (rand() < 0.65) {
        addCell(cx, cy - 1, '^', 'leaf', Math.floor(rand() * 5), depth, dir * 0.4 - 0.3, -0.85, 2);
      }
    }
  }

  function bloomFoliage(cx: number, cy: number, depth: number): void {
    if (sp.id === 'willow') {
      const strands = Math.floor(3 + rand() * 4);
      for (let s = 0; s < strands; s++) {
        const sx = cx + (rand() - 0.5) * 6;
        const length = Math.floor(4 + rand() * 7);
        const zLayer = (s % 3) as 0 | 1 | 2;
        for (let k = 0; k < length; k++) {
          const ch = sp.leafChars[Math.floor(rand() * sp.leafChars.length)];
          const nx = (sx - rootX) / 18;
          const ny = (k / length) * 1.4 - 0.6;
          addCell(sx, cy + k, ch, 'leaf', Math.floor(rand() * 5), depth + 1, nx, ny, zLayer);
        }
      }
      return;
    }

    const radiusX = (sp.id === 'bonsai' ? 4.2 : 3.2) * sp.canopyDensity;
    const radiusY = (sp.id === 'bonsai' ? 1.6 : 2.1) * sp.canopyDensity;
    const count = Math.floor(15 * sp.canopyDensity);

    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand());
      const dx = Math.cos(a) * radiusX * r;
      const dy = Math.sin(a) * radiusY * r;
      const lx = cx + dx;
      const ly = cy + dy;
      const ch = sp.leafChars[Math.floor(rand() * sp.leafChars.length)];
      const nx = Math.cos(a) * r;
      const ny = Math.sin(a) * r;
      const zLayer: 0 | 1 | 2 = r < 0.45 ? 0 : nx < 0.2 && ny < 0.3 ? 2 : 1;
      addCell(lx, ly, ch, 'leaf', Math.floor(rand() * 5), depth + 1, nx, ny, zLayer);
    }
  }

  function growBranch(
    x: number,
    y: number,
    len: number,
    angle: number,
    depth: number,
    thickness: number
  ): void {
    const steps = Math.max(2, Math.ceil(len * 1.4));
    let cx = x;
    let cy = y;
    let curAngle = angle;

    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      const curThick = Math.max(0.6, thickness * (1 - t * 0.35));
      curAngle += (rand() - 0.5) * sp.curve;
      cx += Math.cos(curAngle) * 1.15;
      cy += Math.sin(curAngle) * 0.65;

      const halfW = Math.floor(curThick * 0.5);
      for (let dx = -halfW; dx <= halfW; dx++) {
        const ch = getBarkChar(curAngle, curThick);
        const colorIdx = depth === 0 ? 0 : depth < 3 ? 1 : 2;
        const nx = halfW > 0 ? dx / halfW : cx < rootX ? -0.4 : 0.4;
        const ny = -0.35;
        const zLayer: 0 | 1 | 2 = depth === 0 ? 1 : dx < 0 ? 2 : 1;
        addCell(
          cx + dx,
          cy,
          ch,
          depth === 0 ? 'trunk' : 'branch',
          colorIdx,
          depth,
          nx,
          ny,
          zLayer
        );
      }

      if (sp.id === 'pine' && depth === 0 && i > steps * 0.25 && i % 2 === 0) {
        const tierSpan = (1 - t * 0.75) * (baseLen * 1.3);
        growPineBough(cx, cy, tierSpan, -1, depth + 1);
        growPineBough(cx, cy, tierSpan, 1, depth + 1);
      }
    }

    if (depth === 0) {
      addCell(x - 3, y, '_', 'trunk', 0, 0, -0.9, -0.5, 1);
      addCell(x - 2, y, '/', 'trunk', 0, 0, -0.8, -0.4, 2);
      addCell(x - 1, y, '#', 'trunk', 0, 0, -0.3, -0.2, 2);
      addCell(x, y, '#', 'trunk', 0, 0, 0.1, 0.1, 1);
      addCell(x + 1, y, '#', 'trunk', 0, 0, 0.6, 0.3, 1);
      addCell(x + 2, y, '\\', 'trunk', 0, 0, 0.9, 0.5, 1);
      addCell(x + 3, y, '_', 'trunk', 0, 0, 0.95, 0.6, 0);
    }

    if (depth >= sp.maxDepth || len < 1.6) {
      bloomFoliage(cx, cy, depth);
      return;
    }

    const branches = depth === 0 ? (sp.id === 'bonsai' ? 2 : 3) : rand() < 0.72 ? 2 : 3;
    for (let b = 0; b < branches; b++) {
      const offset =
        branches === 2
          ? (b === 0 ? -1 : 1) * (sp.spread * (0.65 + rand() * 0.45))
          : (b - 1) * (sp.spread * (0.7 + rand() * 0.35));
      const nextAngle = curAngle + offset + (rand() - 0.5) * 0.18;
      const nextLen = len * (0.66 + rand() * 0.16);
      growBranch(cx, cy, nextLen, nextAngle, depth + 1, thickness * 0.66);
    }
  }

  const initialAngle =
    -Math.PI / 2 +
    (sp.id === 'bonsai' ? (rand() < 0.5 ? -0.22 : 0.22) : (rand() - 0.5) * 0.08);
  growBranch(rootX, groundRow, baseLen, initialAngle, 0, sp.id === 'oak' ? 3.2 : 2.5);

  // O(n + D) zero-allocation-bucket stable counting sort: trunk -> branch -> leaf, then depth
  const nLen = nodes.length;
  const maxDepthBucket = sp.maxDepth + 3;
  const bucketCount = 3 * maxDepthBucket;
  const counts = new Int32Array(bucketCount);
  const nodeBuckets = new Int32Array(nLen);
  for (let i = 0; i < nLen; i++) {
    const n = nodes[i];
    const tRank = n.type === 'trunk' ? 0 : n.type === 'branch' ? 1 : 2;
    const dClamped = n.depth < 0 ? 0 : n.depth >= maxDepthBucket ? maxDepthBucket - 1 : n.depth;
    const bIdx = tRank * maxDepthBucket + dClamped;
    nodeBuckets[i] = bIdx;
    counts[bIdx]++;
  }
  const offsets = new Int32Array(bucketCount);
  let sum = 0;
  for (let b = 0; b < bucketCount; b++) {
    offsets[b] = sum;
    sum += counts[b];
  }
  const ordered: TreeNode[] = new Array(nLen);
  for (let i = 0; i < nLen; i++) {
    ordered[offsets[nodeBuckets[i]]++] = nodes[i];
  }

  return { nodes: ordered, treeHeight };
}
