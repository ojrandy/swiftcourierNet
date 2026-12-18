// Tests for customer review rules (src/shared/reviews.ts, CONTENT.md §14).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  publicDisplayName,
  ratingWord,
  REVIEW_MESSAGES,
  summarizeRatings,
  validateReviewSubmission,
} from '../src/shared/reviews.ts';

const NOW = new Date('2026-12-13T12:00:00Z');
const valid = {
  rating: 4,
  title: '  Good  service ',
  body: 'The parcel arrived on time and the tracking updated at every step of the way.',
  name: 'amara  okafor',
  email: 'amara@example.com',
  countryCode: 'ng',
  service: 'priority express courier',
  experienceDate: '2026-12-01',
  trackingNumber: 'sc 7k2-m9p',
  consent: true,
};

test('publicDisplayName: first name + last initial', () => {
  assert.equal(publicDisplayName('amara okafor'), 'Amara O.');
  assert.equal(publicDisplayName('  Jean  Paul  Sartre '), 'Jean S.');
  assert.equal(publicDisplayName('Priya'), 'Priya');
  assert.equal(publicDisplayName('   '), '');
});

test('validateReviewSubmission: accepts and normalises a valid review', () => {
  const r = validateReviewSubmission(valid, NOW);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.value.title, 'Good service');
  assert.equal(r.value.displayName, 'Amara O.');
  assert.equal(r.value.countryCode, 'NG');
  assert.equal(r.value.service, 'Priority Express Courier');
  assert.equal(r.value.trackingNumber, 'SC7K2M9P');
});

test('validateReviewSubmission: optional fields may be empty', () => {
  const r = validateReviewSubmission({ ...valid, service: '', experienceDate: '', trackingNumber: '' }, NOW);
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.value.service, null);
    assert.equal(r.value.experienceDate, null);
    assert.equal(r.value.trackingNumber, null);
  }
});

test('validateReviewSubmission: reports each invalid field with the CONTENT §14.5 message', () => {
  const r = validateReviewSubmission({
    rating: 6, title: ' ', body: 'too short', name: 'A', email: 'nope', countryCode: 'XX',
    service: 'Teleport', experienceDate: '2026-12-20', trackingNumber: 'AB123', consent: 'yes',
  }, NOW);
  assert.equal(r.ok, false);
  if (r.ok) return;
  for (const field of ['rating', 'title', 'body', 'name', 'email', 'countryCode', 'service', 'experienceDate', 'trackingNumber', 'consent'] as const) {
    assert.equal(r.fieldErrors[field], REVIEW_MESSAGES[field], field);
  }
});

test('validateReviewSubmission: tomorrow is allowed (time zones), later is not', () => {
  assert.ok(validateReviewSubmission({ ...valid, experienceDate: '2026-12-14' }, NOW).ok);
  assert.equal(validateReviewSubmission({ ...valid, experienceDate: '2026-12-15' }, NOW).ok, false);
  assert.equal(validateReviewSubmission({ ...valid, experienceDate: '2026-02-30' }, NOW).ok, false);
  assert.equal(validateReviewSubmission({ ...valid, experienceDate: '1999-12-31' }, NOW).ok, false);
});

test('validateReviewSubmission: keeps paragraph breaks, caps the length', () => {
  const r = validateReviewSubmission({ ...valid, body: `First paragraph is long enough here.\r\n\r\n\r\n\r\nSecond ${'x'.repeat(3000)}` }, NOW);
  assert.ok(r.ok);
  if (r.ok) {
    assert.ok(r.value.body.startsWith('First paragraph is long enough here.\n\nSecond'));
    assert.equal(r.value.body.length, 2000);
  }
});

test('summarizeRatings and ratingWord', () => {
  const s = summarizeRatings([5, 5, 4, 5, 3]);
  assert.deepEqual(s, { count: 5, average: 4.4, counts: [0, 0, 1, 1, 3] });
  assert.deepEqual(summarizeRatings([]), { count: 0, average: 0, counts: [0, 0, 0, 0, 0] });
  assert.equal(ratingWord(4.4), 'Good');
  assert.equal(ratingWord(4.5), 'Excellent');
  assert.equal(ratingWord(1.2), 'Very poor');
});
