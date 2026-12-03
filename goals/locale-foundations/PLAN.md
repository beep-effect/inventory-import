---
type: Plan
title: "locale-foundations, plan"
description: The steps of the locale-foundations goal and their status.
from: explorations/i18n
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the [brief](../../explorations/i18n/BRIEF.md) holds the sketch
and its rabbit holes. Status is `todo`, `doing`, `done` or `dropped`. Nothing is built yet, and no step starts until
Benjamin says. Each step is one pull request.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | `@beep/locale`: `LocaleTag`, `Entry`, `Catalog`, `Formatters`, `ReaderLocale`, `FileLocale`, `Words`; the bundle cost of `messageformat` measured | nothing | doing [measurements](history/2026-12-03-step-1-bundle.md) |
| 2 | The four laws and their ledgers: raw locale formatting, plural helpers, `message` annotations, direction classes | 1 | todo |
| 3 | Reasons, proposals and the Review step's failures as cases on the wire, with their English catalogs; form and decode issues worded per locale | 1 | todo |
| 4 | Cases in D1 for reasons, `how`, `basis` and Activity; old rows read as written; the locale and catalog hash recorded at Confirm and download | 3 | todo |
| 5 | The language setting on the user and the organization, the middleware, the switch, `html lang` | 1 | doing [screen check](history/2026-12-03-step-5.md) |
| 6 | `bun run beep i18n fill`, and the one comparison with General Translation written to `history/` | 3 | todo |
| 7 | The Review step in Spanish and `en-XA`, seen on screen from the sample file | 2, 4, 5, 6 | todo |
| 8 | The standard in `docs/standards/`, the rows in `docs/laws.md`, the closing note | 7 | todo |

## Blockers

None. The goal waits for Benjamin's word to start.

## Questions that will come to Benjamin

- What a number or a date typed by a Spanish reader means ("8,5" in Quantity), when the item editor is reached.
- Which engine fills Spanish from then on, once he has read step 6's comparison.
