// Deterministic unit tests (no API key needed): npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LISTINGS, publicListing, tierForSection } from '../lib/data.js';
import { compare, enrichWithRules, enrichFromTruth, applyOverrides, allInPerTicket } from '../lib/engine.js';
import { expectedFor, harmfulErrors } from '../lib/scoring.js';

const PUBLIC = LISTINGS.map(publicListing);
const TRUTH = LISTINGS.map(enrichFromTruth);

test('answer key all-in prices are internally consistent', () => {
  for (const l of LISTINGS) {
    if (l.truth.allIn == null || !l.fees) continue;
    const e = enrichWithRules(publicListing(l));
    assert.equal(allInPerTicket(l, e, 2), l.truth.allIn, l.id);
  }
});

test('answer key never leaks to engines', () => {
  for (const l of PUBLIC) assert.equal('truth' in l, false);
});

test('section map', () => {
  assert.equal(tierForSection(103), 'LOWER_CENTER');
  assert.equal(tierForSection(108), 'LOWER_SIDE');
  assert.equal(tierForSection(214), 'CLUB');
  assert.equal(tierForSection(403), 'UPPER_CENTER');
  assert.equal(tierForSection(999), 'UNKNOWN');
});

test('expected results never contain harmful errors', () => {
  const q = { qty: 2, budget: 150, tiers: [], needTogether: true };
  assert.deepEqual(harmfulErrors(expectedFor(q), q), []);
});

test('unverified fees are never ranked', () => {
  const r = compare(PUBLIC, TRUTH, { qty: 2, budget: null, tiers: ['FLOOR_GA'], needTogether: false });
  assert.ok(r.needsCheck.some((i) => i.listing.id === 'L08'));
  assert.ok(!r.ranked.some((i) => i.listing.id === 'L08'));
});

test('budget boundary is inclusive', () => {
  const r = compare(PUBLIC, TRUTH, { qty: 2, budget: 150, tiers: ['CLUB'], needTogether: true });
  assert.deepEqual(r.ranked.map((i) => i.listing.id), ['L15']);
});

test('non-tickets and non-adjacent seats are excluded', () => {
  const r = compare(PUBLIC, TRUTH, { qty: 2, budget: 200, tiers: [], needTogether: true });
  const excluded = Object.fromEntries(r.excluded.map((i) => [i.listing.id, i.reason]));
  assert.equal(excluded.L13, 'Not a concert ticket');
  assert.equal(excluded.L09, 'Seats are not together');
});

test('quantity above availability is excluded', () => {
  const r = compare(PUBLIC, TRUTH, { qty: 5, budget: null, tiers: [], needTogether: false });
  assert.deepEqual(r.ranked.map((i) => i.listing.id).sort(), ['L04', 'L07']);
});

test('human override corrects a tier and lifts it out of review', () => {
  const rules = PUBLIC.map(enrichWithRules);
  const before = compare(PUBLIC, rules, { qty: 2, budget: 145, tiers: ['LOWER_CENTER'], needTogether: true });
  assert.ok(before.needsCheck.some((i) => i.listing.id === 'L10'));
  const fixed = applyOverrides(rules, { L10: { tier: 'LOWER_CENTER', confidence: 'high', reviewer: 'test' } });
  const after = compare(PUBLIC, fixed, { qty: 2, budget: 145, tiers: ['LOWER_CENTER'], needTogether: true });
  assert.ok(after.ranked.some((i) => i.listing.id === 'L10'));
});

test('a fan report sends a listing back to review', () => {
  const flagged = applyOverrides(TRUTH, { L07: { confidence: 'low', reviewer: 'fan report' } });
  const r = compare(PUBLIC, flagged, { qty: 2, budget: 130, tiers: ['FLOOR_GA'], needTogether: true });
  assert.ok(r.needsCheck.some((i) => i.listing.id === 'L07'));
});
