---
type: Decision
title: "Offline import is offered in the normal app, off by default"
date: 2026-12-29
state: answered
chose: benjamin
asked: dialog
decides: goals/offline-import-readiness#8
options:
  - "Normal app, off by default"
  - "Test build only"
  - "Normal app, on by default"
recommended: "Normal app, off by default"
answer: "Normal app, off by default"
---

# Offline import is offered in the normal app, off by default

**Question.** Once offline import has passed its tests, where should a person find it in the app?

**Answer.** In the normal app, off by default. I chose; the agent recommended the same.

- The normal build gets an offline entry at Import.
- The entry is behind a server setting that starts switched off. Nobody sees it until I switch it on.
- A browser stores nothing until its user turns offline access on.
- Beep-effect then has a real example to copy.

**Rejected.** "Test build only" and "Normal app, on by default".

**Reverse:** a new decision.
