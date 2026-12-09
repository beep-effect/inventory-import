---
type: Decision
title: "An empty value passes at a listed field"
date: 2026-12-05
state: answered
decides: goals/app-mapping-tools#24
chose: benjamin
asked: dialog
options:
  - "Pass at listed fields"
  - "Keep refusing"
recommended: "Pass at listed fields"
answer: "Pass at listed fields"
---

# An empty value passes at a listed field

I chose; the agent recommended the same.

The guard refused an empty array or an empty object anywhere in a request body, as a value that could select
everything. Walking the own app's import as call rules through capture's route stopped at its first write: the upload's
start carries `head.notes: []` and the commit carries `madeOn: {}`
([trial record](../../../goals/app-mapping-tools/history/2026-12-05-trial-7.md)).

- An empty array or an empty object passes at a field the rule lists, as any other value there does.
- Anywhere else it is still refused as "Unlisted argument or selector".
- A selector-like key (`where`, `filter`, `selector` and the prototype names) is refused whatever its value, empty or
  not, listed or not.
- A listed empty object admits no member: `madeOn: {"x": 1}` needs `madeOn.x` listed.
- An update, delete or child write still needs at least one owned id, so an empty id list never passes.

The guard's corpus (`Guard.test.ts`) holds each of these cases.
