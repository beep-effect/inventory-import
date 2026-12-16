/**
 * A page and frame recorder cannot attest to worker traffic. Refuse the observation if a worker is present, unless
 * capture answers the context and the browser-wide guard held that dedicated worker from its start.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import type { BrowserContext } from "playwright-core"

import { heldWorker } from "./BrowserGuard.task.ts"
import { answeredByCapture } from "./CaptureHttp.task.ts"

const types = ["worker", "shared_worker", "service_worker"]
// literal-case: the DevTools target type of a dedicated worker, the one kind capture admits when the guard holds it
const isDedicated = S.is(S.Literal("worker"))
// How long a dedicated worker may take to be set up by the browser-wide guard before the session is refused.
const holdChecks = 30
const unavailable = "Worker observation is unavailable. The capture session was refused."
const checkWorker = (type: string) => "The capture session was refused because it cannot record a " + type + " target."

type Observe = <B, E, R>(during: Effect.Effect<B, E, R>) => Effect.Effect<B, E | string, R>

/**
 * Subscribe before admission, keep a sticky refusal for short-lived targets, and check the target list again
 * when the observation ends. The outer scope lets the caller flush an incomplete HAR before closing the browser.
 * @category programs
 */
export const withWorkerGuard = Effect.fn("Map.withWorkerGuard")(function* <B, E, R>(input: {
  readonly context: BrowserContext
  readonly use: (observe: Observe) => Effect.Effect<B, E, R>
}): Effect.fn.Return<B, E | string, R | Scope.Scope> {
  const { context, use } = input
  let refuse: string | undefined
  const stopped = yield* Deferred.make<never, string>()
  const stop = (reason: string) => {
    refuse ??= reason
    Deferred.doneUnsafe(stopped, Effect.fail(refuse))
  }
  yield* Effect.addFinalizer(() =>
    Effect.suspend(() => (refuse === undefined ? Effect.void : Effect.promise(() => context.close())))
  )
  const browser = context.browser()
  if (browser === null) {
    stop(unavailable)
    return yield* Effect.fail(unavailable)
  }
  // A failed browser command stops the observation with the same refusal.
  const session = yield* Effect.acquireRelease(
    Effect.tryPromise({ try: () => browser.newBrowserCDPSession(), catch: () => unavailable }).pipe(
      Effect.tapError((reason) => Effect.sync(() => stop(reason)))
    ),
    (cdp) =>
      Effect.tryPromise({ try: () => cdp.detach(), catch: () => "Worker observer already closed." }).pipe(
        Effect.ignore({ log: "Debug", message: "The worker observer was already closed" })
      )
  )
  // Under capture, a dedicated worker the browser-wide guard paused and set up before it ran is admitted: every request
  // it sends is held and recorded by capture's own transport. Any other worker, and every worker elsewhere, is refused.
  const admitted = answeredByCapture(context)
  const services = yield* Effect.context<never>()
  const fork = Effect.runForkWith(services)
  const confirm = Effect.fnUntraced(function* (input: {
    readonly targetId: string
    readonly type: string
  }): Effect.fn.Return<void> {
    for (let check = 0; check < holdChecks; check += 1) {
      if (heldWorker(input.targetId)) return
      yield* Effect.sleep("100 millis")
    }
    stop(checkWorker(input.type))
  })
  const found = ({ targetInfo }: { readonly targetInfo: { readonly type: string; readonly targetId: string } }) => {
    if (!A.contains(types, targetInfo.type)) return
    if (admitted && isDedicated(targetInfo.type)) {
      if (!heldWorker(targetInfo.targetId)) fork(confirm(targetInfo))
      return
    }
    stop(checkWorker(targetInfo.type))
  }
  const disconnected = () => stop(unavailable)
  session.on("Target.targetCreated", found)
  session.on("close", disconnected)
  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      session.off("Target.targetCreated", found)
      session.off("close", disconnected)
    })
  )
  const filter = A.map(types, (type) => ({ type }))
  const snapshot = Effect.gen(function* () {
    const { targetInfos } = yield* Effect.tryPromise({
      try: () => session.send("Target.getTargets", { filter }, { timeout: 5000 }),
      catch: () => unavailable
    }).pipe(Effect.tapError((reason) => Effect.sync(() => stop(reason))))
    for (const targetInfo of targetInfos) found({ targetInfo })
    if (refuse !== undefined) return yield* Effect.fail(refuse)
  })
  yield* Effect.tryPromise({
    try: () => session.send("Target.setDiscoverTargets", { discover: true, filter }, { timeout: 5000 }),
    catch: () => unavailable
  }).pipe(Effect.tapError((reason) => Effect.sync(() => stop(reason))))
  yield* snapshot
  const observe: Observe = (during) =>
    during.pipe(
      Effect.raceFirst(Deferred.await(stopped)),
      Effect.tap(() => snapshot)
    )
  return yield* use(observe).pipe(Effect.tap(() => snapshot))
}, Effect.scoped)
