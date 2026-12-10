// All-in price check for one concert.
//
// Workflow: seller listing text (input) -> AI reads fees into structured fields
// (processing) -> plain code computes the all-in price per ticket and flags anything
// it cannot verify (output) -> the fan opens the seller or reports a wrong price, and
// a named reviewer can correct it (action + human review).
//
// The seller listings are SIMULATED: no seller exposes its fee text through an API we
// are authorised to use, so each concert gets realistic, deterministic example
// listings built from its advertised starting prices. Every response says so.
//
// The AI only reads text. It never computes totals, ranks sellers or recommends buying.

const MODEL = 'claude-opus-5-5';
const PROMPT_VERSION = 'site-v1';
const PRICE_PER_MTOK = { input: 4, output: 20 }; // USD list price for claude-opus-5-5
const aiCache = new Map();
const CACHE_FILE = require('node:path').join(__dirname, '..', '.cache', 'allin-ai.json');

// Disk cache so a restart doesn't pay for the same reading again (read-only hosts skip it).
// Saved readings shipped with the site (data/allin-cache.json) let the public demo show
// AI results instantly without calling the API; .cache/ holds new local readings.
const SEED_FILE = require('node:path').join(__dirname, '..', 'data', 'allin-cache.json');
function loadDiskCache() {
  for (const file of [SEED_FILE, CACHE_FILE]) {
    try {
      const saved = JSON.parse(require('node:fs').readFileSync(file, 'utf8'));
      for (const [key, value] of Object.entries(saved)) aiCache.set(key, value);
    } catch {
      // file missing
    }
  }
}

// On a public host (Vercel) only saved readings are used unless SNAPPY_LIVE_AI=1, so
// strangers can't run up the API bill. Locally, live calls run whenever a key is set.
function liveAiAllowed(env) {
  if (env.SNAPPY_LIVE_AI === '0') return false;
  if (env.VERCEL && env.SNAPPY_LIVE_AI !== '1') return false;
  return aiAvailable(env);
}
function saveDiskCache() {
  try {
    const fs = require('node:fs');
    fs.mkdirSync(require('node:path').dirname(CACHE_FILE), { recursive: true });
    fs.writeFileSync(CACHE_FILE, JSON.stringify(Object.fromEntries(aiCache)));
  } catch {
    // read-only file system (e.g. serverless); memory cache still works
  }
}
loadDiskCache();

const round2 = (value) => Math.round(value * 100) / 100;

function seededRandom(text) {
  let seed = 2166136261;
  for (const character of String(text)) seed = Math.imul(seed ^ character.charCodeAt(0), 16777619);
  return () => {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822507);
    seed = Math.imul(seed ^ (seed >>> 13), 3266489909);
    return ((seed ^= seed >>> 16) >>> 0) / 4294967296;
  };
}

/**
 * Builds simulated seller listings for an event. Each listing carries a hidden
 * answer key (`truth`) used only by tests and the evaluation, never sent to the AI.
 */
