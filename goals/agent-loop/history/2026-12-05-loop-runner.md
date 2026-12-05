---
type: History
title: Run the loop's proposal gate before publication
description: How the weekly agent hands over private case assessments, how the runner checks the evidence and opens a proposal, and what needs a real record.
---

The [proposal schema](2026-12-04-loop-proposal.md) now has a runner under `bun run beep agents loop-proposal`.
The headless agent reads the redacted candidates on the Worker’s loop routes using the loop credential. It assesses
each candidate in private and prepares a change in its own words. The runner takes an assessment file outside the
checkout. Its JSON has `kind`, `path`, `expects`, `pattern` and `cases`. Each case has its replay candidate `key`
and the `pattern` the agent observed, in the agent’s own words. Cases with the same pattern use identical wording.
The top-level pattern names the one the prepared change addresses. Counts, timestamps and settlement dates come
from the runner.

`bun run beep agents loop-proposal OWNER/REPO --assessment /private/assessment.json` reads the current local
Witness generation and the enrolled repository's candidate keys and redacted cuts through `AGENT_LOOP`. It
counts a case only when one assessment, one candidate per merge and session, and one matching Witness row agree.
A Witness row must name the same segment digests as the cut. Sessions without a usable assessment count as
unjudged. The gate requires five distinct sessions showing the selected pattern and fourteen elapsed days between
the first and last witnessed session start.

With `--publish`, the runner checks for open loop pull requests on GitHub and holds a publication lock on the
rebuild machine. It expects one commit on current GitHub `main`, checked out as
`agent-loop/proposal-<full HEAD>`, changing the one regular text file declared in the assessment. The runner
checks the title, body, commit message and added lines for copied text, redaction placeholders and candidate
identifiers. It then uses the repository’s feature push and `pr open` commands and verifies the `agent-loop`
label. An open pull request on a reserved proposal branch also counts against the cap while its label is absent.
The PR body gives the UTC date no earlier than thirty days from opening and requires thirty days after merge
before its outcomes are read. The Worker withholds candidates whose session or segments have an erase mark.

Step 3 stays doing until real capture and a qualifying published proposal provide the acceptance evidence. Hosted CI
has tests with invented records for grouping, the exact fourteen-day boundary, duplicate and stale evidence,
planted transcript text and erase marks. The [repository has the `agent-loop` label](https://github.com/beep-effect/inventory-import/labels/agent-loop).
The [ingest stack](../../../packages/infra/src/AgentRecord.stack.ts) declares the `AGENT_LOOP` binding and the
Worker exposes the loop candidate routes in source. The [outcome](../../../packages/tooling/tool/agent-record/systemd/agent-outcomes.timer)
and [briefing](../../../packages/tooling/tool/agent-record/systemd/agent-briefings.timer) timers in the checkout
are hourly. The checkout has no weekly loop unit or named rebuild host. Its presence on a host and the live
Worker route and credential remain unverified. Step 4 still needs the first qualifying PR’s own outcome rows
and the thirty-day observation after its merge.
