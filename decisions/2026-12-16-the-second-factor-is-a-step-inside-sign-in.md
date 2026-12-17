---
type: Decision
title: "The second factor is a step inside sign-in"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: explorations/auth-screens
options:
  - "A step inside sign-in"
  - "Keep the page load"
recommended: "A step inside sign-in"
answer: "A step inside sign-in"
governs:
  - packages/drivers/better-auth/src/BetterAuthClient.schema.ts#SignInOutcome
  - packages/drivers/better-auth/src/BetterAuthClient.service.ts
  - packages/drivers/better-auth/src/internal/browserClient.ts
  - packages/access/web/src/SignIn/SignIn.form.ts
  - packages/access/web/src/SignIn/SignIn.state.ts
  - packages/access/web/src/SignIn/SecondFactorStep.component.tsx
---

**Decision:** after a correct password, an account with an authenticator is sent to a new page load
(`/?verify=authenticator`) to type its code ([report 03](../explorations/auth-screens/research/03-better-auth-ui-signing-in.md)).
Does the second factor become a step inside the sign-in card?

**Answer:** I chose a step inside sign-in; the agent recommended the same.

- After the password, the card moves to the code step without a page load and keeps what was typed.
- The step offers only the methods the account has: authenticator code or recovery code.
- Signing in returns an outcome (signed in, or a second factor is asked), not nothing.

**Why:**
- No page load between two parts of one sign-in.
- Rejected, keeping the page load: it loses the form's state and cannot know which methods the account has.

**Reverse:** a new decision; the step is screen and driver code.
