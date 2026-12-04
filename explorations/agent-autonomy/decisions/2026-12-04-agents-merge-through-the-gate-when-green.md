---
type: Decision
title: "An agent merges its own pull request through the gate when it is green, without asking"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Standing: gate-merge when green"
  - "Standing, with a reserved list"
  - "Keep per-goal authorization"
recommended: "Standing: gate-merge when green"
answer: "Standing: gate-merge when green"
---

# An agent merges its own pull request through the gate when it is green, without asking

## Question

Merge approval was the largest group in the inventory of waits (74 of 327 occurrences in the Claude transcripts of
2026-11-29 to 2026-12-04): each goal asked per pull request, per changed head and per close-out. What standing rule
replaces the asks?

## Answer

Benjamin chose; the agent recommended the same. Any agent may merge its own pull request with
`bun run beep pr merge <n> --wait --head <sha>` once it is green, on any goal he has started, with no ask. The gate
still refuses a red `main` or a moved head. He is told after.

## Rationale

The gate already checks what he checked by hand. Rejected: the same rule with a list of reserved kinds (infra, the
gate itself, steps a plan marks as his), and per-goal authorization as today.

## How to reverse

A new decision that reserves kinds of pull request or returns to per-goal authorization; `CLAUDE.md` follows it.
