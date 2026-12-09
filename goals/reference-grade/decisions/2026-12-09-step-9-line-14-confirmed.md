---
type: Decision
title: "Step 9 line 14, the scans failing closed on a hostile file, stays accepted as written"
date: 2026-12-09
state: answered
decides: goals/reference-grade#9
chose: benjamin
asked: dialog
options:
  - "Confirm accepted as written"
  - "Reopen line 14"
recommended: "Confirm accepted as written"
answer: "Confirm accepted as written"
---
I confirmed line 14 as written; the agent recommended the same. A file built to kill the parser makes `tags:check`, `refs:check` and `try:check` fail, never pass ([earlier decision](2026-12-03-the-scan-checks-stay-as-written.md)).
