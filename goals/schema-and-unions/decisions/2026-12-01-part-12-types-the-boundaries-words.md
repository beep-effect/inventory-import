---
type: Decision
title: "Step 7, part 12 types the boundaries law's family and layer words"
date: 2026-12-01
state: answered
---

**Decision:** Nothing in the CLI refuses an unknown `beep.family` or `beep.layer` word today (see
[part 10's decision](2026-12-01-part-10-keeps-two-rule-tables.md)). A misspelt family such as `"fundation"` passes
every law, and the boundaries table lets it fall through, so it may still use the foundation. When should a part that
types those words and refuses unknown ones be built?

**Answer:** As part 12 of the CLI lane, once part 11 merges. Benjamin delegated this decision to the orchestrator
(night of 2026-12-01). The orchestrator chose it, and the agent recommended the same.

**Conditions:**
1. Every verdict the boundaries law gives on the repository's real packages stays exactly the same. The law runs on
   main's tree before and after, and the two outputs are shown to be identical.
2. An unknown family or layer word is refused with a sentence that names the package, the word and the words
   accepted. Tests cover `"fundation"` and an unknown layer.
3. If a real package in the repository turns out to use a word no table knows, the lane stops and tells the
   orchestrator before choosing what that word should be.

Census lines 165, 166 and 167 then move to moved. Line 167 had been kept in part 10.

**A correction, the same night.** The question named line 217 as well. That line is the Promises law's mapping of an
oxlint diagnostic (`Promises.check.ts:414`), kept with a reason of its own. Lines 165 and 166 only cite it as a
precedent. The orchestrator confirmed that part 12 moves 165, 166 and 167, and that 217 stays kept. It also kept two
refusals beyond the letter of condition 2: a package outside `apps/` with no family, and a context's package with no
layer. They are the same gap, and no real package is either.
