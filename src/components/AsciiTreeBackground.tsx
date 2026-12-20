import React, { memo, useEffect, useRef } from 'react';
import {
  GARDEN_SPECIES,
  GARDEN_THEMES,
  buildAlphaLut,
  buildAsciiTreeNodes,
  buildDailyGardenPreset,
  buildForegroundMotes,
  buildGroundCells,
  buildSkyParticles,
  fastSin,
  hexToRgb,
  mixRgb,
  mulberry32,
  rgbStr,
  type ForegroundMote,
  type GardenPresetResponse,
  type GardenThemePalette,
  type GroundCell,
  type SkyParticle,
  type TreeNode,
} from '../lib/asciiGarden';
import {
  computeScrollParallaxOffsets,
  computeScrollVelocityWind,
  lerpDamped,
} from '../lib/scrollPhysics';
import type { GardenSoundEngine } from '../lib/gardenAudio';

interface AsciiTreeBackgroundProps {
  preset?: GardenPresetResponse | null;
  subdued?: boolean;
  gustTrigger?: number;
  soundEngine?: GardenSoundEngine | null;
}

interface RenderNode {
  pxX: number;
  pxY: number;
  swayPx: number;
  x: number;
  y: number;
  char: string;
  zLayer: 0 | 1 | 2;
  styleIdx: number;
  revealOrder: number;
  type: 'trunk' | 'branch' | 'leaf';
}

interface FallenPetal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  char: string;
  fillStyle: string;
  litStyle: string;
  phase: number;
  spinSpeed: number;
}

interface SettledPetal {
  pxX: number;
  pxY: number;
  char: string;
  fillStyle: string;
}

const FRAME_INTERVAL_IDLE_MS = 33; // ~30fps calm idle breeze (smoother than 20fps, still light on battery)
const FRAME_INTERVAL_SCROLL_MS = 16; // ~60fps while scrolling/gusting so parallax stays silky smooth
const BLACK_ALPHA_LUT: string[] = buildAlphaLut([0, 0, 0], 64);

function createGrainPattern(targetCtx: CanvasRenderingContext2D): CanvasPattern | null {
  const size = 128;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const octx = off.getContext('2d');
  if (!octx) return null;
  const img = octx.createImageData(size, size);
  const data = img.data;
  const rand = mulberry32(90210);
  for (let i = 0; i < data.length; i += 4) {
    const v = Math.floor(rand() * 255);
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = 255;
  }
  octx.putImageData(img, 0, 0);
  return targetCtx.createPattern(off, 'repeat');
}

function createRadialShadowSprite(innerColor: string, midColor?: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const gctx = c.getContext('2d');
  if (!gctx) return c;
  gctx.save();
  gctx.scale(1, 0.5);
  const grad = gctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, innerColor);
  if (midColor) grad.addColorStop(0.62, midColor);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  gctx.fillStyle = grad;
  gctx.beginPath();
  gctx.arc(64, 64, 62, 0, Math.PI * 2);
  gctx.fill();
  gctx.restore();
  return c;
}

function precomputeNodeBatches(
  nodes: TreeNode[],
  theme: GardenThemePalette,
  cellW: number,
  cellH: number
): {
  revealNodes: RenderNode[];
  layerBuckets: [RenderNode[], RenderNode[], RenderNode[]];
  stylePalette: string[];
  petalPairs: Array<{ base: string; lit: string }>;
  settledColors: string[];
  groundColor: string;
} {
  const barkShadow = hexToRgb(theme.barkShadow);
  const barkMid = hexToRgb(theme.barkMid);
  const barkLit = hexToRgb(theme.barkLit);
  const leafShadow = hexToRgb(theme.leafShadow);
  const leafRim = hexToRgb(theme.leafRim);
  const leaves = theme.leaves.map(hexToRgb);

  // Deduplicate exact fillStyle strings into a compact palette index for minimal canvas state switches
  const styleMap = new Map<string, number>();
  const stylePalette: string[] = [];
  const getStyleIdx = (css: string): number => {
    const existing = styleMap.get(css);
    if (existing !== undefined) return existing;
    const idx = stylePalette.length;
    styleMap.set(css, idx);
    stylePalette.push(css);
    return idx;
  };

  const revealNodes: RenderNode[] = new Array(nodes.length);
  const layerBuckets: [RenderNode[], RenderNode[], RenderNode[]] = [[], [], []];

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    let fillStyle: string;
    if (n.type === 'leaf') {
      const base = leaves[n.colorIdx % leaves.length];
      const shadowMix = Math.max(0, Math.min(1, (1 - n.ao) * 0.65 + (1 - n.lit) * 0.45));
      let rgb = mixRgb(base, leafShadow, shadowMix);
      if (n.lit > 0.64 && n.ao > 0.62) {
        const rimStrength = (n.lit - 0.64) * 1.45 * n.ao;
        rgb = mixRgb(rgb, leafRim, Math.min(0.72, rimStrength));
      }
      fillStyle = rgbStr(rgb);
    } else {
      let rgb = mixRgb(barkShadow, barkMid, n.ao);
      if (n.lit > 0.52) {
        rgb = mixRgb(rgb, barkLit, Math.min(0.85, (n.lit - 0.52) * 1.75));
      }
      fillStyle = rgbStr(rgb);
    }

    const rNode: RenderNode = {
      pxX: n.x * cellW,
      pxY: n.y * cellH,
      swayPx: n.sway * cellW,
      x: n.x,
      y: n.y,
      char: n.char,
      zLayer: n.zLayer,
      styleIdx: getStyleIdx(fillStyle),
      revealOrder: i,
      type: n.type,
    };
    revealNodes[i] = rNode;
    layerBuckets[n.zLayer].push(rNode);
  }

  // Sort each depth bucket by fillStyle index -> cuts ctx.fillStyle changes by ~90%
  for (let l = 0; l < 3; l++) {
    layerBuckets[l].sort((a, b) => a.styleIdx - b.styleIdx);
  }

  const petalPairs = leaves.map((base) => ({
    base: rgbStr(base),
    lit: rgbStr(mixRgb(base, leafRim, 0.42)),
  }));

  const settledColors = leaves.map((base) => rgbStr(mixRgb(base, leafShadow, 0.25)));

  return {
    revealNodes,
    layerBuckets,
    stylePalette,
    petalPairs,
    settledColors,
    groundColor: rgbStr(hexToRgb(theme.groundGlyph), 0.72),
  };
}

