---
type: Decision
title: "One command lists the ready pull requests and queues them"
date: 2026-12-26
state: answered
chose: benjamin
asked: dialog
options:
  - "List and queue in one"
  - "List only"
  - "Don't build it"
recommended: "List and queue in one"
answer: "List and queue in one"
---

# One command lists the ready pull requests and queues them

**Question.** At every wake the orchestrator works out by hand which pull requests are ready: all checks, review
threads, conflicts, frozen files and the merge queue. Should it have one command built that does this? Benjamin had
asked what about the orchestration could be improved to help the orchestrator and speed up development.

**Answer.** List and queue in one. One command prints each open pull request with what blocks it, and with a flag sends
every ready one through the existing merge gate. The orchestrator still runs it, and no timer merges anything.

**What is the agent's reading.** The command is `bun run beep orchestrator ready`, and the flag is `--queue`. The agent
filled in the rest:

- Ready means what
  [the holder keeps merging every ready pull request](2026-12-25-the-holder-keeps-merging-ready-pull-requests.md) says.
  The command also blocks a pull request into another branch than `main`, one CI has not started on, and one GitHub has
  not finished weighing for conflicts, since the gate or the merge queue would turn each down.
- A head that left the merge queue unmerged, dropped or taken out by hand, is blocked until a newer commit. The command
  prints when and why. Only a person who has read why sends that head again, with `bun run beep pr merge`.
- A read that fails, or that GitHub answers only in part, makes a pull request "not known", never ready.
- Only the session that holds the role may use `--queue`. Each pull request is read again just before it is submitted,
  and the head that read gave is the one submitted. A refusal of one does not stop the rest.
- Frozen files are entries in `FrozenFiles.data.ts`, each with the time it ends, its reason and its goal. After that
  time an entry blocks nothing, and the command says it can be removed.

**Rationale.** Working it out by hand takes the holder many reads at every wake, and one missed fact merges a pull
request that should have waited, or leaves a ready one waiting.

**Relation.** This adds to
[the holder keeps merging every ready pull request](2026-12-25-the-holder-keeps-merging-ready-pull-requests.md) and
reverses nothing in it. The merge fence and the merge gate decide as before.

**Reverse.** A new decision that supersedes this one. Remove the command, and take its paragraph out of "Keep merging"
in the [skill](../../../.agents/skills/orchestrate/SKILL.md). The steps by hand are still there.
