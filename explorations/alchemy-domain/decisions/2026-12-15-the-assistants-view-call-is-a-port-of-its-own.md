---
type: Decision
title: "The table assistant's view call is a port of its own"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Context.Service port"
  - "ExternalSystem + phantom"
  - "readView on Suggester"
  - "Leave on Answerer"
recommended: "Context.Service port"
answer: "Context.Service port"
decides: goals/alchemy-domain-uptake#5
---

**Question:** when `Answerer` becomes `Suggester` (move 5), the table assistant's one model call needs a home
(catalog-44 of the [inventory](../../../goals/alchemy-domain-uptake/INVENTORY.md)). `POST /assistant/view` is a plain
HTTP handler outside any model (decision 31), and no policy, saga or query calls it, while every operation of a
`Domain.ExternalSystem` is typed to need `RuntimeContext`, which that handler does not have. Where does the call live?

- **Context.Service port** (recommended): a small `ViewReader` port of its own, a `Context.Service` with the view's
  status and its one read, its adapter beside `Suggester`'s. Nothing fakes a `RuntimeContext`.
- **ExternalSystem + phantom:** declare `ViewReader` as a `Domain.ExternalSystem` and give the handler a stand-in
  `RuntimeContext` to satisfy the type.
- **readView on Suggester:** add the view's read as a second operation of `Suggester`, with the same need of a
  `RuntimeContext`.
- **Leave on Answerer:** keep the `Answerer` port for the view's call alone, so it cannot retire.

**Answer:** I chose the `Context.Service` port; the agent recommended the same. The view's call is a `ViewReader`
port of its own. Nothing fakes a `RuntimeContext`, and `Answerer` can still retire once `Suggester` replaces it. The
adapter keeps decoding the model's answer itself and failing `AiUnavailable`, so the rules still answer with their
reason.

**What it changes for the person:** nothing on screen. When no model can be asked, the answer does not fit or the
day's calls are used, the table assistant answers by the rules with its reason, as today.
