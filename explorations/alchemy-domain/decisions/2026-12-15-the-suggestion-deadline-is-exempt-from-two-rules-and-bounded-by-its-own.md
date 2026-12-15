---
type: Decision
title: "The suggestion deadline is left out of two proved rules and bounded by its own"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Exempt the deadline, bound it"
  - "Keep the rules, drop the deadline"
recommended: "Exempt the deadline, bound it"
answer: "Exempt the deadline, bound it"
decides: goals/alchemy-domain-uptake#5
---

**Decision:** a suggestion pass that never reports back ends ten minutes after the press, through a scheduled command
(`ExpireSuggestionPass`). The library schedules only a command that never refuses, and it runs as the member who
pressed, whatever their role is by then. Two proved rules of `Import`, `AViewerChangesNothing` and
`OnlyItsOwnOrganizationChangesAnImport`, would fail as written. How do the proved rules change?

**Answer:** both rules leave out the deadline's command, and a new proved rule, `ADeadlineEndsOnlyThePassItWasSetFor`,
says it may only end the pass it was set for and records nothing otherwise. The other option kept the two rules word
for word and dropped the scheduled end, so a pass that died would leave Suggest fixes refused until an operator ended
it.

I chose; the agent recommended the same.

**What it changes for the person:** nothing they can press. No row, decision or item changes through the deadline; it
only frees Suggest fixes.
