# Snappy: supporting materials (evidence folder)

Group 4 · AI Applications in Marketing Strategy · Fall 2026. Everything below is in this folder. Teammates are shown by initials.

Prototype, run steps and limitations: [PROTOTYPE.md](https://github.com/Cguhfj/snappy/blob/main/PROTOTYPE.md). Live demo: https://capstone-seven-ebon.vercel.app

## 1. Sources and anonymised customer / stakeholder findings
| File | What it holds |
|---|---|
| [stakeholder-findings.md](stakeholder-findings.md) | 3 GWU students (anonymised) in task-based sessions run by I.B. on or before Oct 28 2026: what we observed, what they said, and the design change each objection caused. No buyers or sponsors contacted yet. |
| [real-fee-texts.json](real-fee-texts.json) | 16 fee-policy quotes copied word for word from public DC-area venue and seller pages, with URLs and access date (Dec 3 2026). |
| [USER-TEST-KIT.md](USER-TEST-KIT.md) | Script for the next fan test and buyer outreach emails. Not run yet. |
| Concert list | `lib/verified-dc-shows.js`: real shows from the venues' public calendars (impconcerts.com: 9:30 Club, The Anthem, Atlantis, Lincoln Theatre), checked Dec 7 2026. |

## 2. System and marketing tests, with baselines and failures
| File | Result |
|---|---|
| [website-allin-eval.md](website-allin-eval.md) ([JSON](website-allin-eval.json)) | 78 simulated listings, 13 shows. **AI:** 100% correct, 0 harmful, same answer every run, $0.0185 and 4.8 s per show. **Rules baseline:** 39 of 78 correct, 26 harmful (ranked a parking pass as the cheapest ticket in every show). |
| [real-fee-texts-results.md](real-fee-texts-results.md) ([JSON](real-fee-texts-results.json)) | Held-out test on real fee wording. **AI:** 11 of 16 correct in each of 3 runs, 0 harmful. **Rules:** 3 of 16, 2 harmful. |
| [ANSWER-KEY-CHECK.md](ANSWER-KEY-CHECK.md) | Answer key checked by F.E. (Dec 11 2026); key kept as written. |
| [phase2-test-results.md](phase2-test-results.md) | Phase 2 prototype, 12 cases, 3 AI runs. AI 12 of 12 top picks vs rules 7 of 12, 0 harmful for both. |
| [marketing/MARKETING-ARTIFACTS.md](marketing/MARKETING-ARTIFACTS.md) | Marketing test: Instagram post ([image](marketing/instagram-post.png)) and landing banner ([screenshot](marketing/landing-from-post.jpg)). Drafts only: not published, no conversion measured. |
| `test/` in the repository | 19 automated website tests (`npm test`), all passing on Dec 10 2026. |

**Failures we report:** the AI sent 5 of 16 real conditional or member-only fees to "Needs checking" instead of pricing them; the Phase 2 AI missed its cost target (about $0.059 vs under $0.05) and latency target (about 16 s vs under 15 s); the website evaluation used the earlier 13-show demo lineup and has not been re-run on the current real show list; all seller listings are simulated; marketing conversion was not measured.

## 3. Economic calculations and assumptions
| File | What it holds |
|---|---|
| [ECONOMICS.md](ECONOMICS.md) | Affiliate revenue of $3 to $9 per referred purchase (assumed 1 to 3% on a $300 order); break-even at about 57,000 to 172,000 purchases a year against the Phase 1 cost estimate of about $515,000; measured AI cost of $0.0185 per show. Each line is marked measured or assumption. |

## 4. System diagram, data permissions, safeguards and human responsibilities
| File | What it holds |
|---|---|
| [system-diagram.png](system-diagram.png) ([SVG](system-diagram.svg)) | Input, AI reading, code, output, action and human review. Drawn for the Phase 2 prototype; the website uses the same flow (`lib/allin.js`). |
| [data-and-decision-table.md](data-and-decision-table.md) | Phase 2 data sources, access rights, sensitivity, retention, what the AI may and may not do, approvals and owners. |
| [RESPONSIBLE-OPERATION.md](RESPONSIBLE-OPERATION.md) | Website safeguards, consequential harm, fan recourse, stopping conditions, privacy. Review-queue owner F.E., backup E.Q. |

![System diagram](system-diagram.png)

**Website data and permissions**

| Data | Source | Permission and handling |
|---|---|---|
| Concert list | Venues' public event calendars | Public listings; each show links to the venue's own page. Snappy sells nothing. |
| Seller listings and fees in the price check | Simulated by `lib/allin.js` | Not from any seller, labelled as simulated on screen. |
| Fee text sent to the AI | The simulated listings | Sent to the Claude API from the server only. No personal data is sent. The key stays in `.env`. |
| Saved AI readings | `data/allin-cache.json` | Earlier Claude readings, replayed when no key is set. |
| Nearby places | OpenStreetMap (Overpass, Nominatim) | Open data, © OpenStreetMap contributors. Saved snapshot in `data/places-snapshot.json`. |
| Saved shows, plans, groups, reports | The fan's own browser | Stored in that browser only. No accounts, nothing sent to a server. |
| Ticketmaster, SeatGeek, Supabase | Official APIs | Code included, not connected (no keys). Only official APIs, no scraping. |

## 5. AI Use Record and team contributions
| File | What it holds |
|---|---|
| [ai-use-record.md](ai-use-record.md) | Tools (Codex, then Claude in VS Code, Claude Code, and the Claude API inside the product), F.E.'s first prompt, every website session from Nov 30 to Dec 10, key decisions and what F.E. checked. |
| [contributions.md](contributions.md) | Each member's hands-on task, whose work they reviewed and the business point they can explain. Meeting dates were not recorded. |
