---
type: Plan
title: Workflow counterexample trial
description: Order of work for a single experiment with known examples, a hidden change, a legal control and a decision about a missing rule.
---

# Workflow counterexample trial

Benjamin [launched the trial](history/2026-12-16-launch.md) on 2026-12-16. The [specification](SPEC.md) names the evidence required.

| # | Step | Return | Status |
| --- | --- | --- | --- |
| 1 | Read the contract and record candidate rules. Then inspect the implementation. Generate opposing submissions and shrink a failing schedule on both runners. | A replay of the historical race, the repaired result and evidence that a separate run progresses. | done [Calibration](history/2026-12-16-calibration.md) |
| 2 | Add the recipient and failure points. Replay the known examples with final and provisional messages. | Public cases, controls and the search bounds. | done [Recipient](history/2026-12-16-calibration.md#the-independent-recipient) |
| 3 | Freeze the method. Have an independent setter prepare the blind pair and withhold the key. Record the verdicts and raise a new ambiguous example with Benjamin. | Dated records of who saw what, the question, the reveal and any miss. | done [Verdicts](history/2026-12-16-verdicts.md) |
| 4 | Replay the smallest examples on fresh instances. Measure cost and document what another domain would supply. | [Scored results](../../explorations/behavioral-counterexamples/research/02-what-the-checks-can-miss.md#how-to-score-a-trial), small replays, limits and a disposition for the experiment. | done [Results](history/2026-12-16-results.md) |

## Closing note, 2026-12-17

The [public replays](history/2026-12-16-calibration.md) exposed two winners on both old runners.
The repair left one winner. A separate failure still produced opposing final messages in sequence
under the pilot rule. A provisional approval followed by final denial passed.

The automated checker accepted both blind candidates. It allowed either runner to retry.
The agent compared the reports and replayed a case where the first approval published,
notification failed and the caller submitted approval again.
B published twice where the engine must reuse the recorded failure. The agent
[rejected B and accepted A](history/2026-12-16-verdicts.md) before opening the key.
The existing engine test also caught B. This trial establishes that the agent and search
together found the change. It leaves any gain over the existing suite unproven.

The [pending read](history/2026-12-16-pending-read.md) surfaced a separate question.
Benjamin chose the last committed snapshot for the pilot. Draft describes recorded history
and gives no permission to act.

Keep the small replays on demand. The [results](history/2026-12-16-results.md) record costs,
misses, limits and what another domain would need. The trial ends with this pair.
