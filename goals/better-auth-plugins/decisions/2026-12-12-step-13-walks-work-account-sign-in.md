---
type: Decision
title: "Walk existing WorkAccountSignIn in headless Chromium; no new admin SSO settings panel"
date: 2026-12-12
state: answered
chose: orchestrator
asked: delegated
options:
  - "Walk existing WorkAccountSignIn in headless Chromium; no new admin SSO settings panel"
  - "Add an admin SSO provider and domain-verification panel on PeoplePage and walk it in headless Chromium"
recommended: "Walk existing WorkAccountSignIn in headless Chromium; no new admin SSO settings panel"
answer: "Walk existing WorkAccountSignIn in headless Chromium; no new admin SSO settings panel"
decides: goals/better-auth-plugins#13
---

# Walk existing `WorkAccountSignIn` in headless Chromium; no new admin SSO settings panel

**Question.** What browser surface does Step 13 (`goals/better-auth-plugins#13`) require in `packages/access/web` under [SPEC.md](../SPEC.md) lines 60 and 62?

**Answer.** Walk existing WorkAccountSignIn in headless Chromium; no new admin SSO settings panel, chosen by the orchestrator under Benjamin's delegation while he is away.

**Rationale.** Neither `SPEC.md` line 60 (`SSO with OIDC`) nor `SPEC.md` line 62 (`Domain verification`) specifies "Hosted browser". Walking the existing `WorkAccountSignIn` view (`packages/access/web/src/SignIn/WorkAccountSignIn.component.tsx`) in headless Chromium on the hosted integration stage closes the `"Nothing was seen on screen"` gap recorded in [The sign-in screen, one way at a time, with a work account entry](../history/2026-12-09-sign-in-screen.md), while provider registration and domain verification are proved on the hosted API (matching Steps 12 and 17). Whether to build an admin SSO provider and domain-verification settings panel in `access-web` is a product question left for Benjamin.

**Conditions.**

1. Record in the Step 13 history note that an admin SSO settings panel in `access-web` is an open product question for Benjamin.

**Reversal.** A later decision from Benjamin can authorize adding an admin SSO provider and domain-verification settings panel in `packages/access/web`.
