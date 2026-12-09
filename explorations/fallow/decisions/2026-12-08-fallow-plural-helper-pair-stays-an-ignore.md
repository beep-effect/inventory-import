---
type: Decision
title: "The count-with-noun pair stays a reasoned clone ignore until plurals come from the message catalog"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep the ignore"
  - "Catalog plurals now"
  - "Allow one shared helper"
recommended: "Keep the ignore"
answer: "Keep the ignore"
decides: "goals/fallow-burndown#5"
---

# The count-with-noun pair stays a reasoned clone ignore until plurals come from the message catalog

Question: catalog-domain's `Words.rules.ts` and review's `DraftWords.rules.ts` each hold a count-with-noun helper, and
the two form a clone group. Neither package may import the other, and `laws plural-helpers` refuses a new plural helper
anywhere, so no shared copy is allowed.

Answer: keep the pair as the reasoned ignore `dup:6fbe5e8e:2` in `.fallowrc.jsonc`, listed as debt until plural words
come from the message catalog. Benjamin chose this; the agent recommended the same. It is a traced exception, as the
2026-12-05 answer "exceptions as ignores" allows.

Rejected: moving these plural words into the message catalog in step 5's pull request, which widens it into i18n work;
and amending `plural-helpers` to allow one shared helper in a package both may import.

Reverse: remove the ignore when the message catalog says these plurals, or by a new decision.
