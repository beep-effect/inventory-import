---
type: Decision
title: "The site's Better Auth uses Alchemy's Drizzle Database Layer over D1, as the model Worker does, with migrate: false"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "The model Worker's Drizzle Layer, migrate: false"
  - "CloudflareD1 Layer, migrate: false"
  - "CloudflareD1 with Alchemy's migrations"
recommended: "The model Worker's Drizzle Layer, migrate: false"
answer: "The model Worker's Drizzle Layer, migrate: false"
decides: goals/better-auth-api#1
---

# The site uses the model Worker's Drizzle Layer

**Question.** Which Alchemy Database Layer does the site's Better Auth use (open question 1 of the
[SPEC](../SPEC.md))?

**Answer.** I chose "The model Worker's Drizzle Layer, migrate: false"; the agent recommended the same. The dialog
showed the short labels "Drizzle layer, migrate:false", "CloudflareD1 layer, migrate:false" and "CloudflareD1 +
Alchemy migrations"; the labels stored here are the SPEC's.

**Rationale.** `authDatabaseOver` in `apps/model/src/SignIn.layer.ts` already gives Alchemy's instance the site's D1
binding with the access host's `authAdapterOptions`, so the site keeps the same adapter options and its hand-written
migrations, and decision I3 (`migrate: false`) stands. Rejected: Alchemy's `CloudflareD1` Layer, which reads the
binding through Alchemy's Worker runtime; with Alchemy's migrations it would also reverse I3.

**Reverse.** A new decision naming another Layer; the driver's `api` keeps its shape.
