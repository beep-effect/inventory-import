---
type: Decision
title: "A fresh sign-in is asked in place"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: explorations/auth-screens
options:
  - "Prompt in place"
  - "Sign out and back in"
  - "Never ask"
recommended: "Prompt in place"
answer: "Prompt in place"
governs:
  - packages/access/web/src/Session/FreshSignIn.state.ts
  - packages/access/web/src/Session/FreshSignIn.component.tsx
---

**Decision:** Better Auth asks for a sign-in less than a day old before it lists sessions or adds a passkey, and a
session lasts seven days, so those are refused on most days
([report 09](../explorations/auth-screens/research/09-claims-checked.md)). How does the person prove it is them?

**Answer:** I chose a prompt in place; the agent recommended the same.

- When the server asks for a fresh sign-in, a prompt opens over the page with the ways this account has: password,
  passkey or emailed code.
- The page, what was typed on it and the browser's other accounts stay as they were; the action is tried again after.
- Better Auth's freshness window is unchanged.

**Why:**
- Rejected, sign out and back in: by the sign-out decision it would end every account on the browser.
- Rejected, never asking: it weakens a security default for no gain to the person beyond one prompt.

**Reverse:** a new decision; the prompt is screen code only.
