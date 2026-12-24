---
type: Decision
title: "Inventory sends automatic notices"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#8
governs:
  - apps/model/src/Notices.layer.ts#NoticeMailersFromSettings
options:
  - "inventory@updates.krieg.cloud"
  - "Same sender, replies to an inbox"
  - "A different sender"
recommended: "inventory@updates.krieg.cloud"
answer: "inventory@updates.krieg.cloud"
---

## Who sends the notices?

Use `Inventory <inventory@updates.krieg.cloud>` for the two import messages and the notice to
a new member. Omit the Reply-To header. The [approved words](2026-12-24-words-for-import-and-membership-mail.md)
tell recipients that replies are unread.

This approves the words and sender only. The sender stays off unless the stage configures it.
While deployments are off, send nothing. No real delivery, key creation, DNS change or purchase
is authorized by this decision.
