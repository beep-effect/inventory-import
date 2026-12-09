---
type: Decision
title: "The Markdown law allows the twenty-seven files by pattern"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "All 27, as named patterns"
  - "Allow 19, move the 8 package files"
  - "Root and harness folders only"
recommended: "All 27, as named patterns"
answer: "All 27, as named patterns"
---

# The Markdown law allows the twenty-seven files by pattern

I chose; the agent recommended the same.

## Question

The law that [refuses stray Markdown](2026-12-08-stray-markdown-is-refused-by-a-folder-rule.md) allows the typed
document folders, the agent kit and a package's README, and an exception is mine to give. The
[census](../research/01-the-ladder-rung-by-rung-and-checked.md) of 2026-12-09 found 27 tracked files outside those.
Which does the law allow?

## Answer

All 27, each by a named pattern, and nothing else:

- the four root files: `AGENTS.md`, `CLAUDE.md`, `DECISIONS.md`, `README.md`;
- the agent files of `.claude/agents/` (six today);
- the `agent-sign-in` skill file in `.claude/skills/` and in `.codex/skills/`;
- in `scratchpad/`: its `README.md` and `LOG.md`, and an experiment's `NOTE.md` and `README.md` (seven today);
- a package's `mutants/README.md` (seven today);
- `packages/ontology/RELEASES.md`.

No file moves.

## Rationale

Each of the 27 is read today by a harness, a command or a standard. The seven `mutants/README.md` guides are named
as inputs in their packages' `turbo.json` and read by the mutants command; moving them would change seven
configurations and a command for no gain to anyone. The scratchpad's notes follow the scratchpad's own standard.

A pattern, not a list of paths, lets the next package's mutants guide and the next experiment's note in without a
new exception, and still refuses a summary, a plan or notes written beside the code.

Allowing only the root and the harness folders would be the tightest rule, at the price of moving fifteen files and
changing the scratchpad standard.

## How to reverse

Remove a pattern from the law and move the files it covered into a typed folder.
