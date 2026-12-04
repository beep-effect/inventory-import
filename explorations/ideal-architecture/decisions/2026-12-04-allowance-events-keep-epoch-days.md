---
type: Decision
title: "Allowance events encode UTC midnights as epoch days"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep epoch days"
  - "Write versioned milliseconds"
recommended: "Keep epoch days"
answer: "Keep epoch days"
decides: goals/canonical-effect-time
---

The installed Effect primitives map signed epoch days to UTC midnight and back. Benjamin chose to preserve the ordinal in commands, persisted events and snapshots. Use the shipped calendar operations for domain values. A versioned millisecond format would require two historical readers. Revisit only with an explicit protocol version.
