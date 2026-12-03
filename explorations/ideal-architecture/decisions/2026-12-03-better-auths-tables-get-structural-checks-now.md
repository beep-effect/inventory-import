---
type: Decision
title: "Better Auth's tables get structural checks now; a product rule is asked first"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). Better Auth writes dates as ISO text and booleans as 0 and 1; the only check on an auth table today is `member.role`. He was asked by dialog, with the recommended option
first, and chose it.

- Question: which checks go on Better Auth's tables?
- Answer: "Structural now, product asked (Recommended)". Now: id shape, booleans `IN (0,1)`, dates as ISO text, `expiresAt > createdAt`, rate-limit counts not negative, `email = lower(email)`, the `invitation.status` and `member.role` lists. Each product rule (`account.providerId`, a slug pattern, trimmed email, a removed member has no user link, dropping `invitation`) comes to him as its own question with its row count and an example.
- Rationale: the structural ones match what Better Auth and the seeds already write; a product rule restricts what the app may do later, which is his. Rejected: "structural and product now" and "only member.role, as today".
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: drop a check in a migration.
