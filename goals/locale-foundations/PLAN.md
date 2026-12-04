---
type: Plan
title: "locale-foundations, plan"
description: The steps of the locale-foundations goal and their status.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the [brief](../../explorations/i18n/BRIEF.md) holds the sketch
and its rabbit holes. Status is `todo`, `doing`, `done` or `dropped`. Benjamin started the goal on 2026-12-03
(dialog: carry all eight steps through, each pull request merged through the gate when green). Each step is one pull
request.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | `@beep/locale`: `LocaleTag`, `Entry`, `Catalog`, `Formatters`, `ReaderLocale`, `FileLocale`, `Words`; the bundle cost of `messageformat` measured | nothing | done [measurements](history/2026-12-03-step-1-bundle.md) |
| 2 | The four laws and their ledgers: raw locale formatting, plural helpers, `message` annotations, direction classes | 1 | done |
| 3 | Reasons, proposals and the Review step's failures as cases on the wire, with their English catalogs; form and decode issues worded per locale | 1 | done |
| 4 | Cases in D1 for reasons, `how`, `basis` and Activity; old rows read as written; the locale and catalog hash recorded at Confirm and download | 3 | done [storage checks](history/2026-12-03-step-4.md) |
| 5 | The language setting on the user and the organization, the middleware, the switch, `html lang` | 1 | done [screen check](history/2026-12-03-step-5.md) |
| 6 | `bun run beep i18n fill`, and the one comparison with General Translation written to `history/` | 3 | done [comparison](history/2026-12-03-step-6-spanish-comparison.md) |
| 7 | The Review step in Spanish and `en-XA`, seen on screen from the sample file | 2, 4, 5, 6 | done [browser check](history/2026-12-03-step-7-browser.md) |
| 8 | The standard in `docs/standards/`, the rows in `docs/laws.md`, the closing note | 7 | done [acceptance evidence](history/2026-12-03-close.md) |

## Measurements

- `messageformat` 4.1.0 adds 29.2 kB minified and 8.1 kB brotli to the browser's entry chunk (2.2 % of 370.8 kB), from
  `bun run --cwd apps/inventory build:report` before and after a throwaway import. It is not large, so nothing is
  precompiled; it is read again when step 7 imports `Words` into the Review step
  ([how it was measured](history/2026-12-03-step-1-bundle.md)).

## Notes for later steps

- Step 2: `satisfies` is what refuses a catalog's extra case, so the law requires it; a text's variables are checked
  against its case's fields here or in step 6's fill check.
- Step 3: the catalog file is a new kind in the kinds registry
  ([decision](../../explorations/i18n/decisions/2026-12-03-locale-machinery-is-beep-locale.md)); money is written by
  `Formatters.money` before it enters a message
  ([decision](../../explorations/i18n/decisions/2026-12-03-money-is-formatted-before-it-enters-a-message.md)).
- Step 5: a time zone is stored on the user beside the language, the browser's zone the fallback
  ([decision](../../explorations/i18n/decisions/2026-12-03-a-persons-time-zone-is-on-the-user.md)).
- Step 7: part of the `en-XA` generator landed in step 1, since `Words` needs it.

## Blockers

None.

## Questions that will come to Benjamin

- What a number or a date typed by a Spanish reader means ("8,5" in Quantity), when the item editor is reached.
- Which engine fills Spanish from then on, once he has read step 6's comparison.
