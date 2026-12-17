---
status: open
started: 2026-12-17
template: probe
libraries:
---

# workflow-counterexamples

Can short schedules expose disagreement between workflow callers, history and a recipient?

## What was tried

Run `bun run beep scratch test workflow-counterexamples` for the small examples.
Set `WORKFLOW_TRIAL=report` to print those histories or `WORKFLOW_TRIAL=search`
to try 315 schedules per adapter and shrink each kind of finding.
The reporting modes print observations even when a rule fails. Read the verdicts.

For one case, use the schedule key as the value of `WORKFLOW_TRIAL`.
The four fields are calls, held action, failed action and approval finality.
A and D mean approve and deny. Lowercase sends address the second run.
Use `none` to omit a hold or fault.

## What was found

- `AD-notify-none-final` exposed two winners in the old memory runner.
  `ADd-notify-none-final` also lets another run progress before release.
- `AD-none-notify-final` delivers opposed decisions after a failure.
  `AD-none-notify-provisional` changes what the recipient can rely on.
- `AA-none-notify-final` exposes a repeat delivery when the engine forgets its failed
  execution. The automated verdict allows either retry policy. Inspect the trace.
- `A-notify-none-final` reads the last committed snapshot during notification.

See the [trial report](../../../goals/workflow-counterexamples/history/2026-12-16-results.md)
for the exact inputs and the automated miss. Keep the full search on demand.
