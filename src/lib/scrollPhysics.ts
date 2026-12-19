/**
 * Pure, deterministic scroll choreography math for KNOWMETRY.
 * Decoupled from DOM/React so every curve, clamp, and parallax ratio is
 * verifiable via node:test and reusable across canvas + Motion layers.
 */

export interface ScrollParallaxOffsets {
  /** Sky particles drift subtly upward opposite scroll direction (px). */
  skyY: number;
  /** Diagonal volumetric light shafts shift horizontally (px). */
  shaftX: number;
  /** Depth-layer ASCII tree offsets: [back, mid, front] (px). */
  treeLayerY: [number, number, number];
  /** Ground mound, settled petals, and contact shadows offset (px). */
  groundY: number;
  /** Foreground bokeh/dust motes parallax offset (px). */
  moteY: number;
}

export interface HeroDepthTransform {
  y: number;
  scale: number;
  opacity: number;
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function clampRange(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * Computes normalized vertical scroll progress in [0, 1].
 * Returns 0 when document fits inside the viewport.
 */
export function computeScrollProgress(
  scrollY: number,
  scrollHeight: number,
  viewportHeight: number
): number {
  const maxScroll = Math.max(0, scrollHeight - viewportHeight);
  if (maxScroll <= 0) return 0;
  return clamp01(scrollY / maxScroll);
}

/**
 * Smooth header elevation / frosted-glass depth factor over [0, threshold].
 * Uses cubic ease-out so the transition settles immediately as the user starts scrolling.
 */
export function computeHeaderCollapse(scrollY: number, threshold = 88): number {
  if (threshold <= 0) return scrollY > 0 ? 1 : 0;
  const t = clamp01(scrollY / threshold);
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Frame-rate-independent exponential smoothing for silky parallax & velocity inertia.
 */
export function lerpDamped(
  current: number,
  target: number,
  lambda: number,
  dt: number
): number {
  if (dt <= 0 || lambda <= 0) return current;
  const factor = 1 - Math.exp(-lambda * dt);
  return current + (target - current) * factor;
}

/**
 * Converts raw scroll delta (px per frame / event) into a calm, bounded wind
 * impulse for the ASCII botanical canopy.
 */
export function computeScrollVelocityWind(
  deltaY: number,
  dtSeconds: number,
  maxImpulse = 1.65
): number {
  if (!Number.isFinite(deltaY) || !Number.isFinite(dtSeconds) || dtSeconds <= 0) {
    return 0;
  }
  const pxPerSec = deltaY / Math.max(0.008, dtSeconds);
  // Subtle deadzone so tiny trackpad jitter does not shake leaves
  if (Math.abs(pxPerSec) < 90) return 0;
  const normalized = Math.tanh(pxPerSec / 1800);
  return clampRange(normalized * maxImpulse, -maxImpulse, maxImpulse);
}

/**
 * Multi-plane botanical parallax offsets tied to scroll progress.
 * Capped softly so the tree canopy stays anchored inside the viewport on long pages.
 */
export function computeScrollParallaxOffsets(
  scrollY: number,
  viewportHeight: number
): ScrollParallaxOffsets {
  const safeVH = Math.max(360, viewportHeight);
  // Soft saturation keeps deep pages from pushing the tree off-screen
  const rawUnits = Math.max(0, scrollY) / safeVH;
  const easedScroll = Math.tanh(rawUnits * 0.85) * 1.15;

  if (easedScroll === 0) {
    return {
      skyY: 0,
      shaftX: 0,
      treeLayerY: [0, 0, 0],
      groundY: 0,
      moteY: 0,
    };
  }

  return {
    skyY: -easedScroll * 22,
    shaftX: easedScroll * 52,
    treeLayerY: [
      -easedScroll * 18,
      -easedScroll * 32,
      -easedScroll * 48,
    ],
    groundY: -easedScroll * 14,
    moteY: -easedScroll * 92,
  };
}

/**
 * Compositor-only editorial hero recession as the user scrolls into the study plan.
 * Clamped so text stays legible and never flashes empty.
 */
export function computeHeroDepthTransform(
  scrollY: number,
  distance = 420
): HeroDepthTransform {
  const t = clamp01(scrollY / Math.max(120, distance));
  const eased = t * t * (3 - 2 * t); // smoothstep
  return {
    y: Math.round(eased * 28 * 100) / 100,
    scale: Math.round((1 - eased * 0.032) * 10000) / 10000,
    opacity: Math.round((1 - eased * 0.22) * 1000) / 1000,
  };
}

/**
 * Diagonal cascade stagger delay (seconds) for grid cards entering the viewport.
 * Capped tightly so cards never lag behind fast scrolling.
 */
export function computeRowStaggerDelay(
  index: number,
  columns = 5,
  stepSec = 0.028,
  maxDelaySec = 0.16
): number {
  const safeCols = Math.max(1, Math.floor(columns));
  const safeIdx = Math.max(0, Math.floor(index));
  const col = safeIdx % safeCols;
  const rowInWave = Math.floor(safeIdx / safeCols) % 2;
  const delay = (col + rowInWave * 0.65) * stepSec;
  return Math.round(Math.min(maxDelaySec, delay) * 1000) / 1000;
}

/**
 * Computes active milestone index (0..milestoneCount-1) for the desktop day scrubber rail.
 */
export function computeActiveMilestoneIndex(
  scrollProgress: number,
  milestoneCount: number
): number {
  if (milestoneCount <= 1) return 0;
  const p = clamp01(scrollProgress);
  return Math.min(milestoneCount - 1, Math.floor(p * milestoneCount));
}
