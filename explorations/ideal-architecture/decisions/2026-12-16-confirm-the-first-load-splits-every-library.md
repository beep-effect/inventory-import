---
type: Decision
title: "Confirm the first load splits every library from the app's own code"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Confirm, merge when green"
  - "Confirm, I merge it myself"
  - "UI SDK chunk only, raise the limit"
  - "Just raise the limit"
recommended: "Confirm, merge when green"
answer: "Confirm, merge when green"
confirms:
  - "explorations/ideal-architecture/decisions/2026-12-16-the-first-load-splits-every-library-from-the-app"
---

# Confirm the first load splits every library from the app's own code

I chose; the agent recommended the same. It confirms the delegated choice of the same day.

## Question

Pull request #2039 splits the UI SDK and the other libraries out of the app's first-load chunk (1,478 kB to 922 kB)
and lowers the warning limit to 950 kB, superseding the split of React and Effect alone. Is that the split, and who
merges the pull request?

## Answer

Confirm, merge when green. The split and the 950 kB budget stand, and the agent merges the pull request through the
gate once its checks are green.

## How to reverse

A new answered decision that supersedes
[the split](2026-12-16-the-first-load-splits-every-library-from-the-app.md).
