# AI Use Record — Snappy Phase 2

Required by Prof. Tadesse's AI Use Policy: what we asked AI to do, what it produced, and what **we** decided. Every team member must be able to explain the code and the claims below.

> **TEAM TO DO:** add screenshots or excerpts of the Claude prompts in VS Code that shaped the Sept–Oct landing page and itinerary build, and any other AI use for the Phase 1 and Phase 2 drafts. Add one line per teammate on what they personally verified.

## Tools used
| Tool | Used for | Who |
|---|---|---|
| Claude in VS Code | Original Snappy landing page and the itinerary prototype (Sept–Nov 2026), deployed to Vercel | *Team to fill in* |
| Claude Code (Claude Opus 5.5), Nov 13 2026 | Rebuilt the prototype as the all-in comparison tool described in the brief; wrote the synthetic listings, test cases, eval script, system diagram, data table and draft documents; drafted the updated brief and deck from the team's Phase 1 brief and Phase 2 draft | F.E. (session owner) |
| Claude API (claude-opus-5-5) | **Inside the product**: reads each listing and returns seat tier, fees, seats-together, is-ticket and confidence | Runs when the app or `npm run eval` is used |

## Important interactions (Claude Code session, Nov 13)
1. **Prompt (F.E.):** “Take control of my laptop and hand me [the Phase 2] deliverables…” with the assignment table.
   **AI did:** searched the laptop, read the Phase 2 instructions, AI policy, Phase 1 brief, Phase 2 draft and the existing code.
   **AI flagged:** the prototype (concert itinerary, 8 sample concerts, no AI) did not match the brief (AI-assisted all-in price comparison). It also flagged that it would not invent stakeholder evidence or test results.
2. **Decision (F.E.):** chose “rebuild as price comparison”, confirmed the 3-student test was real, and chose the Claude API for the AI step.
3. **Design choices the AI proposed that we accepted:** the AI only *reads* listings; plain code does the maths and ranking; unverifiable fees and unclear tiers are never ranked; a rules-only baseline runs on the same data; human review overrides are saved and applied; synthetic data is labelled everywhere.
4. **Proposals considered and rejected:** keeping the itinerary app (contradicts our own customer findings); a live-data integration (no authorized data source); a BUY/WAIT feature (removed after customer testing).
5. **Testing:** criteria were written in `tests/cases.js` before results were run. The rules baseline was run on Nov 13. AI results come only from real runs of `npm run eval` and are saved in `evidence/test-results.md/.json` with time stamps. **No AI results were typed in by hand.**

## What we verified ourselves
- *Team to fill in:* e.g. “E.Q. re-ran `npm test` and `npm run eval` on their own laptop and got the same baseline numbers”, “C.B. read lib/engine.js and can explain the safeguard rules”, “I.B. checked the fee maths for L01, L06, L14 by hand”.

## Limits of AI output we are aware of
- The listings are synthetic and written by AI with team review. They imitate real formats but are not evidence about real sellers.
- Claude's readings can change between runs; we measure this (consistency across 3 runs) rather than assume it.
- A model confidence label is not a validated probability; we use it only to send listings to human review.
