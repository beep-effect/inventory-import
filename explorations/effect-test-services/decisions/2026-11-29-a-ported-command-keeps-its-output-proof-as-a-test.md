---
type: Decision
title: "Each command ported from a script keeps its output proof as a TestConsole test"
date: 2026-11-29
state: answered
reversal: "Drop the sentence from goals/commands-only/SPEC.md; the proofs recorded in its PLAN stand alone."
---

Question: `goals/commands-only` ports 15 scripts to `effect/cli` commands and asks a proof of standard output,
standard error and exit code per port, recorded in its PLAN. Should each port also keep that proof as a test?

Answer: yes. Each ported command gets a `Command.runWith` test, read through `TestConsole`, of what it prints for
each failure its proof compared. The tests are built in `commands-only`, with each port, not in `test-services`.
"I chose; the agent recommended the same."

Rationale: once the script is deleted, the test is the only thing that holds "what it prints when it fails", which
that SPEC freezes. Rejected: the PLAN record alone.