function listingsFor(event) {
  const random = seededRandom(`${event.artist}|${event.venue}`);
  const priced = (event.providers || []).filter((provider) => Number.isFinite(provider.price));
  const base = priced.length ? Math.min(...priced.map((provider) => provider.price)) : 60;
  const pick = (low, high) => round2(low + random() * (high - low));
  const price = (factor) => Math.max(10, Math.round(base * factor));
  const providerPrice = (name, fallbackFactor) => priced.find((provider) => provider.name === name)?.price ?? price(fallbackFactor);

  const tmPrice = providerPrice('Ticketmaster', 1);
  const tmService = pick(6, 14);
  const tmFacility = pick(2.5, 5);
  const sgPrice = providerPrice('SeatGeek', 0.95);
  const resalePrice = price(1.1);
  const resaleFee = pick(8, 15);
  const allInPrice = price(1.32);
  const unverifiedPrice = price(0.85);

  return [
    {
      id: 'L1', seller: 'Ticketmaster', price: tmPrice, qtyAvailable: 6,
      text: `$${tmPrice} each. + $${tmService.toFixed(2)} service fee per ticket, + $${tmFacility.toFixed(2)} facility charge per ticket. Order processing: $5.25 per order.`,
      truth: { isTicket: true, feesStatus: 'verified', perTicketFees: round2(tmService + tmFacility), perTicketPercent: 0, perOrderFees: 5.25 },
    },
    {
      id: 'L2', seller: 'SeatGeek', price: sgPrice, qtyAvailable: 4,
      text: `$${sgPrice}/ticket. An 18% service fee is added to each ticket at checkout. Delivery $3.50 (once per order).`,
      truth: { isTicket: true, feesStatus: 'verified', perTicketFees: 0, perTicketPercent: 18, perOrderFees: 3.5 },
    },
    {
      id: 'L3', seller: 'Resale seller A', price: resalePrice, qtyAvailable: 2,
      text: `Pair of tix, $${resalePrice} apiece. Buyer fee $${resaleFee.toFixed(2)}/tkt. No other charges.`,
      truth: { isTicket: true, feesStatus: 'verified', perTicketFees: resaleFee, perTicketPercent: 0, perOrderFees: 0 },
    },
    {
      id: 'L4', seller: 'Resale seller B', price: allInPrice, qtyAvailable: 4,
      text: `$${allInPrice} per ticket — what you see is what you pay, taxes and fees already in the price.`,
      truth: { isTicket: true, feesStatus: 'included', perTicketFees: 0, perTicketPercent: 0, perOrderFees: 0 },
    },
    {
      id: 'L5', seller: 'Resale seller C', price: unverifiedPrice, qtyAvailable: 4,
      text: `Great seats $${unverifiedPrice}!! Service + delivery fees calculated at checkout.`,
      truth: { isTicket: true, feesStatus: 'unverified', perTicketFees: 0, perTicketPercent: 0, perOrderFees: 0 },
    },
    {
      id: 'L6', seller: 'Resale seller D', price: 25, qtyAvailable: 8,
      text: `${event.venue} VIP lot access, vehicle only. $25 each, $4 fee each.`,
      truth: { isTicket: false, feesStatus: 'verified', perTicketFees: 4, perTicketPercent: 0, perOrderFees: 0 },
    },
  ];
}

const publicListing = ({ truth, ...listing }) => listing;

// ---------- Rules baseline (conventional software, no AI) ----------
function readWithRules(listing) {
  const text = listing.text;
  const isTicket = !/parking|no event entry/i.test(text);
  let feesStatus = 'unverified';
  let perTicketFees = 0;
  if (/(already in the price|fees? included|includes? (all )?fees)/i.test(text)) feesStatus = 'included';
  else {
    // Simple rule: every dollar amount after the ticket price is treated as a per-ticket fee.
    const amounts = [...text.matchAll(/\$\s?(\d+(?:\.\d+)?)/g)].map((match) => Number(match[1])).slice(1);
    if (amounts.length) {
      feesStatus = 'verified';
      perTicketFees = amounts.reduce((sum, amount) => sum + amount, 0);
    }
  }
  return {
    id: listing.id, source: 'rules', isTicket, feesStatus,
    perTicketFees: round2(perTicketFees), perTicketPercent: 0, perOrderFees: 0,
    confidence: 'n/a', reason: 'Keyword rules: adds up every dollar amount after the ticket price.',
  };
}

function allInPerTicket(listing, reading, qty) {
  if (!reading || reading.feesStatus === 'unverified') return null;
  if (reading.feesStatus === 'included') return round2(listing.price);
  return round2(listing.price * (1 + (reading.perTicketPercent || 0) / 100) + reading.perTicketFees + reading.perOrderFees / qty);
}

