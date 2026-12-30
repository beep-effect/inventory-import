/**
 * The connection coming back, as the page can tell: the browser says it is online, or the server answers any request;
 * and, while nothing else does, every half minute. A read that could not be made is then asked again by itself, with
 * nothing for the person to press. The one thing not to break: only a failure that may pass is asked again here, and
 * never in a loop: at once only on something else's answer, otherwise not before `askAgainEvery` has passed, and an
 * answer that could not be read only a few times, then once each time the browser is online again.
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { apiRuntime } from "./Api.runtime.ts"
import { heardWhenBack } from "./Connection.browser.ts"
import { failureOf, isUnreadable } from "./SayError.rules.ts"

/**
 * How long a read that could not be made waits, when nothing else is answered meanwhile, before it is asked again by
 * itself: a quiet page whose server failed for a while recovers without a press. Half a minute.
 */
const askAgainEvery = Duration.seconds(30)

/**
 * How many more times an answer that could not be read is asked for before that is said, and how long each waits. One
 * cut off on its way arrives the next time; one over the client's limit never does, and is not asked for without end.
 */
const unreadableTries = 2
const unreadableWait = Duration.seconds(2)

/**
 * Asks a read again by itself, for as long as this is mounted: when the browser says it is online, when the server has
 * answered any other request, and every `askAgainEvery` while its last try stays failed. Only a read whose last try
 * failed, and is not being asked now; of those, the ones `mayPass` says (such as the network, a server error, "too
 * many requests"). The timer runs on the API's runtime, so its clock is the one the app (or a test) provides.
 *
 * **Details**
 *
 * An answer that came and could not be read (`isUnreadable`) is asked for again after `unreadableWait`, and at most
 * `unreadableTries` times until one is read. It is true while such a try is ahead or under way, so a screen says
 * nothing of it yet; false otherwise. Then it is asked for once each time the browser says it is online, or when the
 * person asks.
 *
 * @category constructors
 */
export const askedAgainWhenBack = <A, E>(input: {
  readonly read: Atom.Atom<AsyncResult.AsyncResult<A, E>>
  readonly askAgain: (registry: AtomRegistry.AtomRegistry) => void
  readonly mayPass: (error: unknown) => boolean
}): Atom.Atom<boolean> => {
  const { mayPass, read } = input
  // The answers in a row that could not be read, in each registry: an answer that is read sets it back.
  const unread = Atom.make(0)
  const failed = (now: AsyncResult.AsyncResult<A, E>) =>
    now.pipe(AsyncResult.cause, O.flatMap(failureOf), O.filter(mayPass))
  const isCutOff = (now: AsyncResult.AsyncResult<A, E>): boolean => now.pipe(failed, O.exists(isUnreadable))
  /** Whether the read stands failed, with a failure that may pass, and nothing is asking it now. */
  const standsFailed = (now: AsyncResult.AsyncResult<A, E>): boolean =>
    !now.waiting && now.pipe(failed, O.exists(P.not(isUnreadable)))
  /** Whether an answer that could not be read is to be asked for once more, by how many were not in a row. */
  const tryAhead = (last: { readonly now: AsyncResult.AsyncResult<A, E>; readonly tried: number }): boolean =>
    isCutOff(last.now) && last.tried <= unreadableTries
  // Started again each time the read changes: a new failure waits the whole time again, and an answer stops it.
  const timer = apiRuntime.atom((get) => {
    const now = get(read)
    const soon = !now.waiting && tryAhead({ now, tried: get(unread) })
    return soon || standsFailed(now)
      ? Effect.sleep(soon ? unreadableWait : askAgainEvery).pipe(
          Effect.andThen(Effect.sync(() => input.askAgain(get.registry)))
        )
      : Effect.void
  })
  return Atom.readable((get) => {
    const registry = get.registry
    const isAhead = () => tryAhead({ now: registry.get(read), tried: registry.get(unread) })
    const answered = () => {
      if (standsFailed(registry.get(read))) input.askAgain(registry)
    }
    const online = () => {
      const now = registry.get(read)
      // Its tries used up on a connection that was down: worth one more. Never on the server's answers, since an
      // answer that cannot be read is one of them and would ask for itself without end.
      const usedUp = !now.waiting && isCutOff(now) && !isAhead()
      if (usedUp || standsFailed(now)) input.askAgain(registry)
    }
    const heard = heardWhenBack({ online, answered })
    O.map(heard, (stop) => {
      get.mount(unread)
      // Followed and never read as a dependency: letting go of this must not close the read at once, which its last
      // screen may keep for a while.
      get.subscribe(
        read,
        (now) => {
          if (AsyncResult.isSuccess(now)) registry.set(unread, 0)
          if (!now.waiting && isCutOff(now)) registry.update(unread, Num.increment)
          get.setSelf(isAhead())
        },
        { immediate: true }
      )
      get.mount(timer)
      get.addFinalizer(stop)
    })
    // With no window nothing asks again, so no try is ahead.
    return O.isSome(heard) && isAhead()
  })
}
