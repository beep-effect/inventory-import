---
type: Decision
title: "apps/model keeps the keys another workspace reads, as a named exception"
date: 2026-12-03
state: answered
---

Raised by [goals/public-surface](../../../goals/public-surface/SPEC.md), step 4, from
[the census](../research/06-public-surface-census.md). He was asked by dialog, with the recommended option first,
and chose it.

[imports.md](../../../docs/standards/imports.md) IM-4 says an app's `src` exports nothing. `apps/model` has nine
keys: `./package.json`; five another workspace reads (`./Worker`, `./HostedModel`, `./Models`, `./CatalogHost`,
`./TraceSampling`: `apps/inventory` and `packages/infra`); two only its own tests read (`./Session`, `./UsageHost`);
and one nothing reads (`./ModelRoutes`).

- Question: which governs, IM-4 or the nine keys?
- Answer: "Named exception, keep the read ones (Recommended)". `apps/model` is a served model that `apps/inventory`
  and infra consume, so it keeps `./package.json` and the five keys others read. The three nobody else reads go,
  and its tests import those files by a relative path. IM-4 gains one sentence naming the exception.
  `apps/inventory` gets an empty `exports` field.
- Rationale: the five are a real surface with real readers; moving them into a package first is a larger change to
  how the model service is built into the app. Rejected: "An app exports nothing" and "Keep all 9".
- Lands with: [goals/public-surface](../../../goals/public-surface/PLAN.md), step 5 for IM-4's sentence, step 9 for
  the keys.
- Reverse: move what the five keys open into a package and empty `apps/model`'s `exports`.
