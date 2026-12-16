---
type: Decision
title: "A reactivated person returns with the directory's current grant"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Directory's current grant"
  - "Role at removal"
  - "Role before the directory's first change"
  - "Ask on each reactivation"
recommended: "Directory's current grant"
answer: "Directory's current grant"
decides: goals/better-auth-plugins#14
superseded_by:
  - "explorations/alchemy-domain/decisions/2026-12-16-a-directory-change-is-held-for-an-admin#reactivation links the same membership again"
---

# A reactivated person returns with the directory's current grant

**Question.** When the directory reactivates someone it had deactivated, which role do they act as?

**Answer.** I chose Directory's current grant. The agent recommended the same.

**Rationale.** Reactivation links the same membership again and applies only the grant the directory makes now. Someone the directory still places in the viewer group comes back as a viewer. With no grant, the membership is linked but grants no access until the directory grants a role. The directory changes roles under the rule already chosen; reactivation adds no other way in.

**Reversal.** A later decision can restore the role stored at removal, or have an admin confirm the role on each reactivation.
