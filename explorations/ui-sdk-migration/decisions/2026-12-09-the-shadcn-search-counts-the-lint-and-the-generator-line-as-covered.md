---
type: Decision
title: "The shadcn search counts the lint and the generator line as covered"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Count both as covered"
  - "Reword the skill line"
  - "Also rename lint:shadcn"
recommended: "Count both as covered"
answer: "Count both as covered"
decides: goals/ui-sdk-migration#18
---

# The shadcn search counts the lint and the generator line as covered

## Question

The goal's acceptance says `rg -il shadcn docs .agents .claude CLAUDE.md AGENTS.md` prints only history and decision
files. On the integration branch it still prints two kinds of line:

- the `lint:shadcn` script, named in `docs/kit.md`, `docs/commands.md` and `.claude/agents/frontend.md`;
- `.agents/skills/create-beep-app/SKILL.md`, which says the create-beep-app tool's `base` capability ships
  "shadcn/ui". That describes the tool's own template, not this repository.

Do both count as covered, does the skill line get reworded, or does `lint:shadcn` get renamed too, so that the search
passes literally?

## Answer

Count both as covered.

## Rationale

I chose; the agent recommended the same. The `lint:shadcn` lines are the lint that
[@shadcn/lint stays](2026-12-09-shadcn-lint-stays.md) keeps. The skill line is true of the generator until that
tool's template moves off shadcn, and rewording it now would describe a template that does not exist yet.

## How to reverse it

A new answered decision in this folder that supersedes this one.
