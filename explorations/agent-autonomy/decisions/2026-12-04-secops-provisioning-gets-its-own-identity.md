---
type: Decision
title: "SecOps provisioning gets its own 1Password identity"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Dedicated SecOps identity"
  - "Move the items to an agent vault"
  - "Retire the bootstrap scripts"
recommended: "Dedicated SecOps identity"
answer: "Dedicated SecOps identity"
decides: goals/onepassword-write-route#5
---

dankserver's observer-token installer reads an item in the `Employee` vault, which the workstation service account
cannot see, and two bootstrap scripts provisioned the observer and remediator accounts through the deleted helper.

I chose; the agent recommended the same. One identity kept for SecOps reads the bootstrap items and manages the
observer and remediator accounts. I name or create it in 1Password; the agents then move the three scripts to it.
The deployed identities and their YubiKey delivery stay as they are, and the workstation account is not given the
bootstrap items. Until then the scripts stop before they change anything.
