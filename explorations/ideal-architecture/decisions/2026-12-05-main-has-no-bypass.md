---
type: Decision
title: "The rule on main has no bypass"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Remove it from code"
  - "Keep I7, drain only green"
  - "Keep I7 as it is"
recommended: "Remove it from code"
answer: "Remove it from code"
governs:
  - packages/infra/src/GitHub.stack.ts
---

# The rule on main has no bypass

## Question

PR #1341 reached `main` with its own "Check, test and build" red, failing `@beep/app-map#check` on the
`missedPipeableOpportunity` diagnostic in `CaptureRefusals.task.ts`. The `main` ruleset let admins bypass it from
17:39:59Z to 17:41:32Z on 2026-12-05 for a drain, and eight pull requests merged in that window. The stack still
declared that bypass (`always`, under [I7](../DECISIONS.md#2026-11-19--infra-i7-repository-rules-24)), while the
live ruleset had none again, so the next GitHub stack deploy would have turned it back on. How is the bypass on
`main` declared?

## Answer

Remove it from code. `GitHub.stack.ts` declares the `main` ruleset with no bypass actor, as it now is live. A drain
becomes a deliberate edit of the ruleset, made and recorded on purpose, and no stack deploy turns the bypass back on.
I7's rules as code stand; only its admin bypass on `main` goes. The release tags and release branches keep theirs:
only an admin makes a release.

Rejected: keep the bypass and drain only pull requests whose required checks passed or that mend main (a rule a
drain can still break); keep I7 as it is. Reverse: put `adminBypass` back on the `Main` ruleset in
`packages/infra/src/GitHub.stack.ts` and deploy the stack.
