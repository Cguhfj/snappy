// AI step: Claude reads each raw listing and returns structured fields
// (seat tier, fee amounts, seats-together, is-it-a-ticket, confidence).
// It does NOT compute totals, rank listings, or recommend buying — lib/engine.js does that.
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { TIERS } from './data.js';

export const MODEL = 'claude-opus-5-5';
export const PROMPT_VERSION = 'v3';
const PRICE_PER_MTOK = { input: 4, output: 20 }; // USD, claude-opus-5-5 list price
const CACHE_DIR = new URL('../.cache/', import.meta.url);

const ListingFields = z.object({
  id: z.string(),
  isTicket: z.boolean().describe('false for parking passes, merchandise, or anything that does not admit the buyer to the concert'),
  tier: z.enum(Object.keys(TIERS)),
  obstructed: z.boolean(),
  adjacent: z.enum(['yes', 'no', 'unknown']).describe('Are the seats in this listing together?'),
  feesStatus: z.enum(['verified', 'included', 'unverified']).describe('verified = every mandatory fee amount is stated; included = seller says the price already includes fees; unverified = fees missing, vague, or "calculated at checkout"'),
  perTicketFees: z.number().describe('Sum of fixed-dollar fees charged per ticket, excluding percentage fees. 0 if none or unverified.'),
  perTicketPercent: z.number().describe('Sum of percentage fees charged on the ticket price, e.g. 18 for 18%. 0 if none.'),
  perOrderFees: z.number().describe('Sum of fees charged once per order (delivery, order processing). 0 if none.'),
  confidence: z.enum(['high', 'medium', 'low']).describe('low whenever you had to guess the tier or a fee'),
  reason: z.string().describe('One short sentence explaining the tier and fee reading, quoting the listing text you relied on.'),
});
const ResultSchema = z.object({ listings: z.array(ListingFields) });

const SYSTEM = `You normalise concert ticket listings for a price-comparison tool.
For each listing, read the raw seller text and fill in the fields exactly as the schema describes.

Seat tiers for this venue:
${Object.entries(TIERS).map(([k, v]) => `- ${k}: ${v}`).join('\n')}

Rules:
- Only use what the listing says. Never invent a fee amount. If any mandatory fee is not stated as an amount, set feesStatus "unverified" and confidence no higher than "medium".
- Separate per-ticket fees, percentage fees, and per-order fees. Do not add fees together across those types.
- Section numbers may contain typos (e.g. the letter O for zero). If you correct one, say so in reason and use confidence "medium".
- If the listing describes a view or level but not a section number, map it to a tier only if the description is unambiguous; otherwise use UNKNOWN.
- If you are unsure of the tier, use UNKNOWN or confidence "low" rather than guessing.
- Return one entry per input listing, using the same id.`;

function cacheKey(listings) {
  return createHash('sha256').update(PROMPT_VERSION + MODEL + JSON.stringify(listings)).digest('hex').slice(0, 16);
}

export function aiAvailable() {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

/**
 * listings: public listings (no answer key).
 * Returns { enriched, meta: { model, latencyMs, inputTokens, outputTokens, costUsd, cached } }
 */
export async function enrichWithAI(listings, { useCache = true } = {}) {
  const key = cacheKey(listings);
  const cacheFile = new URL(`ai-${key}.json`, CACHE_DIR);
  if (useCache && existsSync(cacheFile)) {
    const saved = JSON.parse(readFileSync(cacheFile, 'utf8'));
    return { ...saved, meta: { ...saved.meta, cached: true } };
  }

  const client = new Anthropic();
  const started = Date.now();
  const response = await client.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    output_config: { effort: 'low', format: zodOutputFormat(ResultSchema) },
    system: SYSTEM,
    messages: [{ role: 'user', content: `Listings (JSON):\n${JSON.stringify(listings, null, 2)}` }],
  });
  const latencyMs = Date.now() - started;

  if (response.stop_reason === 'refusal') throw new Error('The AI declined this request; falling back to rules.');
  if (response.stop_reason === 'max_tokens') throw new Error('The AI response was cut off; falling back to rules.');
  const parsed = response.parsed_output;
  if (!parsed) throw new Error('The AI response did not match the expected format; falling back to rules.');

  const inputTokens = response.usage.input_tokens;
  const outputTokens = response.usage.output_tokens;
  const result = {
    enriched: parsed.listings.map((r) => ({ ...r, source: 'ai' })),
    meta: {
      model: MODEL, promptVersion: PROMPT_VERSION, latencyMs, inputTokens, outputTokens,
      costUsd: Math.round(((inputTokens * PRICE_PER_MTOK.input + outputTokens * PRICE_PER_MTOK.output) / 1e6) * 10000) / 10000,
      cached: false, at: new Date().toISOString(),
    },
  };
  mkdirSync(CACHE_DIR, { recursive: true });
  writeFileSync(cacheFile, JSON.stringify(result, null, 2));
  return result;
}
