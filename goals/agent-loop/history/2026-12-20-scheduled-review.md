---
type: History
title: The scheduled December 20 review fell one day short
description: The weekly service read a published generation and stopped before rework. The outcome of every linked merge remains unjudged by this run.
---

# The scheduled December 20 review fell one day short

On dankserver, the user journal for `agent-briefings.service` recorded successful publication
at 03:12:45 UTC. The next publication was at 04:21:59. Between them the weekly timer started
`agent-loop.service` at 03:20:11. It finished at 03:20:43 with exit status 0. The runtime
checkout was at `9f15ce410e`. The timer next fires on December 27 at 03:20 UTC.

`bun run beep agents loop-weekly beep-effect/inventory-import` found at most 69 distinct
sessions spanning 13 whole days before rework. It skipped all 198 linked merges. The run
judged zero outcomes and left 198 unknown. The number of sessions with the same failure
is unknown. The [five cases over fourteen days](../../../explorations/agent-metrics/decisions/2026-12-04-five-cases-over-two-weeks-before-a-loop-pull-request.md)
rule stopped review before it could open a proposal.

On December 21, `bun run beep agents links beep-effect/inventory-import` read a single
generation on dankserver. The local tables link matched before and after the read. Of
2,333 first-parent commits, 198 had session Git evidence and 565 more had only an opener
claim. A claim alone cannot extend the span. The newest session partition was dated
December 17. This later reading cannot establish a cause for the gap in attribution.

`bun run beep agents loop-settle beep-effect/inventory-import` at `235680fd21` counted
zero proposals. Rework, revert and red main each had zero judged and zero unknown proposal
outcomes. There is no prediction or settlement date. The [December 16 rates](../../verification-evidence/history/2026-12-16-live-rates.md)
describe earlier commits and cannot supply those missing outcomes.

## Reporting change

The early return previously omitted the session count and the split between single-session
and ambiguous merges. The new assertions in [ReplayCut](../../../packages/tooling/tool/agent-record/test/ReplayCut.test.ts)
failed on that output. The fixture now reports seven sessions, seven single-session merges,
zero ambiguous merges and seven unjudged outcomes. It rejects any rework invocation.
The replay and loop suites passed 22 tests. The scheduled run used the earlier wording.
