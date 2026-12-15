---
type: Decision
title: "The Events list shows the newest 500 lines, unpaged"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "Unpaged, newest 500"
  - "Paged with a cursor"
recommended: "Unpaged, newest 500"
answer: "Unpaged, newest 500"
---

Asked as move 6 (people) began.

**Question:** The Events list shows the newest 500 lines today. `web-37` asks for it unpaged and `access-14` for a cursor. Is
the audit trail paged past its newest 500 lines?

**Answer:** I chose unpaged; the agent recommended the same. The cursor half of `access-14` is closed. Lines older than the
newest 500 stay stored and are not shown.

**Why:**
- The screen reads as it does today.
- Rejected, paged with a cursor: older lines would become reachable on screen, at the cost of a paged query nobody
  asked for.
