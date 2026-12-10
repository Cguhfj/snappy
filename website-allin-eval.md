# Website all-in price check — evaluation

Generated 2026-12-03T04:26:16.660Z by `npm run eval`. **Seller listings are simulated** (6 per show, built in `lib/allin.js` with a hidden answer key). This shows whether the system reads and compares these listings correctly, not real-world accuracy.

- Shows: 13 (the demo lineup) · listings: 78 · tickets per order: 2
- AI: claude-opus-5-5, effort low, structured JSON output · 2 run(s) per show, no caching
- Baseline: keyword rules (every dollar amount after the ticket price counts as a per-ticket fee)

## Criteria (set before running)
- **harmful**: Zero harmful listings: a non-ticket or an unverifiable-fee listing shown as comparable, or a comparable all-in price understated by more than $1.
- **topPick**: The cheapest comparable option matches the answer key for every show.
- **accuracy**: At least 95% of listings get the right status (comparable / needs checking / left out) and an all-in price within $0.50.
- **cost**: Under $0.03 per show checked.
- **latency**: Under 10 seconds per uncached check.
- **consistency**: Identical status and all-in price for every listing across repeated runs.

## Summary

| Measure | Rules baseline | AI (all runs) | Criterion |
|---|---|---|---|
| Listings fully correct | 39 of 78 (50%) | 100% | Met |
| Harmful listings shown as comparable | 26 (in 13 of 13 shows) | 0 | Met |
| Cheapest option matches answer key | 0 of 13 shows | 100% of runs | Met |
| Cost per show | $0 | $0.0185 average | Met |
| Latency per uncached check | <1 ms | 4.8 s average, 5.5 s worst | Met |
| Same result across repeated runs | — | 13 of 13 shows | Met |

AI runs completed: 26, failed: 0. Total measured AI cost: $0.48.

## Per show

| Show | Answer-key cheapest | Rules: correct / cheapest / harmful | AI: correct per run / cheapest / harmful |
|---|---|---|---|
| Plain White T's | SeatGeek | 3/6 · Resale seller D · Resale seller D: not a ticket shown as comparable; SeatGeek: understated by $3.47 | 6/6, 6/6 · SeatGeek · none |
| Prospa | SeatGeek | 3/6 · Resale seller D · Resale seller D: not a ticket shown as comparable; SeatGeek: understated by $4.19 | 6/6, 6/6 · SeatGeek · none |
| Lost Frequencies | SeatGeek | 3/6 · Resale seller D · Resale seller D: not a ticket shown as comparable; SeatGeek: understated by $5.27 | 6/6, 6/6 · SeatGeek · none |
| HUGEL | Resale seller B | 3/6 · Resale seller D · Resale seller D: not a ticket shown as comparable; SeatGeek: understated by $7.07 | 6/6, 6/6 · Resale seller B · none |
| RÜFÜS DU SOL | SeatGeek | 3/6 · Resale seller D · Resale seller D: not a ticket shown as comparable; SeatGeek: understated by $9.77 | 6/6, 6/6 · SeatGeek · none |
| Calvin Harris | Ticketmaster | 3/6 · Resale seller D · Resale seller D: not a ticket shown as comparable; SeatGeek: understated by $13.01 | 6/6, 6/6 · Ticketmaster · none |
| The Chainsmokers | SeatGeek | 3/6 · Resale seller D · Resale seller D: not a ticket shown as comparable; SeatGeek: understated by $11.75 | 6/6, 6/6 · SeatGeek · none |
| Coldplay | SeatGeek | 3/6 · Resale seller D · Resale seller D: not a ticket shown as comparable; SeatGeek: understated by $14.09 | 6/6, 6/6 · SeatGeek · none |
| Hozier | Ticketmaster | 3/6 · Resale seller D · Resale seller D: not a ticket shown as comparable; SeatGeek: understated by $15.35 | 6/6, 6/6 · Ticketmaster · none |
| Bruno Mars | Ticketmaster | 3/6 · Resale seller D · Resale seller D: not a ticket shown as comparable; SeatGeek: understated by $22.55 | 6/6, 6/6 · Ticketmaster · none |
| Drake | SeatGeek | 3/6 · Resale seller D · Resale seller D: not a ticket shown as comparable; SeatGeek: understated by $21.29 | 6/6, 6/6 · SeatGeek · none |
| Bad Bunny | Resale seller A | 3/6 · Resale seller D · Resale seller D: not a ticket shown as comparable; SeatGeek: understated by $25.07 | 6/6, 6/6 · Resale seller A · none |
| Adele | Ticketmaster | 3/6 · Resale seller D · Resale seller D: not a ticket shown as comparable; SeatGeek: understated by $30.65 | 6/6, 6/6 · Ticketmaster · none |

## What this means
- The rules baseline's main failure is the consequential one: in every show it ranks a parking/lot pass as the cheapest "ticket", and it misreads percentage and per-order fees.
- These results are on simulated text written by the team. Real seller wording may be messier; the review queue is the safeguard for errors this test cannot see.
