---
type: History
title: The weekly loop stops before rework when the evidence cannot qualify
description: The installed weekly service on dankserver exited successfully after 28 seconds with an upper bound of thirteen days.
---

# Weekly rework and the evidence bar

The [briefing rebuild](2026-12-15-local-publication.md) published its first local generation on dankserver
at 14:22 UTC on December 15. The weekly service started at 14:35 UTC and spent its 45-minute limit
judging linked merges one at a time. It timed out before it could count usable cases.

The [weekly cut](../../../packages/tooling/tool/agent-record/src/ReplayCut.task.ts) now asks whether the
[minimum evidence](../../../explorations/agent-metrics/decisions/2026-12-04-five-cases-over-two-weeks-before-a-loop-pull-request.md)
is possible. It counts distinct sessions on merges attributable to one session by Git facts, using the
Witness start times. It can stop early only if those links also cover every stored candidate key. A stored
case whose link disappeared could otherwise make the calculation too small.

When the count and span could qualify, rework reads get the remainder of eight minutes from the start
of link discovery, with at most thirty seconds per merge. The service still allows thirty minutes for
private review and forty-five minutes overall. Skipped and timed-out reads are unjudged. The explicit
replay command still performs the full cut. Publication still requires evidence for one failure pattern.

## Live service result

The installed service ran revision `7b38e90b7e` against the published generation on dankserver from
15:33:51 to 15:34:19 UTC. The enrollment and table conditions passed. Systemd reported `Result=success`
and exit code 0. The aggregate line was:

> At most 69 distinct sessions over 13 days before rework. Need 5 over 14 days. Skipped rework for 196 linked merges. This run opens none.

Even if every one of those sessions failed the same way, the span was one day short. The authenticated
candidate list returned HTTP 200 with zero keys. No loop proposal was open. The timer remained active
for Sunday, December 20 at 03:20 UTC.

Targeted tests exercised a stalled read, an exhausted budget and an older stored key outside the current
links. The live run verified the short-span refusal. Step 3 still awaits a qualifying proposal.
