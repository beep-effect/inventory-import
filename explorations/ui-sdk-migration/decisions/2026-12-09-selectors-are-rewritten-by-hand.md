---
type: Decision
title: "Radix selectors are rewritten by hand in each lane"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "By hand in each lane"
  - "Codemod, rule waived"
recommended: "By hand in each lane"
answer: "By hand in each lane"
---

# Radix selectors are rewritten by hand in each lane

## Question

The kit holds 192 `data-[state=]`, 57 `data-[side=]`, 27 `--radix-*` and 49 `animate-in`/`animate-out` occurrences ([report 03](../research/03-repository-census.md), section 1). A `bun run beep` codemod could rewrite them, but `docs/standards/sweeps.md` lands a codemod command in its own pull request before its output, which conflicts with one pull request.

## Answer

By hand in each lane.

## Rationale

I chose; the agent recommended the same. Each lane rewrites the files it owns from [report 02](../research/02-ui-sdk-api-and-component-map.md)'s find-and-replace tables (1.3). No sweep is made, so the sweeps rule holds and the work stays in one pull request. A codemod under a waived rule was rejected: a command to build and review first, for rewrites that differ by component.

## How to reverse it

A new answered decision in this folder that supersedes this one, before the migration's pull request merges; after it,
a follow-up pull request.
