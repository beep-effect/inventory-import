---
type: Decision
title: "The record of who holds the orchestrator role is a ref on GitHub, moved fast-forward only"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "A ref on GitHub, fast-forward only"
  - "A file on DankStation, as beep-effect does"
  - "A table in the agent-record Worker's D1"
recommended: "A ref on GitHub, fast-forward only"
answer: "A ref on GitHub, fast-forward only"
decides: goals/orchestrate#1
---

# The record of who holds the orchestrator role is a ref on GitHub, moved fast-forward only

**Question.** Where does the one record of who holds the orchestrator role live, so a session on any machine
(DankStation, beep-worker, tbk-worker, dankserver) and any provider finds the same holder? On 2026-12-09 two
orchestrators ran at once because each session remembered its own.

**Answer.** A ref on GitHub, fast-forward only. Benjamin chose it; the agent recommended the same.

**Rationale.** A small JSON file on a ref of this repository: a claim is a commit on its tip, so two claims at once
cannot both win, and its history is the list of handovers. Every machine reads it with `git fetch`. It holds only
what pull request footers already publish (session and T3 thread ids, titles, models) and machine names; environment
ids and briefs stay in each machine's `~/.cache`. Rejected: a file on DankStation as beep-effect keeps it (sessions
on other machines cannot read it and would ask through T3, the remembering this goal removes), and a table in the
agent-record Worker's D1 (private and reachable, but each machine needs a token and the Worker new routes before
anything works).

**Reverse.** A new decision moving the record, and a step that copies the ref's last record to the new store.
