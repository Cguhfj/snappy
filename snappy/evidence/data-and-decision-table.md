# Data-and-decision table

Status key: **Built** = in the prototype now · **Mock** = simulated in the prototype · **Proposed** = policy for a live version, not built.

| Data / decision | Source | Purpose | Access rights | Sensitivity | Retention | Permitted actions | Approval needed | Human owner | Status |
|---|---|---|---|---|---|---|---|---|---|
| Ticket listings (section text, price, fee text, qty) | Synthetic, written by team (`lib/data.js`) | Compare all-in prices | Anyone running the prototype | None (synthetic) | Kept in repo | AI reads; code computes and ranks | None | Data & Evaluation lead | **Mock** |
| Live listings from sellers | Authorized seller API or licensed data provider | Same as above | Snappy servers only, under provider terms | Low (public prices) but licence-restricted | Only as the provider agreement allows | Read, compare, link out | Team + provider agreement before any integration | Product & Technical lead | **Proposed** — no source confirmed |
| Fan search inputs (qty, budget, tiers, together) | Fan, in the browser form | Filter and rank results | That fan's session only | Low; budget can reveal finances | Not stored by the prototype; proposed 30 days if accounts are added | Filter and rank only | None | Trust & Responsible Deployment lead | **Built** |
| AI reading of each listing (tier, fees, together, is-ticket, confidence) | Claude API (`lib/ai.js`) | Turn messy text into comparable fields | Server only; API key in local `.env`, never in the browser | Low (synthetic listings sent; no personal data sent to the model) | Cached in `.cache/` for repeat runs; deletable | Suggest fields only. **May not** compute totals, rank, or recommend buy/wait | None per run; any prompt or model change needs team sign-off + re-run of `npm run eval` | Product & Technical lead | **Built** |
| All-in price and ranking | Plain code (`lib/engine.js`) | Show comparable options | — | — | Not stored | Rank verified listings; push unverified/unclear ones to “Needs checking” | Changes to fee maths or ranking rules need team sign-off + tests passing | Data & Evaluation lead | **Built** |
| Human review corrections | Team reviewers (Review tab) | Fix wrong tiers/fees; clear flags | Team only | Low | `data/overrides.json` + audit trail in `data/review-log.jsonl` | Override AI/rules fields for one listing | Reviewer name recorded on every change | Trust & Responsible Deployment lead | **Built** |
| Fan “wrong total” reports | Fan, “Report a problem” button | Catch errors the system missed | Team only | Low | Same log as above | Sends listing back to review (confidence → low) | None | Trust & Responsible Deployment lead | **Built** |
| Price alerts | Fan | Notify when price drops | That fan | Low | `data/alerts.json` | Store target only | — | Product & Technical lead | **Mock** — no notifications sent |
| Purchase | Seller's own site | — | — | Payment data never touches Snappy | — | **Snappy never buys.** “Go to seller” is a mock link | Fan decides on seller's site | Fan | **Not built by design** |

## Consequential harmful error and safeguard

**Error:** Snappy shows a listing as cheaper or within budget when the real checkout price is higher — for example a percentage fee buried in text (“18% service charge”) that a simple rule misses, or fees “calculated at checkout”. A fan could commit to a ticket they cannot afford, or skip a genuinely better option.

**Safeguards (built):**
1. The AI only extracts fee amounts; code does the maths, so totals are reproducible and testable.
2. Any listing with fees that are not stated as amounts is labelled “Fees not verifiable” and **never ranked**; it goes to “Needs checking”.
3. Unclear seat tier or low AI confidence also blocks ranking.
4. Every result shows the fee breakdown and the raw listing text it relied on, and tells the fan to confirm the total at the seller's checkout.
5. Fans can report a wrong total; that listing returns to human review immediately.
6. Test cases T05 and T09 check this specific failure on every run (`npm run eval`).
