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

import { pageRuntime } from "@beep/browser/PageRuntime.runtime"

import { apiRuntime, invalidate } from "./Api.atoms.ts"
import { memberKey } from "./Member.atoms.ts"
import { toastCause } from "./SayError.rules.ts"
import { SavedPress } from "./internal/savedPress.schema.ts"

/** One change on its way to the server, as it shows on a read: which press made it, and what it does to the value. */
interface Pending<S> {
  readonly press: number
  readonly apply: (value: S) => S
}

/**
 * A read the screen shows through optimistic writes: the read's own value with every change still on its way applied
 * on top, marked waiting while there is one. Screens read this atom; a refresh of it asks the read again.
 */
export interface Shown<S, E> extends Atom.Atom<AsyncResult.AsyncResult<S, E>> {
  /** The read underneath, which a write reads again once its last change has been answered. */
  readonly source: Atom.Atom<AsyncResult.AsyncResult<S, E>>
  /** The changes on their way, oldest first. */
  readonly pending: Atom.Writable<ReadonlyArray<Pending<S>>>
}

/** Wraps a read so optimistic writes can show their changes on it. */
export const shown = <S, E>(read: Atom.Atom<AsyncResult.AsyncResult<S, E>>): Shown<S, E> => {
  const pending = Atom.make<ReadonlyArray<Pending<S>>>([]).pipe(Atom.keepAlive)
  const atom = Atom.readable(
    (get) => {
      const changes = get(pending)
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

/** What one write does to one shown read before the server answers. */
export interface OptimisticChange<Input> {
  /** Puts this press's change on its read. */
  readonly put: {
    (press: number, input: Input): (registry: AtomRegistry.AtomRegistry) => void
    (registry: AtomRegistry.AtomRegistry, press: number, input: Input): void
  }
  /** Takes the changes of these presses off its read. */
  readonly takeOff: {
    (presses: ReadonlyArray<number>): (registry: AtomRegistry.AtomRegistry) => void
    (registry: AtomRegistry.AtomRegistry, presses: ReadonlyArray<number>): void
  }
  /** The read underneath, read again once the last write has answered. */
  readonly source: Atom.Atom<AsyncResult.AsyncResult<unknown, unknown>>
}

/** One shown read and how a write changes it at once. */
export const optimisticChange: {
  <S, Input>(apply: (value: S, input: Input) => S): <E>(target: Shown<S, E>) => OptimisticChange<Input>
  <S, E, Input>(target: Shown<S, E>, apply: (value: S, input: Input) => S): OptimisticChange<Input>
} = dual(2, <S, E, Input>(target: Shown<S, E>, apply: (value: S, input: Input) => S): OptimisticChange<Input> => ({
  put: dual(3, (registry: AtomRegistry.AtomRegistry, press: number, input: Input): void =>
    registry.update(target.pending, A.append({ press, apply: (value: S) => apply(value, input) }))
  ),
  takeOff: dual(2, (registry: AtomRegistry.AtomRegistry, presses: ReadonlyArray<number>): void =>
    registry.update(
      target.pending,
      A.filter((change) => !A.contains(presses, change.press))
    )
  ),
  source: target.source
}))

/**
 * What one optimistic write is. `send` is the request, from the package's `send` (it carries the write retries, and
 * requires the client's tag, which `apiRuntime` provides); `changes` say what the screen shows at once; `failed` is
 * the sentence put before the reason when the server refuses ("Your line was not recorded."); `retry` offers the
 * person's own input again instead of making them repeat it, given the cause it failed with, so what it reopens can
 * show why; `settled` names what else to read again once the last
 * write of this kind has answered; `onRefused` handles a refusal the screen says in its own place (it returns true,
 * and no toast is shown). `onAnswer`, `onRefused` and `retry` are given the registry, so what they change on screen
 * (an editor opened again, the values someone else saved) is an atom too.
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
 */
export const optimisticWrite = <Input, A, E, R>(
  spec: OptimisticWrite<Input, A, E, R>
): Atom.AtomResultFn<Input, A, E> => {
  // The presses of this write on their way, and those already saved (each with who was signed in when it was
  // pressed), in the registry: a new registry starts empty.
  const inFlight = Atom.make(0).pipe(Atom.keepAlive)
  const saved = Atom.make<ReadonlyArray<SavedPress>>([]).pipe(Atom.keepAlive)
  const refusals = Atom.make(0).pipe(Atom.keepAlive)
  const run = Effect.fnUntraced(function* ({
    registry,
    input
  }: {
    readonly registry: AtomRegistry.AtomRegistry
    readonly input: Input
  }): Effect.fn.Return<A, E, R> {
    registry.update(pressCount, (n) => n + 1)
    const press = registry.get(pressCount)
    // Who the press is for: the request carries no name, the session does.
    const pressedAs = registry.get(memberKey)
    registry.update(inFlight, (n) => n + 1)
    for (const change of spec.changes) change.put(registry, press, input)
    const exit = yield* spec.send(input).pipe(Effect.interruptible, Effect.exit)
    if (!registry.getNodes().has(writes)) return yield* Effect.interrupt
    registry.update(inFlight, (n) => n - 1)
    // The press runs to its end whatever happens to the screen that made it. When somebody else is signed in by
    // then (the person signed in as another account, or switched organization), the reads on screen are theirs:
    // reading them again here would ask with the new session and keep its answer under the old member.
    const signedIn = registry.get(memberKey)
    const left = signedIn !== pressedAs
    if (left || Exit.isFailure(exit)) {
      // Taken back at once: the other changes still on their way keep showing.
      for (const change of spec.changes) change.takeOff(registry, [press])
    }
    if (left) {
      if (Exit.isFailure(exit)) {
        // Still said: the change was theirs, and it was not saved.
        toastCause(exit.cause, { lead: O.some(spec.failed(input)) })
      }
    } else if (Exit.isSuccess(exit)) {
      registry.update(saved, A.append(SavedPress.make({ press, member: pressedAs })))
      spec.onAnswer?.(exit.value, input, registry)
    } else {
      registry.update(refusals, (n) => n + 1)
      const error = Cause.findErrorOption(exit.cause)
      if (!(O.isSome(error) && spec.onRefused?.(error.value, input, registry) === true)) {
        const retry = spec.retry?.(input, registry, exit.cause)
        toastCause(exit.cause, {
          lead: O.some(spec.failed(input)),
          ...R.getSomes({ action: O.fromUndefinedOr(retry) })
        })
      }
    }
    if (!registry.getNodes().has(writes)) return yield* Effect.interrupt
    if (registry.get(inFlight) === 0) {
      // The last write has answered: read what they changed again once, then drop the saved changes, which the
      // fresh read now holds. Only what was saved for whoever is signed in now is read again: a change saved for
      // somebody who has left is dropped unread.
      const done = registry.get(saved)
      const mine = A.filter(done, (one) => one.member === signedIn)
      const refused = registry.get(refusals)
      registry.set(saved, [])
      registry.set(refusals, 0)
      if (A.isReadonlyArrayNonEmpty(mine) || (spec.readAgainAfterRefusal === true && refused > 0 && !left)) {
        yield* Effect.forEach(spec.changes, (change) => readAgain(registry, change.source), {
          concurrency: "unbounded",
          discard: true
        }).pipe(Effect.interruptible)
        if (!registry.getNodes().has(writes)) return yield* Effect.interrupt
      }
      const savedPresses = A.map(done, (one) => one.press)
      for (const change of spec.changes) change.takeOff(registry, savedPresses)
      if (A.isReadonlyArrayNonEmpty(mine) || !left) O.map(spec.settled, invalidate)
    }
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
