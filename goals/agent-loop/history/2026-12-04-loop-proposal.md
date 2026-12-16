---
type: History
title: The loop proposal's schema, and why no loop pull request is open yet
description: What a loop pull request states as a schema, the one-open gate, the counts read on December 4 and when step 4 can fall due.
---

`@beep/agent-record-model/LoopProposal` is the schema of what a loop pull request states. It names the one skill, rule,
hook or doc the pull request changes, by its kind and path. It gives the evidence as counts: cases reworked, cases
reverted, sessions the loop could not judge and the days the cases span. It also names the rate it expects to lower
(rework or red `main`) and the day it is settled. The pattern the cases share is one sentence of at most 200 characters,
and it refuses a redaction placeholder. A proposal below
[five cases over two weeks](../../../explorations/agent-metrics/decisions/2026-12-04-five-cases-over-two-weeks-before-a-loop-pull-request.md)
does not decode. `loopBody` writes the body from counts only. `quotesSession` catches a body that holds any run of twelve
or more characters of a cut session's text. `openRefusal` returns the sentence a run prints when
[one of the loop's pull requests](../../../explorations/agent-metrics/decisions/2026-12-04-one-loop-pull-request-open-at-a-time.md)
is already open, and the run opens none. The mark is the label `agent-loop`, because
[the footer stays as it is](../../../explorations/agent-metrics/decisions/2026-12-03-keep-the-current-pull-request-footer.md).

Checked by tests, in hosted CI only: the bar, the placeholder, a path that leaves the repository, a planted marker
caught in a body, and the one-open refusal. Nothing was run locally.

## Counts read on December 4

No outcome rows could be read. Neither this workstation nor the rebuild machine has an enrollment
(`~/.config/agent-record/enrollment.json`) or a local record (`~/.local/share/agent-record`). The
[replay-candidates step](2026-12-04-replay-candidates.md) also says its command has never run against a real record.
Read count: 0 sessions, 0 reworked or reverted cases, 0 not judged. The bar needs at least five cases spread over
fourteen days or more, so no loop pull request can be opened until capture has run for two weeks at least. No change
was chosen, and none was made up.

## Step 4, when it falls due

Step 4 falls due on the `settleBy` day of the first loop pull request. The thirty-day rework rule sets that day at
thirty days or more after the merge. The earliest possible date is therefore fourteen days after capture starts, plus
the review, plus thirty days. The settling command does not exist yet. It goes under `bun run beep agents` beside
`rates`, and it reads each pull request labelled `agent-loop` against its own outcome rows.

Still to build for step 3: the run that reads the record, groups failing cases into a `LoopProposal`, checks the body
with `quotesSession` against the candidates it read, counts the open pull requests labelled `agent-loop` and opens one
through `bun run beep pr open`.
