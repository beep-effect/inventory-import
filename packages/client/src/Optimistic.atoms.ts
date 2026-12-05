/**
 * Optimistic writes as atoms, one way for all of them. The rules this file protects: the screen changes the moment the
 * person acts; the request goes once per press (retried only for a failure that may pass, with the press's own key, so
 * a repeat is the same write); a second press never interrupts the first; a refused change is taken back the moment
 * it is refused, beside the sentence that says why, while any other change still on its way keeps showing; when the
 * last write in flight has answered, what they changed is read again once, so the screen ends at the server's word;
 * and a write that answers for somebody who is no longer the one signed in (another account, another organization)
 * only takes its change off: nothing on the screen that is there now is read again, let go or told for it.
 * A write whose outcome only the server knows (lines it checks one by one, a take-back, a model's answer) is not
 * written here: it shows its progress instead.
 *
 * **Details**
 *
 * Not `Atom.optimistic`: measured with two writes in flight (goals/atoms/PLAN.md), it keeps a refused change on screen
 * until the last write has answered, and Benjamin chose "Take it back at once" (explorations/ideal-architecture/
 * DECISIONS.md, "atoms, a refused edit beside another in flight"). Here the screen shows the read's own value with each
 * change still on its way applied on top, in the order they were made; a refused one leaves that list at once.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Scope from "effect/Scope"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import type * as Reactivity from "effect/reactivity/Reactivity"

import { pageRuntime } from "@beep/browser/PageRuntime"

import { sameMemberKey } from "@inventory/kernel/Member"

import { apiRuntime, invalidate } from "./Api.runtime.ts"
import { memberKey } from "./Member.atoms.ts"
import type { OptimisticChange, Pending, Pressed, Shown } from "./Optimistic.rules.ts"
import { SavedPress } from "./SavedPress.schema.ts"
import { toastCause } from "./Toast.browser.ts"

/**
 * Wraps a read so optimistic writes can show their changes on it.
 *
 * @category constructors
 */
export const shown = <S, E>(read: Atom.Atom<AsyncResult.AsyncResult<S, E>>): Shown<S, E> => {
  const pending = Atom.make<ReadonlyArray<Pending<S>>>([]).pipe(Atom.keepAlive)
  const atom = Atom.readable(
    (get) => {
      // Only the changes pressed by whoever is signed in now: one still on its way from the organization the person
      // left is not drawn on the new one's screen.
      const signedIn = get(memberKey)
      const changes = A.filter(get(pending), (change) => sameMemberKey(change.member, signedIn))
      const value = get(read)
      if (A.isReadonlyArrayEmpty(changes)) return value
      return value.pipe(
        AsyncResult.map((held) => A.reduce(changes, held, (now, change) => change.apply(now))),
        AsyncResult.waiting
      )
    },
    (refresh) => refresh(read)
  )
  return Object.assign(atom, { source: read, pending })
}

/**
 * What one optimistic write is. `send` is the request, from the package's `send` (it carries the write retries, and
 * requires the client's tag, which `apiRuntime` provides); `changes` say what the screen shows at once; `failed` is
 * the sentence put before the reason when the server refuses ("Your line was not recorded."); `retry` offers the
 * person's own input again instead of making them repeat it, given the cause it failed with, so what it reopens can
 * show why; `settled` names what else to read again once the last
 * write of this kind has answered; `onRefused` handles a refusal the screen says in its own place (it returns true,
 * and no toast is shown). `onAnswer`, `onRefused` and `retry` are given the registry, so what they change on screen
 * (an editor opened again, the values someone else saved) is an atom too.
 *
 * @category models
 */
