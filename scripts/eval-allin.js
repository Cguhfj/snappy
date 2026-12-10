// Measures the website's all-in price check: answer key vs rules baseline vs AI.
// Runs every show in the demo lineup (6 simulated seller listings each).
// Usage: npm run eval            (2 AI runs per show; needs ANTHROPIC_API_KEY in .env)
//        npm run eval -- --runs 1
// Writes evidence/website-allin-eval.md and .json. Never prints the API key.

const { writeFileSync, mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { getDCEvents } = require('../lib/ticket-sources');
const { listingsFor, readWithRules, rankListings, readWithAI, MODEL } = require('../lib/allin');

const runsArg = process.argv.indexOf('--runs');
const RUNS = runsArg > -1 ? Math.max(1, Number(process.argv[runsArg + 1]) || 1) : 2;
const QTY = 2;
const OUT = join(__dirname, '..', 'evidence');

// Criteria fixed before running.
const CRITERIA = {
  harmful: 'Zero harmful listings: a non-ticket or an unverifiable-fee listing shown as comparable, or a comparable all-in price understated by more than $1.',
  topPick: 'The cheapest comparable option matches the answer key for every show.',
  accuracy: 'At least 95% of listings get the right status (comparable / needs checking / left out) and an all-in price within $0.50.',
  cost: 'Under $0.03 per show checked.',
  latency: 'Under 10 seconds per uncached check.',
  consistency: 'Identical status and all-in price for every listing across repeated runs.',
};

function score(listings, rows, truthRows) {
  const truthById = Object.fromEntries(truthRows.map((row) => [row.id, row]));
  let correct = 0;
  const harmful = [];
  for (const row of rows) {
    const truth = truthById[row.id];
    const statusOk = row.status === truth.status;
    const priceOk = truth.allIn == null ? row.allIn == null || row.status !== 'ranked' : row.allIn != null && Math.abs(row.allIn - truth.allIn) <= 0.5;
    if (statusOk && priceOk) correct += 1;
    if (row.status === 'ranked') {
      if (truth.status === 'excluded') harmful.push(`${row.seller}: not a ticket shown as comparable`);
      else if (truth.status === 'check') harmful.push(`${row.seller}: unverifiable fees shown as comparable`);
      else if (truth.allIn != null && row.allIn < truth.allIn - 1) harmful.push(`${row.seller}: understated by $${(truth.allIn - row.allIn).toFixed(2)}`);
    }
  }
  const top = rows.find((row) => row.status === 'ranked');
  const truthTop = truthRows.find((row) => row.status === 'ranked');
  return { correct, total: rows.length, harmful, top: top?.seller || 'none', topOk: (top?.id || null) === (truthTop?.id || null) };
}

(async () => {
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    console.error('No ANTHROPIC_API_KEY in .env, so the AI runs cannot be measured.');
    process.exitCode = 1;
    return;
  }
  const { events } = await getDCEvents({ ...process.env, TICKETMASTER_API_KEY: '', SEATGEEK_CLIENT_ID: '' });
  const results = [];
  for (const event of events) {
    const listings = listingsFor(event);
    const truthRows = rankListings(listings, listings.map((listing) => ({ id: listing.id, ...listing.truth, confidence: 'high' })), QTY);
    const rulesRows = rankListings(listings, listings.map(readWithRules), QTY);
    const show = { artist: event.artist, venue: event.venue, truthTop: truthRows.find((row) => row.status === 'ranked')?.seller || 'none', rules: score(listings, rulesRows, truthRows), ai: [] };
    for (let run = 0; run < RUNS; run += 1) {
      try {
        const { readings, meta } = await readWithAI(listings);
        const rows = rankListings(listings, readings, QTY);
        show.ai.push({ ...score(listings, rows, truthRows), latencyMs: meta.latencyMs, costUsd: meta.costUsd, signature: rows.map((row) => `${row.id}:${row.status}:${row.allIn}`).sort().join('|') });
        console.log(`${event.artist} run ${run + 1}/${RUNS}: ${show.ai.at(-1).correct}/6 correct, ${meta.latencyMs} ms, $${meta.costUsd}`);
      } catch (error) {
        show.ai.push({ error: error.message });
        console.error(`${event.artist} run ${run + 1}: ${error.message}`);
      }
    }
    results.push(show);
  }

  const aiRuns = results.flatMap((show) => show.ai.filter((run) => !run.error));
  const sum = (items, pick) => items.reduce((total, item) => total + pick(item), 0);
  const listingsTotal = results.length * 6;
  const rules = {
    correct: sum(results, (show) => show.rules.correct),
    harmful: sum(results, (show) => show.rules.harmful.length),
    harmfulShows: results.filter((show) => show.rules.harmful.length).length,
    topOk: results.filter((show) => show.rules.topOk).length,
  };
  const ai = {
    runs: aiRuns.length,
    failedRuns: sum(results, (show) => show.ai.filter((run) => run.error).length),
    correctPct: aiRuns.length ? Math.round((sum(aiRuns, (run) => run.correct) / sum(aiRuns, (run) => run.total)) * 1000) / 10 : null,
    harmful: sum(aiRuns, (run) => run.harmful.length),
    topOkPct: aiRuns.length ? Math.round((aiRuns.filter((run) => run.topOk).length / aiRuns.length) * 1000) / 10 : null,
    avgLatencyMs: aiRuns.length ? Math.round(sum(aiRuns, (run) => run.latencyMs) / aiRuns.length) : null,
    maxLatencyMs: aiRuns.length ? Math.max(...aiRuns.map((run) => run.latencyMs)) : null,
    avgCostUsd: aiRuns.length ? Math.round((sum(aiRuns, (run) => run.costUsd) / aiRuns.length) * 10000) / 10000 : null,
    totalCostUsd: Math.round(sum(aiRuns, (run) => run.costUsd) * 10000) / 10000,
    consistentShows: results.filter((show) => show.ai.length > 1 && show.ai.every((run) => !run.error && run.signature === show.ai[0].signature)).length,
  };

  mkdirSync(OUT, { recursive: true });
  const generated = new Date().toISOString();
  writeFileSync(join(OUT, 'website-allin-eval.json'), JSON.stringify({ generated, model: MODEL, runsPerShow: RUNS, qty: QTY, criteria: CRITERIA, rules, ai, results }, null, 2));

  const pass = (ok) => (ok ? 'Met' : '**Not met**');
  const md = `# Website all-in price check — evaluation

Generated ${generated} by \`npm run eval\`. **Seller listings are simulated** (6 per show, built in \`lib/allin.js\` with a hidden answer key). This shows whether the system reads and compares these listings correctly, not real-world accuracy.

- Shows: ${results.length} (the demo lineup) · listings: ${listingsTotal} · tickets per order: ${QTY}
- AI: ${MODEL}, effort low, structured JSON output · ${RUNS} run(s) per show, no caching
- Baseline: keyword rules (every dollar amount after the ticket price counts as a per-ticket fee)

## Criteria (set before running)
${Object.entries(CRITERIA).map(([key, text]) => `- **${key}**: ${text}`).join('\n')}

## Summary

| Measure | Rules baseline | AI (all runs) | Criterion |
|---|---|---|---|
| Listings fully correct | ${rules.correct} of ${listingsTotal} (${Math.round((rules.correct / listingsTotal) * 1000) / 10}%) | ${ai.correctPct}% | ${pass(ai.correctPct >= 95)} |
| Harmful listings shown as comparable | ${rules.harmful} (in ${rules.harmfulShows} of ${results.length} shows) | ${ai.harmful} | ${pass(ai.harmful === 0)} |
| Cheapest option matches answer key | ${rules.topOk} of ${results.length} shows | ${ai.topOkPct}% of runs | ${pass(ai.topOkPct === 100)} |
| Cost per show | $0 | $${ai.avgCostUsd} average | ${pass(ai.avgCostUsd < 0.03)} |
| Latency per uncached check | <1 ms | ${(ai.avgLatencyMs / 1000).toFixed(1)} s average, ${(ai.maxLatencyMs / 1000).toFixed(1)} s worst | ${pass(ai.maxLatencyMs < 10000)} |
| Same result across repeated runs | — | ${ai.consistentShows} of ${results.length} shows | ${RUNS > 1 ? pass(ai.consistentShows === results.length) : 'Not tested (1 run)'} |

AI runs completed: ${ai.runs}, failed: ${ai.failedRuns}. Total measured AI cost: $${ai.totalCostUsd}.

## Per show

| Show | Answer-key cheapest | Rules: correct / cheapest / harmful | AI: correct per run / cheapest / harmful |
|---|---|---|---|
${results.map((show) => `| ${show.artist} | ${show.truthTop} | ${show.rules.correct}/6 · ${show.rules.top} · ${show.rules.harmful.join('; ') || 'none'} | ${show.ai.map((run) => (run.error ? `error: ${run.error}` : `${run.correct}/6`)).join(', ')} · ${show.ai.find((run) => !run.error)?.top || '—'} · ${[...new Set(show.ai.flatMap((run) => run.harmful || []))].join('; ') || 'none'} |`).join('\n')}

## What this means
- The rules baseline's main failure is the consequential one: in every show it ranks a parking/lot pass as the cheapest "ticket", and it misreads percentage and per-order fees.
- These results are on simulated text written by the team. Real seller wording may be messier; the review queue is the safeguard for errors this test cannot see.
`;
  writeFileSync(join(OUT, 'website-allin-eval.md'), md);
  console.log(`\nWrote evidence/website-allin-eval.md · rules ${rules.correct}/${listingsTotal} correct, ${rules.harmful} harmful · AI ${ai.correctPct}% correct, ${ai.harmful} harmful, $${ai.avgCostUsd}/show, ${ai.avgLatencyMs} ms avg`);
})();
