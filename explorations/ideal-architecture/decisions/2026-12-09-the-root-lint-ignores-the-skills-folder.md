---
type: Decision
title: "The root lint ignores .agents"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Ignore .agents in root lint"
  - "Fix the 54 places"
  - "Turn the four rules off for .agents"
recommended: "Ignore .agents in root lint"
answer: "Ignore .agents in root lint"
---

# The root lint ignores `.agents`

## Question

Since the four untyped rules became errors in the root `.oxlintrc.json`, `bun run lint:fix --full` fails on 54 places
in the skills' own scripts under `.agents/skills/` (`design-taste-frontend`, `ontology-foundational-auditor`). Only
that command gives those files to the root config: hosted lint runs each package's own lint and never reads them. The
safe-fixes sweep runs the same command and could not finish. How does `lint:fix --full` get past them?

## Answer

Benjamin chose "Ignore .agents in root lint"; the agent recommended the same (dialog, 2026-12-09).

## Options

- **Ignore `.agents` in root lint.** One line in the root `.oxlintrc.json`, `"ignorePatterns": [".agents/**"]`, as
  `apps/inventory/.oxlintrc.json` already has. The skill scripts stay as they are and no lint reads them.
- **Fix the 54 places.** The skill scripts are edited until the root lint passes, and stay linted by
  `lint:fix --full`.
- **Turn the four rules off for `.agents`.** An override keeps the skills under the other rules and switches the four
  off there.

Recommended: the first. No hosted check ever read those files, and the scripts come with the skills.

## Reversing it

A new answered decision that supersedes this one, with the skill scripts fixed first.
