---
type: Decision
title: "An organization counts its admins only"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "Drop it"
  - "Keep it"
recommended: "Drop it"
answer: "Drop it"
---

Asked as move 6's second slice (the member claim and `AddMember`) was designed.

**Question:** The inventory's sketch for `access-10` has `Organization` count its non-admin members beside its admins.
Is that second count kept?

**Answer:** I chose to drop it; the agent recommended the same. `Organization` counts its admins only, which is what
the rule that an organization keeps an admin reads. The rule that the counts are the members is stated over admins.

**Why:**
- Nothing reads a count of the other members.
- Under the prover's free states the count would need a refusal no press can reach, so that removing an editor never
  drives it below zero.
- Rejected, keep it: a count, a refusal and their proofs kept for no reader.
