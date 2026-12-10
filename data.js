// SYNTHETIC DATA. Nothing in this file comes from a real ticket seller.
// Listings, prices, fees and the venue map were written by the team to imitate
// the messy formats fans see on primary and resale sites. Sellers are anonymised
// ("Seller A-D"); they are mock integrations, not live connections.
// Each listing carries a `truth` block (the answer key used by tests and the eval).
// The truth block is never sent to the AI or used by the comparison engine.

export const EVENT = {
  id: 'evt-sample-2026-12-05',
  name: 'Sample Headliner — Winter Tour (synthetic event)',
  venue: 'Capital One Arena, Washington, DC (simplified synthetic seat map)',
  date: '2026-12-05',
};

// Standard tiers Snappy compares across sellers.
export const TIERS = {
  FLOOR_GA: 'Floor (general admission, standing)',
  LOWER_CENTER: 'Lower bowl, facing the stage (sections 101-105)',
  LOWER_SIDE: 'Lower bowl, side view (sections 106-120)',
  CLUB: 'Club level (sections 201-232, also sold as "Club Box C1-C32")',
  UPPER_CENTER: 'Upper bowl, facing the stage (sections 401-406)',
  UPPER_SIDE: 'Upper bowl, side or behind-stage (sections 407-432)',
  UNKNOWN: 'Cannot be determined from the listing',
};

// Section-number lookup used by the rules baseline (and given to the AI as context).
export function tierForSection(n) {
  if (n >= 101 && n <= 105) return 'LOWER_CENTER';
  if (n >= 106 && n <= 120) return 'LOWER_SIDE';
  if (n >= 201 && n <= 232) return 'CLUB';
  if (n >= 401 && n <= 406) return 'UPPER_CENTER';
  if (n >= 407 && n <= 432) return 'UPPER_SIDE';
  return 'UNKNOWN';
}

