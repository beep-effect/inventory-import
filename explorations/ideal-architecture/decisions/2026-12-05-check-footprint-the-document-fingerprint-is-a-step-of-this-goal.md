---
type: Decision
title: "Why a clone and a worktree hash the document model differently is a step of check-footprint"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Add a step to this goal"
  - "Separate follow-up"
recommended: "Add a step to this goal"
answer: "Add a step to this goal"
decides: goals/check-footprint#15
---

I chose that check-footprint takes on why the document model's tasks miss the shared cache in the hook: a new step
finds why `docs:model`'s input fingerprint (`.data/docs/model.sha256`, written by `doc-inputs` from every file the
compiler reads, ignored and installed files included) differs between a worktree and the hook's clone of the same tree,
and makes it read only what decides the model. The goal closes after it lands. The agent recommended the same.

On the worker, 85 of the documentation step's 144 tasks missed: 38 `docs:model` and the 47 `doc-findings` after
them. Until the fingerprint is the same for the same tree, that step replays little even on a green main.

Turned down: recording it and opening a separate issue, closing the goal without it.
