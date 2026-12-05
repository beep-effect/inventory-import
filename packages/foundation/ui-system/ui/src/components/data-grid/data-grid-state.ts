/**
 * Memoized grid values, commit listeners and element references shared by the viewport and its table.
 *
 * **Details**
 *
 * Local change: not part of the upstream component (goals/atoms, "The kit on atoms", batch 2). What the grid's core
 * (`use-data-grid.ts`, `data-grid.tsx`) uses in place of React's memo and effect hooks: a value kept while what it was
 * worked out from is the same, and a call after each commit of the component that holds the table.
 *
 * The ref callbacks the grid's elements are handed are atoms' values too (`drawnRefs`), one for each component on screen
 * and what its callback was made from, so React sees the same function exactly while upstream's `useCallback` kept it.
 *
 * The rule this file protects: a kept value keeps its identity exactly while its inputs do (the rows and the header
 * are `React.memo` with identity compares, and the table compares its options), and the call after a commit runs
 * where upstream's layout effects ran: in the commit of the component that called `useTable`, after the table has
 * published its state.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Duration from "effect/Duration"
import { dual } from "effect/Function"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"

import type { RowData, Table } from "@tanstack/react-table"
import type * as React from "react"

import type { DataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"

/**
 * One kept value: `make` runs again only when one of `deps` is not the same (`Object.is`) as last time.
 *
 * @category models
 */
export type Keep<T> = {
  (make: () => T): (deps: ReadonlyArray<unknown>) => T
  (deps: ReadonlyArray<unknown>, make: () => T): T
}

/**
 * A slot that keeps one value for one component on screen, as `useMemo` did, made once with what it belongs to.
 *
 * @category constructors
 */
export function keepOne<T>(): Keep<T> {
  let last: { readonly deps: ReadonlyArray<unknown>; readonly value: T } | null = null
  return dual(2, (deps: ReadonlyArray<unknown>, make: () => T): T => {
    if (
      last !== null &&
      last.deps.length === deps.length &&
      A.every(last.deps, (dep, index) => Object.is(dep, deps[index]))
    ) {
      return last.value
    }
    const value = make()
    last = { deps, value }
    return value
  })
}

/**
 * Calls `listener` after each commit of the component that holds `table` (TanStack's `useTable` publishes the table's
 * state in a layout effect of that component and then tells the table's readonly atoms to read again): where upstream's
 * `useLayoutEffect` with no dependency list ran. Returns what stops it.
 *
 * @category programs
 */
export const afterEachCommit: {
  /**
   * Data-last. Counting successive table commits.
   *
   * **Example** (Counting successive table commits)
   *
   * ```ts
   * import { afterEachCommit } from "@inventory/ui/components/data-grid/data-grid-state"
   * import { dataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"
   * import { makeTable } from "../../../test/support/Table.twin.ts"
   *
   * const table = makeTable({ features: dataGridFeatures, data: [], columns: [] })
   * let count = 0
   * const stop = afterEachCommit(() => { count += 1 })(table)
   * const before = count
   * table._reactivity.commit?.()
   * table._reactivity.commit?.()
   * stop()
   * count - before // => 2
   * ```
   */
  (listener: () => void): <TData extends RowData>(table: Table<DataGridFeatures, TData>) => () => void
  /**
   * Data-first. Unsubscribing after the first commit.
   *
   * **Example** (Unsubscribing after the first commit)
   *
   * ```ts
   * import { afterEachCommit } from "@inventory/ui/components/data-grid/data-grid-state"
   * import { dataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"
   * import { makeTable } from "../../../test/support/Table.twin.ts"
   *
   * const table = makeTable({ features: dataGridFeatures, data: [], columns: [] })
   * let count = 0
   * const stop = afterEachCommit(table, () => { count += 1 })
   * table._reactivity.commit?.()
   * const last = count
   * stop()
   * table._reactivity.commit?.()
   * count === last // => true
   * ```
   */
  <TData extends RowData>(table: Table<DataGridFeatures, TData>, listener: () => void): () => void
} = dual(2, <TData extends RowData>(table: Table<DataGridFeatures, TData>, listener: () => void): (() => void) => {
  const commits = table._reactivity.createReadonlyAtom(() => listener, {
    debugName: "dataGridCommits",
    compare: () => false
  })
  const subscription = commits.subscribe(() => listener())
  return () => subscription.unsubscribe()
})

/**
 * Calls `listener` after a commit of the component that holds `table` in which `read` gives another list (each item
 * compared with `Object.is`): where upstream's `useEffect` with those dependencies ran again. Returns what stops it.
 *
 * @category programs
 */
