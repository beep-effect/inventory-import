---
type: Decision
title: "The 12-21 dependency update ships before the Alchemy repin"
date: 2026-12-21
state: answered
chose: benjamin
asked: dialog
options:
  - "Split: deps now, repin next"
  - "One PR, keep going"
  - "Pin just before #4015"
recommended: "Split: deps now, repin next"
answer: "Split: deps now, repin next"
---

Asked during the 12-21-26 dependency update. Moving the Alchemy pin from 6f7c0aa to upstream main (dcfcb24) crosses
alchemy-run/alchemy#4015, which replaced the Domain prover with a Rust engine. Six `@alchemy.run/domain` patches no
longer apply (03, 04, 05, 09, 11, 12), 01 is fixed upstream, and 29 of our files import the prover.

**Question:** ship the registry updates on their own, or hold them for the whole port?

**Answer:** I chose to split; the agent recommended the same. This pull request carries the 36 registry updates, the
Miniflare patch and the repin's symlink fix. The move to upstream main follows as its own pull request: the
retained-storage patch re-made for the new code, each domain patch ported or dropped against the Rust engine, and the
prover's callers adapted.

**Why:** each part merges as soon as it is green. Rejected: holding the registry updates for the port, and pinning
just before #4015, which leaves the port for the next update.
