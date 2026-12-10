// Held-out test on REAL fee wording (evidence/real-fee-texts.json): answer key vs rules vs AI.
// Usage: node --env-file-if-exists=.env scripts/eval-real-texts.js [--runs 3]
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { readWithRules, rankListings, readWithAI, MODEL } = require('../lib/allin');

const runsArg = process.argv.indexOf('--runs');
const RUNS = runsArg > -1 ? Math.max(1, Number(process.argv[runsArg + 1]) || 1) : 3;
const data = JSON.parse(readFileSync(join(__dirname, '..', 'evidence', 'real-fee-texts.json'), 'utf8'));
const QTY = data.qty;
// The only team-written wording is the "$P per ticket. Fees:" prefix; the rest is the verbatim quote.
const listings = data.cases.map((item) => ({
  id: item.id, seller: item.source, price: item.price, qtyAvailable: 8,
  text: `$${item.price} per ticket. Fees: ${item.quote}`, truth: item.truth,
}));
const truthRows = rankListings(listings, listings.map((listing) => ({ id: listing.id, ...listing.truth, confidence: 'high' })), QTY);
const truthById = Object.fromEntries(truthRows.map((row) => [row.id, row]));

function grade(rows) {
  return rows.map((row) => {
    const truth = truthById[row.id];
    const statusOk = row.status === truth.status;
    const priceOk = truth.allIn == null
      ? row.allIn == null || row.status !== 'ranked'
      : row.allIn != null && Math.abs(row.allIn - truth.allIn) <= 0.5;
    let harm = '';
    if (row.status === 'ranked' && truth.status === 'check') harm = 'unverifiable fee shown as a verified price';
    else if (row.status === 'ranked' && truth.allIn != null && row.allIn < truth.allIn - 1) harm = `understated by $${(truth.allIn - row.allIn).toFixed(2)}`;
    return {
      id: row.id,
      ok: statusOk && priceOk,
      observed: row.allIn == null ? row.status : `$${row.allIn.toFixed(2)} (${row.status})`,
      expected: truth.allIn == null ? truth.status : `$${truth.allIn.toFixed(2)} (${truth.status})`,
      harm,
      reason: row.reading?.reason || '',
    };
  });
}

(async () => {
  const rules = grade(rankListings(listings, listings.map(readWithRules), QTY));
  const ai = [];
  for (let run = 0; run < RUNS; run += 1) {
    const { readings, meta } = await readWithAI(listings);
    ai.push({ meta, graded: grade(rankListings(listings, readings, QTY)) });
    console.log(`AI run ${run + 1}: ${ai.at(-1).graded.filter((g) => g.ok).length}/${listings.length} correct, ${meta.latencyMs} ms, $${meta.costUsd}`);
  }
  const n = listings.length;
  const okCount = (graded) => graded.filter((g) => g.ok).length;
  const harmCount = (graded) => graded.filter((g) => g.harm).length;
  const sameEveryRun = (id) => ai.every((run) => run.graded.find((g) => g.id === id).observed === ai[0].graded.find((g) => g.id === id).observed);
  const consistent = listings.filter((listing) => sameEveryRun(listing.id)).length;
  const generated = new Date().toISOString();
  writeFileSync(join(__dirname, '..', 'evidence', 'real-fee-texts-results.json'), JSON.stringify({ generated, model: MODEL, qty: QTY, rules, ai }, null, 2));

  const rowFor = (item) => {
    const r = rules.find((g) => g.id === item.id);
    const a = ai[0].graded.find((g) => g.id === item.id);
    const aiAll = ai.map((run) => (run.graded.find((g) => g.id === item.id).ok ? '✓' : '✗')).join('');
    return `| ${item.id} | [${item.source}](${item.url}) | “${item.quote}” | $${item.price} | ${a.expected} | ${r.ok ? '✓' : '✗'} ${r.observed}${r.harm ? ` **${r.harm}**` : ''} | ${aiAll} ${a.observed} | ${a.harm || '—'} |`;
  };

  const md = [
    '# Held-out test on real fee wording',
    '',
    `Generated ${generated}. ${n} cases of **real fee text copied verbatim** from public DC-area venue, presenter and ticket-seller pages (accessed ${data.accessed}; sources and quotes in \`real-fee-texts.json\`). These are fee policies, not live seller listings; ticket prices are test inputs chosen by the team. The answer key was written from the quoted text and **should be checked by a teammate**. ${QTY} tickets per order. AI: ${MODEL}, ${RUNS} runs, same prompt as the website.`,
    '',
    '## Summary',
    '',
    '| Measure | Rules baseline | AI (per run) |',
    '|---|---|---|',
    `| Cases fully correct (of ${n}) | ${okCount(rules)} | ${ai.map((r) => okCount(r.graded)).join(' / ')} |`,
    `| Harmful errors (understated, or unverifiable shown as verified) | ${harmCount(rules)} | ${ai.map((r) => harmCount(r.graded)).join(' / ')} |`,
    `| Same answer in every run | — | ${consistent} of ${n} |`,
    `| Cost / latency per run | $0 / <1 ms | $${ai[0].meta.costUsd} / ${(ai[0].meta.latencyMs / 1000).toFixed(1)} s |`,
    '',
    '## Case by case (AI ✓/✗ per run; values from run 1)',
    '',
    '| Case | Source | Real fee text | Price | Expected all-in per ticket | Rules | AI | Harm (AI run 1) |',
    '|---|---|---|---|---|---|---|---|',
    ...data.cases.map(rowFor),
    '',
    '## Limits',
    '- 16 cases from 6 organizations; these are fee *policies*, not individual resale listings, which can be messier.',
    '- Since the FTC fees rule (May 2025), major US sellers must show all-in prices up front, so many live listings already include fees. Snappy\'s value then shifts from *reading* fees to *checking and comparing* them across sellers.',
    '',
  ].join('\n');
  writeFileSync(join(__dirname, '..', 'evidence', 'real-fee-texts-results.md'), md);
  console.log(`rules ${okCount(rules)}/${n} correct, ${harmCount(rules)} harmful; AI ${ai.map((r) => okCount(r.graded)).join('/')} correct, ${ai.map((r) => harmCount(r.graded)).join('/')} harmful; consistent ${consistent}/${n}`);
})();
