---
type: Decision
title: "Keep the other organization's session after directory deactivation"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Preserve Northline"
  - "Require fresh sign-in"
  - "Stop this trial"
recommended: "Preserve Northline"
answer: "Preserve Northline"
decides: goals/auth-provider-foundations#4
superseded_by:
  - "explorations/alchemy-domain/decisions/2026-12-16-a-directory-change-is-held-for-an-admin#Prairie access is refused as soon as the directory deactivates"
---

# Keep the other organization's session after directory deactivation

Prairie can disable its own assignment. Dana's existing Northline session must still work if Northline independently grants her access. Both Workers must refuse subsequent Prairie access, including updates to the already-open review. An explicit account-wide sign-out must continue to end all of Dana's sessions.

Benjamin chose to revise the trial integration and keep its original acceptance condition after reviewing the [pinned plugin's last-source behavior](../research/06-scoped-deactivation.md).
