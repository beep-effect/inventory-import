/**
 * What one optimistic write does to one shown read before the server answers: a change put on the read for a press,
 * and taken off again by its press. The one thing a reader must not break: a change is found again by its press's
 * number only, so taking one press off leaves every other change on its way showing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import type * as O from "effect/Option"
import type * as AsyncResult from "effect/reactivity/AsyncResult"
import type * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { MemberKey } from "@inventory/kernel/Member"

/**
 * One change on its way to the server, as it shows on a read: which press made it, who was signed in when it was
 * pressed (`memberKey`: member and organization), and what it does to the value. It shows only to that member.
 *
 * @category models
 */
export interface Pending<S> {
  readonly press: number
  readonly member: O.Option<MemberKey>
  readonly apply: (value: S) => S
}

/**
 * Which press a change is for, and who was signed in when it was pressed.
 *
 * @category models
 */
export interface Pressed {
  readonly press: number
  readonly member: O.Option<MemberKey>
}

/**
 * A read the screen shows through optimistic writes: the read's own value with every change still on its way applied
 * on top, marked waiting while there is one. Screens read this atom; a refresh of it asks the read again.
 *
 * @category models
 */
export interface Shown<S, E> extends Atom.Atom<AsyncResult.AsyncResult<S, E>> {
  /** The read underneath, which a write reads again once its last change has been answered. */
  readonly source: Atom.Atom<AsyncResult.AsyncResult<S, E>>
  /** The changes on their way, oldest first. */
  readonly pending: Atom.Writable<ReadonlyArray<Pending<S>>>
}

/**
 * What one write does to one shown read before the server answers.
 *
 * @category models
 */
export interface OptimisticChange<Input> {
  /** Puts this press's change on its read, for the member who pressed. */
  readonly put: {
    /**
     * Data-last. Preparing the increment before choosing its registry.
     *
     * **Example** (Preparing the increment before choosing its registry)
     *
     * ```ts
     * import * as A from "effect/Array"
     * import * as O from "effect/Option"
     * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
     * import * as AsyncResult from "effect/reactivity/AsyncResult"
     * import * as Atom from "effect/reactivity/Atom"
     * import { shown } from "@inventory/client/Optimistic.atoms"
     * import { optimisticChange, type OptimisticChange } from "@inventory/client/Optimistic.rules"
     *
     * const initial = Atom.make(AsyncResult.success(10))
     * const counter = shown(initial)
     * const change: OptimisticChange<number> = optimisticChange(counter, (n, by: number) => n + by)
     * const registry = AtomRegistry.make()
     * const pressed = { press: 1, member: O.none() }
     *
     * change.put(pressed, 3)(registry)
     * const values = A.map(registry.get(counter.pending), (entry) => entry.apply(10))
     * registry.dispose()
     * values // => [13]
     * ```
     */
    (pressed: Pressed, input: Input): (registry: AtomRegistry.AtomRegistry) => void
    /**
     * Data-first. Showing a pending increment.
     *
     * **Example** (Showing a pending increment)
     *
     * ```ts
     * import * as A from "effect/Array"
     * import * as O from "effect/Option"
     * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
     * import * as AsyncResult from "effect/reactivity/AsyncResult"
     * import * as Atom from "effect/reactivity/Atom"
     * import { shown } from "@inventory/client/Optimistic.atoms"
     * import { optimisticChange, type OptimisticChange } from "@inventory/client/Optimistic.rules"
     *
     * const initial = Atom.make(AsyncResult.success(10))
     * const counter = shown(initial)
     * const change: OptimisticChange<number> = optimisticChange(counter, (n, by: number) => n + by)
     * const registry = AtomRegistry.make()
     * const pressed = { press: 1, member: O.none() }
     *
     * change.put(registry, pressed, 3)
     * const values = A.map(registry.get(counter.pending), (entry) => entry.apply(10))
     * registry.dispose()
     * values // => [13]
     * ```
     */
    (registry: AtomRegistry.AtomRegistry, pressed: Pressed, input: Input): void
  }
  /** Takes the changes of these presses off its read. */
  readonly takeOff: {
    /**
     * Data-last. Reusing the set of settled presses.
     *
     * **Example** (Reusing the set of settled presses)
     *
     * ```ts
     * import * as A from "effect/Array"
     * import * as O from "effect/Option"
     * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
     * import * as AsyncResult from "effect/reactivity/AsyncResult"
     * import * as Atom from "effect/reactivity/Atom"
     * import { shown } from "@inventory/client/Optimistic.atoms"
     * import { optimisticChange, type OptimisticChange } from "@inventory/client/Optimistic.rules"
     *
     * const initial = Atom.make(AsyncResult.success(10))
     * const counter = shown(initial)
     * const change: OptimisticChange<number> = optimisticChange(counter, (n, by: number) => n + by)
     * const registry = AtomRegistry.make()
     * const pressed = { press: 1, member: O.none() }
     * change.put(registry, pressed, 3)
     * change.put(registry, { ...pressed, press: 2 }, 4)
     *
     * change.takeOff([1])(registry)
     * const remaining = A.map(registry.get(counter.pending), (entry) => entry.press)
     * registry.dispose()
     * remaining // => [2]
     * ```
     */
    (presses: ReadonlyArray<number>): (registry: AtomRegistry.AtomRegistry) => void
    /**
     * Data-first. Removing only the settled press.
     *
     * **Example** (Removing only the settled press)
     *
     * ```ts
     * import * as A from "effect/Array"
     * import * as O from "effect/Option"
     * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
     * import * as AsyncResult from "effect/reactivity/AsyncResult"
     * import * as Atom from "effect/reactivity/Atom"
     * import { shown } from "@inventory/client/Optimistic.atoms"
     * import { optimisticChange, type OptimisticChange } from "@inventory/client/Optimistic.rules"
     *
     * const initial = Atom.make(AsyncResult.success(10))
     * const counter = shown(initial)
     * const change: OptimisticChange<number> = optimisticChange(counter, (n, by: number) => n + by)
     * const registry = AtomRegistry.make()
     * const pressed = { press: 1, member: O.none() }
     * change.put(registry, pressed, 3)
     * change.put(registry, { ...pressed, press: 2 }, 4)
     *
     * change.takeOff(registry, [1])
     * const remaining = A.map(registry.get(counter.pending), (entry) => entry.press)
     * registry.dispose()
     * remaining // => [2]
     * ```
     */
    (registry: AtomRegistry.AtomRegistry, presses: ReadonlyArray<number>): void
  }
  /** The read underneath, read again once the last write has answered. */
  readonly source: Atom.Atom<AsyncResult.AsyncResult<unknown, unknown>>
}

