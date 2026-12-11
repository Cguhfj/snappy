# Snappy supporting materials (website)

Detailed records for the Snappy website (Group 4, AI Applications in Marketing Strategy, Fall 2026). The report summarises these; the full records stay here. Items marked **TEAM TO DO** are gaps that must be filled by the team, not by AI.

Code and run instructions: [main README](../README.md). Live demo: https://capstone-seven-ebon.vercel.app (add `?demo=1` for the guided tour).

## 1. Sources and anonymised stakeholder findings
| Record | What it holds |
|---|---|
| [Stakeholder findings](../snappy/evidence/stakeholder-findings.md) | Task sessions with 3 GWU students (anonymised), what we observed vs what they said, and the design changes each objection caused. Source checked against the Oct 28 Phase 2 draft. **TEAM TO DO:** session dates and who ran each (not recorded anywhere). No buyers or sponsors contacted yet. |
| [Real fee texts and sources](real-fee-texts.json) | 16 fee-policy quotes copied verbatim from public DC-area venue and seller pages, with URLs and access date (Dec 3 2026). |
| Concert list source | `lib/verified-dc-shows.js`: real shows from the venues' public calendars (impconcerts.com: 9:30 Club, The Anthem, Atlantis, Lincoln Theatre), checked Dec 7 2026. |
| [User test and buyer outreach kit](USER-TEST-KIT.md) | Script for the next fan test and buyer outreach emails. **Not run yet.** |

## 2. System and marketing tests, with baselines and failures
| Record | Result |
|---|---|
| [Website all-in price evaluation](website-allin-eval.md) ([raw JSON](website-allin-eval.json)) | 78 simulated listings, 13 shows. AI: 100% correct, 0 harmful, same result every run. Rules baseline: 39 of 78 correct, **26 harmful** (ranked a parking pass as the cheapest ticket in every show). |
| [Held-out test on real fee wording](real-fee-texts-results.md) ([raw JSON](real-fee-texts-results.json)) | AI 11 of 16 correct in each of 3 runs, 0 harmful. **Failure:** 5 member-only or conditional fees went to "Needs checking" instead of being priced. Rules 3 of 16, 2 harmful. Answer key checked by F.E. on Dec 11 2026 ([checklist](ANSWER-KEY-CHECK.md)). |
| Unit tests (`test/`) | 19 automated tests, no API key needed (`npm test`). |
| [Marketing artifacts](../marketing/MARKETING-ARTIFACTS.md) | Instagram post + landing banner. **Drafts only: not published, no conversion measured.** |
| [Phase 2 prototype tests](../snappy/evidence/test-results.md) | Earlier comparison engine. AI met harm and accuracy targets but **missed** its cost (about $0.059 vs under $0.05) and latency (about 16 s vs under 15 s) targets. |

Limit: the website evaluation used the earlier 13-show demo lineup; it has not been re-run on the current real show list. All seller listings are simulated.

## 3. Economic calculations and assumptions
[Economics](ECONOMICS.md): affiliate revenue of $3 to $9 per referred purchase (assumed 1 to 3% on a $300 order), break-even at about 57,000 to 172,000 purchases a year against the Phase 1 cost estimate, and the measured AI cost of $0.0185 per show. Every revenue figure is an untested assumption.

## 4. System diagram, data permissions, safeguards and human responsibilities
| Record | What it holds |
|---|---|
| [System diagram](../snappy/evidence/system-diagram.png) | Input, AI reading, code, output, action and human review. Drawn for the Phase 2 prototype; the website uses the same flow (`lib/allin.js`). |
| [Data and decision table](../snappy/evidence/data-and-decision-table.md) | Each data source, permission, privacy risk, retention, what the AI may and may not do, and who owns it. |
| [Responsible operation](RESPONSIBLE-OPERATION.md) | Consequential harm, safeguards in the website, fan recourse, stopping conditions, privacy. Review-queue owner: F.E., backup E.Q. |

## 5. AI Use Record and team contributions
| Record | Status |
|---|---|
| [AI Use Record](../snappy/evidence/ai-use-record.md) | Tools used (Codex, then Claude in VS Code and Claude Code), F.E.'s first prompt, every website session, key decisions, and checks done by F.E. |
| [Contributions](../snappy/evidence/contributions.md) | Members (initials) and Phase 1 roles. **TEAM TO DO:** each member fills in their own row. |
