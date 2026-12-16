---
type: Decision
title: "Keep the UI enforcement change focused on UI"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep UI scope"
  - "Remove standing bypass"
recommended: "Keep UI scope"
answer: "Keep UI scope"
---

Should investigating the authenticator checkbox change the admin bypass policy for every pull request?

I chose to keep the UI scope. The agent recommended the same. The existing element rule reported both
the input and the label in [CI](https://github.com/beep-effect/inventory-import/actions/runs/47518030450/job/145671806497).
The [repair](https://github.com/beep-effect/inventory-import/pull/1289) already uses the kit checkbox and label.
Agents should use the existing checks and the
[approved composition trait](2026-12-05-compose-installed-ui-primitives.md) for handwritten React UI.

Removing the standing bypass would change policy for every change to main. Revisiting that choice belongs in the
[merge queue decision](../../ideal-architecture/decisions/2026-12-03-the-merge-queue-is-switched-on-after-the-move.md)'s packet.
