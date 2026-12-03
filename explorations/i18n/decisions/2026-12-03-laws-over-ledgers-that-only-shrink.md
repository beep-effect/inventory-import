---
type: Decision
title: "Hard-coded words and raw locale formatting are refused by our own laws, each over a ledger that only shrinks"
date: 2026-12-03
state: answered
reversal: "Drop a law from the list; each stands alone."
---

Question: how `bun run check` stops new hard-coded English and raw locale formatting while internationalization is built.

Answer: laws in the repository's CLI, each over a ledger of today's breaches that may only get shorter: prose literals in screens outside the catalogs; `new Intl.*`, `toLocaleString` and locale literals outside the locale package; hand-written plural helpers; `message` annotations on schemas. New code is refused at once; old code is worked down screen by screen. "I chose; the agent recommended the same."

Rationale: it is how the words law already works, and it needs no alpha plugin support. Rejected: laws that only report during the first goal (new English keeps arriving), and `eslint-plugin-i18next` (it sees JSX text only, not formatting or stored sentences).
