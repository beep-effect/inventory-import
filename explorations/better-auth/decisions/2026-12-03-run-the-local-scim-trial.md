---
type: Decision
title: Run the local PostgreSQL and SCIM trial
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Run trial"
  - "Pause after Step 1"
recommended: "Run trial"
answer: "Run trial"
decides: goals/auth-provider-foundations#2
---

# Run the local PostgreSQL and SCIM trial

Benjamin chose to run Step 2 against a disposable local PostgreSQL database. Exercise the pinned SCIM plugin through the Worker route and verify both successful provisioning and rollback. The deliverable is a reviewable pull request with the observed database state.