export interface OptimisticWrite<Input, A, E, R> {
  readonly send: (input: Input) => Effect.Effect<A, E, R>
  readonly changes: ReadonlyArray<OptimisticChange<Input>>
  readonly failed: (input: Input) => string
  readonly retry?: {
    (
      registry: AtomRegistry.AtomRegistry,
      cause: Cause.Cause<E>
    ): (input: Input) => { readonly label: string; readonly onClick: () => void } | undefined
    (
      input: Input,
      registry: AtomRegistry.AtomRegistry,
      cause: Cause.Cause<E>
    ): { readonly label: string; readonly onClick: () => void } | undefined
  }
  readonly settled: O.Option<Reactivity.KeysInput>
  readonly onAnswer?: {
    (input: Input, registry: AtomRegistry.AtomRegistry): (answer: A) => void
    (answer: A, input: Input, registry: AtomRegistry.AtomRegistry): void
  }
  readonly onRefused?: {
    (input: Input, registry: AtomRegistry.AtomRegistry): (error: E) => boolean
    (error: E, input: Input, registry: AtomRegistry.AtomRegistry): boolean
  }
  /**
   * True when a refusal can mean the screen is behind the server (a remove refused because it is already gone): the
   * reads it changes are then read again after a refusal too, once the last write has answered.
   */
  readonly readAgainAfterRefusal?: boolean
}

/** Numbers each press of every write, so a change can be found again on the read it was put on. */
const pressCount = Atom.make(0).pipe(Atom.keepAlive)

/** Owns presses until the registry closes, even when the row that started them leaves. */
const writes = Atom.readable((get) => {
  const scope = Scope.makeUnsafe("parallel")
  get.addFinalizer(() => {
    O.map(O.fromUndefinedOr(Scope.closeUnsafe(scope, Exit.void)), (close) => pageRuntime().runFork(close))
  })
  return scope
}).pipe(Atom.keepAlive)

/** Reads one changed read again and waits until it has answered; a failure to read is the read's own to show. */
const readAgain: {
  (
    read: Atom.Atom<AsyncResult.AsyncResult<unknown, unknown>>
  ): (registry: AtomRegistry.AtomRegistry) => Effect.Effect<void>
  (registry: AtomRegistry.AtomRegistry, read: Atom.Atom<AsyncResult.AsyncResult<unknown, unknown>>): Effect.Effect<void>
} = dual(
  2,
  (
    registry: AtomRegistry.AtomRegistry,
    read: Atom.Atom<AsyncResult.AsyncResult<unknown, unknown>>
  ): Effect.Effect<void> =>
    Effect.callback<void>((resume) => {
      registry.refresh(read)
      let answered = false
      let stop: (() => void) | undefined
      stop = registry.subscribe(
        read,
        (result) => {
          if (result.waiting || answered) return
          answered = true
          stop?.()
          resume(Effect.void)
        },
        { immediate: true }
      )
      // Answered before the subscription was returned (a read already held): let it go now.
      if (answered) stop()
      return Effect.sync(() => stop?.())
    })
)

/**
 * One optimistic write as an atom: set it to the input. Its value is the latest press's result; each press belongs to the
 * registry so it can finish and reconcile after its row leaves. Closing the registry interrupts those presses.
 *
 * @category constructors
 */
