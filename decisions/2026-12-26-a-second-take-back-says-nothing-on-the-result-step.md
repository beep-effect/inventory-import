---
type: Decision
title: "A second Take back says nothing, and the page shows the import taken back"
date: 2026-12-26
state: answered
chose: orchestrator
asked: delegated
options:
  - "Say nothing"
  - "Say who already took it back"
recommended: "Say nothing"
answer: "Say nothing"
decides: goals/alchemy-domain-uptake#3
governs:
  - packages/catalog/web/src/Result/ResultStep.rules.ts#tookBackSentence
  - packages/catalog/contract/src/Import/Import.read.ts#ImportView
supersedes:
  - decisions/2026-11-29-a-second-take-back-press-shows-the-import-as-it-is
---

# A second Take back says nothing, and the page shows the import taken back

**Question.** Ana takes an import back. Ben still has its page open and presses Take back too. Two answers of Benjamin's
say different things about what Ben reads. The one of 2026-11-29 asked for a line such as "Already taken back by Ana".
The later one, of 2026-12-03, is that
[a second Open again or Take back says nothing](2026-12-03-a-second-open-again-or-take-back-says-nothing.md). Which one
holds?

**Answer.** Say nothing. The orchestrator chose this, to whom Benjamin delegated the small decisions of this step. The
reason is Benjamin's own later answer: Ben got what he pressed for, so a message would be noise. The page shows the
import as it is, "Taken back".

**What changes on screen.** Ben read "Took back 155 items from items_messy.csv", a claim to work Ana had done. Now no
message appears. The person whose press took the import back still reads that message, also when their first answer was
lost and the press was sent again.

**What happens to the data.** Nothing. The second press writes nothing, as before.

**How to reverse.** A new decision. The server says in its answer that the import was already taken back, so a sentence
can be added without other work.
