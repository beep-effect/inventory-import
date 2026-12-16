---
type: Decision
title: "Device and consent pages name the account and organization"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: explorations/auth-screens
options:
  - "Small frame"
  - "Full app shell"
  - "No frame, as now"
recommended: "Small frame"
answer: "Small frame"
---

**Decision:** the device approval and consent pages say neither the account nor the organization that grants, though the grant is stored against the active organization, and the device page is a dead end after one wrong code ([report 02](../explorations/auth-screens/research/02-our-screens-seen.md)). What frame do they get?

**Answer:** I chose "Small frame"; the agent recommended the same.

- A small frame names the signed-in account and the organization, with a way to switch before granting.
- A wrong device code can be typed again.

**Why:**
- The person sees who grants before granting.
- Rejected, the full shell: the page is one decision, and the sidebar distracts from it.
- Rejected, no frame: the grant's owner stays unsaid.

**Reverse:** a new decision.
