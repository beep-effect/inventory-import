---
type: Plan
title: "Standing authority, plan"
description: The steps and current status of standing authority.
---

# Plan

The [specification](SPEC.md) gives acceptance. The [brief](../../explorations/agent-autonomy/BRIEF.md) gives the sketch.
Use one pull request per repository step and record it here. Where a row covers more than one repository, land each
repository's change in its own pull request in the stated order. For a home file that no repository owns, edit in
place with a dated backup, except for the obsolete credential backup slated for deletion.

| # | Repository or location | Step | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | Inventory Import | Rewrite CLAUDE.md authority and the source of dev-server, cleanup and deployment guidance in docs. Regenerate the commands page. | Started | done |
| 2 | Home directory and harness owners | Narrow the Claude Code, Codex, T3 and other harness allowlists to routine feature-branch pushes, then verify the protected cases. | 1 | done [Codex in T3 runtime proof](history/2026-12-14-step-2-codex-in-t3.md) |
| 3 | Inventory Import | Read every plan's held steps. Release the procedural holds and cite the decision for each reserved action. | 2 | done |
| 4 | Home directory | Prune the Inventory Import memory index and retire obsolete single-use authorization notes. | 3 | done |
| 5 | beep-effect, then DankStation Ops | Update their equivalent merge and deploy asks, one repository pull request at a time, and record both in this plan. | 4 | done |

## Closing note

The [Codex in T3 receipt](history/2026-12-14-step-2-codex-in-t3.md) closes the last runtime retest. The guarded push
published the disposable branch without prompting. Each protected dry run required approval and stopped at the
prompt. The receipt records the acceptance checks and the publications in beep-effect and DankStation Ops.
