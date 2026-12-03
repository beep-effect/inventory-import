---
type: Decision
title: A misplaced composer is refused during the sweep
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - Refuse the misplaced composer
  - Cover on any identity-next import
recommended: Refuse the misplaced composer
answer: Refuse the misplaced composer
---

I chose to flag a call of Identity.make outside src/internal/identity.ts, including a call through an alias.
Full coverage of the workspace starts at the composer in that file. The agent recommended the same.
