---
type: History
title: Private outcome rates
description: How the local rates command attributes commits and counts the outcomes it can judge.
---

`bun run beep agents rates OWNER/REPO` starts with link coverage over the enrolled repository's first-parent
history. A commit enters a cohort when exactly one Claude Code session has Git evidence for the link and the
session resolves to one Witness observation. An opener claim alone cannot place a commit in a cohort.
The cohort uses the model the harness recorded as answering and the effort it recorded. A missing setting shows
as unknown. The report counts commits without unique attribution on its own line.

The rework reader examines Git history through the same main tip. Its [precision sample](2026-12-03-rework.md)
precedes this report. An open window without evidence of rework or an unreadable result counts as unknown.
The red-main rate uses the outcome sweep's check reader for the main commit. A failed check is evidence of red
main. A success with all other readable checks successful or skipped is evidence of a commit with no observed
failure. Absent, cancelled or indeterminate checks without a failure leave the outcome unknown. Each rate
uses its own judged count as the denominator.

The [CLI test](../../../packages/tooling/tool/agent-record/test/MergeLinks.test.ts) builds its Git history,
forge replies and sessions from invented inputs, runs capture and rebuild, and checks the two rates and their
unknown counts. The command reads local Witness data and prints to the invoking terminal.

Verification was synthetic. The development workstation had no local enrollment file or rebuilt Witness
tables to use for a live smoke test.
