---
type: Decision
title: "A failed \"sign in as\" that leaves nobody signed in lands on the sign-in page with nothing new said"
date: 2026-12-03
state: answered
governs:
  - packages/access/web/src/Session/Session.browser.ts#signInAs
---

**Question (row 37, PR #722):** when "sign in as" from the menu signs the first account out and then the other account
is refused, the page lands signed out. Should the sign-in page say why the person landed there?

**Answer:** say nothing new. I chose; the agent recommended the same (by dialog with the orchestrator, 2026-12-03).

**Why:** the sign-in page is what a signed-out person sees, and it asks nothing of them that a sentence would change.
A line there would need its own words and a flag carried across the reload.

**Where:** `signInAs` in `packages/access/web/src/Session/Session.browser.ts`, on `main` since #722.
