---
type: Decision
title: "No switch statements in owned code"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "All owned code"
  - "Runtime source only"
  - "Keep CLI parser exemption"
recommended: "All owned code"
answer: "All owned code"
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-02-a-switch-counts-only-declared-words"
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-03-the-switch-law-reads-vendored-ui#the exclusion for vendored UI"
---

I chose to refuse every native switch statement in our JavaScript and TypeScript, including
tooling, tests and JSDoc code examples. Use the same exclusions for agent files, scratch work
and vendored UI as the existing syntax laws. Rewrite the seven switches already in the
repository, including the six in the CLI. The agent recommended the same.

Count the statement regardless of what it branches on. The previous union-law decision
allowed some switches with string cases that no schema declares. The switch law gives all of
them one diagnostic and tells the author which match APIs to use.
