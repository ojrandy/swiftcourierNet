// Tests for the shared tracking-ID module (BRAND_GUIDE §7). Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TRACKING_ALPHABET,
  generateTrackingId,
  normalizeTrackingInput,
  isValidTrackingId,
  parsePieceLabel,
  parseTrackingInput,
  pieceLabel
} from '../src/shared/trackingId.ts';

test('alphabet is the 32 unambiguous characters', () => {
  assert.equal(TRACKING_ALPHABET, '23456789ABCDEFGHJKLMNPQRSTUVWXYZ');
  assert.equal(new Set(TRACKING_ALPHABET).size, 32);
  for (const c of '01OI') assert.ok(!TRACKING_ALPHABET.includes(c), `${c} must be excluded`);
});

test('generateTrackingId: SC + 6 safe characters, 8 in total', () => {
  const seen = new Set<string>();
  const used = new Set<string>();
  for (let i = 0; i < 5000; i++) {
    const id = generateTrackingId();
    assert.equal(id.length, 8);
    assert.match(id, /^SC[2-9A-HJ-NP-Z]{6}$/);
    assert.ok(isValidTrackingId(id));
    seen.add(id);
    for (const c of id.slice(2)) used.add(c);
  }
  // 5000 draws from 1.07 billion: a handful of collisions at most, and every character turns up.
  assert.ok(seen.size > 4990, `too many duplicates: ${5000 - seen.size}`);
  assert.equal(used.size, 32);
});

test('normalizeTrackingInput: trim, uppercase, strip spaces and dashes', () => {
  assert.equal(normalizeTrackingInput('sc 7k2-m9p'), 'SC7K2M9P');
  assert.equal(normalizeTrackingInput('  SC7K2M9P \n'), 'SC7K2M9P');
  assert.equal(normalizeTrackingInput('s-c-7-k-2-m-9-p'), 'SC7K2M9P');
  const enDash = String.fromCharCode(0x2013); // pasted from a document
  assert.equal(normalizeTrackingInput(`SC${enDash}7K2M9P${enDash}01`), 'SC7K2M9P-01');
});

test('normalizeTrackingInput: keeps the -NN piece suffix on a full ID', () => {
  assert.equal(normalizeTrackingInput('sc7k2m9p-01'), 'SC7K2M9P-01');
  assert.equal(normalizeTrackingInput('sc 7k2-m9p - 12'), 'SC7K2M9P-12');
  assert.equal(normalizeTrackingInput('SC7K2M9P--03'), 'SC7K2M9P-03');
  // Not a full ID before the dash, so the dash is just stripped.
  assert.equal(normalizeTrackingInput('SC7K2M-99'), 'SC7K2M99');
});

test('isValidTrackingId: strict ^SC[2-9A-HJ-NP-Z]{6}$', () => {
  for (const ok of ['SC7K2M9P', 'SCQ4X8TA', 'SC222222', 'SCZZZZZZ']) assert.ok(isValidTrackingId(ok), ok);
  for (const bad of [
    '', 'SC7K2M9', 'SC7K2M9PX', 'sc7k2m9p', 'SC7K2M90', 'SC7K2M9O', 'SC7K2M91', 'SC7K2M9I',
    'AB7K2M9P', 'XY7K2M9P', 'SC 7K2M9P', 'SC7K2M9P-01', 'RTO-SC7K2M9P', 'ABC-2026-ABCDEFGH'
  ]) assert.ok(!isValidTrackingId(bad), bad);
});

test('parsePieceLabel: SCXXXXXX-NN resolves to parent and piece number', () => {
  assert.deepEqual(parsePieceLabel('SC7K2M9P-01'), { parentId: 'SC7K2M9P', piece: 1 });
  assert.deepEqual(parsePieceLabel('sc 7k2-m9p-12'), { parentId: 'SC7K2M9P', piece: 12 });
  assert.deepEqual(parsePieceLabel('SC7K2M9P02'), { parentId: 'SC7K2M9P', piece: 2 });
  assert.equal(parsePieceLabel('SC7K2M9P'), null);
  assert.equal(parsePieceLabel('SC7K2M9P-00'), null);
  assert.equal(parsePieceLabel('SC7K2M9P-1'), null);
  assert.equal(parsePieceLabel('SC7K2M9P-001'), null);
  assert.equal(parsePieceLabel('SC7K2M9P-PL01'), null);
  assert.equal(parsePieceLabel('SC7K2M90-01'), null);
});

test('parseTrackingInput: IDs and child labels resolve to the 8-character parent', () => {
  assert.deepEqual(parseTrackingInput('sc 7k2-m9p'), { trackingId: 'SC7K2M9P' });
  assert.deepEqual(parseTrackingInput('SC7K2M9P-03'), { trackingId: 'SC7K2M9P', piece: 3 });
  assert.equal(parseTrackingInput('ABC-2026-ABCD1234'), null);
  assert.equal(parseTrackingInput('hello'), null);
  assert.equal(parseTrackingInput(''), null);
});

test('pieceLabel round-trips through parsePieceLabel', () => {
  const id = generateTrackingId();
  for (const n of [1, 2, 10, 99]) {
    const label = pieceLabel(id, n);
    assert.equal(label, `${id}-${String(n).padStart(2, '0')}`);
    assert.deepEqual(parsePieceLabel(label), { parentId: id, piece: n });
  }
});

test('generateTrackingId uses the random source it is given (server passes crypto.randomInt)', async () => {
  const picks: number[] = [];
  const id = generateTrackingId((max) => { assert.equal(max, 32); picks.push(max); return picks.length - 1; });
  assert.equal(id, 'SC234567');
  assert.equal(picks.length, 6);
  const { randomInt } = await import('node:crypto');
  for (let i = 0; i < 1000; i++) assert.ok(isValidTrackingId(generateTrackingId((max) => randomInt(max))));
});
