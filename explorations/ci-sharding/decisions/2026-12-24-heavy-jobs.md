---
type: Decision
title: "Heavy jobs start alongside Fallow"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep all at once"
  - "Wait for Fallow"
recommended: "Keep all at once"
answer: "Keep all at once"
decides: goals/ci-plan#4
---

# Heavy jobs start alongside Fallow

Benjamin chose "Keep all at once" in the December 24 dialog. The agent recommended the same.

The heavy jobs may start as soon as their own dependencies pass. Waiting for Fallow would add its duration to the critical path even for a green change.