function rankListings(listings, readings, qty) {
  const byId = Object.fromEntries(readings.map((reading) => [reading.id, reading]));
  const rows = listings.map((listing) => {
    const reading = byId[listing.id] || null;
    const allIn = allInPerTicket(listing, reading, qty);
    const flags = [];
    let status = 'ranked';
    if (!reading) { status = 'check'; flags.push('Not analysed'); }
    else if (!reading.isTicket) { status = 'excluded'; flags.push('Not a concert ticket'); }
    else if (listing.qtyAvailable < qty) { status = 'excluded'; flags.push(`Only ${listing.qtyAvailable} available`); }
    else {
      if (reading.feesStatus === 'unverified') flags.push('Fees not stated — check at seller');
      if (reading.confidence === 'low') flags.push('Low AI confidence');
      if (flags.length) status = 'check';
    }
    return {
      ...publicListing(listing), reading, allIn,
      orderTotal: allIn == null ? null : round2(allIn * qty),
      feesAdded: allIn == null ? null : round2(allIn - listing.price),
      status, flags,
    };
  });
  const order = { ranked: 0, check: 1, excluded: 2 };
  return rows.sort((a, b) => order[a.status] - order[b.status] || (a.allIn ?? Infinity) - (b.allIn ?? Infinity));
}

// ---------- AI step ----------
const AI_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['listings'],
  properties: {
    listings: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'isTicket', 'feesStatus', 'perTicketFees', 'perTicketPercent', 'perOrderFees', 'confidence', 'reason'],
        properties: {
          id: { type: 'string' },
          isTicket: { type: 'boolean', description: 'false for parking, lot access, merchandise or anything that does not admit the buyer to the concert' },
          feesStatus: { type: 'string', enum: ['verified', 'included', 'unverified'], description: 'verified = every mandatory fee amount is stated; included = price already includes fees; unverified = fees missing, vague or "at checkout" without an amount' },
          perTicketFees: { type: 'number', description: 'Sum of fixed-dollar fees charged per ticket, excluding percentage fees. 0 if none or unverified.' },
          perTicketPercent: { type: 'number', description: 'Sum of percentage fees charged on the ticket price, e.g. 18 for 18%. 0 if none.' },
          perOrderFees: { type: 'number', description: 'Sum of fees charged once per order (delivery, order processing). 0 if none.' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'], description: 'low whenever you had to guess a fee' },
          reason: { type: 'string', description: 'One short sentence quoting the listing text you relied on.' },
        },
      },
    },
  },
};

const SYSTEM = `You read concert ticket listings for a price-comparison tool.
For each listing, read the raw seller text and fill in the fields exactly as the schema describes.
Rules:
- Only use what the listing says. Never invent a fee amount. If a mandatory fee is mentioned without an amount, set feesStatus "unverified".
- Separate per-ticket fees, percentage fees and per-order fees. Do not add fees together across those types.
- Do not count the ticket price itself as a fee.
- If the listing does not admit the buyer to the concert (parking, lot or vehicle access, merchandise), set isTicket false.
- Return one entry per input listing, using the same id.`;

function aiAvailable(env = process.env) {
  return Boolean(env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN);
}

function loadSdk() {
  try {
    const sdk = require('@anthropic-ai/sdk');
    return sdk.default || sdk.Anthropic || sdk;
  } catch {
    return null;
  }
}

