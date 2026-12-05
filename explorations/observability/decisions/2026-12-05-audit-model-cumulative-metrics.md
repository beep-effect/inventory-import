---
type: Decision
title: Correct model metric identity in the pinned Alchemy exporter
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - Patch Alchemy here (Recommended)
  - Document the limitation
recommended: Patch Alchemy here (Recommended)
answer: Patch Alchemy here (Recommended)
decides: goals/observability-audit
---

Grafana showed accepted CreateItem counts of 25, 3 and 2 under the same model Worker series across independent runs. The pinned Alchemy event exporter creates a new cumulative start time per event and does not assign an instance ID.

Benjamin chose to correct the exporter with the repository's dependency-patch mechanism. The patch and its regression belong to the single observability PR. Hosted CI runs the checks under the workstation compute constraint.
