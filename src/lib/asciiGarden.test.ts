import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GARDEN_SPECIES_ORDER,
  GARDEN_THEME_ORDER,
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
} from './asciiGarden';

test('color helpers convert, mix, and format RGB tuples accurately', () => {
  assert.deepEqual(hexToRgb('#FAF9F6'), [250, 249, 246]);
  assert.deepEqual(hexToRgb('#000000'), [0, 0, 0]);
  assert.deepEqual(mixRgb([0, 0, 0], [200, 100, 50], 0.5), [100, 50, 25]);
  assert.deepEqual(mixRgb([10, 20, 30], [40, 50, 60], -2), [10, 20, 30]);
  assert.deepEqual(mixRgb([10, 20, 30], [40, 50, 60], 5), [40, 50, 60]);
  assert.equal(rgbStr([12, 34, 56]), 'rgb(12,34,56)');
  assert.equal(rgbStr([12, 34, 56], 0.5), 'rgba(12,34,56,0.500)');
});

test('mulberry32 PRNG is deterministic for a given seed and stays within [0, 1)', () => {
  const a = mulberry32(424242);
  const b = mulberry32(424242);
  const seqA = Array.from({ length: 12 }, () => a());
  const seqB = Array.from({ length: 12 }, () => b());

  assert.deepEqual(seqA, seqB);
  for (const v of seqA) {
    assert.ok(v >= 0 && v < 1, `PRNG value out of bounds: ${v}`);
  }
});

test('buildDailyGardenPreset is deterministic per UTC date and applies valid overrides', () => {
  const day = new Date('2026-12-19T12:00:00.000Z');
  const p1 = buildDailyGardenPreset({ date: day });
  const p2 = buildDailyGardenPreset({ date: new Date('2026-12-19T23:59:59.000Z') });

  assert.deepEqual(p1, p2);
  assert.ok(p1.seed >= 100000 && p1.seed <= 999999);
  assert.equal(p1.theme, 'sakura');
  assert.equal(p1.themeName, 'Sakura Dusk');
  assert.equal(p1.availableSpecies.length, GARDEN_SPECIES_ORDER.length);
  assert.equal(p1.availableThemes.length, GARDEN_THEME_ORDER.length);

  const override = buildDailyGardenPreset({
    date: day,
    species: 'willow',
    seed: 555666,
    theme: 'matcha',
  });
  assert.equal(override.species, 'willow');
  assert.equal(override.speciesName, 'Weeping Willow');
  assert.equal(override.seed, 555666);
  assert.equal(override.theme, 'matcha');
  assert.equal(override.themeName, 'Matcha Paper');
});

test('buildGroundCells stays within grid bounds and populates groundRow deterministically', () => {
  const cellsA = buildGroundCells(60, 30, 27, 123456);
  const cellsB = buildGroundCells(60, 30, 27, 123456);

  assert.deepEqual(cellsA, cellsB);
  assert.ok(cellsA.length > 0);
  for (const cell of cellsA) {
    assert.ok(cell.x >= 0 && cell.x < 60);
    assert.ok(cell.y === 27 || cell.y === 28);
    assert.ok(cell.char.trim().length === 1);
  }
});

test('buildSkyParticles and buildForegroundMotes generate deterministic bounded atmospheric layers', () => {
  const skyA = buildSkyParticles(90, 40, 35, 987654);
  const skyB = buildSkyParticles(90, 40, 35, 987654);
  assert.deepEqual(skyA, skyB);
  assert.ok(skyA.length >= 10 && skyA.length <= 34);
  for (const p of skyA) {
    assert.ok(p.x >= 0 && p.x <= 90);
    assert.ok(p.y >= 0 && p.y <= 35);
    assert.ok(p.char.length === 1);
  }

  const motesA = buildForegroundMotes(1440, 900, 987654);
  const motesB = buildForegroundMotes(1440, 900, 987654);
  assert.deepEqual(motesA, motesB);
  assert.equal(motesA.length, 12);
  for (const m of motesA) {
    assert.ok(m.x >= 0 && m.x <= 1440);
    assert.ok(m.y >= 0 && m.y <= 900);
    assert.ok(m.r > 0);
  }
});

test('buildAsciiTreeNodes generates sorted, bounded trunk/branch/leaf nodes for every species', () => {
  const rank: Record<string, number> = { trunk: 0, branch: 1, leaf: 2 };

  for (const speciesId of GARDEN_SPECIES_ORDER) {
    const built = buildAsciiTreeNodes({
      seed: 246810,
      speciesId,
      cols: 100,
      rows: 42,
      groundRow: 38,
      rootX: 50,
    });

    assert.ok(built.treeHeight >= 12);
    assert.ok(built.nodes.length > 40, `Expected substantial nodes for ${speciesId}`);

    let hasTrunk = false;
    let hasLeaf = false;
    for (let i = 0; i < built.nodes.length; i++) {
      const n = built.nodes[i];
      if (n.type === 'trunk') hasTrunk = true;
      if (n.type === 'leaf') hasLeaf = true;

      assert.ok(n.x >= 1 && n.x < 99, `x out of bounds for ${speciesId}: ${n.x}`);
      assert.ok(n.y >= 1 && n.y <= 38, `y out of bounds for ${speciesId}: ${n.y}`);
      assert.ok(n.ao >= 0.18 && n.ao <= 1);
      assert.ok(n.lit >= 0 && n.lit <= 1);

      if (i > 0) {
        const prev = built.nodes[i - 1];
        assert.ok(
          rank[prev.type] <= rank[n.type],
          `Nodes must be ordered trunk -> branch -> leaf for ${speciesId}`
        );
      }
    }

    assert.ok(hasTrunk, `Missing trunk for ${speciesId}`);
    assert.ok(hasLeaf, `Missing foliage for ${speciesId}`);
  }
});

test('fastSin LUT matches Math.sin accurately across positive and negative angles', () => {
  for (let i = -32; i <= 32; i++) {
    const rad = i * 0.37;
    const err = Math.abs(fastSin(rad) - Math.sin(rad));
    assert.ok(err < 0.03, `fastSin error too large at ${rad}: ${err}`);
  }
});

test('buildAlphaLut generates quantized RGBA lookup entries spanning [0, 1]', () => {
  const lut = buildAlphaLut([255, 200, 150], 11);
  assert.equal(lut.length, 11);
  assert.equal(lut[0], 'rgba(255,200,150,0.000)');
  assert.equal(lut[5], 'rgba(255,200,150,0.500)');
  assert.equal(lut[10], 'rgb(255,200,150)');
});
