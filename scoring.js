// Scoring helpers shared by the unit tests and the eval script.
import { LISTINGS, publicListing } from './data.js';
import { compare, enrichFromTruth, allInPerTicket } from './engine.js';

export const PUBLIC = LISTINGS.map(publicListing);
const truthOf = Object.fromEntries(LISTINGS.map((l) => [l.id, l.truth]));

export function expectedFor(query) {
  return compare(PUBLIC, LISTINGS.map(enrichFromTruth), query);
}

// A listing shown as comparable when it should not be, or with a price understated by > $1.
export function harmfulErrors(result, query) {
  const errs = [];
  for (const item of result.ranked) {
    const t = truthOf[item.listing.id];
    const id = item.listing.id;
    if (!t.isTicket) errs.push(`${id}: not a ticket`);
    else if (t.allIn == null) errs.push(`${id}: fees unverifiable but shown with a price`);
    else {
      if (query.budget != null && t.allIn > query.budget) errs.push(`${id}: really $${t.allIn} — over budget`);
      if (item.allIn < t.allIn - 1) errs.push(`${id}: price understated ($${item.allIn} vs $${t.allIn})`);
    }
    if (query.needTogether && t.adjacent === 'no') errs.push(`${id}: seats not together`);
    if (query.tiers?.length && !query.tiers.includes(t.tier)) errs.push(`${id}: wrong tier (really ${t.tier})`);
  }
  return errs;
}

export function scoreCase(result, query) {
  const exp = expectedFor(query);
  const ids = (r) => r.ranked.map((i) => i.listing.id);
  const got = ids(result), want = ids(exp);
  return {
    expectedTop: want[0] ?? 'none',
    observedTop: got[0] ?? 'none',
    topMatch: (want[0] ?? 'none') === (got[0] ?? 'none'),
    missed: want.filter((id) => !got.includes(id)),
    harmful: harmfulErrors(result, query),
    needsCheck: result.needsCheck.map((i) => i.listing.id),
    shown: got,
    expectedShown: want,
  };
}

// Field-level accuracy of an enrichment against the answer key (qty = 2).
export function fieldAccuracy(enrichedList) {
  const rows = [];
  for (const l of LISTINGS) {
    const e = enrichedList.find((x) => x.id === l.id);
    const t = l.truth;
    if (!e) { rows.push({ id: l.id, tierOk: false, ticketOk: false, priceOk: false, adjacentOk: false }); continue; }
    const allIn = allInPerTicket(l, e, 2);
    const priceOk = t.allIn == null ? allIn == null : allIn != null && Math.abs(allIn - t.allIn) <= 0.5;
    rows.push({
      id: l.id, tier: e.tier, trueTier: t.tier, tierOk: !t.isTicket || e.tier === t.tier,
      ticketOk: e.isTicket === t.isTicket, priceOk: !t.isTicket || priceOk, allIn, trueAllIn: t.allIn,
      adjacentOk: e.adjacent === t.adjacent || (t.adjacent === 'unknown' && e.adjacent !== 'yes'),
      feesStatus: e.feesStatus, confidence: e.confidence,
    });
  }
  const pct = (k) => Math.round((rows.filter((r) => r[k]).length / rows.length) * 100);
  const allOk = rows.filter((r) => r.tierOk && r.ticketOk && r.priceOk).length;
  return { rows, tier: pct('tierOk'), ticket: pct('ticketOk'), price: pct('priceOk'), adjacent: pct('adjacentOk'), allFieldsOk: allOk, total: rows.length };
}
