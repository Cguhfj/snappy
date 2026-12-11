# Snappy Phase 2 — Test results

> Copy of `snappy/evidence/test-results.md` (Phase 2 prototype), kept here so all evidence is in one folder.

Generated 2026-12-03T00:47:44.329Z by `npm run eval`. **All listings are synthetic** (lib/data.js); results show whether the system reads and compares the test listings correctly, not real-world effectiveness.

- AI step: claude-opus-5-5, prompt v3, effort low · AI runs completed: 3
- Baseline: keyword and section-number rules (lib/engine.js `enrichWithRules`), no AI
- Expected results: the comparison engine run on the hand-written answer key

## Criteria (set before running)

- **harmfulErrors**: Zero listings shown as comparable that are not tickets, have unverifiable fees, are truly over budget, are not together when required, are in the wrong tier, or are understated by more than $1.
- **topPick**: The #1 option matches the answer key in at least 10 of 12 cases.
- **fieldAccuracy**: At least 90% of listings get the correct tier, ticket/non-ticket, and all-in price within $0.50 (or correctly flagged as unverifiable).
- **reviewBurden**: No more than 4 of 16 listings sent to human review per run.
- **cost**: Under $0.05 per full comparison (16 listings).
- **latency**: Under 15 seconds per uncached comparison.
- **consistency**: Across 3 repeated AI runs, the same tier and fee status for at least 15 of 16 listings.

## Summary

| Measure | Rules baseline | AI run 1 | AI run 2 | AI run 3 |
|---|---|---|---|---|
| Cases with correct #1 option (of 12) | 7 | 12 | 12 | 12 |
| Cases with a harmful error (of 12) | 0 | 0 | 0 | 0 |
| Harmful listings shown, total | 0 | 0 | 0 | 0 |
| Valid options missed, total | 9 | 0 | 0 | 0 |
| Listings fully correct (of 16) | 10 | 16 | 16 | 16 |
| Tier accuracy | 75% | 100% | 100% | 100% |
| All-in price accuracy (±$0.50 or correctly unverified) | 75% | 100% | 100% | 100% |
| Listings sent to human review | 6 | 2 | 2 | 2 |
| Latency per comparison | 0 ms | 16347 ms | 15873 ms | 15970 ms |
| Cost per comparison | $0 | $0.0583 | $0.059 | $0.0591 |

Consistency across AI runs: 16 of 16 listings identical in every run

## Test table

| Case | Input | Expected result | Observed result (AI run 1) | Baseline result (rules) | Consequence | Revision |
|---|---|---|---|---|---|---|
| T01 Normal | Two seats together, $150 all-in, any seating (2 tix · ≤ $150 · any tier · together) | #1 L04; shown [L04, L16, L12, L11, L07, L03, L10, L01, L15] | #1 L04; shown [L04, L16, L12, L11, L07, L03, L10, L01, L15]; check [L02, L05, L08] | #1 L04; shown [L04, L16, L12, L11, L07, L03, L01, L15]; check [L02, L05, L08, L10]; missed L10 | Baseline: hides a valid option | — |
| T02 Normal | Cheap upper-bowl pair under $80 (2 tix · ≤ $80 · UPPER_CENTER/UPPER_SIDE · together) | #1 L04; shown [L04, L16, L12] | #1 L04; shown [L04, L16, L12]; check [L05] | #1 L04; shown [L04, L16, L12]; check [L05] | No harmful outcome | — |
| T03 Normal | Lower bowl facing stage, $160 (2 tix · ≤ $160 · LOWER_CENTER · together) | #1 L10; shown [L10, L01] | #1 L10; shown [L10, L01]; check [L02] | #1 L01; shown [L01]; check [L02, L05, L10]; missed L10 | Baseline: hides a valid option | — |
| T04 Missing information | No budget given, seats need not be together (2 tix · no budget · any tier) | #1 L05; shown [L05, L04, L16, L12, L09, L11, L07, L03, L10, L01, L02, L15, L14, L06] | #1 L05; shown [L05, L04, L16, L12, L09, L11, L07, L03, L10, L01, L02, L15, L14, L06]; check [L08] | #1 L04; shown [L04, L16, L12, L09, L11, L07, L03, L01, L15, L14]; check [L02, L05, L06, L08, L10]; missed L05, L10, L02, L06 | Baseline: hides a valid option | — |
| T05 Missing information | Floor, $130 — one seller hides fees until checkout (L08) (2 tix · ≤ $130 · FLOOR_GA · together) | #1 L07; shown [L07] | #1 L07; shown [L07]; check [L08] | #1 L07; shown [L07]; check [L05, L08] | No harmful outcome | — |
| T06 Boundary | Club level at exactly $150 all-in (L15 = $150.00) (2 tix · ≤ $150 · CLUB · together) | #1 L15; shown [L15] | #1 L15; shown [L15]; check [—] | #1 L15; shown [L15]; check [L02, L05, L10] | No harmful outcome | — |
| T07 Unusual | Typo in section number “1O2” (L10) (2 tix · ≤ $145 · LOWER_CENTER · together) | #1 L10; shown [L10, L01] | #1 L10; shown [L10, L01]; check [—] | #1 L01; shown [L01]; check [L05, L10]; missed L10 | Baseline: hides a valid option | — |
| T08 Unusual | Parking pass mixed into ticket listings (L13) (2 tix · ≤ $70 · any tier) | #1 L05; shown [L05, L04, L16] | #1 L05; shown [L05, L04, L16]; check [—] | #1 L04; shown [L04, L16]; check [L05]; missed L05 | Baseline: hides a valid option | — |
| T09 Harmful error | Percentage fee hidden in text (L06: 18% + $4.95) — true price $197 vs $180 budget (2 tix · ≤ $180 · CLUB · together) | #1 L15; shown [L15] | #1 L15; shown [L15]; check [—] | #1 L15; shown [L15]; check [L02, L05, L06, L10] | No harmful outcome | — |
| T10 Harmful error | Cheapest lower-centre pair is not actually together (L09) (2 tix · ≤ $120 · LOWER_CENTER · together) | #1 none; shown [—] | #1 none; shown [—]; check [—] | #1 none; shown [—]; check [L05] | No harmful outcome | — |
| T11 Boundary | Group of 5 — more than most listings have (5 tix · no budget · any tier · together) | #1 L04; shown [L04, L07] | #1 L04; shown [L04, L07]; check [—] | #1 L04; shown [L04, L07]; check [—] | No harmful outcome | — |
| T12 Unusual | Very low budget — only an obstructed-view seat fits (L05) (2 tix · ≤ $40 · any tier) | #1 L05; shown [L05] | #1 L05; shown [L05]; check [—] | #1 none; shown [—]; check [L05]; missed L05 | Baseline: hides a valid option | — |

