import React, { useEffect, useRef } from 'react';
import {
  GARDEN_SPECIES,
  GARDEN_THEMES,
  buildAsciiTreeNodes,
  buildDailyGardenPreset,
  buildForegroundMotes,
  buildGroundCells,
  buildSkyParticles,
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
import type { GardenSoundEngine } from '../lib/gardenAudio';

interface AsciiTreeBackgroundProps {
  preset?: GardenPresetResponse | null;
  subdued?: boolean;
  gustTrigger?: number;
  soundEngine?: GardenSoundEngine | null;
}

interface RenderNode {
  x: number;
  y: number;
  char: string;
  zLayer: 0 | 1 | 2;
  sway: number;
  fillStyle: string;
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
  x: number;
  y: number;
  char: string;
  fillStyle: string;
}

const FRAME_INTERVAL_MS = 50; // ~20fps: calm botanical breeze with silky CPU/GPU performance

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

function precomputeNodeStyles(
  nodes: TreeNode[],
  theme: GardenThemePalette
): {
  renderNodes: RenderNode[];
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

  const renderNodes: RenderNode[] = nodes.map((n) => {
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

    return {
      x: n.x,
      y: n.y,
      char: n.char,
      zLayer: n.zLayer,
      sway: n.sway,
      fillStyle,
      type: n.type,
    };
  });

  const petalPairs = leaves.map((base) => ({
    base: rgbStr(base),
    lit: rgbStr(mixRgb(base, leafRim, 0.42)),
  }));

  const settledColors = leaves.map((base) =>
    rgbStr(mixRgb(base, leafShadow, 0.25))
  );

  return {
    renderNodes,
    petalPairs,
    settledColors,
    groundColor: rgbStr(hexToRgb(theme.groundGlyph), 0.72),
  };
}

export const AsciiTreeBackground: React.FC<AsciiTreeBackgroundProps> = ({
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

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let fontSize = 15;
    let cellW = 10;
    let cellH = 18;
    let cols = 80;
    let rows = 40;
    let groundRow = 35;
    let rootX = 40;
    let treeHeight = 24;

    let renderNodes: RenderNode[] = [];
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
    let lastDrawTime = performance.now();

    const activePreset = () => effectivePresetRef.current;
    const activeTheme = () =>
      GARDEN_THEMES[activePreset().theme] ?? GARDEN_THEMES.sakura;

    const triggerGust = (normX = 0.5, strength = 1.6) => {
      const dir = normX < 0.5 ? 1 : -1;
      gustVel = Math.max(-6.5, Math.min(6.5, gustVel + dir * strength * 2.4));
      soundEngineRef.current?.playGustWhoosh((normX - 0.5) * 1.6);

      const sp = GARDEN_SPECIES[activePreset().species] ?? GARDEN_SPECIES.sakura;
      let spawned = 0;
      for (let i = revealedCount - 1; i >= 0 && spawned < 16; i--) {
        const n = renderNodes[i];
        if (n && n.type === 'leaf' && Math.random() < 0.09) {
          const pair = petalPairs[Math.floor(Math.random() * petalPairs.length)] ?? {
            base: '#f2bed2',
            lit: '#fff0eb',
          };
          fallenPetals.push({
            x: n.x,
            y: n.y,
            vx: (0.45 + Math.random() * 1.05) * dir,
            vy: 0.24 + Math.random() * 0.42,
            char: sp.petalChars[Math.floor(Math.random() * sp.petalChars.length)],
            fillStyle: pair.base,
            litStyle: pair.lit,
            phase: Math.random() * Math.PI * 2,
            spinSpeed: 2.2 + Math.random() * 2.5,
          });
          spawned++;
        }
      }
    };
    triggerGustFnRef.current = triggerGust;

    const paintSkyCache = (theme: GardenThemePalette) => {
      if (!sctx) return;
      skyCacheCanvas.width = Math.floor(width * dpr);
      skyCacheCanvas.height = Math.floor(height * dpr);
      sctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const groundY = (groundRow + 0.5) * cellH;
      const skyGrad = sctx.createLinearGradient(0, 0, 0, groundY + 40);
      theme.skyStops.forEach((col, idx) => {
        skyGrad.addColorStop(idx / (theme.skyStops.length - 1), col);
      });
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
      theme.hills.forEach((hillCol, layerIdx) => {
        const baseH = groundY - (layerIdx === 0 ? height * 0.11 : height * 0.055);
        const amp = layerIdx === 0 ? height * 0.045 : height * 0.03;
        sctx.fillStyle = hillCol;
        sctx.beginPath();
        sctx.moveTo(0, groundY + 10);
        for (let x = 0; x <= width + 24; x += 24) {
          const nx = x / Math.max(400, width);
          const y =
            baseH -
            Math.sin(nx * 5.2 + layerIdx * 1.9) * amp -
            Math.cos(nx * 11.4 + layerIdx) * (amp * 0.35);
          sctx.lineTo(x, y);
        }
        sctx.lineTo(width, groundY + 10);
        sctx.closePath();
        sctx.fill();
      });

      // Soft horizon atmospheric haze
      const hazeGrad = sctx.createLinearGradient(0, groundY - height * 0.16, 0, groundY + 16);
      hazeGrad.addColorStop(0, 'rgba(0,0,0,0)');
      hazeGrad.addColorStop(0.75, theme.hazeColor);
      hazeGrad.addColorStop(1, 'rgba(0,0,0,0)');
      sctx.fillStyle = hazeGrad;
      sctx.fillRect(0, groundY - height * 0.16, width, height * 0.16 + 16);

      // Grain overlay cached directly in sky layer
      if (grainPattern) {
        sctx.save();
        sctx.globalAlpha = theme.grainAlpha;
        sctx.fillStyle = grainPattern;
        sctx.fillRect(0, 0, width, height);
        sctx.restore();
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
      const prevRatio =
        preserveProgress && renderNodes.length > 0 ? revealedCount / renderNodes.length : 0;

      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      fontSize = width < 520 ? 12 : width < 900 ? 14 : 16;
      ctx.font = `500 ${fontSize}px "IBM Plex Mono", ui-monospace, monospace`;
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

      const styled = precomputeNodeStyles(built.nodes, theme);
      renderNodes = styled.renderNodes;
      petalPairs = styled.petalPairs;
      settledColors = styled.settledColors;
      groundColor = styled.groundColor;

      paintSkyCache(theme);

      if (prefersReducedMotion) {
        revealedCount = renderNodes.length;
      } else if (preserveProgress && prevRatio > 0) {
        revealedCount = Math.floor(renderNodes.length * prevRatio);
      } else {
        // Begin gracefully sprouted so the tree is immediately recognizable on first paint
        revealedCount = Math.min(renderNodes.length, Math.floor(renderNodes.length * 0.42));
      }
      if (!preserveProgress) {
        fallenPetals = [];
        settledPetals = [];
      }
    };

    const drawFrame = (dt: number) => {
      const current = activePreset();
      const theme = activeTheme();
      const sp = GARDEN_SPECIES[current.species] ?? GARDEN_SPECIES.sakura;

      if (!prefersReducedMotion) {
        time += dt;
        parX += (targetParX - parX) * Math.min(1, dt * 3.2);
        parY += (targetParY - parY) * Math.min(1, dt * 3.2);

        if (revealedCount < renderNodes.length) {
          const baseRate = renderNodes.length / 6.5;
          growthAccum += dt * baseRate * current.growthSpeed;
          const step = Math.floor(growthAccum);
          if (step > 0) {
            growthAccum -= step;
            const prevCount = revealedCount;
            revealedCount = Math.min(renderNodes.length, revealedCount + step);
            const newest = renderNodes[revealedCount - 1];
            if (newest && newest.type === 'leaf' && revealedCount > prevCount) {
              const heightNorm = Math.max(0, Math.min(1, (groundRow - newest.y) / Math.max(1, groundRow)));
              const pan = (newest.x / Math.max(1, cols) - 0.5) * 1.4;
              soundEngineRef.current?.playBloomChime(heightNorm, pan);
            }
          }
        }
      }

      // Spring-damped wind physics (exact harmonic feel from original garden)
      const springK = 5.2;
      const dampingC = 2.6;
      const gustAccel = -springK * gustPos - dampingC * gustVel;
      gustVel += gustAccel * dt;
      gustPos += gustVel * dt;

      const breeze = prefersReducedMotion
        ? 0
        : (Math.sin(time * 0.78) * 0.52 +
            Math.sin(time * 1.72 + 1.1) * 0.24 +
            Math.sin(time * 2.95) * 0.09) *
          current.windStrength;
      mouseSpeed *= Math.pow(0.05, dt);
      const totalWind = breeze + gustPos;
      soundEngineRef.current?.updateWind(totalWind, mouseSpeed);

      if (
        !prefersReducedMotion &&
        revealedCount > renderNodes.length * 0.55 &&
        fallenPetals.length < 28 &&
        Math.random() < dt * 2.0 * Math.max(0.3, current.windStrength)
      ) {
        const idx = Math.floor(Math.random() * revealedCount);
        const n = renderNodes[idx];
        if (n && n.type === 'leaf') {
          const pair = petalPairs[Math.floor(Math.random() * petalPairs.length)] ?? {
            base: '#f2bed2',
            lit: '#fff0eb',
          };
          fallenPetals.push({
            x: n.x,
            y: n.y,
            vx: totalWind * 0.55 + (Math.random() - 0.3) * 0.45,
            vy: 0.28 + Math.random() * 0.34,
            char: sp.petalChars[Math.floor(Math.random() * sp.petalChars.length)],
            fillStyle: pair.base,
            litStyle: pair.lit,
            phase: Math.random() * Math.PI * 2,
            spinSpeed: 2.0 + Math.random() * 2.4,
          });
        }
      }

      const groundY = (groundRow + 0.55) * cellH;
      const rootPxX = (rootX + 0.5) * cellW;

      // Layer 1: Cached multi-stop atmospheric sky, sun glow, ridges, haze, grain & vignette
      ctx.drawImage(skyCacheCanvas, 0, 0, width, height);

      // 3 volumetric 35° diagonal light shafts breathing gently
      for (let i = 0; i < 3; i++) {
        const breathe = prefersReducedMotion
          ? 0.9
          : 0.75 + 0.25 * Math.sin(time * 0.35 + i * 2.1);
        const bx = width * (0.04 + i * 0.24) + parX * (18 + i * 5);
        const bw = width * (0.12 + i * 0.04);
        ctx.fillStyle = rgbStr(theme.shaftColor, theme.shaftAlpha * 0.85 * breathe);
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        ctx.lineTo(bx + bw, 0);
        ctx.lineTo(bx + bw + height * 0.78, height);
        ctx.lineTo(bx + height * 0.62, height);
        ctx.closePath();
        ctx.fill();
      }

      // Layer 2: Theme sky particles (fireflies / clouds / snow / stars)
      ctx.font = `500 ${fontSize}px "IBM Plex Mono", ui-monospace, monospace`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';

      for (let i = 0; i < skyParticles.length; i++) {
        const p = skyParticles[i];
        const px = p.x * cellW + parX * 12;
        const py = p.y * cellH + parY * 6;
        if (theme.skyType === 'snow') {
          if (!prefersReducedMotion) {
            p.y += p.vy * dt * 4.5;
            p.x += (Math.sin(time + p.phase) * 0.35 + totalWind * 0.55) * dt * 3.8;
            if (p.y > groundRow) {
              p.y = 0;
              p.x = Math.random() * cols;
            }
            if (p.x < 0) p.x = cols - 1;
            if (p.x >= cols) p.x = 0;
          }
          ctx.fillStyle = rgbStr(theme.skyColor, 0.55);
          ctx.fillText(p.char, px, py);
        } else if (theme.skyType === 'clouds') {
          if (!prefersReducedMotion) {
            p.x += (0.2 + current.windStrength * 0.18) * dt;
            if (p.x > cols + 4) p.x = -4;
          }
          if (i % 3 === 0) {
            ctx.fillStyle = rgbStr(theme.skyColor, 0.24);
            ctx.fillText('~.~', px, py);
          }
        } else {
          const alpha =
            0.16 + 0.45 * (0.5 + 0.5 * Math.sin((prefersReducedMotion ? 0 : time * 1.6) + p.phase));
          if (!prefersReducedMotion) {
            p.x += Math.sin(time * 0.45 + p.phase) * dt * 0.22;
          }
          ctx.fillStyle = rgbStr(theme.skyColor, alpha);
          ctx.fillText(p.char, px, py);
        }
      }

      // Layer 3: Organic earth mound with sunlit rim, swaying cast shadow & root contact shadow
      const earthGrad = ctx.createLinearGradient(0, groundY - 8, 0, height);
      earthGrad.addColorStop(0, theme.groundStops[0]);
      earthGrad.addColorStop(0.45, theme.groundStops[1]);
      earthGrad.addColorStop(1, theme.groundStops[2]);
      ctx.fillStyle = earthGrad;
      ctx.beginPath();
      ctx.moveTo(0, groundY + 4);
      ctx.quadraticCurveTo(width * 0.25, groundY - 5, rootPxX, groundY - 7);
      ctx.quadraticCurveTo(width * 0.75, groundY - 3, width, groundY + 5);
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = rgbStr(theme.shaftColor, theme.isLight ? 0.34 : 0.14);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, groundY + 4);
      ctx.quadraticCurveTo(width * 0.25, groundY - 5, rootPxX, groundY - 7);
      ctx.stroke();

      const growthFrac = renderNodes.length > 0 ? revealedCount / renderNodes.length : 0;
      if (growthFrac > 0.05) {
        const shadowLen =
          Math.min(width * 0.38, treeHeight * cellH * 0.72) * (0.25 + growthFrac * 0.75);
        const shadowSpread = Math.max(18, treeHeight * cellW * 0.24) * (0.35 + growthFrac * 0.65);
        const swayShift = totalWind * cellW * 1.15;
        const castCx = rootPxX + shadowLen * 0.52 + swayShift * 0.6;
        const castCy = groundY + 6;
        const castGrad = ctx.createRadialGradient(castCx, castCy, 4, castCx, castCy, shadowLen * 0.65);
        castGrad.addColorStop(0, theme.castShadow);
        castGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = castGrad;
        ctx.beginPath();
        ctx.ellipse(castCx, castCy, shadowLen * 0.62, Math.max(9, shadowSpread * 0.26), 0.06, 0, Math.PI * 2);
        ctx.fill();

        const contactW = Math.max(26, cellW * 4.2) * (0.4 + growthFrac * 0.6);
        const contactGrad = ctx.createRadialGradient(rootPxX + 2, groundY + 1, 2, rootPxX + 2, groundY + 1, contactW);
        contactGrad.addColorStop(0, theme.contactShadow);
        contactGrad.addColorStop(0.65, theme.castShadow);
        contactGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = contactGrad;
        ctx.beginPath();
        ctx.ellipse(rootPxX + 2, groundY + 1, contactW, 6.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Layer 4: Organic ASCII ground tufts
      ctx.fillStyle = groundColor;
      for (let i = 0; i < groundCells.length; i++) {
        const g = groundCells[i];
        ctx.fillText(g.char, g.x * cellW, g.y * cellH);
      }

      // Layer 5: Settled petals with tiny dark contact shadows
      for (let i = 0; i < settledPetals.length; i++) {
        const s = settledPetals[i];
        const sx = s.x * cellW;
        const sy = s.y * cellH;
        ctx.fillStyle = theme.contactShadow;
        ctx.beginPath();
        ctx.ellipse(sx + cellW * 0.45, sy + cellH * 0.78, cellW * 0.42, 1.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = s.fillStyle;
        ctx.fillText(s.char, sx, sy);
      }

      // Layer 6: Back-to-front depth-layered ASCII tree (zLayer 0 -> 1 -> 2)
      for (let layer = 0; layer <= 2; layer++) {
        for (let i = 0; i < revealedCount; i++) {
          const n = renderNodes[i];
          if (n.zLayer !== layer) continue;

          const localWave = prefersReducedMotion
            ? 0
            : Math.sin(time * 2.1 + n.y * 0.17 + n.x * 0.08 + layer * 0.5);
          const swayOffset = (totalWind * 0.92 + localWave * 0.26 * current.windStrength) * n.sway;
          ctx.fillStyle = n.fillStyle;
          ctx.fillText(n.char, (n.x + swayOffset) * cellW, n.y * cellH);
        }
      }

      // Layer 7: Fluttering falling petals with ground proximity shadows
      for (let i = fallenPetals.length - 1; i >= 0; i--) {
        const p = fallenPetals[i];
        const flutter = Math.sin((prefersReducedMotion ? 0 : time * p.spinSpeed) + p.phase);
        if (!prefersReducedMotion) {
          p.x += (p.vx + flutter * 0.72 + totalWind * 0.52) * dt * 3.4;
          p.y += p.vy * dt * 4.0;
        }

        if (p.y >= groundRow) {
          if (settledPetals.length < 120) {
            settledPetals.push({
              x: Math.max(1, Math.min(cols - 2, Math.round(p.x))),
              y: groundRow,
              char: p.char,
              fillStyle: settledColors[Math.floor(Math.random() * settledColors.length)] ?? p.fillStyle,
            });
          }
          fallenPetals.splice(i, 1);
          continue;
        }

        const px = p.x * cellW;
        const py = p.y * cellH;
        const distToGround = groundRow - p.y;
        if (distToGround < 5) {
          const proxAlpha = (1 - distToGround / 5) * 0.35;
          ctx.fillStyle = `rgba(0,0,0,${proxAlpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(px + distToGround * 2.2, (groundRow + 0.7) * cellH, cellW * 0.45, 1.8, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = flutter > 0 ? p.litStyle : p.fillStyle;
        ctx.fillText(p.char, px, py);
      }

      // Layer 8: Subtle foreground parallax bokeh / dust motes
      for (let i = 0; i < fgMotes.length; i++) {
        const m = fgMotes[i];
        if (!prefersReducedMotion) {
          m.x += (totalWind * 14 + Math.sin(time * 0.7 + m.phase) * m.speed) * dt;
          m.y += Math.cos(time * 0.5 + m.phase) * 4 * dt;
          if (m.x < -20) m.x = width + 20;
          if (m.x > width + 20) m.x = -20;
        }
        const alpha =
          0.06 + 0.09 * (0.5 + 0.5 * Math.sin((prefersReducedMotion ? 0 : time * 1.4) + m.phase));
        ctx.fillStyle = rgbStr(theme.shaftColor, alpha);
        ctx.beginPath();
        ctx.arc(m.x + parX * 26, m.y + parY * 14, m.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle CRT glass scanline sheen only on Terminal theme
      if (theme.crtGlass) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
        for (let sy = 0; sy < height; sy += 3) {
          ctx.fillRect(0, sy, width, 1);
        }
      }
    };

    const handleResize = () => {
      rebuildScene(true);
      drawFrame(0);
    };

    const handleMouseMove = (e: MouseEvent) => {
      targetParX = (e.clientX / Math.max(1, width) - 0.5) * 2;
      targetParY = (e.clientY / Math.max(1, height) - 0.5) * 2;
      if (lastMouseX >= 0) {
        mouseSpeed = Math.min(80, mouseSpeed + Math.hypot(e.clientX - lastMouseX, e.clientY - lastMouseY) * 0.35);
      }
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    };

    const handleClickAmbient = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('button, a, input, select, textarea, [role="tab"], [role="button"], [role="dialog"]')) {
        return;
      }
      triggerGust(e.clientX / Math.max(1, width), 1.45);
    };

    rebuildScene(false);
    drawFrame(0);

    window.addEventListener('resize', handleResize);
    if (!prefersReducedMotion) {
      window.addEventListener('mousemove', handleMouseMove, { passive: true });
      window.addEventListener('mousedown', handleClickAmbient);
      const tick = (now: number) => {
        rafId = window.requestAnimationFrame(tick);
        if (document.hidden) return;
        const elapsed = now - lastDrawTime;
        if (elapsed < FRAME_INTERVAL_MS) return;
        const dt = Math.min(0.06, Math.max(0.001, elapsed / 1000));
        lastDrawTime = now;
        drawFrame(dt);
      };
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mousedown', handleClickAmbient);
      if (rafId) window.cancelAnimationFrame(rafId);
      triggerGustFnRef.current = null;
    };
  }, [preset?.seed, preset?.species, preset?.theme]);

  const theme = GARDEN_THEMES[preset?.theme ?? 'sakura'] ?? GARDEN_THEMES.sakura;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden"
      style={{ backgroundColor: theme.bg }}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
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
  );
};
