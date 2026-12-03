---
type: Plan
title: ERP taxonomy browser plan
description: Build order and proof for the reference app.
---

# Plan

The [specification](SPEC.md) sets the acceptance checks. The standalone app lives in `apps/taxonomy`.

| # | Step | Status |
| --- | --- | --- |
| 1 | Deliver the Party → Person → Back vertical slice in a standalone production build. Decode the real vocabulary at build time, project public fields and link the tree, term route and focused class graph. | done |
| 2 | Complete the class, property and controlled-vocabulary sections, term details and search fields. Verify full coverage, namespace identity and scheme membership against the typed source. | done |
| 3 | Complete the property toggle, edge labels and direction, equivalent keyboard links and viewport controls. Verify search selection, history and shared links through the production entry point. | done |
| 4 | Run repository checks and the desktop, narrow-width and keyboard journeys. Record what the reader saw and any remaining verification gaps. | done [browser checks](history/2026-12-03-production-browser.md) |

No open design decision blocks step 1. Public hosting and the permanent namespace require later decisions.
