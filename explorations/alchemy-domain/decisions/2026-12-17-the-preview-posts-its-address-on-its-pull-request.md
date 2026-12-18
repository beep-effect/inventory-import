---
type: Decision
title: "A preview posts its address as one comment on its pull request"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#9
options:
  - "Yes, preview jobs only"
  - "No, keep it in the log"
recommended: "Yes, preview jobs only"
answer: "Yes, preview jobs only"
governs:
  - packages/infra/src/Inventory.stack.ts#previewAddress
---

Asked as move 9 began, for host-33.

**Question:** posting each preview's address on its pull request means the app's deploy stack holds a GitHub
credential, and the preview job gets `pull-requests: write`. Should it?

**Answer:** I chose yes, for preview jobs only; the agent recommended the same. Only the preview job gains
`pull-requests: write`. It keeps one comment, updated on each push, with the address and who can open it, and no secret
in it. Production is untouched.
