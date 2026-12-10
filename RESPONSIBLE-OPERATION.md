# Snappy — responsible operation (draft for the team to confirm)

**Team decision needed:** pick the named owner below before Dec 9. Everything else is drafted from how the app actually works.

## Consequential harm
A fan overpays, or buys something that is not a concert ticket, because Snappy showed a wrong all-in price as "comparable". Who bears the error: the fan (money) and Snappy (trust). Measured on simulated listings: the rules baseline did this in all 13 demo shows (26 harmful listings, mostly a parking pass ranked as the cheapest ticket); the AI step did it 0 times in 26 runs (`evidence/website-allin-eval.md`).

## Safeguards in the workflow (all built and demonstrable)
| Safeguard | Where in the app |
|---|---|
| AI only reads fee text; plain code computes and ranks | `lib/allin.js` |
| Fees not stated as amounts → "Needs checking", never ranked | All-in price check |
| Non-tickets (parking, lot access, merch) → "Left out" | All-in price check |
| Every price shows the source text and the AI's reason and confidence | Each listing row |
| AI failure → rules result shown with a visible warning | Banner on the check |
| Any fan can report a wrong price | "Report wrong price" button |
| A named person decides; the AI never overrides a reviewed listing | Review queue |
| Snappy never buys tickets or recommends when to buy; seller checkout is final | Whole app |
| Simulated data labeled on every relevant screen | Demo lineup, Sample tags, Simulated listings banner |

## Human owner (to confirm)
- **Review-queue owner: [team member name — decide]**, backed up by **[second member]**.
- Responsibilities: clear the review queue within 24 hours during a pilot, record each decision, and run the weekly overturn check below.
- Escalation: if a report suggests a fan was charged more than shown, or a non-ticket was sold as a ticket, the owner pauses the AI step (rules + "Needs checking" only) and tells the team the same day.

## Fan recourse
Report the price in the app; the listing is checked by a person; the seller's checkout is always the final price, so Snappy shows fees before purchase and never takes payment.

## Stopping conditions (pause the AI step and fall back to "Needs checking" for everything)
1. Reviewers overturn **more than 1 in 10** AI readings in a week, or
2. **Any** confirmed case of a non-ticket or an understated price (by more than $1) shown as comparable, or
3. The AI's accuracy on the 13-show evaluation drops below 95% after a prompt or model change (`npm run eval` before every change).

Restart only after the cause is fixed and the evaluation passes again.

## Privacy and permission
- No personal data is sent to the AI: only seller fee text.
- Saved shows, plans, groups and reports stay in the fan's browser (no accounts in this prototype).
- No live seller data is used without an authorized API; current listings are simulated and labeled.
