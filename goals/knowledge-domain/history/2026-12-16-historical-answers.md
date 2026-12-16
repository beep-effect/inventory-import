---
type: History
title: Historical answers for T-17
description: Hosted failures for tests 15 through 23 before implementing the historical fold.
---

# Historical answers for T-17

On `201bdee3dc`, the [hosted package job](https://github.com/beep-effect/inventory-import/actions/runs/49741007117/job/153233736705)
reported each of tests 15 through 23 failing at the placeholder in `answerAt`. The type check also
required a pipeable overload. [PR #1999](https://github.com/beep-effect/inventory-import/pull/1999)
adds both call forms and checks the result when two surviving revisions have the same start.