/**
 * One shown read and how a write changes it at once.
 *
 * @category constructors
 */
export const optimisticChange: {
  /**
   * Data-last. Applying the same increment rule to another counter.
   *
   * **Example** (Applying the same increment rule to another counter)
   *
   * ```ts
   * import * as AsyncResult from "effect/reactivity/AsyncResult"
   * import * as Atom from "effect/reactivity/Atom"
   * import { shown } from "@inventory/client/Optimistic.atoms"
   * import { optimisticChange } from "@inventory/client/Optimistic.rules"
   *
   * const initial = Atom.make(AsyncResult.success(10))
   * const counter = shown(initial)
   * const increment = (current: number, amount: number) => current + amount
   *
   * const change = optimisticChange(increment)(counter)
   * Object.is(change.source, counter.source) // => true
   * ```
   */
  <S, Input>(apply: (value: S, input: Input) => S): <E>(target: Shown<S, E>) => OptimisticChange<Input>
  /**
   * Data-first. Refreshing the underlying counter after a change.
   *
   * **Example** (Refreshing the underlying counter after a change)
   *
   * ```ts
   * import * as AsyncResult from "effect/reactivity/AsyncResult"
   * import * as Atom from "effect/reactivity/Atom"
   * import { shown } from "@inventory/client/Optimistic.atoms"
   * import { optimisticChange } from "@inventory/client/Optimistic.rules"
   *
   * const initial = Atom.make(AsyncResult.success(10))
   * const counter = shown(initial)
   * const increment = (current: number, amount: number) => current + amount
   *
   * const change = optimisticChange(counter, increment)
   * Object.is(change.source, counter.source) // => true
   * ```
   */
  <S, E, Input>(target: Shown<S, E>, apply: (value: S, input: Input) => S): OptimisticChange<Input>
} = dual(2, <S, E, Input>(target: Shown<S, E>, apply: (value: S, input: Input) => S): OptimisticChange<Input> => ({
  put: dual(3, (registry: AtomRegistry.AtomRegistry, pressed: Pressed, input: Input): void =>
    registry.update(
      target.pending,
      A.append({ press: pressed.press, member: pressed.member, apply: (value: S) => apply(value, input) })
    )
  ),
  takeOff: dual(2, (registry: AtomRegistry.AtomRegistry, presses: ReadonlyArray<number>): void =>
    registry.update(
      target.pending,
      A.filter((change) => !A.contains(presses, change.press))
    )
  ),
  source: target.source
}))
