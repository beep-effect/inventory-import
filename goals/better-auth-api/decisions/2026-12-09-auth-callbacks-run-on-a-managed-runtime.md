---
type: Decision
title: "Better Auth's hooks and callbacks run on one dedicated ManagedRuntime that provides their services"
date: 2026-12-09
state: answered
chose: benjamin
asked: chat
options:
  - "Keep each hook's bare Effect.runPromise"
  - "A dedicated managed runtime for every Better Auth boundary"
recommended: "A dedicated managed runtime for every Better Auth boundary"
answer: "A dedicated managed runtime for every Better Auth boundary"
decides: goals/better-auth-api#2
---

# Auth callbacks run on a managed runtime

**Question.** Asked in chat, not by dialog: how do Better Auth's hooks and callbacks run? The two labels above
were written down afterwards for the record.

**Answer.** I chose "A dedicated managed runtime for every Better Auth boundary"; the agent agreed after checking
the hook runner (`hook` in `packages/drivers/better-auth/src/BetterAuth.hook.ts`, line 86) and confirming the gap. In my words: "for better
auth hooks & other similar callbacks we should create a dedicated managed runtime and yield our runtime with the
layer requirements like database etc so we get telemetry & other effect benefits on the boundaries."

**Not chosen.** "Keep each hook's bare Effect.runPromise", the way hooks run under part 4 of the
[2026-11-26 decision](../../../explorations/ideal-architecture/DECISIONS.md). Nobody recommended keeping it.

**What it changes.** Today `hook` (`packages/drivers/better-auth/src/BetterAuth.hook.ts`, line 86) runs each hook
with a bare `Effect.runPromise`, so a hook's Effect must need nothing (`R = never`): no tracer, no logger and no
spans, only a hand-captured `logContext` (`AuthOptions.config.ts`, lines 461 and 522,
`Effect.runSyncWith(settings.logContext)`). From now on every Better Auth boundary (hooks, `databaseHooks`, the
organization after-hooks that [write audit lines](2026-12-09-audit-lines-are-written-in-organization-after-hooks.md),
`sendEmail`-style callbacks and background tasks) runs on one dedicated `ManagedRuntime` (`effect/ManagedRuntime`,
`ManagedRuntime.make(layer)`), built from a Layer that carries the hooks' requirements: the database, the activity
store, the tracer and the logger. A hook then `yield*`s its services and is spanned and logged like the rest of the
app.

**Relation.** This refines part 4 of the 2026-11-26 decision (hooks are Effects with a typed refusal, and one helper
turns each into the Promise Better Auth asks for): the helper stays, and runs the Effect on the managed runtime. It
does not supersede it.

**The database.** A PostgreSQL pool is pinned per Worker event, so the database cannot be an isolate-wide service of
the runtime. How each request's database reaches a hook is
[decided separately](2026-12-09-the-hook-runtime-is-per-isolate-with-the-request-database.md).

**Reverse.** A new decision returning the hooks to a bare run.
