# AI Use Record — Snappy Phase 2

Required by Prof. Tadesse's AI Use Policy: what we asked AI to do, what it produced, and what **we** decided. Every team member must be able to explain the code and the claims below.


## Tools used
| Tool | Used for | Who |
|---|---|---|
| Codex (course environment, GPT-5.6 Terra), then Claude in VS Code | Original Snappy landing page and the itinerary prototype (Sept–Nov 2026), deployed to Vercel. The work started in Codex and then moved to Claude. | F.E. |
| Claude Code (Claude Opus 5.5), Nov 13 2026 | Rebuilt the prototype as the all-in comparison tool described in the brief; wrote the synthetic listings, test cases, eval script, system diagram, data table and draft documents; drafted the updated brief and deck from the team's Phase 1 brief and Phase 2 draft | F.E. (session owner) |
| Claude Code (Claude Opus 5.5), Nov 30 – Dec 10 2026 | Website work in a Claude project, one thread per task (below) | F.E. (session owner) |
| Claude API (claude-opus-5-5) | **Inside the product**: reads each listing and returns seat tier, fees, seats-together, is-ticket and confidence | Runs when the app or `npm run eval` is used |

## First prompt (F.E., Sept–Oct 2026 landing page, started in Codex)
Excerpt of the prompt that started the original landing page, as F.E. pasted it on Dec 11 2026 (the end of the pasted text was cut off):

> Build a simple, modern, mobile-friendly landing page in this folder. The product is Snappy, which helps sports fans, ticketing agencies, and people attending sporting events solve the difficulty of planning and managing the entire experience around attending a sporting event — including transportation, parking, hotels, venue information, delays, weather, food, social coordination, and last-minute game updates. Snappy is an all-in-one sports event itinerary and companion app that helps people plan their trip to a sporting event before, during, and after the game.
>
> Features: venues and bookable sporting events in one place; real-time updates on delays, weather and cancellations; group chats for people attending the same event; finding other people if you go alone; nearby hotels, parking, stadium maps, transport and in-stadium food; live updates for people who are late; language support for international fans; post-trip reports.
>
> Landing page requirements: (1) hero with headline, short description, "Get Started" button, icons or emojis only, no external images; (2) problem section; (3) solution section; (4) three feature cards: Everything in One Itinerary, Real-Time Game & Travel Updates, Find Your People; (5) three sample testimonials (a sports fan, a ticketing agency representative, someone attending alone), (6) clearly labelled as samples, not real reviews; (7) email signup that saves and sends nothing and just shows "Thank you!"; (8) footer. Design: premium, modern sports-tech startup; clean, energetic, minimal, mobile-first, slightly futuristic, easy to navigate.

**What the team decided later:** the product moved from sporting events to concerts, and then (Phase 2, after the student sessions) to the AI all-in ticket price comparison. The itinerary idea survives as the website's "Plan the night" feature.

## Important interactions (Claude Code session, Nov 13)
1. **Prompt (F.E.):** “Take control of my laptop and hand me [the Phase 2] deliverables…” with the assignment table.
   **AI did:** searched the laptop, read the Phase 2 instructions, AI policy, Phase 1 brief, Phase 2 draft and the existing code.
   **AI flagged:** the prototype (concert itinerary, 8 sample concerts, no AI) did not match the brief (AI-assisted all-in price comparison). It also flagged that it would not invent stakeholder evidence or test results.
2. **Decision (F.E.):** chose “rebuild as price comparison”, confirmed the 3-student test was real, and chose the Claude API for the AI step.
3. **Design choices the AI proposed that we accepted:** the AI only *reads* listings; plain code does the maths and ranking; unverifiable fees and unclear tiers are never ranked; a rules-only baseline runs on the same data; human review overrides are saved and applied; synthetic data is labelled everywhere.
4. **Proposals considered and rejected:** keeping the itinerary app (contradicts our own customer findings); a live-data integration (no authorized data source); a BUY/WAIT feature (removed after customer testing).
5. **Testing:** criteria were written in `tests/cases.js` before results were run. The rules baseline was run on Nov 13. AI results come only from real runs of `npm run eval` and are saved in `evidence/test-results.md/.json` with time stamps. **No AI results were typed in by hand.**

## What we verified ourselves
- **F.E.** did the team's checks of the AI's work, including the answer key for the real fee wording test (Dec 11 2026, [checklist](../../evidence/ANSWER-KEY-CHECK.md)).

## Limits of AI output we are aware of
- The listings are synthetic and written by AI with team review. They imitate real formats but are not evidence about real sellers.
- Claude's readings can change between runs; we measure this (consistency across 3 runs) rather than assume it.
- A model confidence label is not a validated probability; we use it only to send listings to human review.


## Website sessions (Claude Code project, Nov 30 – Dec 10 2026)
Taken from the project's thread list. Prompts were written by F.E.; each line says what the AI did. **TEAM TO DO:** add what the team decided or rejected in each, where it isn't stated.

| Dates | Task asked | What the AI did |
|---|---|---|
| Nov 30 – Dec 3 | Make Snappy fully functional | Added the AI all-in price check to the website (`lib/allin.js`), the review queue, guided demo, the website evaluation (`evidence/website-allin-eval.md`) and the held-out test on real fee wording (`evidence/real-fee-texts-results.md`) |
| Dec 4 | Demo Snappy in Safari | Ran the demo in Safari |
| Dec 5 | Deploy Snappy to Vercel for group | Deployed the website to https://capstone-seven-ebon.vercel.app |
| Dec 7 | Draft my Testing & Results slide | Drafted F.E.'s slide from the measured results |
| Dec 7 | Show real DC concerts on website | Replaced the fictional demo lineup with real DC shows from venue calendars (`lib/verified-dc-shows.js`), because the team wanted real shows only; redeployed |
| Dec 8 | Screenshot proof of test improvements | Took before/after screenshots |
| Dec 10 | Write report's system and testing sections; prototype links and run guide | Drafted report sections, the run guide, this evidence index and `ECONOMICS.md`; relabelled simulated prices on real shows as "Example all-in price · simulated listings"; published the repository |

Decision recorded: teammates appear as initials in this public repository (F.E., Dec 10).
