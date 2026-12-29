---
type: Decision
title: "The off-pin move waits for a release that reads the v11 state store"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-off-the-pin
supersedes:
  - explorations/ideal-architecture/decisions/2026-12-10-alchemy-comes-off-the-pin-before-the-domain-uptake-resumes
options:
  - "Hold #1623, resume uptake on pin"
  - "Merge #1623, previews break"
  - "Hold everything Alchemy"
recommended: "Hold #1623, resume uptake on pin"
answer: "Hold #1623, resume uptake on pin"
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-29-alchemy-off-the-pin-is-removed#the off-pin lane lands on a later release"
---

# The off-pin move waits for a release that reads the v11 state store

**Question.** Pull request #1623 moves every workspace to npm's `2.0.0-beta.88` and passes every required check, but
its Preview job fails: the Cloudflare state store `alchemy-state-store` runs version 11 (written by the pinned build),
and `2.0.0-beta.88`, npm's newest release (2026-12-03), reads only version 9 and leaves the store untouched. Landing
it would break every pull request's preview deploy, and staging after it, until Alchemy publishes a release that
reads version 11. The kickoff answer put the off-pin move before the domain uptake. What now?

**Answer.** Hold #1623 and resume the domain uptake on the pinned build. #1623 stays open, held, until npm publishes a
release that reads the version 11 store; the off-pin lane then runs `bun run beep vendor alchemy ceiling` on that
release and lands it. `alchemy-domain-uptake` resumes now on `vendor/alchemy`.

**Why.** A merge that breaks every preview deploy costs each open pull request its check on the real platform, and
nothing in the uptake needs the npm release.

**Rejected.** Merging #1623 now: previews and staging fail until a later release. Holding everything Alchemy: the
uptake waits on a release date nobody controls.

**Reversing it.** A later answered decision that supersedes this one.
