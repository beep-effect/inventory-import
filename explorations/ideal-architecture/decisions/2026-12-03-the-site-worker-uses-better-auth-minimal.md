---
type: Decision
title: "the site Worker uses better-auth/minimal"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). The written reason for the full package in the site Worker (`docs/auth.md`, `BetterAuth.service.ts`) is that it needs Kysely, which stops being true with the Drizzle adapter. He was asked by dialog, with the recommended option
first, and chose it.

- Question: does the site Worker move to `better-auth/minimal`?
- Answer: "Minimal on the site Worker (Recommended)". Full better-auth stays only in the `auth schema` command and its test. The model Worker keeps full, because Alchemy's wrapper imports it.
- Rationale: an explorer measured about 784 kB minified for minimal with Drizzle, against 885 kB today and 1,019 kB for full with Drizzle (not re-measured). Nothing a person sees changes. Rejected: "keep full everywhere".
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: import full better-auth again.
