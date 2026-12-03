---
type: Decision
title: "Money is formatted by Formatters before it enters a message, never by a MessageFormat 2 function"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Formatted first, as text"
  - "Our own `:money` function"
  - "Keep `:currency`, round to cents"
recommended: "Formatted first, as text"
answer: "Formatted first, as text"
supersedes:
  - "explorations/i18n/decisions/2026-12-03-catalogs-are-messageformat-2#plurals and money inside the message"
reversal: "Register a custom `:money` function in Words, backed by Formatters.money, and let catalogs use it."
---

Question: how money enters a translated message. Building `@beep/locale` (goals/locale-foundations, step 1) showed
that `messageformat` 4.1's `:currency`, `:number` and `:integer` read a string amount with `JSON.parse`
(`lib/functions/number.js`, `readNumericOperand`), so the amount becomes a float, against the rule that money is exact
digits.

Answer: `Formatters.money` writes the amount exactly, in the reader's locale, and it enters the message as plain text,
as a date already does. The law of step 2 refuses `:currency` and `:number` on money in a catalog. Plurals stay inside
the message. "I chose; the agent recommended the same."

Rationale: it is exact, it is the smallest change, and a translator sees a plain variable. Rejected: our own `:money`
function (exact, but a non-standard function the fill command's model and any export to General Translation must keep
intact, and more code); keeping `:currency` with amounts rounded to cents first (it breaks the money rule as written,
and an amount with more decimals rounds wrong).
