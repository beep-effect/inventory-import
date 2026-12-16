---
type: Decision
title: "The fast loop is budgeted checks at the edit"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
decides: goals/back-pressure
options:
  - "Budgeted edit checks"
  - "Hosted only"
  - "Edit checks, no type server"
recommended: "Budgeted edit checks"
answer: "Budgeted edit checks"
---

# The fast loop is budgeted checks at the edit

## Question

Benjamin's standing rule is that no machine runs local checks while compute is short. A Claude Code edit hook
already runs a few laws on the one file edited. Codex, Cursor, Junie and Grok lanes have no edit hook, and type
errors, laws that read the whole tree and the similar-code review are first seen in CI. Where does the compute of
a faster loop run?

## Answer

Benjamin chose "Budgeted edit checks"; the agent recommended the same (dialog, 2026-12-10).

A check runs on the one file edited, in every harness, under a stated ceiling for each call. The agent proposed 5
seconds and 1 GiB a call, to be measured. Such a call counts as allowed under the standing rule, as today's hook
does. Type errors come from one type-check server shared by every session on a machine, never one a session. Work
heavier than the ceiling stays in CI.

## Rationale

"Hosted only" adds no local work, but the wait for a runner holds it to about twice as fast. "Edit checks, no type
server" carries less memory risk and leaves type errors to CI, which the agent estimated at four to five times as
fast. The ceilings are what keep this choice inside the reason for the standing rule: a machine Benjamin can use.

## How to reverse it

A new decision that takes the type-check server out, or that moves the fast loop to CI alone. The edit hook's laws
that predate the goal stay either way.
