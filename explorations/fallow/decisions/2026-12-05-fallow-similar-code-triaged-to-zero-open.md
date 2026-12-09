---
type: Decision
title: "Every similar-code candidate is triaged until none stays open"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Triage each to zero open"
  - "Zero candidates at 0.8"
  - "Exact clones only"
recommended: "Triage each to zero open"
answer: "Triage each to zero open"
decides: "goals/fallow-burndown#5"
---

# Every similar-code candidate is triaged until none stays open

Question: the nightly similar-code scan listed 212 candidates at similarity 0.8 or more. The scan was partial
because its comparison limits dropped about 8 million pairs, and no candidate had been verified. What must reach
zero?

Answer: the open candidates. The scan runs whole, with its limits raised until no phase reports partial. Each
candidate is inspected. Real duplicates are consolidated into one shared implementation. A candidate that only
looks alike, with different behavior, is recorded as reviewed with its reason, and its code stays as it is.
Benjamin chose this; the agent recommended the same.

Rejected: restructuring code until no pair scores 0.8, which churns code with no real duplication; and leaving
similar code as an advisory report.

Reverse: drop the reviewed record and return similar code to the nightly advisory report.
