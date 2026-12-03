---
type: Decision
title: "No release to production yet, though staging runs the model"
date: 2026-12-03
state: answered
---

**Question:** staging runs the model with the `ItemRows` rekey, and the import measured fine there (a cold confirm of
159 items in 10.4 s, no request answered 400 or above). Production is still release v0.7.0 of 2026-11-25, with none
of that work. What happens with the next release?

**Answer:** not yet. I chose; the agent recommended the same (by dialog, 2026-12-03).

- Nothing is cut. Production stays on v0.7.0.
- Two things of mine come first, as `goals/infra/PLAN.md` lists them: Always Use HTTPS is off, and production has no
  model key.
- Rejected for now: the agent preparing the release branch and tag for me to push; cutting it myself today.
- Reverse: when I say so, a release is `bun run beep release minor` and the one push it prints
  (`docs/releasing.md`), then my approval in the `production` environment.
