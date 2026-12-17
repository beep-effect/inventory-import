---
type: Decision
title: "Each signed-out view has its own address"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: explorations/auth-screens
options:
  - "An address per view"
  - "Keep them in memory"
recommended: "An address per view"
answer: "An address per view"
governs:
  - packages/access/web/src/SignIn/SignInAddress.data.ts
  - packages/access/web/src/SignIn/SignInAddress.rules.ts
  - packages/access/web/src/SignIn/SignInView.atoms.ts
  - packages/access/web/test/SignIn/SignInAddress.rules.test.ts
---

**Decision:** the signed-out views (email code, reset password, verify address, work account, handoff) are held in
memory, so a refresh on the reset step returns to the password form and no mail can link to a step
([report 02](../explorations/auth-screens/research/02-our-screens-seen.md)). Does each get its own address?

**Answer:** I chose an address per view; the agent recommended the same.

- Each signed-out view has its own path; a refresh keeps it, and a code mail can link to it.
- A return address carried in the path is followed only when it is on the same origin.

**Why:**
- It is the same mechanism as the settings page's sections.
- Rejected, memory only: a refresh loses the step, and mails cannot point at one.

**Reverse:** a new decision; the paths are screen code.
