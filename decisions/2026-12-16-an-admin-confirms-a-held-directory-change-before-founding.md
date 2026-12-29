---
type: Decision
title: "An admin confirms a held directory change before the organization's founding too"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "Admin confirms at once"
  - "Applies at once, no hold"
  - "Go ahead, build it"
recommended: "Admin confirms at once"
answer: "Admin confirms at once"
superseded_by:
  - "decisions/2026-12-29-people-are-changed-only-after-an-organization-is-set-up#Confirm writes through the stored path before the founding"
---

# An admin confirms a held directory change before the organization's founding too

## Question

A directory change (a deactivation, a reactivation, the viewer grant) is held for an organization's admin
([a directory change is held for an admin](../explorations/alchemy-domain/decisions/2026-12-16-a-directory-change-is-held-for-an-admin.md)),
and Confirm sends the model's command as that admin. An organization not founded in the record is written as today
([people writes move to the model at founding](../explorations/alchemy-domain/decisions/2026-12-16-an-organizations-people-writes-move-to-the-model-at-its-founding.md)).
What does Confirm do in an organization not founded yet: staging's directory trial organization until the staging
seed founds it, and every production organization until its founding?

## Answer

I chose; the agent recommended the same. I first answered "You can begin at once", and chose this when asked which I
meant. The change is still held and shown to the organization's admins, and an admin can confirm it at once, before
the founding: Confirm writes through today's stored path as that admin, and the Activity line names them. Once the
organization is founded, Confirm sends the model's command. Until an admin confirms, the person's membership and role
stay what the record says.

I did not choose to apply an unfounded organization's directory changes at once with no admin step: that keeps the
write that can give back a removed person's access. I did not choose to refuse Confirm until the founding: an admin
could not act on a held change for as long as the organization is unfounded.
