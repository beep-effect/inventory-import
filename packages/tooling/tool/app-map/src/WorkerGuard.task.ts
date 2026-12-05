/**
 * A page and frame recorder cannot attest to worker traffic. Refuse the observation if a worker is present.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import type * as Scope from "effect/Scope"

import type { BrowserContext } from "playwright-core"

const types = ["worker", "shared_worker", "service_worker"]
const unavailable = "Worker observation is unavailable. The capture session was refused."
const checkWorker = (type: string) => "The capture session was refused because it cannot record a " + type + " target."

type Observe = <B, E, R>(during: Effect.Effect<B, E, R>) => Effect.Effect<B, E | string, R>

/**
 * Subscribe before admission, keep a sticky refusal for short-lived targets, and check the target list again
 * when the observation ends. The outer scope lets the caller flush an incomplete HAR before closing the browser.
 * @category programs
 */
export const withWorkerGuard = Effect.fn("Map.withWorkerGuard")(function* <B, E, R>(
  context: BrowserContext,
  use: (observe: Observe) => Effect.Effect<B, E, R>
): Effect.fn.Return<B, E | string, R | Scope.Scope> {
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
  const command = <T>(run: () => Promise<T>) =>
    Effect.tryPromise({ try: run, catch: () => unavailable }).pipe(
      Effect.tapError((reason) => Effect.sync(() => stop(reason)))
    )
  const session = yield* Effect.acquireRelease(
    command(() => browser.newBrowserCDPSession()),
    (cdp) =>
      Effect.tryPromise({ try: () => cdp.detach(), catch: () => "Worker observer already closed." }).pipe(Effect.ignore)
  )
  const found = ({ targetInfo }: { readonly targetInfo: { readonly type: string } }) => {
    if (A.contains(types, targetInfo.type)) stop(checkWorker(targetInfo.type))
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
    const { targetInfos } = yield* command(() => session.send("Target.getTargets", { filter }, { timeout: 5000 }))
    for (const targetInfo of targetInfos) found({ targetInfo })
    if (refuse !== undefined) return yield* Effect.fail(refuse)
  })
  yield* command(() => session.send("Target.setDiscoverTargets", { discover: true, filter }, { timeout: 5000 }))
  yield* snapshot
  const observe: Observe = (during) =>
    during.pipe(
      Effect.raceFirst(Deferred.await(stopped)),
      Effect.tap(() => snapshot)
    )
  return yield* use(observe).pipe(Effect.tap(() => snapshot))
}, Effect.scoped)
