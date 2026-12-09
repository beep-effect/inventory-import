---
type: Decision
title: "The pre-commit fixer never refuses a commit"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Never refuse, print it"
  - "Refuse the commit"
recommended: "Never refuse, print it"
answer: "Never refuse, print it"
---

When the pre-commit fixer leaves something it cannot fix, an oxlint error or an import fault with no mechanical repair, is the commit refused?

I chose never to refuse: the commit goes through with the fixes in it, and what is left is printed. Hosted CI stays the gate. A commit at each working step stays fast, and a work-in-progress commit is never blocked by the fixer, nor by a checkout whose tools are not installed.

To change this rule, record a superseding decision.
