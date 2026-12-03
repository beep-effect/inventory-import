---
type: Decision
title: "A dedicated credential reads evidence and writes rebuilt Witness tables"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - Dedicated rebuild credential
  - Enrollment administrator
recommended: Dedicated rebuild credential
answer: Dedicated rebuild credential
---

I chose the dedicated rebuild credential. The agent recommended the same. The machine running the rebuild uses
the ingest Worker to read shared evidence and write rebuilt Witness tables. I can revoke that access independently
of enrollment administration and each machine's writer credential.
