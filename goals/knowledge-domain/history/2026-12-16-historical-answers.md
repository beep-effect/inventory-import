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

The [hosted package job](https://github.com/beep-effect/inventory-import/actions/runs/49749751449/job/153266028015)
passed tests 15 through 23 on `0a14334cf1`. The [root laws](https://github.com/beep-effect/inventory-import/actions/runs/49749751449/job/153266028031)
passed with explicit noon cutoffs and both fixture call forms. All 21 checks passed before
[PR #1999](https://github.com/beep-effect/inventory-import/pull/1999) entered the queue and merged as `776a280`.
