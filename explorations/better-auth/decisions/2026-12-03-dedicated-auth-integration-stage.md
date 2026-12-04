---
type: Decision
title: "Use a dedicated stage for hosted authentication proofs"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Dedicated integration stage"
  - "Existing staging"
recommended: "Dedicated integration stage"
answer: "Dedicated integration stage"
---

# Use a dedicated stage for hosted authentication proofs

**Question.** Where should the later hosted SCIM and email proof run?

**Answer.** Benjamin chose Dedicated integration stage.

**Rationale.** Give the test stage a stable hostname, isolated synthetic databases and a controlled email destination. Existing staging serves people, and pull-request hostnames are temporary. The implementation must name the owner, cost boundary and teardown before provisioning.

**Reversal.** A future decision can adopt an existing staging environment after verifying equivalent data and credential isolation.
