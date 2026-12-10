import test from 'node:test';
import assert from 'node:assert/strict';
import { getTerraceHeight, getTerraceTier, LANDMARKS, TIER_HEIGHTS, WATER_LEVEL } from './terrainMath';
import {
  evaluateFilmTimeline,
  FILM_ACTS,
  FILM_DURATION,
  getActAtTime,
  quantizeFilmTime,
  volumePreservingSquash,
} from './choreography';

test('terrain height accurately maps all terraced tiers and water boundary', () => {
  assert.equal(getTerraceHeight(LANDMARKS.berryTree.x, LANDMARKS.berryTree.z), TIER_HEIGHTS.orchard);
  assert.equal(getTerraceHeight(LANDMARKS.cottage.x, LANDMARKS.cottage.z), TIER_HEIGHTS.village);
  assert.equal(getTerraceHeight(LANDMARKS.berryCart.x, LANDMARKS.berryCart.z), TIER_HEIGHTS.lower);
  assert.equal(getTerraceHeight(9.4, 1.8), TIER_HEIGHTS.beach);
  assert.equal(getTerraceHeight(30, 30), WATER_LEVEL);

  assert.equal(getTerraceTier(LANDMARKS.berryTree.x, LANDMARKS.berryTree.z), 3);
  assert.equal(getTerraceTier(LANDMARKS.cottage.x, LANDMARKS.cottage.z), 2);
  assert.equal(getTerraceTier(LANDMARKS.berryCart.x, LANDMARKS.berryCart.z), 1);
  assert.equal(getTerraceTier(30, 30), -1);
});

test('ramps interpolate smoothly between adjacent terrace heights', () => {
  const rampMid12 = getTerraceHeight(1.3, 2.4);
  assert.ok(rampMid12 > TIER_HEIGHTS.lower && rampMid12 < TIER_HEIGHTS.village);

  const rampMid23 = getTerraceHeight(2.5, -1.6);
  assert.ok(rampMid23 > TIER_HEIGHTS.village && rampMid23 < TIER_HEIGHTS.orchard);
});

test('volume-preserving squash and stretch maintains constant character volume', () => {
  for (const sy of [0.55, 0.72, 1.0, 1.25, 1.45]) {
    const { squashY, squashXZ } = volumePreservingSquash(sy);
    const volume = squashY * squashXZ * squashXZ;
    assert.ok(Math.abs(volume - 1.0) < 1e-6, `Expected unit volume for sy=${sy}, got ${volume}`);
  }
});

test('24fps film time quantization steps cleanly at 1/24s intervals', () => {
  const q1 = quantizeFilmTime(1.01, 24);
  const q2 = quantizeFilmTime(1.02, 24);
  const q3 = quantizeFilmTime(1.05, 24);
  assert.equal(q1, q2);
  assert.ok(q3 > q2);
  assert.ok(Math.abs(q3 - q2 - 1 / 24) < 1e-6);

  // 60fps mode preserves continuous precision
  assert.ok(Math.abs(quantizeFilmTime(1.015, 60) - 1.015) < 1e-6);
});

test('all 6 film acts tile the 48s duration seamlessly and evaluate without NaN', () => {
  assert.equal(FILM_ACTS.length, 6);
  assert.equal(FILM_ACTS[0].startTime, 0);
  assert.equal(FILM_ACTS[FILM_ACTS.length - 1].endTime, FILM_DURATION);

  for (let i = 0; i < FILM_ACTS.length - 1; i++) {
    assert.equal(FILM_ACTS[i].endTime, FILM_ACTS[i + 1].startTime);
  }

  for (let sample = 0; sample <= 96; sample++) {
    const t = (sample / 96) * FILM_DURATION;
    const frame = evaluateFilmTimeline(t);
    assert.ok(Number.isFinite(frame.poko.position.x));
    assert.ok(Number.isFinite(frame.poko.position.y));
    assert.ok(Number.isFinite(frame.poko.position.z));
    assert.ok(Number.isFinite(frame.berry.position.y));
    assert.ok(frame.berry.position.y >= TIER_HEIGHTS.lower);
    assert.ok(frame.poko.position.y >= TIER_HEIGHTS.lower - 0.01);
  }
});

test('key slapstick narrative beats occur at expected acts', () => {
  // Act 3 anticipation crouch compresses Poko vertically
  const crouchFrame = evaluateFilmTimeline(16.2);
  assert.equal(getActAtTime(16.2).id, 'boing');
  assert.ok(crouchFrame.poko.squashY < 0.7, 'Poko should crouch deeply before jump');

  // Act 3 launch stretches Poko vertically
  const launchFrame = evaluateFilmTimeline(16.6);
  assert.ok(launchFrame.poko.squashY > 1.2, 'Poko should stretch elastically on jump');

  // Act 4 Grandpa Pip's straw hat pops into the air
  const hatPopFrame = evaluateFilmTimeline(26.7);
  assert.ok(hatPopFrame.pip.propPopY > 0.5, 'Grandpa Pip hat should pop up in surprise');

  // Act 5 & 6 Giant Berry rests safely in the Berry Cart
  const cartFrame = evaluateFilmTimeline(38.0);
  assert.equal(cartFrame.berry.inCart, true);
  assert.ok(Math.abs(cartFrame.berry.position.x - LANDMARKS.berryCart.x) < 0.05);
});
