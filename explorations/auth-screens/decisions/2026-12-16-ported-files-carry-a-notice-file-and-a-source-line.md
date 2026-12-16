---
type: Decision
title: "Ported files carry a notice file and a source line"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Notice file plus a line"
  - "Notice file only"
  - "A line per file only"
recommended: "Notice file plus a line"
answer: "Notice file plus a line"
---

## Question

MIT asks that better-auth-ui's copyright and permission notice go with substantial portions of it. Where does the notice live?

## Answer

Benjamin chose "Notice file plus a line"; the agent recommended the same. A `NOTICE` file beside the access web package's licence holds better-auth-ui's copyright and permission notice. Each file ported from it names its source file in one line.

## Rationale

- The notice travels with the package, and a reader of a ported file finds its source.
- Rejected, the notice file only: a reader cannot tell which files are ported.
- Rejected, a line per file only: the notice itself is not reproduced.

## How to reverse

A new decision.