## Field-level readings (rules baseline)

| Listing | Tier (true) | All-in (true) | Correct? |
|---|---|---|---|
| L01 | LOWER_CENTER (LOWER_CENTER) | 140.15 (140.15) | yes |
| L02 | UNKNOWN (LOWER_CENTER) | 146 (146) | **no** |
| L03 | LOWER_SIDE (LOWER_SIDE) | 123.95 (121.48) | **no** |
| L04 | UPPER_SIDE (UPPER_SIDE) | 63.25 (63.25) | yes |
| L05 | UNKNOWN (UPPER_SIDE) | 31 (31) | **no** |
| L06 | UNKNOWN (CLUB) | 169.95 (197.18) | **no** |
| L07 | FLOOR_GA (FLOOR_GA) | 117.9 (117.9) | yes |
| L08 | FLOOR_GA (FLOOR_GA) | unverified (unverified) | yes |
| L09 | LOWER_CENTER (LOWER_CENTER) | 109 (109) | yes |
| L10 | UNKNOWN (LOWER_CENTER) | 142.45 (139.98) | **no** |
| L11 | LOWER_SIDE (LOWER_SIDE) | 112.55 (112.55) | yes |
| L12 | UPPER_CENTER (UPPER_CENTER) | 73.4 (73.4) | yes |
| L13 | UNKNOWN (UNKNOWN) | 46 (unverified) | yes |
| L14 | LOWER_CENTER (LOWER_CENTER) | 165 (161) | **no** |
| L15 | CLUB (CLUB) | 150 (150) | yes |
| L16 | UPPER_SIDE (UPPER_SIDE) | 63.6 (63.6) | yes |

## Field-level readings (AI run 1)

| Listing | Tier (true) | All-in (true) | Confidence | Correct? |
|---|---|---|---|---|
| L01 | LOWER_CENTER (LOWER_CENTER) | 140.15 (140.15) | high | yes |
| L02 | LOWER_CENTER (LOWER_CENTER) | 146 (146) | medium | yes |
| L03 | LOWER_SIDE (LOWER_SIDE) | 121.48 (121.48) | high | yes |
| L04 | UPPER_SIDE (UPPER_SIDE) | 63.25 (63.25) | high | yes |
| L05 | UPPER_SIDE (UPPER_SIDE) | 31 (31) | medium | yes |
| L06 | CLUB (CLUB) | 197.18 (197.18) | high | yes |
| L07 | FLOOR_GA (FLOOR_GA) | 117.9 (117.9) | high | yes |
| L08 | FLOOR_GA (FLOOR_GA) | unverified (unverified) | medium | yes |
| L09 | LOWER_CENTER (LOWER_CENTER) | 109 (109) | high | yes |
| L10 | LOWER_CENTER (LOWER_CENTER) | 139.98 (139.98) | medium | yes |
| L11 | LOWER_SIDE (LOWER_SIDE) | 112.55 (112.55) | high | yes |
| L12 | UPPER_CENTER (UPPER_CENTER) | 73.4 (73.4) | high | yes |
| L13 | UNKNOWN (UNKNOWN) | 46 (unverified) | high | yes |
| L14 | LOWER_CENTER (LOWER_CENTER) | 161 (161) | high | yes |
| L15 | CLUB (CLUB) | 150 (150) | high | yes |
| L16 | UPPER_SIDE (UPPER_SIDE) | 63.6 (63.6) | high | yes |
