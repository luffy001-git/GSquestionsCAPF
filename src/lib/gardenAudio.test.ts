import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BACKGROUND_MUSIC_TARGET_VOLUME,
  BACKGROUND_MUSIC_URL,
  GardenSoundEngine,
  computeFadeStep,
  resolveGardenAudioUrl,
} from './gardenAudio';

test('background music points directly to the uploaded local instrumental MP3 with gentle target volume', () => {
  assert.equal(BACKGROUND_MUSIC_URL, '/audio/calm-garden.mp3');
  assert.equal(resolveGardenAudioUrl('/'), '/audio/calm-garden.mp3');
  assert.equal(resolveGardenAudioUrl('/Knowmetry/'), '/Knowmetry/audio/calm-garden.mp3');
  assert.equal(resolveGardenAudioUrl('/Knowmetry'), '/Knowmetry/audio/calm-garden.mp3');
  assert.equal(resolveGardenAudioUrl('Knowmetry/'), '/Knowmetry/audio/calm-garden.mp3');
  assert.equal(resolveGardenAudioUrl('//'), '/audio/calm-garden.mp3');
  assert.equal(resolveGardenAudioUrl(''), '/audio/calm-garden.mp3');
  assert.ok(BACKGROUND_MUSIC_TARGET_VOLUME > 0 && BACKGROUND_MUSIC_TARGET_VOLUME <= 0.6);
});

test('computeFadeStep moves smoothly without overshooting or returning NaN', () => {
  const up = computeFadeStep(0, 0.45, 90, 900);
  assert.ok(up > 0 && up < 0.45);
  assert.equal(computeFadeStep(0.44, 0.45, 90, 900), 0.45);

  const down = computeFadeStep(0.45, 0, 80, 400);
  assert.ok(down > 0 && down < 0.45);
  assert.equal(computeFadeStep(0.05, 0, 80, 400), 0);

  assert.equal(computeFadeStep(Number.NaN, 0.4, 50, 500), 0.1);
});

test('GardenSoundEngine cleanly toggles and no-ops synthetic wind/chime methods in headless environments', () => {
  const engine = new GardenSoundEngine();
  assert.equal(engine.isEnabled(), false);

  // Synthetic hooks must remain silent no-ops
  assert.doesNotThrow(() => {
    engine.setThemeAudio('hirajoshi', 146.83);
    engine.updateWind(2.0, 50);
    engine.playBloomChime(0.5, 0.2);
    engine.playGustWhoosh(0.1);
  });

  assert.equal(engine.toggle('hirajoshi', 146.83), true);
  assert.equal(engine.isEnabled(), true);
  assert.equal(engine.toggle('hirajoshi', 146.83), false);
  assert.equal(engine.isEnabled(), false);
  assert.doesNotThrow(() => engine.dispose());
});

test('GardenSoundEngine subscribe stays in sync across rapid toggles and dispose', () => {
  const engine = new GardenSoundEngine();
  const seen: boolean[] = [];
  const unsubscribe = engine.subscribe((enabled) => seen.push(enabled));

  assert.deepEqual(seen, [false]);
  assert.equal(engine.toggle(), true);
  assert.equal(engine.toggle(), false);
  assert.equal(engine.toggle(), true);
  assert.deepEqual(seen, [false, true, false, true]);

  engine.dispose();
  assert.equal(engine.isEnabled(), false);
  assert.deepEqual(seen, [false, true, false, true, false]);

  unsubscribe();
  assert.equal(engine.toggle(), true);
  assert.deepEqual(seen, [false, true, false, true, false]);
  engine.dispose();
});

