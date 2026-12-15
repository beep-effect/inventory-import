---
type: History
title: Weekly loop stopped before evidence counting
description: The Worker accepted the loop credential, but dankserver lacked the local Witness tables and redacted segments the weekly run needs.
---

# Weekly loop readback, 2026-12-15

Step 3 stays doing. The [December 5 rollout](2026-12-05-rollout.md) was still installed. No proposal was
open under the loop label. No review session ran and no proposal was published.

## Worker and enrollment

The enrolled origin on both machines matched the existing record Worker on the
[chosen account](../../../explorations/agent-metrics/decisions/2026-12-05-the-record-lives-on-the-production-account.md).
For this repository, GET `/loop/candidates` returned 401 without a credential and 401 with an invalid one.
The loop secret read from 1Password and the credential already installed on dankserver each returned 200
and an array of length zero. The [route](../../../packages/drivers/agent-record-ingest/src/internal/loop.ts)
uses `AGENT_LOOP` for that check. Only status and length were reported. No deploy or credential change was needed.

On dankserver the enrollment named only this repository and its clone matched the configured checkout.
The configuration directory had mode 0700. The enrollment, writer token and `loop.env` each had mode 0600.
GitHub allowed the configured account to read the repository and reported push permission.

## Scheduler and evidence

Both installed units matched the [source units](../../../packages/tooling/tool/agent-record/systemd/)
byte for byte and passed systemd verification. User lingering was enabled. The timer was active and enabled,
last triggered December 13 at 03:20 UTC and next due December 20 at 03:20 UTC. The loaded one-shot service
skipped the December 13 run. A manual start on December 15 at 12:30 UTC also returned `ConditionResult=no`
with no process start time. Enrollment existed but `~/.local/share/agent-record/tables` did not.
Both local segment queues were absent too.

The runtime checkout was at `69818ec91`. Recent briefing runs reported Witness partition write failures
and failures reading the enrolled repository through `beep-cli`. A rebuild was still running during the check.
Even a successful [shared rebuild](../../../packages/tooling/tool/agent-record/src/SharedRebuild.task.ts)
uses a temporary directory that expires when the run ends. The [replay reader](../../../packages/tooling/tool/agent-record/src/ReplayCut.task.ts)
needs local redacted segments alongside the Witness generation. The timer cannot obtain them from the candidate list.

The number of qualifying sessions and their span remain unknown. Thirteen scoped tests passed across the
loop model, proposal, command, isolation and Worker suites. Synthetic cases exercised refusal below five
sessions or fourteen days and acceptance at five over fourteen days. The live run stopped before that check.

Before a live count, the rebuild side needs to make a consistent generation of enrolled Witness tables and
redacted segments available locally, keeping raw evidence and the rebuild credential outside the loop.
Then recheck the weekly service against that generation and record the counts and span.
