---
type: Decision
title: "Use the shared cache for workstation checks"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Use shared cache"
  - "Require explicit opt-in"
recommended: "Use shared cache"
answer: "Use shared cache"
---

I chose to have plain `bun run check` read and write the shared cache when the workstation is configured for it.
The runner resolves the cache credential for Turbo automatically. The other option required an explicit
1Password launch for each shared run.
