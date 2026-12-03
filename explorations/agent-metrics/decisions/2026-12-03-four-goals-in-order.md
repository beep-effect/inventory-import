---
type: Decision
title: "The work is four goals in order: agent-record, agent-outcomes, agent-briefings, agent-loop"
date: 2026-12-03
state: answered
reversal: "Fold them into one goal with every part a step, or into two (record, then use)."
---

Question: how is the work split into goals? A goal here is a SPEC and a PLAN with a pull request a step, and [the first slice](2026-12-03-one-harness-end-to-end-first.md) already puts Claude Code, from capture to one number, first.

Answer: four goals in order. "I chose; the agent recommended the same."

1. `agent-record`: the model, Claude Code capture, redaction, the ingest Worker, rebuilt tables, receipts, the watcher.
2. `agent-outcomes`: the merge sweep, the rework rule, units of work, the join and the first number.
3. `agent-briefings`: the MCP server (briefings and read-only SQL) and the export of a session to a viewer.
4. `agent-loop`: the scheduled agent that opens pull requests.

More harnesses are added as steps of `agent-record` after `agent-outcomes` proves the path.

Rationale: each goal ends in something that can be checked on its own, and the loop is not designed until there is a number for it to move. Rejected: one goal of many steps (nothing is done until the loop exists); two goals (each large, and the loop waits on the MCP server's design).