const AsciiTreeBackgroundImpl: React.FC<AsciiTreeBackgroundProps> = ({
  preset,
  subdued = false,
  gustTrigger = 0,
  soundEngine = null,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const effectivePresetRef = useRef<GardenPresetResponse>(preset ?? buildDailyGardenPreset());
  const soundEngineRef = useRef<GardenSoundEngine | null>(soundEngine);
  const triggerGustFnRef = useRef<((normX?: number, strength?: number) => void) | null>(null);
  const lastGustTriggerRef = useRef(gustTrigger);

  useEffect(() => {
    soundEngineRef.current = soundEngine;
  }, [soundEngine]);

  useEffect(() => {
    if (preset) {
      effectivePresetRef.current = preset;
    }
  }, [preset]);

  useEffect(() => {
    if (gustTrigger !== lastGustTriggerRef.current) {
      lastGustTriggerRef.current = gustTrigger;
      triggerGustFnRef.current?.(0.35 + Math.random() * 0.3, 1.8);
    }
  }, [gustTrigger]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const grainPattern = createGrainPattern(ctx);
    const skyCacheCanvas = document.createElement('canvas');
    const sctx = skyCacheCanvas.getContext('2d');
    const treeLayerCanvases: [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement] = [
      document.createElement('canvas'),
      document.createElement('canvas'),
      document.createElement('canvas'),
    ];
    const treeLayerCtxs: [
      CanvasRenderingContext2D | null,
      CanvasRenderingContext2D | null,
      CanvasRenderingContext2D | null,
    ] = [
      treeLayerCanvases[0].getContext('2d'),
      treeLayerCanvases[1].getContext('2d'),
      treeLayerCanvases[2].getContext('2d'),
    ];
    let treeLayersBaked = false;

    let castShadowSprite: HTMLCanvasElement | null = null;
    let contactShadowSprite: HTMLCanvasElement | null = null;
    let shaftLut: string[] = [];
    let skyLut: string[] = [];
    let cachedThemeId = '';

    let rafId = 0;
    let resizeRafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr =
      width < 768
        ? Math.min(window.devicePixelRatio || 1, 1.5)
        : Math.min(window.devicePixelRatio || 1, 2);
    let fontSize = 15;
    let cellW = 10;
    let cellH = 18;
    let cols = 80;
    let rows = 40;
    let groundRow = 35;
    let rootX = 40;
    let treeHeight = 24;

    let revealNodes: RenderNode[] = [];
    let layerBuckets: [RenderNode[], RenderNode[], RenderNode[]] = [[], [], []];
    let stylePalette: string[] = [];
    let petalPairs: Array<{ base: string; lit: string }> = [];
    let settledColors: string[] = [];
    let groundColor = 'rgba(107,83,91,0.72)';
    let groundCells: GroundCell[] = [];
    let skyParticles: SkyParticle[] = [];
    let fgMotes: ForegroundMote[] = [];
    let fallenPetals: FallenPetal[] = [];
    let settledPetals: SettledPetal[] = [];

    let revealedCount = 0;
    let growthAccum = 0;
    let time = 0;
    let gustPos = 0;
    let gustVel = 0;
    let parX = 0;
    let parY = 0;
    let targetParX = 0;
    let targetParY = 0;
    let lastMouseX = -1;
    let lastMouseY = -1;
    let mouseSpeed = 0;
    let targetScrollY = typeof window !== 'undefined' ? window.scrollY : 0;
    let smoothScrollY = targetScrollY;
    let lastScrollEventY = targetScrollY;
    let lastScrollEventTime = performance.now();
    let lastScrollPetalSpawn = 0;
    let lastDrawTime = performance.now();

    const activePreset = () => effectivePresetRef.current;
    const activeTheme = () => GARDEN_THEMES[activePreset().theme] ?? GARDEN_THEMES.sakura;

    const ensureThemeCaches = (theme: GardenThemePalette) => {
      if (cachedThemeId === theme.id) return;
      cachedThemeId = theme.id;
      shaftLut = buildAlphaLut(theme.shaftColor, 64);
      skyLut = buildAlphaLut(theme.skyColor, 64);
      castShadowSprite = createRadialShadowSprite(theme.castShadow);
      contactShadowSprite = createRadialShadowSprite(theme.contactShadow, theme.castShadow);
    };

    const triggerGust = (normX = 0.5, strength = 1.6) => {
      const dir = normX < 0.5 ? 1 : -1;
      gustVel = Math.max(-6.5, Math.min(6.5, gustVel + dir * strength * 2.4));

      // Keep active fluttering petals lively yet bounded
      const maxFluttering = 72;
      if (fallenPetals.length >= maxFluttering) {
        fallenPetals.splice(0, 12);
      }

      const sp = GARDEN_SPECIES[activePreset().species] ?? GARDEN_SPECIES.sakura;
      const limit = Math.max(0, revealedCount);
      if (limit === 0) return;

      // Stride-sample across visible tree nodes so every touch reliably shatters leaves
      const targetBurst = 16;
      const startIdx = Math.floor(Math.random() * limit);
      const step = Math.max(1, Math.floor(limit / 55));
      let spawned = 0;

      for (let attempts = 0; attempts < limit && spawned < targetBurst; attempts++) {
        const idx = (startIdx + attempts * step) % limit;
        const n = revealNodes[idx];
        if (!n || n.type !== 'leaf') continue;
        const pair = petalPairs[(Math.random() * petalPairs.length) | 0] ?? {
          base: '#f2bed2',
          lit: '#fff0eb',
        };
        fallenPetals.push({
          x: n.x,
          y: n.y,
          vx: (0.45 + Math.random() * 1.15) * dir,
          vy: 0.24 + Math.random() * 0.44,
          char: sp.petalChars[(Math.random() * sp.petalChars.length) | 0],
          fillStyle: pair.base,
          litStyle: pair.lit,
          phase: Math.random() * Math.PI * 2,
          spinSpeed: 2.2 + Math.random() * 2.5,
        });
        spawned++;
      }
    };
    triggerGustFnRef.current = triggerGust;

    const paintStaticBackdrop = (theme: GardenThemePalette) => {
      if (!sctx) return;
      const cacheW = Math.floor(width * dpr);
      const cacheH = Math.floor(height * dpr);
      if (cacheW < 1 || cacheH < 1) return;
      skyCacheCanvas.width = cacheW;
      skyCacheCanvas.height = cacheH;
      sctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const groundY = (groundRow + 0.55) * cellH;
      const rootPxX = (rootX + 0.5) * cellW;
      const skyGrad = sctx.createLinearGradient(0, 0, 0, groundY + 40);
      const stopDenom = Math.max(1, theme.skyStops.length - 1);
      for (let idx = 0; idx < theme.skyStops.length; idx++) {
        skyGrad.addColorStop(idx / stopDenom, theme.skyStops[idx]);
      }
      sctx.fillStyle = skyGrad;
      sctx.fillRect(0, 0, width, height);

      // Soft top-left (~35°) directional sun / moon glow
      const sunGrad = sctx.createRadialGradient(
        width * 0.08,
        height * 0.06,
        10,
        width * 0.14,
        height * 0.12,
        Math.max(width, height) * 0.72
      );
      sunGrad.addColorStop(0, rgbStr(theme.shaftColor, theme.shaftAlpha * 2.4));
      sunGrad.addColorStop(0.45, rgbStr(theme.shaftColor, theme.shaftAlpha * 0.65));
      sunGrad.addColorStop(1, rgbStr(theme.shaftColor, 0));
      sctx.fillStyle = sunGrad;
      sctx.fillRect(0, 0, width, height);

      // Distant layered mountain / garden silhouettes
      for (let layerIdx = 0; layerIdx < theme.hills.length; layerIdx++) {
        const baseH = groundY - (layerIdx === 0 ? height * 0.11 : height * 0.055);
        const amp = layerIdx === 0 ? height * 0.045 : height * 0.03;
        sctx.fillStyle = theme.hills[layerIdx];
        sctx.beginPath();
        sctx.moveTo(0, groundY + 10);
        const invSpan = 1 / Math.max(400, width);
        for (let x = 0; x <= width + 24; x += 24) {
          const nx = x * invSpan;
          const y =
            baseH -
            Math.sin(nx * 5.2 + layerIdx * 1.9) * amp -
            Math.cos(nx * 11.4 + layerIdx) * (amp * 0.35);
          sctx.lineTo(x, y);
        }
        sctx.lineTo(width, groundY + 10);
        sctx.closePath();
        sctx.fill();
      }

      // Soft horizon atmospheric haze
      const hazeGrad = sctx.createLinearGradient(0, groundY - height * 0.16, 0, groundY + 16);
      hazeGrad.addColorStop(0, 'rgba(0,0,0,0)');
      hazeGrad.addColorStop(0.75, theme.hazeColor);
      hazeGrad.addColorStop(1, 'rgba(0,0,0,0)');
      sctx.fillStyle = hazeGrad;
      sctx.fillRect(0, groundY - height * 0.16, width, height * 0.16 + 16);

      // Baked static organic earth mound + sunlit rim (moved out of hot frame loop)
      const earthGrad = sctx.createLinearGradient(0, groundY - 8, 0, height);
      earthGrad.addColorStop(0, theme.groundStops[0]);
      earthGrad.addColorStop(0.45, theme.groundStops[1]);
      earthGrad.addColorStop(1, theme.groundStops[2]);
      sctx.fillStyle = earthGrad;
      sctx.beginPath();
      sctx.moveTo(0, groundY + 4);
      sctx.quadraticCurveTo(width * 0.25, groundY - 5, rootPxX, groundY - 7);
      sctx.quadraticCurveTo(width * 0.75, groundY - 3, width, groundY + 5);
      sctx.lineTo(width, height);
      sctx.lineTo(0, height);
      sctx.closePath();
      sctx.fill();

      sctx.strokeStyle = rgbStr(theme.shaftColor, theme.isLight ? 0.34 : 0.14);
      sctx.lineWidth = 1;
      sctx.beginPath();
      sctx.moveTo(0, groundY + 4);
      sctx.quadraticCurveTo(width * 0.25, groundY - 5, rootPxX, groundY - 7);
      sctx.stroke();

      // Baked ASCII ground tufts (static — never needs per-frame fillText!)
      sctx.font = `500 ${fontSize}px "IBM Plex Mono", ui-monospace, monospace`;
      sctx.textBaseline = 'top';
      sctx.textAlign = 'left';
      sctx.fillStyle = groundColor;
      for (let i = 0; i < groundCells.length; i++) {
        const g = groundCells[i];
        sctx.fillText(g.char, g.x * cellW, g.y * cellH);
      }

      // Film grain cached directly in sky layer
      if (grainPattern) {
        sctx.save();
        sctx.globalAlpha = theme.grainAlpha;
        sctx.fillStyle = grainPattern;
        sctx.fillRect(0, 0, width, height);
        sctx.restore();
      }

      // Baked CRT glass scanline sheen for Terminal theme (eliminates 300+ fillRect/frame)
      if (theme.crtGlass) {
        sctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
        for (let sy = 0; sy < height; sy += 3) {
          sctx.fillRect(0, sy, width, 1);
        }
      }

      // Static optical vignette cached once per resize/theme
      const vigGrad = sctx.createRadialGradient(
        width * 0.46,
        height * 0.46,
        Math.min(width, height) * 0.34,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.78
      );
      vigGrad.addColorStop(0, 'rgba(0,0,0,0)');
      vigGrad.addColorStop(1, theme.vignette);
      sctx.fillStyle = vigGrad;
      sctx.fillRect(0, 0, width, height);
    };

    const rebuildScene = (preserveProgress: boolean) => {
      const current = activePreset();
      const theme = activeTheme();
      ensureThemeCaches(theme);

      const prevRatio =
        preserveProgress && revealNodes.length > 0 ? revealedCount / revealNodes.length : 0;

      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextWidth = window.innerWidth;
      const nextHeight = window.innerHeight;
      if (nextWidth < 1 || nextHeight < 1) {
        width = 0;
        height = 0;
        return;
      }
      width = nextWidth;
      height = nextHeight;
      dpr =
        width < 768
          ? Math.min(window.devicePixelRatio || 1, 1.5)
          : Math.min(window.devicePixelRatio || 1, 2);

      const canvasW = Math.floor(width * dpr);
      const canvasH = Math.floor(height * dpr);
      if (canvasW < 1 || canvasH < 1) {
        width = 0;
        height = 0;
        return;
      }
      canvas.width = canvasW;
      canvas.height = canvasH;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      fontSize = width < 520 ? 12 : width < 900 ? 14 : 16;
      ctx.font = `500 ${fontSize}px "IBM Plex Mono", ui-monospace, monospace`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      const metrics = ctx.measureText('M');
      cellW = Math.max(7, Math.ceil(metrics.width));
      cellH = Math.ceil(fontSize * 1.25);

      cols = Math.max(24, Math.floor(width / cellW));
      rows = Math.max(18, Math.floor(height / cellH));
      groundRow = Math.max(10, rows - (width < 520 ? 6 : 5));
      rootX = width >= 1024 ? Math.floor(cols * 0.68) : Math.floor(cols * 0.54);

      groundCells = buildGroundCells(cols, rows, groundRow, current.seed);
      skyParticles = buildSkyParticles(cols, rows, groundRow, current.seed);
      fgMotes = buildForegroundMotes(width, height, current.seed);

      const built = buildAsciiTreeNodes({
        seed: current.seed,
        speciesId: current.species,
        cols,
        rows,
        groundRow,
        rootX,
      });
      treeHeight = built.treeHeight;

      const batched = precomputeNodeBatches(built.nodes, theme, cellW, cellH);
      revealNodes = batched.revealNodes;
      layerBuckets = batched.layerBuckets;
      stylePalette = batched.stylePalette;
      petalPairs = batched.petalPairs;
      settledColors = batched.settledColors;
      groundColor = batched.groundColor;

      paintStaticBackdrop(theme);
      treeLayersBaked = false;

      if (prefersReducedMotion) {
        revealedCount = revealNodes.length;
      } else if (preserveProgress && prevRatio > 0) {
        revealedCount = Math.floor(revealNodes.length * prevRatio);
      } else {
        revealedCount = Math.min(revealNodes.length, Math.floor(revealNodes.length * 0.42));
      }
      if (!preserveProgress) {
        fallenPetals = [];
        settledPetals = [];
      }
    };

    const bakeTreeLayerCaches = () => {
      const cacheW = Math.floor(width * dpr);
      const cacheH = Math.floor(height * dpr);
      if (cacheW < 1 || cacheH < 1) return;
      for (let layer = 0; layer <= 2; layer++) {
        const lCanvas = treeLayerCanvases[layer];
        const lctx = treeLayerCtxs[layer];
        if (!lctx) continue;
        lCanvas.width = cacheW;
        lCanvas.height = cacheH;
        lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        lctx.clearRect(0, 0, width, height);
        lctx.font = `500 ${fontSize}px "IBM Plex Mono", ui-monospace, monospace`;
        lctx.textBaseline = 'top';
        lctx.textAlign = 'left';
        const bucket = layerBuckets[layer];
        let lastStyleIdx = -1;
        for (let i = 0; i < bucket.length; i++) {
          const n = bucket[i];
          if (n.styleIdx !== lastStyleIdx) {
            lastStyleIdx = n.styleIdx;
            lctx.fillStyle = stylePalette[lastStyleIdx];
          }
          lctx.fillText(n.char, n.pxX, n.pxY);
        }
      }
      treeLayersBaked = true;
    };

    const drawFrame = (dt: number) => {
      const current = activePreset();
      const theme = activeTheme();
      const sp = GARDEN_SPECIES[current.species] ?? GARDEN_SPECIES.sakura;
      const totalNodes = revealNodes.length;

      if (!prefersReducedMotion) {
        time += dt;
        const pLerp = Math.min(1, dt * 3.2);
        parX += (targetParX - parX) * pLerp;
        parY += (targetParY - parY) * pLerp;
        smoothScrollY = lerpDamped(smoothScrollY, targetScrollY, 11.5, dt);

        if (revealedCount < totalNodes) {
          const baseRate = totalNodes / 6.5;
          growthAccum += dt * baseRate * current.growthSpeed;
          const step = Math.floor(growthAccum);
          if (step > 0) {
            growthAccum -= step;
            const prevCount = revealedCount;
            revealedCount = Math.min(totalNodes, revealedCount + step);
            const newest = revealNodes[revealedCount - 1];
            if (newest && newest.type === 'leaf' && revealedCount > prevCount) {
              const heightNorm = Math.max(
                0,
                Math.min(1, (groundRow - newest.y) / Math.max(1, groundRow))
              );
              const pan = (newest.x / Math.max(1, cols) - 0.5) * 1.4;
              soundEngineRef.current?.playBloomChime(heightNorm, pan);
            }
          }
        }
      }

      // Spring-damped wind physics
      const gustAccel = -5.2 * gustPos - 2.6 * gustVel;
      gustVel += gustAccel * dt;
      gustPos += gustVel * dt;

      const breeze = prefersReducedMotion
        ? 0
        : (fastSin(time * 0.78) * 0.52 +
            fastSin(time * 1.72 + 1.1) * 0.24 +
            fastSin(time * 2.95) * 0.09) *
          current.windStrength;
      mouseSpeed *= Math.pow(0.05, dt);
      const totalWind = breeze + gustPos;
      soundEngineRef.current?.updateWind(totalWind, mouseSpeed);

      if (
        !prefersReducedMotion &&
        revealedCount > totalNodes * 0.55 &&
        fallenPetals.length < 28 &&
        Math.random() < dt * 2.0 * Math.max(0.3, current.windStrength)
      ) {
        const idx = (Math.random() * revealedCount) | 0;
        const n = revealNodes[idx];
        if (n && n.type === 'leaf') {
          const pair = petalPairs[(Math.random() * petalPairs.length) | 0] ?? {
            base: '#f2bed2',
            lit: '#fff0eb',
          };
          fallenPetals.push({
            x: n.x,
            y: n.y,
            vx: totalWind * 0.55 + (Math.random() - 0.3) * 0.45,
            vy: 0.28 + Math.random() * 0.34,
            char: sp.petalChars[(Math.random() * sp.petalChars.length) | 0],
            fillStyle: pair.base,
            litStyle: pair.lit,
            phase: Math.random() * Math.PI * 2,
            spinSpeed: 2.0 + Math.random() * 2.4,
          });
        }
      }

      // Guard against 0-dimension viewports / collapsed iframes before drawing cached backdrop
      if (width < 1 || height < 1 || skyCacheCanvas.width < 1 || skyCacheCanvas.height < 1) {
        return;
      }

      const scrollPar = prefersReducedMotion
        ? { skyY: 0, shaftX: 0, treeLayerY: [0, 0, 0] as [number, number, number], groundY: 0, moteY: 0 }
        : computeScrollParallaxOffsets(smoothScrollY, height);

      const groundY = (groundRow + 0.55) * cellH + scrollPar.groundY;
      const rootPxX = (rootX + 0.5) * cellW;

      // Layer 1: Single blit of cached sky + sun glow + ridges + haze + earth mound + ground tufts + grain + scanlines + vignette
      ctx.drawImage(skyCacheCanvas, 0, 0, width, height);

      // Volumetric 35° diagonal light shafts breathing gently & panning subtly on scroll
      for (let i = 0; i < 3; i++) {
        const breathe = prefersReducedMotion
          ? 0.9
          : 0.75 + 0.25 * fastSin(time * 0.35 + i * 2.1);
        const alphaIdx = Math.min(63, Math.max(0, Math.round(theme.shaftAlpha * 0.85 * breathe * 63)));
        const bx = width * (0.04 + i * 0.24) + parX * (18 + i * 5) + scrollPar.shaftX * (0.65 + i * 0.22);
        const bw = width * (0.12 + i * 0.04);
        ctx.fillStyle = shaftLut[alphaIdx];
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        ctx.lineTo(bx + bw, 0);
        ctx.lineTo(bx + bw + height * 0.78, height);
        ctx.lineTo(bx + height * 0.62, height);
        ctx.closePath();
        ctx.fill();
      }

      // Layer 2: Theme sky particles with gentle vertical scroll parallax
      const isSnow = theme.skyType === 'snow';
      const isClouds = theme.skyType === 'clouds';
      if (isSnow) ctx.fillStyle = skyLut[35];
      else if (isClouds) ctx.fillStyle = skyLut[15];

      for (let i = 0; i < skyParticles.length; i++) {
        const p = skyParticles[i];
        const px = p.x * cellW + parX * 12;
        const py = p.y * cellH + parY * 6 + scrollPar.skyY;
        if (isSnow) {
          if (!prefersReducedMotion) {
            p.y += p.vy * dt * 4.5;
            p.x += (fastSin(time + p.phase) * 0.35 + totalWind * 0.55) * dt * 3.8;
            if (p.y > groundRow) {
              p.y = 0;
              p.x = Math.random() * cols;
            }
            if (p.x < 0) p.x = cols - 1;
            else if (p.x >= cols) p.x = 0;
          }
          ctx.fillText(p.char, px, py);
        } else if (isClouds) {
          if (!prefersReducedMotion) {
            p.x += (0.2 + current.windStrength * 0.18) * dt;
            if (p.x > cols + 4) p.x = -4;
          }
          if (i % 3 === 0) {
            ctx.fillText('~.~', px, py);
          }
        } else {
          const alpha =
            0.16 + 0.45 * (0.5 + 0.5 * fastSin((prefersReducedMotion ? 0 : time * 1.6) + p.phase));
          if (!prefersReducedMotion) {
            p.x += fastSin(time * 0.45 + p.phase) * dt * 0.22;
          }
          ctx.fillStyle = skyLut[Math.min(63, Math.max(0, Math.round(alpha * 63)))];
          ctx.fillText(p.char, px, py);
        }
      }

      // Layer 3: Pre-baked shadow sprite blits following ground parallax
      const growthFrac = totalNodes > 0 ? revealedCount / totalNodes : 0;
      if (
        growthFrac > 0.05 &&
        castShadowSprite &&
        contactShadowSprite &&
        castShadowSprite.width > 0 &&
        castShadowSprite.height > 0 &&
        contactShadowSprite.width > 0 &&
        contactShadowSprite.height > 0
      ) {
        const shadowLen =
          Math.min(width * 0.38, treeHeight * cellH * 0.72) * (0.25 + growthFrac * 0.75);
        const shadowSpread = Math.max(18, treeHeight * cellW * 0.24) * (0.35 + growthFrac * 0.65);
        const castRx = shadowLen * 0.62;
        const castRy = Math.max(9, shadowSpread * 0.26);
        const castCx = rootPxX + shadowLen * 0.52 + totalWind * cellW * 0.69;
        ctx.drawImage(castShadowSprite, castCx - castRx, groundY + 6 - castRy, castRx * 2, castRy * 2);

        const contactW = Math.max(26, cellW * 4.2) * (0.4 + growthFrac * 0.6);
        ctx.drawImage(contactShadowSprite, rootPxX + 2 - contactW, groundY + 1 - 6.5, contactW * 2, 13);
      }

      // Layer 4: Settled petals with batched contact shadows riding ground plane
      const settledLen = settledPetals.length;
      if (settledLen > 0) {
        const gOffY = scrollPar.groundY;
        ctx.fillStyle = theme.contactShadow;
        const shadowOffX = cellW * 0.45;
        const shadowOffY = cellH * 0.78 + gOffY;
        const shadowW = cellW * 0.84;
        for (let i = 0; i < settledLen; i++) {
          const s = settledPetals[i];
          ctx.fillRect(s.pxX + shadowOffX - shadowW * 0.5, s.pxY + shadowOffY - 1.5, shadowW, 3);
        }
        let lastSettledStyle = '';
        for (let i = 0; i < settledLen; i++) {
          const s = settledPetals[i];
          if (s.fillStyle !== lastSettledStyle) {
            lastSettledStyle = s.fillStyle;
            ctx.fillStyle = s.fillStyle;
          }
          ctx.fillText(s.char, s.pxX, s.pxY + gOffY);
        }
      }

      // Layer 5: Offscreen-cached depth layers when grown (3 GPU blits vs ~1,200 fillText calls!)
      const fullyGrown = revealedCount >= totalNodes;
      const windBase = totalWind * 0.92;
      const waveAmp = 0.26 * current.windStrength;
      const time21 = time * 2.1;

      if (fullyGrown) {
        if (!treeLayersBaked) {
          bakeTreeLayerCaches();
        }
        for (let layer = 0; layer <= 2; layer++) {
          const lCanvas = treeLayerCanvases[layer];
          if (lCanvas.width < 1 || lCanvas.height < 1) continue;
          const layerOffY = scrollPar.treeLayerY[layer];
          const layerSwayX = prefersReducedMotion
            ? 0
            : (windBase + fastSin(time * 0.95 + layer * 0.7) * waveAmp * 0.85) *
              (layer === 0 ? 1.8 : layer === 1 ? 3.2 : 4.6);
          ctx.drawImage(lCanvas, layerSwayX, layerOffY, width, height);
        }
      } else {
        let lastStyleIdx = -1;
        for (let layer = 0; layer <= 2; layer++) {
          const bucket = layerBuckets[layer];
          const bLen = bucket.length;
          const layerPhase = layer * 0.5;
          const layerOffY = scrollPar.treeLayerY[layer];
          for (let i = 0; i < bLen; i++) {
            const n = bucket[i];
            if (n.revealOrder >= revealedCount) continue;

            if (n.styleIdx !== lastStyleIdx) {
              lastStyleIdx = n.styleIdx;
              ctx.fillStyle = stylePalette[lastStyleIdx];
            }
            const swayFactor = prefersReducedMotion
              ? 0
              : windBase + fastSin(time21 + n.y * 0.17 + n.x * 0.08 + layerPhase) * waveAmp;
            ctx.fillText(n.char, n.pxX + swayFactor * n.swayPx, n.pxY + layerOffY);
          }
        }
      }

      // Layer 6: Fluttering falling petals (O(1) swap-remove + black alpha LUT)
      for (let i = fallenPetals.length - 1; i >= 0; i--) {
        const p = fallenPetals[i];
        const flutter = fastSin((prefersReducedMotion ? 0 : time * p.spinSpeed) + p.phase);
        if (!prefersReducedMotion) {
          p.x += (p.vx + flutter * 0.72 + totalWind * 0.52) * dt * 3.4;
          p.y += p.vy * dt * 4.0;
        }

        if (p.y >= groundRow) {
          if (settledPetals.length < 120) {
            const sx = Math.max(1, Math.min(cols - 2, Math.round(p.x)));
            settledPetals.push({
              pxX: sx * cellW,
              pxY: groundRow * cellH,
              char: p.char,
              fillStyle: settledColors[(Math.random() * settledColors.length) | 0] ?? p.fillStyle,
            });
          }
          const lastIdx = fallenPetals.length - 1;
          if (i !== lastIdx) fallenPetals[i] = fallenPetals[lastIdx];
          fallenPetals.pop();
          continue;
        }

        const px = p.x * cellW;
        const py = p.y * cellH;
        const distToGround = groundRow - p.y;
        if (distToGround < 5) {
          const proxIdx = Math.min(63, Math.max(0, Math.round((1 - distToGround * 0.2) * 0.35 * 63)));
          ctx.fillStyle = BLACK_ALPHA_LUT[proxIdx];
          ctx.fillRect(px + distToGround * 2.2 - cellW * 0.45, (groundRow + 0.7) * cellH - 1.5, cellW * 0.9, 3);
        }
        ctx.fillStyle = flutter > 0 ? p.litStyle : p.fillStyle;
        ctx.fillText(p.char, px, py);
      }

      // Layer 7: Foreground parallax bokeh / dust motes
      const moteParX = parX * 26;
      const moteParY = parY * 14 + scrollPar.moteY;
      for (let i = 0; i < fgMotes.length; i++) {
        const m = fgMotes[i];
        if (!prefersReducedMotion) {
          m.x += (totalWind * 14 + fastSin(time * 0.7 + m.phase) * m.speed) * dt;
          m.y += fastSin(time * 0.5 + m.phase + 1.5708) * 4 * dt;
          if (m.x < -20) m.x = width + 20;
          else if (m.x > width + 20) m.x = -20;
        }
        const alpha =
          0.06 + 0.09 * (0.5 + 0.5 * fastSin((prefersReducedMotion ? 0 : time * 1.4) + m.phase));
        ctx.fillStyle = shaftLut[Math.min(63, Math.max(0, Math.round(alpha * 63)))];
        ctx.beginPath();
        const wrapY = (((m.y + moteParY) % (height + 40)) + (height + 40)) % (height + 40) - 20;
        ctx.arc(m.x + moteParX, wrapY, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const handleResize = () => {
      if (resizeRafId) return;
      resizeRafId = window.requestAnimationFrame(() => {
        resizeRafId = 0;
        rebuildScene(true);
        drawFrame(0);
      });
    };

    const handleMouseMove = (e: MouseEvent) => {
      targetParX = (e.clientX / Math.max(1, width) - 0.5) * 2;
      targetParY = (e.clientY / Math.max(1, height) - 0.5) * 2;
      if (lastMouseX >= 0) {
        mouseSpeed = Math.min(
          80,
          mouseSpeed + Math.hypot(e.clientX - lastMouseX, e.clientY - lastMouseY) * 0.35
        );
      }
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    };

    const handleGardenTouch = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          'button, a, input, select, textarea, [role="tab"], [role="button"], [role="checkbox"], [role="dialog"]'
        )
      ) {
        return;
      }
      triggerGust(e.clientX / Math.max(1, width), 1.5);
    };

    const handleScroll = () => {
      const now = performance.now();
      const nextY = window.scrollY;
      const deltaY = nextY - lastScrollEventY;
      const dtSec = (now - lastScrollEventTime) / 1000;
      targetScrollY = nextY;
      lastScrollEventY = nextY;
      lastScrollEventTime = now;

      const windImpulse = computeScrollVelocityWind(deltaY, dtSec, 1.45);
      if (windImpulse !== 0) {
        gustVel = Math.max(-5.2, Math.min(5.2, gustVel + windImpulse * 0.65));
        // Release 1–2 drifting petals when sweeping briskly through the page
        if (
          Math.abs(windImpulse) > 0.45 &&
          now - lastScrollPetalSpawn > 180 &&
          fallenPetals.length < 56 &&
          revealedCount > 20
        ) {
          lastScrollPetalSpawn = now;
          const sp = GARDEN_SPECIES[activePreset().species] ?? GARDEN_SPECIES.sakura;
          const count = Math.abs(windImpulse) > 0.9 ? 2 : 1;
          for (let k = 0; k < count; k++) {
            const node = revealNodes[(Math.random() * revealedCount) | 0];
            if (node && node.type === 'leaf') {
              const pair = petalPairs[(Math.random() * petalPairs.length) | 0] ?? {
                base: '#f2bed2',
                lit: '#fff0eb',
              };
              fallenPetals.push({
                x: node.x,
                y: node.y,
                vx: windImpulse * 0.85 + (Math.random() - 0.5) * 0.6,
                vy: 0.34 + Math.random() * 0.42,
                char: sp.petalChars[(Math.random() * sp.petalChars.length) | 0],
                fillStyle: pair.base,
                litStyle: pair.lit,
                phase: Math.random() * Math.PI * 2,
                spinSpeed: 2.3 + Math.random() * 2.5,
              });
            }
          }
        }
      }
    };

    rebuildScene(false);
    drawFrame(0);

    window.addEventListener('resize', handleResize);
    if (!prefersReducedMotion) {
      window.addEventListener('mousemove', handleMouseMove, { passive: true });
      window.addEventListener('pointerdown', handleGardenTouch, { passive: true });
      window.addEventListener('scroll', handleScroll, { passive: true });
      const tick = (now: number) => {
        rafId = window.requestAnimationFrame(tick);
        if (document.hidden) return;
        const elapsed = now - lastDrawTime;
        const isActiveScroll =
          now - lastScrollEventTime < 260 ||
          Math.abs(targetScrollY - smoothScrollY) > 0.6 ||
          Math.abs(gustVel) > 0.25;
        const targetInterval = isActiveScroll
          ? FRAME_INTERVAL_SCROLL_MS
          : FRAME_INTERVAL_IDLE_MS;
        if (elapsed < targetInterval) return;
        const dt = Math.min(0.05, Math.max(0.001, elapsed / 1000));
        lastDrawTime = now;
        drawFrame(dt);
      };
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('pointerdown', handleGardenTouch);
      window.removeEventListener('scroll', handleScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
      if (resizeRafId) window.cancelAnimationFrame(resizeRafId);
      triggerGustFnRef.current = null;
    };
  }, [preset?.seed, preset?.species, preset?.theme]);

  const theme = GARDEN_THEMES[preset?.theme ?? 'sakura'] ?? GARDEN_THEMES.sakura;

  return (
    <>
      {/* Overscanned solid backing prevents blank gaps while mobile URL bars expand/collapse */}
      <div
        aria-hidden="true"
        className="fixed -inset-y-32 inset-x-0 z-0 pointer-events-none [transform:translate3d(0,0,0)]"
        style={{ backgroundColor: theme.bg }}
      />
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none overflow-hidden [transform:translate3d(0,0,0)] will-change-transform"
        style={{ backgroundColor: theme.bg }}
      >
        <canvas ref={canvasRef} className="block w-full h-full [transform:translate3d(0,0,0)]" />
        <div
          className={`absolute inset-0 transition-opacity duration-500 ${
            subdued
              ? theme.isLight
                ? 'bg-[#FAF9F6]/55 opacity-100'
                : 'bg-[#141016]/52 opacity-100'
              : theme.isLight
                ? 'bg-[#FAF9F6]/16 opacity-100'
                : 'bg-[#120e14]/14 opacity-100'
          }`}
        />
      </div>
    </>
  );
};

export const AsciiTreeBackground = memo(AsciiTreeBackgroundImpl);
