// Runs every test case through (1) the answer key, (2) the rules baseline, and
// (3) the AI step repeated N times, then writes evidence/test-results.{md,json}.
// Usage: npm run eval            (AI runs only if ANTHROPIC_API_KEY is in .env)
//        npm run eval -- --runs 5
import { writeFileSync, mkdirSync } from 'node:fs';
import { CASES, CRITERIA } from '../tests/cases.js';
import { PUBLIC, scoreCase, fieldAccuracy } from '../lib/scoring.js';
import { compare, enrichWithRules } from '../lib/engine.js';
import { enrichWithAI, aiAvailable, MODEL, PROMPT_VERSION } from '../lib/ai.js';

const runsArg = process.argv.indexOf('--runs');
const RUNS = runsArg > -1 ? Number(process.argv[runsArg + 1]) : 3;
const OUT = new URL('../evidence/', import.meta.url);
mkdirSync(OUT, { recursive: true });

const fmtQuery = (q) => `${q.qty} tix · ${q.budget == null ? 'no budget' : `≤ $${q.budget}`} · ${q.tiers.length ? q.tiers.join('/') : 'any tier'}${q.needTogether ? ' · together' : ''}`;
const fmtObs = (s) => `#1 ${s.observedTop}; shown [${s.shown.join(', ') || '—'}]; check [${s.needsCheck.join(', ') || '—'}]${s.harmful.length ? `; **HARMFUL: ${s.harmful.join('; ')}**` : ''}${s.missed.length ? `; missed ${s.missed.join(', ')}` : ''}`;

// Rules baseline
const rulesEnriched = PUBLIC.map(enrichWithRules);
const rulesStart = performance.now();
const rulesScores = CASES.map((c) => scoreCase(compare(PUBLIC, rulesEnriched, c.query), c.query));
const rulesLatency = Math.round(performance.now() - rulesStart);
const rulesFields = fieldAccuracy(rulesEnriched);

// AI runs
const aiRuns = [];
let aiError = null;
if (aiAvailable()) {
  for (let r = 0; r < RUNS; r++) {
    try {
      const out = await enrichWithAI(PUBLIC, { useCache: false });
      aiRuns.push({ ...out, scores: CASES.map((c) => scoreCase(compare(PUBLIC, out.enriched, c.query), c.query)), fields: fieldAccuracy(out.enriched) });
      console.log(`AI run ${r + 1}/${RUNS}: ${out.meta.latencyMs} ms, $${out.meta.costUsd}`);
    } catch (err) { aiError = String(err.message || err); console.error('AI run failed:', aiError); break; }
  }
} else {
  aiError = 'Not run: no ANTHROPIC_API_KEY in .env';
}

// Consistency across AI runs: same tier + fee status for each listing in every run
let consistent = null;
if (aiRuns.length > 1) {
  consistent = PUBLIC.filter((l) => {
    const sig = aiRuns.map((run) => { const e = run.enriched.find((x) => x.id === l.id); return e ? `${e.tier}|${e.feesStatus}|${e.isTicket}` : 'missing'; });
    return sig.every((s) => s === sig[0]);
  }).length;
}

const sum = (arr, f) => arr.reduce((a, x) => a + f(x), 0);
const summary = (scores, fields) => ({
  topMatch: scores.filter((s) => s.topMatch).length,
  harmfulCases: scores.filter((s) => s.harmful.length).length,
  harmfulTotal: sum(scores, (s) => s.harmful.length),
  missedTotal: sum(scores, (s) => s.missed.length),
  fieldsAllOk: fields.allFieldsOk, tierPct: fields.tier, pricePct: fields.price, ticketPct: fields.ticket, adjacentPct: fields.adjacent,
});
const rulesSummary = { ...summary(rulesScores, rulesFields), reviewQueue: rulesEnriched.filter((e) => e.tier === 'UNKNOWN' || e.feesStatus === 'unverified').length, latencyMs: rulesLatency, costUsd: 0 };
const aiSummaries = aiRuns.map((run) => ({ ...summary(run.scores, run.fields), reviewQueue: run.enriched.filter((e) => e.tier === 'UNKNOWN' || e.feesStatus === 'unverified' || e.confidence === 'low').length, latencyMs: run.meta.latencyMs, costUsd: run.meta.costUsd, tokens: run.meta.inputTokens + run.meta.outputTokens }));

const stamp = new Date().toISOString();
writeFileSync(new URL('test-results.json', OUT), JSON.stringify({ stamp, model: MODEL, promptVersion: PROMPT_VERSION, runs: aiRuns.length, aiError, consistent, rulesSummary, aiSummaries, rulesScores, aiRuns: aiRuns.map((r) => ({ meta: r.meta, scores: r.scores, fields: r.fields, enriched: r.enriched })), rulesFields }, null, 2));

