// Deterministic parts of Snappy: the rules baseline, the comparison/ranking engine,
// and human overrides. The AI (lib/ai.js) only *reads* listings and returns structured
// fields; all arithmetic and every ranking/flagging decision happens here in plain code.
import { tierForSection } from './data.js';

const round2 = (n) => Math.round(n * 100) / 100;

// ---------- Rules baseline (conventional software, no AI) ----------
export function enrichWithRules(listing) {
  const text = `${listing.section} ${listing.notes ?? ''}`;
  const isTicket = !/parking|no event entry/i.test(text);

  let tier = 'UNKNOWN';
  if (/\bGA\b|\bfloor\b/i.test(listing.section)) tier = 'FLOOR_GA';
  else {
    const m = listing.section.match(/\b(\d{3})\b/);
    if (m) tier = tierForSection(Number(m[1]));
  }

  let adjacent = 'unknown';
  if (listing.seatsTogether === true) adjacent = 'yes';
  else if (/not together/i.test(text)) adjacent = 'no';
  else if (/together/i.test(text)) adjacent = 'yes';

  let feesStatus = 'unverified';
  let perTicketFees = 0;
  let perOrderFees = 0;
  if (Array.isArray(listing.fees)) {
    feesStatus = 'verified';
    for (const f of listing.fees) f.perOrder ? (perOrderFees += f.amount) : (perTicketFees += f.amount);
  } else if (listing.feeText) {
    if (/includ/i.test(listing.feeText) && !/exclud/i.test(listing.feeText)) feesStatus = 'included';
    else {
      // Simple rule: add up every dollar amount in the fee text and treat it as per-ticket.
      const amounts = [...listing.feeText.matchAll(/\$\s?(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
      if (amounts.length) {
        feesStatus = 'verified';
        perTicketFees = amounts.reduce((a, b) => a + b, 0);
      }
    }
  }

  return {
    id: listing.id, source: 'rules', isTicket, tier,
    obstructed: /obstruct|limited view/i.test(text),
    adjacent, feesStatus, perTicketFees: round2(perTicketFees), perTicketPercent: 0,
    perOrderFees: round2(perOrderFees), confidence: 'n/a',
    reason: 'Keyword and section-number rules',
  };
}

// The answer key expressed as an enrichment, used to compute *expected* results.
export function enrichFromTruth(listing) {
  const t = listing.truth;
  // Express the true all-in as per-ticket fees on top of the base price for qty=2 (the eval quantity).
  const perTicketFees = t.allIn == null ? 0 : round2(t.allIn - listing.price);
  return {
    id: listing.id, source: 'truth', isTicket: t.isTicket, tier: t.tier, obstructed: !!t.obstructed,
    adjacent: t.adjacent, feesStatus: t.feesStatus, perTicketFees, perTicketPercent: 0, perOrderFees: 0,
    confidence: 'high', reason: 'Answer key',
  };
}

// ---------- Human review overrides ----------
export function applyOverrides(enriched, overrides = {}) {
  return enriched.map((e) => {
    const o = overrides[e.id];
    if (!o) return e;
    const { reviewer, at, note, ...fields } = o;
    return { ...e, ...fields, confidence: fields.confidence ?? 'high', source: `${e.source}+human`, reason: `Human review by ${reviewer ?? 'team'}${note ? `: ${note}` : ''}` };
  });
}

// ---------- Comparison engine ----------
export function allInPerTicket(listing, e, qty) {
  if (e.feesStatus === 'unverified') return null;
  if (e.feesStatus === 'included') return round2(listing.price);
  return round2(listing.price * (1 + (e.perTicketPercent || 0) / 100) + e.perTicketFees + e.perOrderFees / qty);
}

/**
 * query: { qty: number, budget: number|null (all-in per ticket), tiers: string[] (empty = any), needTogether: boolean }
 * returns { ranked, needsCheck, excluded } — ranked items are the only ones Snappy presents as comparable.
 */
export function compare(listings, enrichedList, query) {
  const qty = Math.max(1, Number(query.qty) || 1);
  const budget = query.budget == null || query.budget === '' ? null : Number(query.budget);
  const tiers = query.tiers ?? [];
  const byId = Object.fromEntries(enrichedList.map((e) => [e.id, e]));
  const ranked = [], needsCheck = [], excluded = [];

  for (const l of listings) {
    const e = byId[l.id];
    if (!e) { needsCheck.push({ listing: l, e: null, allIn: null, flags: ['Not analysed'] }); continue; }
    const allIn = allInPerTicket(l, e, qty);
    const item = { listing: l, e, allIn, orderTotal: allIn == null ? null : round2(allIn * qty), flags: [] };

    if (!e.isTicket) { excluded.push({ ...item, reason: 'Not a concert ticket' }); continue; }
    if (l.qty < qty) { excluded.push({ ...item, reason: `Only ${l.qty} available` }); continue; }
    if (query.needTogether && e.adjacent === 'no') { excluded.push({ ...item, reason: 'Seats are not together' }); continue; }
    if (tiers.length && e.tier !== 'UNKNOWN' && !tiers.includes(e.tier)) { excluded.push({ ...item, reason: 'Outside chosen seating' }); continue; }
    const priceFloor = allIn ?? l.price;
    if (budget != null && priceFloor > budget) {
      excluded.push({ ...item, reason: allIn == null ? `Base price alone ($${l.price}) is over budget` : `Over budget ($${allIn.toFixed(2)} all-in)` });
      continue;
    }

    if (e.obstructed) item.flags.push('Obstructed or limited view');
    if (e.feesStatus === 'unverified') item.flags.push('Fees not verifiable — check at seller');
    if (e.tier === 'UNKNOWN') item.flags.push('Seat tier unclear');
    if (e.confidence === 'low') item.flags.push('Low AI confidence');
    if (query.needTogether && e.adjacent === 'unknown') item.flags.push('Not confirmed seats are together');

    const blocking = e.feesStatus === 'unverified' || e.tier === 'UNKNOWN' || e.confidence === 'low' || (query.needTogether && e.adjacent === 'unknown');
    (blocking ? needsCheck : ranked).push(item);
  }
  ranked.sort((a, b) => a.allIn - b.allIn);
  return { ranked, needsCheck, excluded, query: { qty, budget, tiers, needTogether: !!query.needTogether } };
}
