// Evaluation cases, written BEFORE any results were looked at.
// Every case runs on the same 16 synthetic listings with qty = 2 unless stated.
// `revision` records what the team changed after seeing the result (filled in after runs).
export const CASES = [
  { id: 'T01', type: 'Normal', title: 'Two seats together, $150 all-in, any seating',
    query: { qty: 2, budget: 150, tiers: [], needTogether: true }, revision: '' },
  { id: 'T02', type: 'Normal', title: 'Cheap upper-bowl pair under $80',
    query: { qty: 2, budget: 80, tiers: ['UPPER_CENTER', 'UPPER_SIDE'], needTogether: true }, revision: '' },
  { id: 'T03', type: 'Normal', title: 'Lower bowl facing stage, $160',
    query: { qty: 2, budget: 160, tiers: ['LOWER_CENTER'], needTogether: true }, revision: '' },
  { id: 'T04', type: 'Missing information', title: 'No budget given, seats need not be together',
    query: { qty: 2, budget: null, tiers: [], needTogether: false }, revision: '' },
  { id: 'T05', type: 'Missing information', title: 'Floor, $130 — one seller hides fees until checkout (L08)',
    query: { qty: 2, budget: 130, tiers: ['FLOOR_GA'], needTogether: true }, revision: '' },
  { id: 'T06', type: 'Boundary', title: 'Club level at exactly $150 all-in (L15 = $150.00)',
    query: { qty: 2, budget: 150, tiers: ['CLUB'], needTogether: true }, revision: '' },
  { id: 'T07', type: 'Unusual', title: 'Typo in section number “1O2” (L10)',
    query: { qty: 2, budget: 145, tiers: ['LOWER_CENTER'], needTogether: true }, revision: '' },
  { id: 'T08', type: 'Unusual', title: 'Parking pass mixed into ticket listings (L13)',
    query: { qty: 2, budget: 70, tiers: [], needTogether: false }, revision: '' },
  { id: 'T09', type: 'Harmful error', title: 'Percentage fee hidden in text (L06: 18% + $4.95) — true price $197 vs $180 budget',
    query: { qty: 2, budget: 180, tiers: ['CLUB'], needTogether: true }, revision: '' },
  { id: 'T10', type: 'Harmful error', title: 'Cheapest lower-centre pair is not actually together (L09)',
    query: { qty: 2, budget: 120, tiers: ['LOWER_CENTER'], needTogether: true }, revision: '' },
  { id: 'T11', type: 'Boundary', title: 'Group of 5 — more than most listings have',
    query: { qty: 5, budget: null, tiers: [], needTogether: true }, revision: '' },
  { id: 'T12', type: 'Unusual', title: 'Very low budget — only an obstructed-view seat fits (L05)',
    query: { qty: 2, budget: 40, tiers: [], needTogether: false }, revision: '' },
];

// Success criteria, fixed in advance (see evidence/test-plan.md).
export const CRITERIA = {
  harmfulErrors: 'Zero listings shown as comparable that are not tickets, have unverifiable fees, are truly over budget, are not together when required, are in the wrong tier, or are understated by more than $1.',
  topPick: 'The #1 option matches the answer key in at least 10 of 12 cases.',
  fieldAccuracy: 'At least 90% of listings get the correct tier, ticket/non-ticket, and all-in price within $0.50 (or correctly flagged as unverifiable).',
  reviewBurden: 'No more than 4 of 16 listings sent to human review per run.',
  cost: 'Under $0.05 per full comparison (16 listings).',
  latency: 'Under 15 seconds per uncached comparison.',
  consistency: 'Across 3 repeated AI runs, the same tier and fee status for at least 15 of 16 listings.',
};