export const afterCommitOf: {
  /**
   * Data-last. Ignoring commits that keep the selected column.
   *
   * **Example** (Ignoring commits that keep the selected column)
   *
   * ```ts
   * import { afterCommitOf } from "@inventory/ui/components/data-grid/data-grid-state"
   * import { dataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"
   * import { makeTable } from "../../../test/support/Table.twin.ts"
   *
   * const table = makeTable({ features: dataGridFeatures, data: [], columns: [] })
   * let column = "sku"
   * let changes = 0
   * const stop = afterCommitOf(() => [column], () => { changes += 1 })(table)
   * const before = changes
   * table._reactivity.commit?.()
   * column = "cost"
   * table._reactivity.commit?.()
   * stop()
   * changes - before // => 1
   * ```
   */
  (
    read: () => ReadonlyArray<unknown>,
    listener: () => void
  ): <TData extends RowData>(table: Table<DataGridFeatures, TData>) => () => void
  /**
   * Data-first. Ignoring dependency changes after unsubscribe.
   *
   * **Example** (Ignoring dependency changes after unsubscribe)
   *
   * ```ts
   * import { afterCommitOf } from "@inventory/ui/components/data-grid/data-grid-state"
   * import { dataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"
   * import { makeTable } from "../../../test/support/Table.twin.ts"
   *
   * const table = makeTable({ features: dataGridFeatures, data: [], columns: [] })
   * let page = 1
   * let observed = 0
   * const stop = afterCommitOf(table, () => [page], () => { observed = page })
   * page = 2
   * table._reactivity.commit?.()
   * stop()
   * page = 3
   * table._reactivity.commit?.()
   * observed // => 2
   * ```
   */
  <TData extends RowData>(
    table: Table<DataGridFeatures, TData>,
    read: () => ReadonlyArray<unknown>,
    listener: () => void
  ): () => void
} = dual(
  3,
  <TData extends RowData>(
    table: Table<DataGridFeatures, TData>,
    read: () => ReadonlyArray<unknown>,
    listener: () => void
  ): (() => void) => {
    const values = table._reactivity.createReadonlyAtom(read, {
      debugName: "dataGridDependencies",
      compare: (a, b) => a.length === b.length && A.every(a, (item, index) => Object.is(item, b[index]))
    })
    const subscription = values.subscribe(() => listener())
    return () => subscription.unsubscribe()
  }
)

/**
 * A ref box for an element that starts `start` when React sets its node and calls what `start` returned when the node
 * is replaced or taken back: where upstream's mount effects added listeners to the element, and their cleanups. It
 * runs in the commit that attaches the element, so nothing depends on when a store's subscribers are told.
 *
 * @category constructors
 */
export function onScreenRef<T>(start: (node: T) => () => void): React.RefObject<T | null> {
  let node: T | null = null
  let stop: (() => void) | null = null
  return {
    get current() {
      return node
    },
    set current(next: T | null) {
      if (Object.is(next, node)) return
      if (stop !== null) {
        const previous = stop
        stop = null
        previous()
      }
      node = next
      if (next !== null) stop = start(next)
    }
  }
}

/**
 * One steady ref callback: `ref` is the same function for as long as this lives, and does with the node what the last
 * draw handed `draw`. A draw hands it what it would have made with `useCallback`, so the node is given to what the
 * draw that attached it saw, and what that returned runs when the node goes.
 *
 * @category models
 */
export interface DrawnRef<T> {
  readonly ref: React.RefCallback<T>
  readonly draw: (attach: React.RefCallback<T>) => void
}

function drawnRef<T>(): DrawnRef<T> {
  let attach: React.RefCallback<T> = () => undefined
  return {
    ref: (node) => attach(node),
    draw: (next) => {
      attach = next
    }
  }
}

/**
 * A family of `DrawnRef`s, one for each key, let go `idleTTL` after nothing reads it. A component reads
 * `useAtomValue(family(refKey([instance, ...deps])))`, where `deps` are what upstream's `useCallback` listed: the
 * callback stays the same while they do, and a change of one is another key, so another function, as upstream's was.
 *
 * @category constructors
 */
export function drawnRefs<T>(idleTTL: Duration.Input) {
  return Atom.family((_key: string) => Atom.readable(() => drawnRef<T>()).pipe(Atom.setIdleTTL(idleTTL)))
}

/** A number for each object or function the grid keys a ref by, the same for as long as it lives. */
const identities = new WeakMap<object, number>()
let identityCount = 0

function identityOf(value: object): number {
  const known = identities.get(value)
  if (known !== undefined) return known
  identityCount += 1
  identities.set(value, identityCount)
  return identityCount
}

/** One dependency as a piece of a key that cannot run into the next: a string by its length, an object by identity. */
function depKey(dep: unknown): string {
  if (typeof dep === "string") return `s${dep.length}:${dep}`
  if ((typeof dep === "object" && dep !== null) || typeof dep === "function") return `o${identityOf(dep)}|`
  return `${typeof dep}:${String(dep)}|`
}

/**
 * The key of a `drawnRefs` family for these dependencies: the same exactly while each is the same as before
 * (`Object.is`, objects and functions by identity), as `useCallback` compares them.
 *
 * @category converting
 */
export function refKey(deps: ReadonlyArray<unknown>): string {
  return A.join(A.map(deps, depKey), "")
}

/** Whether the page runs in Firefox, read once: the grid lays its pinned columns out another way there. */
let firefox: boolean | null = null

/**
 * Determine whether the browser identifies itself as Firefox.
 *
 * @category predicates
 */
export function getIsFirefox(): boolean {
  if (firefox === null) firefox = typeof navigator !== "undefined" && Str.includes("Firefox")(navigator.userAgent)
  return firefox
}
