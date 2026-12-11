# Snappy — Phase 2 prototype

**Group 4 (Undergraduate)** · I.B., C.B., G.I., F.E., E.Q.
AI Applications in Marketing Strategy · Prof. Mike Tadesse · Fall 2026

Snappy compares the **all-in price** of concert tickets across sellers. Claude reads each seller's messy listing text and turns it into a standard seat tier and fee amounts. Plain code then does the maths, ranks the options and flags anything it cannot verify. Snappy never buys tickets and never says “buy now” or “wait”.

> ⚠️ **All listings are synthetic.** Sellers A–D are mock integrations. Seller links, price alerts and purchases are simulated. See *Data status* below.

## Run it (about 3 minutes)

Requires **Node.js 20.6 or newer** (`node -v`).

```bash
npm install
cp .env.example .env      # then paste the team's Anthropic API key into .env
npm start                 # open http://localhost:3000
```

Without a key the app still runs, using the **rules baseline**, and says so on screen.

### Demo script (input → AI → output → action → human review)
1. **Input:** 2 tickets, $150 all-in, seats together, engine = *AI-assisted* → **Compare**.
2. **AI + output:** each card shows the standard tier, the fee breakdown, the raw listing text it relied on, and the AI's confidence. “Needs checking” lists anything not verifiable.
3. **Baseline:** switch the engine to *Rules baseline* and compare again; note which options disappear or move to “Needs checking”.
4. **Action:** *Go to seller* (mock link) or *Set price alert* (simulated). *Report a problem* sends a listing back to review.
5. **Human review:** open **Review queue**, type your name, correct a tier or mark fees unverifiable; the comparison re-runs with the correction applied.

### Tests
```bash
npm test          # 10 deterministic unit tests, no API key needed
npm run eval      # 12 evaluation cases: answer key vs rules baseline vs AI (3 repeated runs)
```
`npm run eval` writes `evidence/test-results.md` and `.json`. Each AI run costs about a cent or two (it prints the measured cost).

## How it works

| File | What it does |
|---|---|
| `lib/data.js` | Synthetic event, seat tiers, section map, and 16 listings with a hidden answer key (`truth`) |
| `lib/ai.js` | One Claude call reads all listings and returns schema-checked JSON (tier, fees, together, is-ticket, confidence). Cached in `.cache/` |
| `lib/engine.js` | Rules baseline, all-in maths, filters, ranking, safeguards, human overrides |
| `lib/scoring.js` | Scores results against the answer key (harmful errors, missed options, field accuracy) |
| `server.js` | Small Node HTTP server: `/api/compare`, `/api/review`, `/api/alert`, `/api/status` |
| `public/` | Browser interface |
| `tests/` | Unit tests and the 12 evaluation cases with criteria fixed in advance |
| `evidence/` | Phase 2 test results. The system diagram, data table, stakeholder findings, AI Use Record and contributions are in the main [`evidence/`](../evidence/) folder |

**Dependencies:** `@anthropic-ai/sdk`, `zod`. Model: `claude-opus-5-5` at low effort.

## Data status
| Item | Status |
|---|---|
| Ticket listings | **Synthetic**, written by the team to imitate real seller formats |
| Seller integrations | **Mock**; no live API, no scraping |
| Venue seat map | **Simplified and synthetic**; based loosely on Capital One Arena numbering |
| Price alerts | **Simulated**; stored in `data/alerts.json`, nothing is sent |
| Personal data | None collected. Search inputs are not stored. Listings sent to Claude contain no personal data |
| API key | Local `.env` only; never committed, never sent to the browser |

## Known limitations
- Results on synthetic listings do not show real-world accuracy. Real fee formats may be messier or change without notice.
- No authorized live data source has been confirmed; that is the largest open dependency.
- Claude's output can vary between runs; `npm run eval` measures consistency across 3 runs.
- The confidence label is the model's own judgement, not a validated probability. It is used only to send listings to review.
- One event, one venue, 16 listings; seat tiers are hand-defined for that venue.
- Overrides are stored in a local JSON file (single user, no accounts or authentication).
- No deployment: the Vercel landing page from Phase 1 cannot run the server; run locally with the steps above.
- The earlier itinerary prototype (Sept–Nov 2026) is kept unchanged in the team's original `capstone` folder.

## Snapshot
Dated snapshot for submission: `snappy-phase2-2026-11-13.zip` (excludes `node_modules`, `.env`, `.cache`).