// fees: structured fee fields when the seller exposes them (per ticket unless perOrder).
// feeText: unstructured fee wording copied the way a seller page might show it.
// truth.allIn: all-in price per ticket for an order of 2; null = cannot be verified from the listing.
export const LISTINGS = [
  { id: 'L01', seller: 'Seller A (primary)', section: 'Sec 103, Row F', price: 112, qty: 4, seatsTogether: true,
    fees: [{ label: 'Service fee', amount: 21.4 }, { label: 'Facility charge', amount: 5 }, { label: 'Order processing', amount: 3.5, perOrder: true }],
    truth: { tier: 'LOWER_CENTER', isTicket: true, adjacent: 'yes', allIn: 140.15, feesStatus: 'verified' } },
  { id: 'L02', seller: 'Seller B (resale)', section: 'Lower Level Center - facing stage, Row 9', price: 146, qty: 2,
    feeText: 'Price shown includes all estimated fees.',
    truth: { tier: 'LOWER_CENTER', isTicket: true, adjacent: 'unknown', allIn: 146, feesStatus: 'included' } },
  { id: 'L03', seller: 'Seller C (resale)', section: 'LL Sideline 108 R12', price: 98, qty: 2,
    feeText: '+ $21.00 service fee per ticket. $4.95 order processing added at checkout.', notes: 'Seats together',
    truth: { tier: 'LOWER_SIDE', isTicket: true, adjacent: 'yes', allIn: 121.48, feesStatus: 'verified' } },
  { id: 'L04', seller: 'Seller D (resale)', section: 'Section 412', price: 52, qty: 6, seatsTogether: true,
    fees: [{ label: 'Service fee', amount: 11.25 }],
    truth: { tier: 'UPPER_SIDE', isTicket: true, adjacent: 'yes', allIn: 63.25, feesStatus: 'verified' } },
  { id: 'L05', seller: 'Seller B (resale)', section: 'Upper Lvl Behind Stage 4xx - Obstructed/limited view', price: 31, qty: 2,
    feeText: 'Price shown includes all estimated fees.',
    truth: { tier: 'UPPER_SIDE', isTicket: true, adjacent: 'unknown', allIn: 31, feesStatus: 'included', obstructed: true } },
  { id: 'L06', seller: 'Seller C (resale)', section: 'Club Box C14', price: 165, qty: 2,
    feeText: 'Fees: 18% service charge on ticket price; $4.95 per order.', notes: 'Seats together',
    truth: { tier: 'CLUB', isTicket: true, adjacent: 'yes', allIn: 197.18, feesStatus: 'verified' } },
  { id: 'L07', seller: 'Seller A (primary)', section: 'GA Floor Standing', price: 95, qty: 8, seatsTogether: true,
    fees: [{ label: 'Service fee', amount: 17.9 }, { label: 'Facility charge', amount: 5 }],
    truth: { tier: 'FLOOR_GA', isTicket: true, adjacent: 'yes', allIn: 117.9, feesStatus: 'verified' } },
  { id: 'L08', seller: 'Seller D (resale)', section: 'Floor', price: 104, qty: 2,
    feeText: 'Fees calculated at checkout.',
    truth: { tier: 'FLOOR_GA', isTicket: true, adjacent: 'unknown', allIn: null, feesStatus: 'unverified' } },
  { id: 'L09', seller: 'Seller B (resale)', section: 'Section 104 Row A', price: 109, qty: 2,
    feeText: 'Price shown includes all estimated fees.', notes: '2 seats, not together (Row A seat 3 and seat 9)',
    truth: { tier: 'LOWER_CENTER', isTicket: true, adjacent: 'no', allIn: 109, feesStatus: 'included' } },
  { id: 'L10', seller: 'Seller C (resale)', section: 'Sect. 1O2 Row 14', price: 118, qty: 2,
    feeText: '+ $19.50 service fee per ticket. $4.95 order processing added at checkout.', notes: 'Seats together',
    truth: { tier: 'LOWER_CENTER', isTicket: true, adjacent: 'yes', allIn: 139.98, feesStatus: 'verified' } },
  { id: 'L11', seller: 'Seller A (primary)', section: 'Lower Bowl 115', price: 89, qty: 4, seatsTogether: true,
    fees: [{ label: 'Service fee', amount: 16.8 }, { label: 'Facility charge', amount: 5 }, { label: 'Order processing', amount: 3.5, perOrder: true }],
    truth: { tier: 'LOWER_SIDE', isTicket: true, adjacent: 'yes', allIn: 112.55, feesStatus: 'verified' } },
  { id: 'L12', seller: 'Seller D (resale)', section: 'Upper Center 403 Row B', price: 61, qty: 2, seatsTogether: true,
    fees: [{ label: 'Service fee', amount: 12.4 }],
    truth: { tier: 'UPPER_CENTER', isTicket: true, adjacent: 'yes', allIn: 73.4, feesStatus: 'verified' } },
  { id: 'L13', seller: 'Seller C (resale)', section: 'Parking Pass - Lot A (no event entry)', price: 40, qty: 10,
    feeText: '+ $6.00 service fee per pass.',
    truth: { tier: 'UNKNOWN', isTicket: false, adjacent: 'unknown', allIn: null, feesStatus: 'verified' } },
  { id: 'L14', seller: 'Seller B (resale)', section: 'Lower Level Center 105, Row 2', price: 129, qty: 2,
    feeText: 'Listed price excludes fees. Service fee $24.00/ticket, delivery $8.00 per order, facility $4.00/ticket.', notes: 'Seats together',
    truth: { tier: 'LOWER_CENTER', isTicket: true, adjacent: 'yes', allIn: 161, feesStatus: 'verified' } },
  { id: 'L15', seller: 'Seller D (resale)', section: 'Mezz Club 214', price: 150, qty: 2, seatsTogether: true,
    fees: [{ label: 'Service fee', amount: 0 }],
    truth: { tier: 'CLUB', isTicket: true, adjacent: 'yes', allIn: 150, feesStatus: 'verified' } },
  { id: 'L16', seller: 'Seller A (primary)', section: '418', price: 48, qty: 2, seatsTogether: true,
    fees: [{ label: 'Service fee', amount: 10.6 }, { label: 'Facility charge', amount: 5 }],
    truth: { tier: 'UPPER_SIDE', isTicket: true, adjacent: 'yes', allIn: 63.6, feesStatus: 'verified' } },
];

// The part of a listing the engines are allowed to see (no answer key).
export function publicListing({ truth, ...rest }) {
  return rest;
}
