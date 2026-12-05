---
type: Decision
title: "A test account refused from the menu's \"sign in as\" has its own sentence"
date: 2026-12-03
state: answered
governs:
  - packages/access/web/src/Access/AuthWords.data.ts#signInAsRefused
---

**Question (row 37, PR #742):** when signing in as a test account from the person's menu is refused, is it said in the
sign-in page's sentence ("The email or password is wrong. Check both, then sign in again.") or in its own?

**Answer:** its own sentence:

> That account could not be signed in. Try again, or sign out and sign in with its email.

I chose; the agent recommended the same (by dialog with the orchestrator, 2026-12-03).

**Why:** the person typed no email or password, so "check both" asks them to check something they never entered.

**Where:** the step `sign-in-as` in `packages/access/web/src/Access/AuthWords.rules.ts`. Too many attempts, and no
answer at all, keep their own sentences. The test-account buttons on the sign-in page are that page's form, and keep
its sentences.
