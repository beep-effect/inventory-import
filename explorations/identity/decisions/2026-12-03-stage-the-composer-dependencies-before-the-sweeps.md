---
type: Decision
title: Stage the composer dependencies before the sweeps
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - Stage dependencies now
  - Add with each sweep
recommended: Stage dependencies now
answer: Stage dependencies now
---

I chose to keep the single lockfile migration. Fallow reported 17 workspaces that declare the new composer before
they import it. Give those workspaces a temporary exception for `@beep/identity-next` and remove it at the close
of the sweeps. The agent recommended the same.