// Markdown report
const first = aiRuns[0];
let md = `# Snappy Phase 2 — Test results\n\nGenerated ${stamp} by \`npm run eval\`. **All listings are synthetic** (lib/data.js); results show whether the system reads and compares the test listings correctly, not real-world effectiveness.\n\n`;
md += `- AI step: ${MODEL}, prompt ${PROMPT_VERSION}, effort low · AI runs completed: ${aiRuns.length}${aiError ? ` · **${aiError}**` : ''}\n- Baseline: keyword and section-number rules (lib/engine.js \`enrichWithRules\`), no AI\n- Expected results: the comparison engine run on the hand-written answer key\n\n`;
md += `## Criteria (set before running)\n\n${Object.entries(CRITERIA).map(([k, v]) => `- **${k}**: ${v}`).join('\n')}\n\n`;
md += `## Summary\n\n| Measure | Rules baseline | ${aiSummaries.length ? aiSummaries.map((_, i) => `AI run ${i + 1}`).join(' | ') : 'AI'} |\n|---|---|${aiSummaries.length ? aiSummaries.map(() => '---').join('|') : '---'}|\n`;
const row = (label, f) => `| ${label} | ${f(rulesSummary)} | ${aiSummaries.length ? aiSummaries.map(f).join(' | ') : 'not run'} |\n`;
md += row('Cases with correct #1 option (of 12)', (s) => s.topMatch);
md += row('Cases with a harmful error (of 12)', (s) => s.harmfulCases);
md += row('Harmful listings shown, total', (s) => s.harmfulTotal);
md += row('Valid options missed, total', (s) => s.missedTotal);
md += row('Listings fully correct (of 16)', (s) => s.fieldsAllOk);
md += row('Tier accuracy', (s) => `${s.tierPct}%`);
md += row('All-in price accuracy (±$0.50 or correctly unverified)', (s) => `${s.pricePct}%`);
md += row('Listings sent to human review', (s) => s.reviewQueue);
md += row('Latency per comparison', (s) => `${s.latencyMs} ms`);
md += row('Cost per comparison', (s) => `$${s.costUsd}`);
md += `\nConsistency across AI runs: ${consistent == null ? 'not measured (needs 2+ AI runs)' : `${consistent} of 16 listings identical in every run`}\n\n`;
md += `## Test table\n\n| Case | Input | Expected result | Observed result (AI run 1) | Baseline result (rules) | Consequence | Revision |\n|---|---|---|---|---|---|---|\n`;
CASES.forEach((c, i) => {
  const exp = rulesScores[i];
  const ai = first ? first.scores[i] : null;
  const rs = rulesScores[i];
  const consequence = [ai && ai.harmful.length ? 'AI: fan could overpay or get unsuitable seats' : null, rs.harmful.length ? 'Baseline: fan could overpay or get unsuitable seats' : null, ai && ai.missed.length ? 'AI: hides a valid option' : null, rs.missed.length ? 'Baseline: hides a valid option' : null].filter(Boolean).join('; ') || 'No harmful outcome';
  md += `| ${c.id} ${c.type} | ${c.title} (${fmtQuery(c.query)}) | #1 ${exp.expectedTop}; shown [${exp.expectedShown.join(', ') || '—'}] | ${ai ? fmtObs(ai) : 'not run'} | ${fmtObs(rs)} | ${consequence} | ${c.revision || '—'} |\n`;
});
md += `\n## Field-level readings (rules baseline)\n\n| Listing | Tier (true) | All-in (true) | Correct? |\n|---|---|---|---|\n`;
rulesFields.rows.forEach((r) => { md += `| ${r.id} | ${r.tier} (${r.trueTier}) | ${r.allIn ?? 'unverified'} (${r.trueAllIn ?? 'unverified'}) | ${r.tierOk && r.ticketOk && r.priceOk ? 'yes' : '**no**'} |\n`; });
if (first) {
  md += `\n## Field-level readings (AI run 1)\n\n| Listing | Tier (true) | All-in (true) | Confidence | Correct? |\n|---|---|---|---|---|\n`;
  first.fields.rows.forEach((r) => { md += `| ${r.id} | ${r.tier} (${r.trueTier}) | ${r.allIn ?? 'unverified'} (${r.trueAllIn ?? 'unverified'}) | ${r.confidence} | ${r.tierOk && r.ticketOk && r.priceOk ? 'yes' : '**no**'} |\n`; });
}
writeFileSync(new URL('test-results.md', OUT), md);
console.log(`Wrote evidence/test-results.md (rules baseline: ${rulesSummary.topMatch}/12 correct #1, ${rulesSummary.harmfulCases} harmful cases; AI runs: ${aiRuns.length})`);
