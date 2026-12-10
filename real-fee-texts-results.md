# Held-out test on real fee wording

Generated 2026-12-03T04:08:00.206Z. 16 cases of **real fee text copied verbatim** from public DC-area venue, presenter and ticket-seller pages (accessed 2026-12-03; sources and quotes in `real-fee-texts.json`). These are fee policies, not live seller listings; ticket prices are test inputs chosen by the team. The answer key was written from the quoted text and **should be checked by a teammate**. 2 tickets per order. AI: claude-opus-5-5, 3 runs, same prompt as the website.

## Summary

| Measure | Rules baseline | AI (per run) |
|---|---|---|
| Cases fully correct (of 16) | 3 | 11 / 11 / 11 |
| Harmful errors (understated, or unverifiable shown as verified) | 2 | 0 / 0 / 0 |
| Same answer in every run | — | 16 of 16 |
| Cost / latency per run | $0 / <1 ms | $0.0439 / 13.1 s |

## Case by case (AI ✓/✗ per run; values from run 1)

| Case | Source | Real fee text | Price | Expected all-in per ticket | Rules | AI | Harm (AI run 1) |
|---|---|---|---|---|---|---|---|
| R01 | [Washington Performing Arts — Ticket policies](https://www.washingtonperformingarts.org/ticket-policies/) | “A 15% per ticket handling fee. An additional $1.50 per ticket facility fee.” | $50 | $59.00 (ranked) | ✗ $51.50 (ranked) **understated by $7.50** | ✓✓✓ $59.00 (ranked) | — |
| R02 | [Washington Performing Arts — Ticket policies](https://www.washingtonperformingarts.org/ticket-policies/) | “There is a $25 per order fee for subscription orders (any number of tickets to two or more events purchased in one order).” | $50 | $62.50 (ranked) | ✗ $75.00 (ranked) | ✗✗✗ check | — |
| R03 | [Washington Performing Arts — Ticket policies](https://www.washingtonperformingarts.org/ticket-policies/) | “Ticket fees are waived for Friends of Washington Performing Arts (annual gift of $75 and up).” | $50 | $50.00 (ranked) | ✗ $125.00 (ranked) | ✗✗✗ check | — |
| R04 | [George Mason University — Mason Arts Live ticket fees](https://content.gmu.edu/news/2025-05/mason-arts-live-event-ticket-fees) | “For tickets priced $20.00 or less – $4.00 per ticket. For tickets priced $20.01 to $60.00 – $5.00 per ticket. For tickets priced $60.01 or more – $6.00 per ticket.” | $45 | $50.00 (ranked) | ✗ $220.02 (ranked) | ✓✓✓ $50.00 (ranked) | — |
| R05 | [George Mason University — Mason Arts Live ticket fees](https://content.gmu.edu/news/2025-05/mason-arts-live-event-ticket-fees) | “For tickets priced $20.00 or less – $4.00 per ticket. For tickets priced $20.01 to $60.00 – $5.00 per ticket. For tickets priced $60.01 or more – $6.00 per ticket.” | $15 | $19.00 (ranked) | ✗ $190.02 (ranked) | ✓✓✓ $19.00 (ranked) | — |
| R06 | [George Mason University — Mason Arts Live ticket fees](https://content.gmu.edu/news/2025-05/mason-arts-live-event-ticket-fees) | “For tickets priced $20.00 or less – $4.00 per ticket. For tickets priced $20.01 to $60.00 – $5.00 per ticket. For tickets priced $60.01 or more – $6.00 per ticket.” | $75 | $81.00 (ranked) | ✗ $250.02 (ranked) | ✓✓✓ $81.00 (ranked) | — |
| R07 | [George Mason University — Mason Arts Live ticket fees](https://content.gmu.edu/news/2025-05/mason-arts-live-event-ticket-fees) | “In-person orders at the Ticket Offices have no per-ticket fee.” | $30 | $30.00 (ranked) | ✗ check | ✗✗✗ check | — |
| R08 | [George Mason University — Mason Arts Live ticket fees](https://content.gmu.edu/news/2025-05/mason-arts-live-event-ticket-fees) | “a one-time per season $15 subscriber fee is applied to all subscription orders” | $40 | $47.50 (ranked) | ✗ $55.00 (ranked) | ✗✗✗ check | — |
| R09 | [Wolf Trap — Member presale FAQs](https://community.wolftrap.org/benefits/presales/faqs) | “will be $3 per ticket, regardless of the location or cost of the ticket” | $55 | $58.00 (ranked) | ✓ $58.00 (ranked) | ✓✓✓ $58.00 (ranked) | — |
| R10 | [Wolf Trap — Member presale FAQs](https://community.wolftrap.org/benefits/presales/faqs) | “Friend level members pay per-ticket service charges and a handling fee per order.” | $55 | check | ✓ check | ✓✓✓ check | — |
| R11 | [Wolf Trap — Member presale FAQs](https://community.wolftrap.org/benefits/presales/faqs) | “For members at the Executive Producer level and above, all service charges are waived during member presales.” | $55 | $55.00 (ranked) | ✗ check | ✗✗✗ check | — |
| R12 | [The Washington Chorus — Ticketing FAQs](https://thewashingtonchorus.org/ticketfaqs) | “we apply an 8% administrative fee to the face value of tickets.” | $40 | $43.20 (ranked) | ✗ check | ✓✓✓ $43.20 (ranked) | — |
| R13 | [American Cinematheque — booking fees](https://americancinematheque.com/?p=6535) | “This fee is a flat rate per ticket, ranging from $1.75 to $2.50.” | $15 | check | ✗ $19.25 (ranked) **unverifiable fee shown as a verified price** | ✓✓✓ check | — |
| R14 | [American Cinematheque — booking fees](https://americancinematheque.com/?p=6535) | “Ticket prices listed for events on our website include this fee, with a notice provided prior to checkout.” | $17 | $17.00 (ranked) | ✗ check | ✓✓✓ $17.00 (ranked) | — |
| R15 | [Ticketmaster Help — ticket fees](https://help.ticketmaster.com/hc/en-us/articles/9663528775313) | “the price you see up front is the price you pay (generally before taxes) and covers both the face value and required fees.” | $89 | $89.00 (ranked) | ✗ check | ✓✓✓ $89.00 (ranked) | — |
| R16 | [Ticketmaster Help — ticket fees](https://help.ticketmaster.com/hc/en-us/articles/9663528775313) | “The service fee is charged once per ticket and may apply to in-person box office purchases depending on the venue. Some events may also reflect a Facility Charge which is determined by the venue.” | $89 | check | ✓ check | ✓✓✓ check | — |

## Limits
- 16 cases from 6 organizations; these are fee *policies*, not individual resale listings, which can be messier.
- Since the FTC fees rule (May 2025), major US sellers must show all-in prices up front, so many live listings already include fees. Snappy's value then shifts from *reading* fees to *checking and comparing* them across sellers.
