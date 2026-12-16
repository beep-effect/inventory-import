---
type: Decision
title: "The site's @beep/better-auth driver is built on @alchemy.run/better-auth now, and passes its api through"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Alchemy now"
  - "Replace our driver entirely"
recommended: "Alchemy now"
answer: "Alchemy now"
decides: goals/better-auth-api
---

# The site's driver is built on Alchemy's Better Auth now

**Question.** To call Better Auth's `api` from the access host, what is the site's `BetterAuth` service built on?

**Answer.** I chose "Alchemy now"; the agent recommended the same. `@beep/better-auth` is built on
`@alchemy.run/better-auth`, passes its `api` through unchanged (every `auth.api.*` as an Effect failing with
`BetterAuthApiError`), and keeps only what Alchemy's package lacks: the decoded session, the spans, the secret policy,
MCP bearer verification, the browser client and the Effect hooks. This carries out part 2 of
[the decision of 2026-11-26](../DECISIONS.md) ("Better Auth: Alchemy's package at move 2, the driver stays the
seam") for the site.

**The earlier round.** Before answering, I asked how our driver differs from Alchemy's package and why Alchemy should
wait. In that first round the agent recommended "our driver now, Alchemy later": expose `api` from the driver as it is
(on `betterAuth` from `better-auth/minimal`) and move to Alchemy's package at move 2. That rested on a stale premise,
that move 2 of alchemy-domain had not happened. It had
([alchemy-domain-uptake's plan](../../../goals/alchemy-domain-uptake/PLAN.md), 2026-11-29): `@alchemy.run/better-auth`
is pinned and installed, and the model Worker already builds `AlchemyBetterAuth({...})` in
`apps/model/src/SignIn.layer.ts`. Once that was corrected, the agent changed its recommendation to "Alchemy now", and
I chose it.

**Rationale.** Rejected: "Replace our driver entirely" would call Alchemy's package from the access host directly
and lose the decoded session, the spans, the secret policy, the MCP bearer check and the Effect hooks that the site and
its tests rely on. Waiting for Alchemy (the first recommendation) would build `api` twice, once on
`better-auth/minimal` and again on Alchemy's instance, when the second is already in use on the model Worker.

**Reverse.** Record a new decision that builds the driver on `betterAuth` from `better-auth/minimal` again; the
`api` the driver exposes keeps its shape either way.
