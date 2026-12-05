---
type: Decision
title: "Retain model command receipts indefinitely"
date: 2026-11-27
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep receipts forever and use the default delivery and cancellation windows"
  - "Use the library defaults"
  - "Keep receipts for one year"
recommended: "Keep receipts forever and use the default delivery and cancellation windows"
answer: "Keep receipts forever and use the default delivery and cancellation windows"
governs:
  - apps/model/src/Retention.data.ts
---

A queued press can arrive again with the same command ID long after its first delivery. Retaining its receipt prevents a second application.

[Original choice](../DECISIONS.md#2026-11-27--move-2-how-long-the-models-worker-keeps-receipts-host-07)
