import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeActiveMilestoneIndex,
  computeHeaderCollapse,
  computeHeroDepthTransform,
  computeRowStaggerDelay,
  computeScrollParallaxOffsets,
  computeScrollProgress,
  computeScrollVelocityWind,
  lerpDamped,
} from './scrollPhysics';

test('computeScrollProgress clamps cleanly and handles zero-scroll documents', () => {
  assert.equal(computeScrollProgress(0, 800, 900), 0);
  assert.equal(computeScrollProgress(-40, 2000, 800), 0);
  assert.equal(computeScrollProgress(600, 2000, 800), 0.5);
  assert.equal(computeScrollProgress(1600, 2000, 800), 1);
});

test('computeHeaderCollapse eases smoothly from 0 to 1 over threshold', () => {
  assert.equal(computeHeaderCollapse(0), 0);
  const mid = computeHeaderCollapse(44, 88);
  assert.ok(mid > 0.5 && mid < 1, `expected ease-out mid > 0.5, got ${mid}`);
  assert.equal(computeHeaderCollapse(200, 88), 1);
});

test('lerpDamped is frame-rate independent and converges monotonically', () => {
  const step1 = lerpDamped(0, 100, 8, 0.016);
  const step2 = lerpDamped(step1, 100, 8, 0.016);
  const bigStep = lerpDamped(0, 100, 8, 0.032);
  assert.ok(Math.abs(step2 - bigStep) < 1e-6);
  assert.ok(step1 > 0 && step1 < 100);
});

test('computeScrollVelocityWind ignores jitter and bounds strong scrolls', () => {
  assert.equal(computeScrollVelocityWind(0.5, 0.016), 0);
  const mildDown = computeScrollVelocityWind(24, 0.016);
  const wildDown = computeScrollVelocityWind(500, 0.016);
  const wildUp = computeScrollVelocityWind(-500, 0.016);
  assert.ok(mildDown > 0 && mildDown < wildDown);
  assert.ok(wildDown <= 1.65);
  assert.ok(wildUp >= -1.65 && wildUp < 0);
});

test('computeScrollParallaxOffsets creates strict depth separation and saturates softly', () => {
  const top = computeScrollParallaxOffsets(0, 900);
  assert.equal(top.skyY, 0);
  assert.deepEqual(top.treeLayerY, [0, 0, 0]);
  assert.equal(top.moteY, 0);

  const mid = computeScrollParallaxOffsets(600, 900);
  assert.ok(mid.groundY > mid.treeLayerY[0]);
  assert.ok(mid.treeLayerY[0] > mid.treeLayerY[1]);
  assert.ok(mid.treeLayerY[1] > mid.treeLayerY[2]);
  assert.ok(mid.treeLayerY[2] > mid.moteY);
  assert.ok(mid.shaftX > 0);

  // Very deep scroll saturates instead of pushing garden out of viewport
  const deep = computeScrollParallaxOffsets(12000, 900);
  assert.ok(deep.treeLayerY[2] > -70);
  assert.ok(deep.moteY > -120);
});

test('computeHeroDepthTransform produces subtle compositor recession', () => {
  const start = computeHeroDepthTransform(0);
  assert.deepEqual(start, { y: 0, scale: 1, opacity: 1 });
  const end = computeHeroDepthTransform(600);
  assert.equal(end.y, 28);
  assert.ok(end.scale >= 0.96 && end.scale < 1);
  assert.ok(end.opacity >= 0.75 && end.opacity < 1);
});

test('computeRowStaggerDelay produces diagonal wave capped tightly', () => {
  const d0 = computeRowStaggerDelay(0, 5);
  const d1 = computeRowStaggerDelay(1, 5);
  const d4 = computeRowStaggerDelay(4, 5);
  const d15 = computeRowStaggerDelay(15, 5);
  assert.equal(d0, 0);
  assert.ok(d1 > d0 && d4 > d1);
  assert.ok(d4 <= 0.16 && d15 <= 0.16);
});

test('computeActiveMilestoneIndex maps scroll progress across milestones', () => {
  assert.equal(computeActiveMilestoneIndex(0, 5), 0);
  assert.equal(computeActiveMilestoneIndex(0.25, 5), 1);
  assert.equal(computeActiveMilestoneIndex(0.99, 5), 4);
  assert.equal(computeActiveMilestoneIndex(1.2, 5), 4);
  assert.equal(computeActiveMilestoneIndex(0.5, 1), 0);
});
