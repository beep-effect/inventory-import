---
type: Decision
title: "a platform callback runs its Effect on the services it was made with (Effect.runPromiseWith), not the default runtime"
date: 2026-11-30
state: answered
---

I asked whether `Effect.runPromise` in the Worker's `fetch` (`apps/inventory/src/server/worker.main.ts`) was right, and
had the agent search for the idiomatic primitive in Effect's source (`HttpRouter.toWebHandler`,
`HttpEffect.toWebHandlerWith`, `ManagedRuntime`, `FiberSet.makeRuntime`), `@effect/platform-cloudflare`, Alchemy's
Workers bridge (`packages/alchemy/src/Workers`: `WorkerBridge.processEvent`, `EventLifetime.runInBackground`,
`better-auth/src/BetterAuth.ts`) and distilled. Two questions. I chose; the agent recommended the same each time.

What the references do: a request runs on a context built once (Alchemy's shared build, provided inside the run, as
`servedIn` already does with the edge's `contextEffect`), and a callback a platform calls later (work handed to
`waitUntil`, Better Auth's hooks, a worker's messages) runs with `Effect.runPromiseWith(context)` or
`Effect.runForkWith(context)` on the services captured with `Effect.context()` where it was made. Distilled has no
Effect at its Worker's edge.

- Which shape replaces the bare default runtime at the Worker's edge? Options: "Alchemy shape (Recommended)";
  "Effect's `fetch: handler`" (security headers and per-request telemetry moved into router middleware, no outer
  fiber; a failed app build would answer the platform's bare 500); "Only fix afterAnswer". Answer: Alchemy's shape.
  `fetch` keeps its run: its context is the edge's, provided inside it, so a failed build still answers a 500 with the
  security headers, as Alchemy's bridge turns a failed build into a defect exit. The tracing flush handed to
  `waitUntil` runs on the request's services (`Effect.runPromiseWith`), and a defect in it is one log line, so the
  Promise never rejects unseen.
- Which other `Effect.run*` sites change the same way? Options: "Better Auth hook (Recommended)"; "Reader Web Worker";
  "vite.config hook". Answer: the Better Auth hook and the reader worker. `@beep/better-auth/Hooks` makes its runner
  from the services of the construction that asks for it (`makeHook`, `Effect.context()` then
  `Effect.runPromiseWith`, as Alchemy's Better Auth package does), and every construction of the options passes one
  in. The reader worker starts one main, as its exception in `runs:check` says, and runs each message on that main's
  services (`FiberSet.makeRuntime`), not one default-runtime fork a message. `vite.config.ts` stays as it is.

Reverse: give `afterAnswer` back `work.pipe(Effect.runPromise)`; restore `hook` (`Effect.runPromise`) in
`packages/drivers/better-auth/src/BetterAuth.hook.ts` and drop the `hook` field from `AuthOptionsInput`; restore the
reader worker's `self.onmessage` with its own `Effect.runFork`.
