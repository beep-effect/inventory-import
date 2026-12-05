---
type: Decision
title: "Text matches with capitals and accents ignored, and no further"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Capitals and accents ignored"
  - "Also special letters (ß as ss, ø as o, æ as ae)"
  - "Capitals only"
recommended: "Capitals and accents ignored"
answer: "Capitals and accents ignored"
---

# Text matches with capitals and accents ignored, and no further

**Question.** The search box and the text conditions (contains, starts with, ends with) ignore capitals and
accents, so "cafe" finds "Café". A letter that is not a plain letter with an accent stays itself: "strasse" does
not find "Straße", and "o" does not match "ø". "Is" on text stays exact. No row of the Items sample depends on it.
How far should text matching fold?

**Answer.** I chose capitals and accents ignored. The agent recommended the same. It is as built.

**Rationale.** It covers Spanish and most European names typed without their accents, and the rule is small and the
same in every language. Folding special letters too would need a table of letter pairs that differs by language
(ö is "oe" in German and not in Swedish), kept by hand. Capitals only would stop "cafe" finding "Café".

**Reversal.** A new decision that folds more or less; it is one rule, `fold`.