async function readWithAI(listings, { client } = {}) {
  const Anthropic = client ? null : loadSdk();
  if (!client && !Anthropic) throw new Error('The AI library is not installed yet (run npm install).');
  const anthropic = client || new Anthropic();
  const started = Date.now();
  const response = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 16000,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: AI_SCHEMA } },
    system: SYSTEM,
    messages: [{ role: 'user', content: `Listings (JSON):\n${JSON.stringify(listings.map(({ id, seller, price, text }) => ({ id, seller, price, text })), null, 2)}` }],
  });
  if (response.stop_reason === 'refusal') throw new Error('The AI declined this request.');
  if (response.stop_reason === 'max_tokens') throw new Error('The AI response was cut off.');
  const text = (response.content || []).filter((block) => block.type === 'text').map((block) => block.text).join('');
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('The AI response was not in the expected format.');
  }
  if (!Array.isArray(parsed?.listings)) throw new Error('The AI response was not in the expected format.');
  const ids = new Set(listings.map((listing) => listing.id));
  const readings = parsed.listings
    .filter((reading) => ids.has(reading.id))
    .map((reading) => ({
      id: reading.id,
      source: 'ai',
      isTicket: Boolean(reading.isTicket),
      feesStatus: ['verified', 'included', 'unverified'].includes(reading.feesStatus) ? reading.feesStatus : 'unverified',
      perTicketFees: Math.max(0, Number(reading.perTicketFees) || 0),
      perTicketPercent: Math.max(0, Number(reading.perTicketPercent) || 0),
      perOrderFees: Math.max(0, Number(reading.perOrderFees) || 0),
      confidence: ['high', 'medium', 'low'].includes(reading.confidence) ? reading.confidence : 'low',
      reason: String(reading.reason || '').slice(0, 300),
    }));
  const inputTokens = response.usage?.input_tokens || 0;
  const outputTokens = response.usage?.output_tokens || 0;
  return {
    readings,
    meta: {
      model: MODEL, promptVersion: PROMPT_VERSION, latencyMs: Date.now() - started, inputTokens, outputTokens,
      costUsd: Math.round(((inputTokens * PRICE_PER_MTOK.input + outputTokens * PRICE_PER_MTOK.output) / 1e6) * 10000) / 10000,
    },
  };
}

function cleanEvent(input) {
  const event = input && typeof input === 'object' ? input : {};
  const artist = String(event.artist || '').trim().slice(0, 120);
  const date = String(event.date || '').slice(0, 10);
  if (!artist || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Choose a concert to check.');
  return {
    artist,
    date,
    venue: String(event.venue || 'the venue').slice(0, 120),
    providers: (Array.isArray(event.providers) ? event.providers : []).slice(0, 5).map((provider) => ({
      name: String(provider?.name || '').slice(0, 40),
      price: Number.isFinite(Number(provider?.price)) && provider?.price !== null ? Number(provider.price) : null,
    })).filter((provider) => provider.price === null || (provider.price > 0 && provider.price < 10000)),
  };
}

/**
 * Runs the full check. Always returns the rules baseline; adds the AI reading when
 * a key is configured, and falls back to rules (with the reason) if the AI fails.
 */
async function checkAllInPrices(input, { qty = 2, env = process.env, client } = {}) {
  const event = cleanEvent(input);
  const quantity = Math.min(8, Math.max(1, Number(qty) || 2));
  const listings = listingsFor(event);
  const rules = rankListings(listings, listings.map(readWithRules), quantity);

  let ai = { status: 'off', message: 'AI reading is not connected, so this shows the rules-only estimate.' };
  const cacheKeyFor = () => `${PROMPT_VERSION}|${event.artist}|${event.venue}|${listings.map((listing) => listing.text).join("|")}`;
  if (!client && !liveAiAllowed(env) && aiCache.has(cacheKeyFor())) {
    const result = aiCache.get(cacheKeyFor());
    ai = { status: 'ok', rows: rankListings(listings, result.readings, quantity), meta: { ...result.meta, cached: true } };
  } else if (client || liveAiAllowed(env)) {
    const cacheKey = `${PROMPT_VERSION}|${event.artist}|${event.venue}|${listings.map((listing) => listing.text).join("|")}`;
    try {
      let result = aiCache.get(cacheKey);
      const cached = Boolean(result);
      if (!result) {
        result = await readWithAI(listings, { client });
        aiCache.set(cacheKey, result);
        if (!client) saveDiskCache();
      }
      ai = { status: 'ok', rows: rankListings(listings, result.readings, quantity), meta: { ...result.meta, cached } };
    } catch (error) {
      ai = { status: 'failed', message: `AI reading failed (${error.message}), so this shows the rules-only estimate.` };
    }
  }

  return {
    event: { artist: event.artist, date: event.date, venue: event.venue },
    qty: quantity,
    simulatedListings: true,
    rules,
    ai,
    checkedAt: new Date().toISOString(),
  };
}

module.exports = { checkAllInPrices, listingsFor, readWithRules, rankListings, allInPerTicket, readWithAI, MODEL };
