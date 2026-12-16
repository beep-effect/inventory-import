---
type: Decision
title: Preserve staging records at account cutover
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options: ["Preserve existing staging", "Start fresh"]
recommended: "Preserve existing staging"
answer: "Preserve existing staging"
decides: goals/security-audit#2
---

I chose to preserve the existing staging database and Durable Object records. The agent recommended the same. Keep the old stage until continuity is verified and keep automatic cutover blocked. A fresh seeded deployment would lose the accounts and work people expect to find there.
