---
type: Decision
title: "Keep the edit and leave out a replacement row when the item changed after I confirmed"
date: 2026-11-30
state: answered
governs:
  - packages/catalog/domain/src/Confirm/CutOffConfirms.handler.ts#planAgainst
  - packages/catalog/domain/src/Import/Imports.handler.ts
  - packages/catalog/domain/test/Endpoints.test.ts
reversal: "Keep the import waiting on that write, or ask the reviewer to decide again against the newer item."
---

I chose to keep the other person's edit and count that row as not imported. The agent recommended the same. The other
writes finish. The result names the item and says why it was left out. I can review it again and choose a fresh
replacement later. Nothing waits for me or an operator.

For example, I confirmed replacing HB-8 with “Hex bolt M8 bulk”, then someone changed the stored name to “Hex bolt
M8 zinc” before the write. The stored name stays “Hex bolt M8 zinc” and my result says “HB-8 changed after you
confirmed”. If that is the only replacement among the 155 ready rows in the 200-row sample, the result shows 154
created and 46 not imported. The sample as it stands chooses no replacements and keeps its 155 created and 45 not
imported.