export const optimisticWrite = <Input, A, E, R>(
  spec: OptimisticWrite<Input, A, E, R>
): Atom.AtomResultFn<Input, A, E> => {
  // The presses of this write on their way, and those already saved (each with who was signed in when it was
  // pressed), in the registry: a new registry starts empty.
  const inFlight = Atom.make(0).pipe(Atom.keepAlive)
  const saved = Atom.make<ReadonlyArray<SavedPress>>([]).pipe(Atom.keepAlive)
  const refusals = Atom.make(0).pipe(Atom.keepAlive)
  type Request = { readonly registry: AtomRegistry.AtomRegistry; readonly input: Input }

  const takeOff = (batch: {
    readonly registry: AtomRegistry.AtomRegistry
    readonly presses: ReadonlyArray<number>
  }) => {
    for (const change of spec.changes) change.takeOff(batch.registry, batch.presses)
  }

  const refuse = ({ registry, input, cause }: Request & { readonly cause: Cause.Cause<E> }) => {
    registry.update(refusals, (n) => n + 1)
    const error = Cause.findErrorOption(cause)
    if (O.isSome(error) && spec.onRefused?.(error.value, input, registry) === true) return
    const retry = spec.retry?.(input, registry, cause)
    toastCause(cause, {
      lead: O.some(spec.failed(input)),
      ...R.getSomes({ action: O.fromUndefinedOr(retry) })
    })
  }

  const recordAnswer = (
    answer: Request & {
      readonly pressed: Pressed
      readonly exit: Exit.Exit<A, E>
      readonly left: boolean
    }
  ) => {
    const { registry, input, pressed, exit, left } = answer
    if (left || Exit.isFailure(exit)) {
      // Roll back only this press. Other pending changes still apply in their original order.
      takeOff({ registry, presses: [pressed.press] })
    }
    if (Exit.isFailure(exit)) {
      if (left) toastCause(exit.cause, { lead: O.some(spec.failed(input)) })
      else refuse({ registry, input, cause: exit.cause })
      return
    }
    if (left) return
    registry.update(saved, A.append(SavedPress.make(pressed)))
    spec.onAnswer?.(exit.value, input, registry)
  }

  const refreshChanges = Effect.fnUntraced(function* (registry: AtomRegistry.AtomRegistry): Effect.fn.Return<void> {
    yield* Effect.forEach(spec.changes, (change) => readAgain(registry, change.source), {
      concurrency: "unbounded",
      discard: true
    }).pipe(Effect.interruptible)
    if (!registry.getNodes().has(writes)) return yield* Effect.interrupt
  })

  const reconcile = Effect.fnUntraced(function* ({
    registry,
    signedIn,
    left
  }: {
    readonly registry: AtomRegistry.AtomRegistry
    readonly signedIn: Pressed["member"]
    readonly left: boolean
  }): Effect.fn.Return<void> {
    // Clear the completed batch before refreshing. Presses that arrive during the read belong to the next batch.
    const done = registry.get(saved)
    const savedHere = A.some(done, (one) => sameMemberKey(one.member, signedIn))
    const refused = registry.get(refusals)
    registry.set(saved, [])
    registry.set(refusals, 0)
    const refreshRefusal = spec.readAgainAfterRefusal === true && refused > 0 && !left
    if (savedHere || refreshRefusal) yield* refreshChanges(registry)
    takeOff({ registry, presses: A.map(done, (one) => one.press) })
    if (savedHere || !left) O.map(spec.settled, invalidate)
  })

  const run = Effect.fnUntraced(function* ({ registry, input }: Request): Effect.fn.Return<A, E, R> {
    registry.update(pressCount, (n) => n + 1)
    const pressed = { press: registry.get(pressCount), member: registry.get(memberKey) }
    registry.update(inFlight, (n) => n + 1)
    for (const change of spec.changes) change.put(registry, pressed, input)

    const exit = yield* spec.send(input).pipe(Effect.interruptible, Effect.exit)
    if (!registry.getNodes().has(writes)) return yield* Effect.interrupt
    registry.update(inFlight, (n) => n - 1)
    // A response from a previous session removes its pending edit without refreshing the new member's reads.
    const signedIn = registry.get(memberKey)
    const left = !sameMemberKey(signedIn, pressed.member)
    recordAnswer({ registry, input, pressed, exit, left })
    if (!registry.getNodes().has(writes)) return yield* Effect.interrupt
    if (registry.get(inFlight) === 0) yield* reconcile({ registry, signedIn, left })
    return yield* exit
  }, Effect.uninterruptible)
  return apiRuntime.fn<Input>()(
    Effect.fnUntraced(function* (input: Input): Effect.fn.Return<A, E, AtomRegistry.AtomRegistry | R> {
      const registry = yield* AtomRegistry.AtomRegistry
      const press = yield* Effect.forkIn(run({ registry, input }), registry.get(writes), { startImmediately: true })
      return yield* Fiber.join(press)
    }),
    { concurrent: true }
  )
}
