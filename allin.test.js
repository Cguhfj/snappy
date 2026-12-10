const test = require('node:test');
const assert = require('node:assert/strict');
const { checkAllInPrices, listingsFor, readWithRules, rankListings } = require('../lib/allin');

const event = {
  artist: 'Test Artist', date: '2026-12-16', venue: 'Test Hall',
  providers: [{ name: 'Ticketmaster', price: 89 }, { name: 'SeatGeek', price: 95 }],
};

function fakeClient(readingsFor) {
  const calls = [];
  return {
    calls,
    messages: {
      create: async (request) => {
        calls.push(request);
        const listings = JSON.parse(request.messages[0].content.replace(/^Listings \(JSON\):\n/, ''));
        return {
          stop_reason: 'end_turn',
          usage: { input_tokens: 1000, output_tokens: 400 },
          content: [{ type: 'text', text: JSON.stringify({ listings: readingsFor(listings) }) }],
        };
      },
    },
  };
}

const truthReadings = () => listingsFor(event).map((listing) => ({
  id: listing.id, ...listing.truth, confidence: listing.truth.feesStatus === 'unverified' ? 'medium' : 'high', reason: 'test',
}));

test('simulated listings are deterministic for the same concert', () => {
  assert.deepEqual(listingsFor(event), listingsFor({ ...event }));
});

test('without an AI key the check returns the rules baseline and says AI is off', async () => {
  const result = await checkAllInPrices(event, { qty: 2, env: {} });
  assert.equal(result.ai.status, 'off');
  assert.equal(result.simulatedListings, true);
  assert.equal(result.rules.length, 6);
  assert.ok(result.rules.every((row) => row.truth === undefined), 'answer key never leaves the server');
});

test('rules baseline makes the harmful error of ranking a lot pass as the cheapest ticket', () => {
  const listings = listingsFor(event);
  const rows = rankListings(listings, listings.map(readWithRules), 2);
  assert.equal(rows[0].seller, 'Resale seller D');
  assert.equal(rows[0].status, 'ranked');
});

test('AI readings are turned into correct all-in prices, and non-tickets are excluded', async () => {
  const client = fakeClient(truthReadings);
  const result = await checkAllInPrices({ ...event, artist: 'Hozier AI test' }, { qty: 2, client });
  assert.equal(result.ai.status, 'ok');
  const rows = result.ai.rows;
  const tm = rows.find((row) => row.seller === 'Ticketmaster');
  const sg = rows.find((row) => row.seller === 'SeatGeek');
  assert.equal(sg.allIn, Math.round((95 * 1.18 + 3.5 / 2) * 100) / 100);
  assert.ok(tm.allIn > 89);
  assert.equal(rows.find((row) => row.seller === 'Resale seller D').status, 'excluded');
  assert.equal(rows.find((row) => row.seller === 'Resale seller C').status, 'check');
  assert.equal(client.calls[0].model, 'claude-opus-5-5');
  assert.ok(!JSON.stringify(client.calls[0].messages).includes('truth'), 'answer key is not sent to the AI');
});

test('falls back to rules when the AI response is unusable', async () => {
  const client = { messages: { create: async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'not json' }] }) } };
  const result = await checkAllInPrices({ ...event, artist: 'Fallback test' }, { qty: 2, client });
  assert.equal(result.ai.status, 'failed');
  assert.match(result.ai.message, /rules-only/);
  assert.equal(result.rules.length, 6);
});

test('rejects requests without a valid concert', async () => {
  await assert.rejects(() => checkAllInPrices({ artist: '', date: 'soon' }), /Choose a concert/);
});
