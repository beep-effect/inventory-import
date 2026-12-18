---
type: Decision
title: "POST /system/ai-check becomes the operator command line's model check"
date: 2026-12-17
state: superseded
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#9
options:
  - "Move it to the operator CLI"
  - "Keep it as HTTP"
  - "Delete it"
recommended: "Move it to the operator CLI"
answer: "Move it to the operator CLI"
superseded_by:
  - "explorations/alchemy-domain/decisions/2026-12-17-the-model-check-stays-removed"
---

Asked as move 9 began, for usage-11.

**Question:** `POST /system/ai-check` lets an editor send one short prompt to the model and spends one of the day's 40
calls with purpose "check". No screen calls it, and the brief keeps only `GET /system/status` on HTTP. Keep it, move it,
or delete it?

**Answer:** I chose to move it to the operator's command line; the agent recommended the same. It becomes a
`model-check` subcommand: one call taken with purpose "check", run by the operator only. Editors lose an endpoint no
screen uses; the HTTP endpoint goes once the subcommand is in.
