---
type: Decision
title: "A refused sign-in is said in the app's sentence for its code, never Better Auth's text"
date: 2026-12-03
state: answered
---

**Question (row 37, PR #742):** keep the app's sentences for Better Auth's refusals, as built, or go back to Better
Auth's own text ("Invalid email or password")?

**Answer:** the app's sentences, as built: a wrong email or password reads "The email or password is wrong. Check
both, then sign in again." I chose; the agent recommended the same (by dialog with the orchestrator, 2026-12-03).

**Why:** each sentence says what to do next, and Better Auth's text is the provider's: it may change or come blank.

**Where:** `packages/access/web/src/Access/AuthWords.data.ts` and `AuthWords.rules.ts`, on `main` since #742.
