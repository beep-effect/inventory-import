/**
 * The query parsers and table state used for local controls and shareable table addresses.
 *
 * **Details**
 *
 * Local change: moved from React's hooks to atoms (goals/atoms, "The kit on atoms", batch 1); no longer as its registry has it.
 * Replaces the part of nuqs the Dice UI data table used. Not part of the upstream component.
 * The parsers keep nuqs's names and shapes, so data-table-config.ts and data-table-parsers.ts only change their
 * import line, and `config.parse(search)` still reads a query string for a server that wants one. The table state
 * lives in an atom of the table's own by default. Given `urlKeys` it lives in the address instead, as it does
 * upstream, through the app's own router (`@inventory/ui/Route.atoms` and `Route.browser`; local change: the router
 * was one file before goals/ui-grammar, step 8): a refresh, a copied link or the back button then land on the same
 * page, order and filters, and a server-side table can read its query from the same address.
 *
 * The rule this file protects: a value worked out from the state keeps its identity while what it was worked out from
 * does (the table compares its state by identity, and a new array for an unchanged sort would read as a change), and
 * a handler reads the state as it is now, not as the last draw saw it, so two changes in one tick both land.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"

import { pageRuntime } from "@beep/browser/PageRuntime"

// Local change: the kit's Json is a rules file and is read by its kind (goals/ui-grammar, step 8).
import { stringify } from "@inventory/ui/Json.rules"
// Local change: the kit's address is read by kind, its atoms apart from its browser calls (goals/ui-grammar, step 8).
import { location } from "@inventory/ui/Route.atoms"
import { navigate } from "@inventory/ui/Route.browser"

interface ParserBase<T> {
  readonly serialize: (value: T) => string | string[]
  readonly eq: {
    (b: T): (a: T) => boolean
    (a: T, b: T): boolean
  }
}

/**
 * Reads and writes a query parameter represented by a single string.
 *
 * @category models
 */
export interface SingleParser<T> extends ParserBase<T> {
  readonly type: "single"
  readonly parse: (value: string) => T | null
  readonly serialize: (value: T) => string
  withDefault(defaultValue: NonNullable<T>): SingleParser<T> & { readonly defaultValue: NonNullable<T> }
}

/**
 * Reads and writes a query parameter represented by multiple strings.
 *
 * @category models
 */
export interface MultiParser<T> extends ParserBase<T> {
  readonly type: "multi"
  readonly parse: (values: readonly string[]) => T | null
  readonly serialize: (value: T) => string[]
  withDefault(defaultValue: NonNullable<T>): MultiParser<T> & { readonly defaultValue: NonNullable<T> }
}

type AnyParser = SingleParser<any> | MultiParser<any>

type ParserValue<P> = P extends { readonly defaultValue: infer D }
  ? D
  : P extends SingleParser<infer T> | MultiParser<infer T>
    ? T | null
    : never

/**
 * Maps each named query parser to its resulting value type.
 *
 * @category models
 */
export type ParserValues<P extends Record<string, AnyParser>> = { [K in keyof P]: ParserValue<P[K]> }

/**
 * The values that may be supplied to update the named query parameters.
 *
 * @category models
 */
export type ParserUpdate<P extends Record<string, AnyParser>> = {
  [K in keyof P]?: ParserValue<P[K]> | null
}

/**
 * The address, search parameters or parameter record accepted by a query loader.
 *
 * @category models
 */
export type LoaderInput = string | URL | URLSearchParams | Record<string, string | string[] | undefined>

const sameValue: {
  <T>(b: T): (a: T) => boolean
  <T>(a: T, b: T): boolean
} = dual(2, <T>(a: T, b: T): boolean => a === b)

/**
 * Build a single-value query parser from its read and write functions.
 *
 * @category constructors
 */
export function createParser<T>(options: {
  readonly parse: (value: string) => T | null
  readonly serialize: (value: T) => string
  readonly eq?: {
    (b: T): (a: T) => boolean
    (a: T, b: T): boolean
  }
}): SingleParser<T> {
  const parser: SingleParser<T> = {
    type: "single",
    parse: options.parse,
    serialize: options.serialize,
    eq: options.eq ?? sameValue,
    withDefault: (defaultValue) => ({ ...parser, defaultValue })
  }
  return parser
}

/**
 * The query parser that preserves a parameter’s text.
 *
 * @category constants
 */
export const parseAsString = createParser<string>({ parse: (value) => value, serialize: String })

/**
 * The query parser for integer-valued parameters.
 *
 * @category constants
 */
export const parseAsInteger = createParser<number>({
  parse: (value) => {
    const number = Number.parseInt(value, 10)
    return Number.isNaN(number) ? null : number
  },
  serialize: (value) => Math.round(value).toFixed()
})

/**
 * Build a parser that accepts only the supplied string choices.
 *
 * @category constructors
 */
export function parseAsStringEnum<const T extends string>(values: readonly T[]) {
  return createParser<T>({
    parse: (value) => O.getOrNull(A.findFirst(values, (item) => item === value)),
    serialize: String
  })
}

/**
 * One query key repeated (`?status=a&status=b`), defaulting to `[]` as nuqs does. Items that parse to null are
 * dropped, and `?status=` alone reads as `[]`.
 *
 * @category constructors
 */
export function parseAsNativeArrayOf<T>(item: SingleParser<T>) {
  const eq: {
    (b: T[]): (a: T[]) => boolean
    (a: T[], b: T[]): boolean
  } = dual(
    2,
    (a: T[], b: T[]): boolean => a.length === b.length && A.every(a, (value, index) => item.eq(value, b[index] as T))
  )
  const parser: MultiParser<T[]> = {
    type: "multi",
    parse: (values) => {
      const items = A.flatMap(values, (value) => {
        const parsed = item.parse(value)
        return parsed === null ? [] : [parsed]
      })
      if (A.isReadonlyArrayNonEmpty(items)) return items
      return values.length === 1 && O.exists(A.head(values), Str.isEmpty) ? [] : null
    },
    serialize: (value) => A.map(value, (one) => item.serialize(one)),
    eq,
    withDefault: (defaultValue) => ({ ...parser, defaultValue })
  }
  return parser.withDefault([])
}

function toSearchParams(input: LoaderInput) {
  if (typeof input === "string") return new URLSearchParams(Str.startsWith("?")(input) ? Str.slice(1)(input) : input)
  if (input instanceof URL) return input.searchParams
  if (input instanceof URLSearchParams) return input
  const params = new URLSearchParams()
  for (const [key, value] of R.toEntries(input)) {
    for (const item of A.isArray(value) ? value : value === undefined ? [] : [value]) params.append(key, item)
  }
  return params
}

const readValue: {
  (parser: AnyParser, key: string): (params: URLSearchParams) => unknown
  (params: URLSearchParams, parser: AnyParser, key: string): unknown
} = dual(3, (params: URLSearchParams, parser: AnyParser, key: string): unknown => {
  const parsed =
    parser.type === "multi"
      ? parser.parse(params.getAll(key))
      : params.has(key)
        ? parser.parse(params.get(key) ?? "")
        : null
  return parsed ?? ("defaultValue" in parser ? parser.defaultValue : null)
})

type LoaderOptions<P> = { readonly urlKeys?: Partial<Record<keyof P, string>> }

/**
 * Reads a query string with the same parsers, for a server that filters and sorts.
 *
 * @category constructors
 */
export const createLoader: {
  /**
   * Data-last. Reading a renamed page parameter.
   *
   * **Example** (Reading a renamed page parameter)
   *
   * ```ts
   * import { createLoader, parseAsInteger } from "@inventory/ui/components/data-table/data-table-state"
   *
   * const parsers = { page: parseAsInteger.withDefault(1) }
   * const load = createLoader<typeof parsers>({ urlKeys: { page: "p" } })(parsers)
   * load("?p=3").page // => 3
   * ```
   */
  <P extends Record<string, AnyParser>>(
    options: LoaderOptions<P>
  ): (parsers: P) => (input: LoaderInput) => ParserValues<P>
  /**
   * Data-first. Collecting repeated status parameters.
   *
   * **Example** (Collecting repeated status parameters)
   *
   * ```ts
   * import { createLoader, parseAsNativeArrayOf, parseAsString } from "@inventory/ui/components/data-table/data-table-state"
   *
   * const parsers = { status: parseAsNativeArrayOf(parseAsString) }
   * const load = createLoader(parsers, {})
   * load("?status=open&status=held").status // => ["open", "held"]
   * ```
   */
  <P extends Record<string, AnyParser>>(parsers: P, options: LoaderOptions<P>): (input: LoaderInput) => ParserValues<P>
} = dual(
  2,
  <P extends Record<string, AnyParser>>(
    parsers: P,
    options: LoaderOptions<P>
  ): ((input: LoaderInput) => ParserValues<P>) =>
    (input: LoaderInput): ParserValues<P> => {
      const params = toSearchParams(input)
      const values: Record<string, unknown> = {}
      for (const key of R.keys(parsers)) {
        const parser = parsers[key] as AnyParser
        values[key] = readValue(params, parser, options.urlKeys?.[key] ?? key)
      }
      return values as ParserValues<P>
    }
)

/**
 * The state as it is kept: the keys that are set, in the order they were first set, with their parsed values.
 *
 * @category models
 */
export type TableStateRecord = Readonly<Record<string, unknown>>

const nothingSet: TableStateRecord = {}

/**
 * The registry the table's atoms live in, read as an atom: a handler reads what is there now through it, where a draw
 * only has what was there when it was drawn.
 *
 * @category constants
 */
export const atomRegistry: Atom.Atom<AtomRegistry.AtomRegistry> = Atom.readable((get) => get.registry)

/**
 * The state of one table on screen that is not kept in the address, made for each instance (its `useId`).
 *
 * @category constants
 */
export const localTableState = Atom.family((_instance: string) => Atom.make<TableStateRecord>(nothingSet))

/**
 * One pending timer for one component on screen: starting it again replaces the one waiting, and it is cleared when
 * the component leaves the screen (the atom's finalizer), so nothing fires for a component that is gone.
 *
 * @category models
 */
export interface OneTimer {
  /** Schedule a callback after the delay, replacing any pending callback. */
  readonly start: {
    /**
     * Data-last. Replacing an earlier pending filter.
     *
     * **Example** (Replacing an earlier pending filter)
     *
     * ```ts
     * import * as Duration from "effect/Duration"
     * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
     * import { onTestFinished, vi, expect } from "vitest"
     * import { oneTimer, type OneTimer } from "@inventory/ui/components/data-table/data-table-state"
     *
     * const registry = AtomRegistry.make()
     * const atom = oneTimer("filter")
     * registry.mount(atom)
     * onTestFinished(() => registry.dispose())
     * const timer: OneTimer = registry.get(atom)
     * const calls: string[] = []
     * timer.start(Duration.millis(1))(() => { calls.push("first") })
     * timer.start(Duration.millis(10))(() => { calls.push("last") })
     * await vi.waitFor(() => expect(calls).toContain("last"))
     * calls // => ["last"]
     * ```
     */
    (delay: Duration.Input): (run: () => void) => void
    /**
     * Data-first. Cancelling the pending callback before starting another.
     *
     * **Example** (Cancelling the pending callback before starting another)
     *
     * ```ts
     * import * as Duration from "effect/Duration"
     * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
     * import { onTestFinished, vi, expect } from "vitest"
     * import { oneTimer, type OneTimer } from "@inventory/ui/components/data-table/data-table-state"
     *
     * const registry = AtomRegistry.make()
     * const atom = oneTimer("filter")
     * registry.mount(atom)
     * onTestFinished(() => registry.dispose())
     * const timer: OneTimer = registry.get(atom)
     * const calls: string[] = []
     * timer.start(() => { calls.push("cancelled") }, Duration.millis(1))
     * timer.cancel()
     * timer.start(() => { calls.push("next") }, Duration.millis(10))
     * await vi.waitFor(() => expect(calls).toContain("next"))
     * calls // => ["next"]
     * ```
     */
    (run: () => void, delay: Duration.Input): void
  }
  readonly cancel: () => void
}

/**
 * A component's `OneTimer`, made for each instance (its `useId`); read it with `useAtomValue` to keep it mounted. It is
 * let go the moment nobody reads it, whatever time the registry keeps an unread atom for: what waits is cancelled when
 * the component leaves the screen, never run on the page the person went to.
 *
 * @category constants
 */
export const oneTimer = Atom.family((_instance: string) =>
  Atom.readable((get): OneTimer => {
    let waiting: Fiber.Fiber<void> | undefined
    const cancel = () => {
      if (waiting !== undefined) pageRuntime().runFork(Fiber.interrupt(waiting))
      waiting = undefined
    }
    get.addFinalizer(cancel)
    return {
      start: dual(2, (run: () => void, delay: Duration.Input): void => {
        cancel()
        waiting = pageRuntime().runFork(
          Effect.sleep(delay).pipe(
            Effect.andThen(
              Effect.sync(() => {
                waiting = undefined
                run()
              })
            )
          )
        )
      }),
      cancel
    }
  }).pipe(Atom.setIdleTTL(Duration.zero))
)

/**
 * What two number boxes hold while typed into: each box's text, or null for the value it shows from the filter.
 *
 * @category models
 */
export interface BoundsDraft {
  readonly drafts: readonly [string | null, string | null]
  readonly showInvalid: boolean
}

const noBoundsDraft: BoundsDraft = { drafts: [null, null], showInvalid: false }

/**
 * The two number boxes of one range filter on screen, made for each instance (its `useId`).
 *
 * @category constants
 */
export const boundsDraft = Atom.family((_instance: string) => Atom.make<BoundsDraft>(noBoundsDraft))

// A value parsed from the address keeps its identity while its text is the same: the last text and value per parser.
const lastParsed = new WeakMap<AnyParser, { readonly raw: string; readonly value: unknown }>()

const parseKept: {
  (texts: readonly string[]): (parser: AnyParser) => unknown
  (parser: AnyParser, texts: readonly string[]): unknown
} = dual(2, (parser: AnyParser, texts: readonly string[]): unknown => {
  const raw = stringify(texts)
  const known = lastParsed.get(parser)
  if (known !== undefined && known.raw === raw) return known.value
  const value = parser.type === "multi" ? parser.parse(texts) : parser.parse(texts[0] ?? "")
  lastParsed.set(parser, { raw, value })
  return value
})

// The state read from one address with one set of parsers, kept while the address is the same object.
const fromAddress = new WeakMap<URLSearchParams, WeakMap<object, WeakMap<object, TableStateRecord>>>()

/**
 * The keys of `parsers` that are set in the address, in the address's order, with their parsed values.
 *
 * @category converting
 */
export const tableStateFromAddress: {
  /**
   * Data-last. Ignoring unrecognized query parameters.
   *
   * **Example** (Ignoring unrecognized query parameters)
   *
   * ```ts
   * import { tableStateFromAddress, parseAsString } from "@inventory/ui/components/data-table/data-table-state"
   *
   * const read = tableStateFromAddress({ search: parseAsString }, { search: "q" })
   * read(new URLSearchParams("q=steel&tab=stock")) // => { search: "steel" }
   * ```
   */
  (
    parsers: Record<string, AnyParser>,
    urlKeys: Partial<Record<string, string>>
  ): (params: URLSearchParams) => TableStateRecord
  /**
   * Data-first. Leaving an invalid page number unset.
   *
   * **Example** (Leaving an invalid page number unset)
   *
   * ```ts
   * import { tableStateFromAddress, parseAsInteger } from "@inventory/ui/components/data-table/data-table-state"
   *
   * const params = new URLSearchParams("page=none")
   * tableStateFromAddress(params, { page: parseAsInteger }, {}) // => {}
   * ```
   */
  (
    params: URLSearchParams,
    parsers: Record<string, AnyParser>,
    urlKeys: Partial<Record<string, string>>
  ): TableStateRecord
} = dual(
  3,
  (
    params: URLSearchParams,
    parsers: Record<string, AnyParser>,
    urlKeys: Partial<Record<string, string>>
  ): TableStateRecord => {
    const byParsers = fromAddress.get(params) ?? new WeakMap<object, WeakMap<object, TableStateRecord>>()
    fromAddress.set(params, byParsers)
    const byKeys = byParsers.get(parsers) ?? new WeakMap<object, TableStateRecord>()
    byParsers.set(parsers, byKeys)
    const kept = byKeys.get(urlKeys)
    if (kept !== undefined) return kept

    const keyOf = MutableHashMap.empty<string, string>()
    for (const key of R.keys(parsers)) MutableHashMap.set(keyOf, urlKeys[key] ?? key, key)
    const next: Record<string, unknown> = {}
    for (const name of params.keys()) {
      const key = O.getOrUndefined(MutableHashMap.get(keyOf, name))
      if (key === undefined || R.has(next, key)) continue
      const value = parseKept(parsers[key] as AnyParser, params.getAll(name))
      // Text the parser cannot read is as good as absent: the default stands.
      if (value !== null) next[key] = value
    }
    byKeys.set(urlKeys, next)
    return next
  }
)

const valuesKept = new WeakMap<TableStateRecord, WeakMap<object, unknown>>()

/**
 * Every key of `parsers`: its value where it is set, its parser's default (or null) where it is not.
 *
 * @category getters
 */
export const tableStateValues: {
  /**
   * Data-last. Filling an absent page with its default.
   *
   * **Example** (Filling an absent page with its default)
   *
   * ```ts
   * import { tableStateValues, parseAsInteger } from "@inventory/ui/components/data-table/data-table-state"
   *
   * const values = tableStateValues({ page: parseAsInteger.withDefault(1) })
   * values({}).page // => 1
   * ```
   */
  <P extends Record<string, AnyParser>>(parsers: P): (state: TableStateRecord) => ParserValues<P>
  /**
   * Data-first. Reading a search while leaving an absent filter null.
   *
   * **Example** (Reading a search while leaving an absent filter null)
   *
   * ```ts
   * import { tableStateValues, parseAsString } from "@inventory/ui/components/data-table/data-table-state"
   *
   * const parsers = { search: parseAsString, filter: parseAsString }
   * tableStateValues({ search: "steel" }, parsers) // => { search: "steel", filter: null }
   * ```
   */
  <P extends Record<string, AnyParser>>(state: TableStateRecord, parsers: P): ParserValues<P>
} = dual(2, <P extends Record<string, AnyParser>>(state: TableStateRecord, parsers: P): ParserValues<P> => {
  const byParsers = valuesKept.get(state) ?? new WeakMap<object, unknown>()
  valuesKept.set(state, byParsers)
  const kept = byParsers.get(parsers)
  if (kept !== undefined) return kept as ParserValues<P>
  const next: Record<string, unknown> = {}
  for (const key of R.keys(parsers)) {
    const parser = parsers[key] as AnyParser
    next[key] = R.has(state, key) ? state[key] : "defaultValue" in parser ? parser.defaultValue : null
  }
  byParsers.set(parsers, next)
  return next as ParserValues<P>
})

const keysKept = new WeakMap<TableStateRecord, string[]>()

/**
 * The keys that are set, in the order they were first set.
 *
 * @category getters
 */
export function tableStateKeys(state: TableStateRecord): string[] {
  const kept = keysKept.get(state)
  if (kept !== undefined) return kept
  const keys = R.keys(state)
  keysKept.set(state, keys)
  return keys
}

const isUnset: {
  (parser: AnyParser): (value: unknown) => boolean
  (value: unknown, parser: AnyParser): boolean
} = dual(
  2,
  (value: unknown, parser: AnyParser): boolean =>
    value === null || value === undefined || ("defaultValue" in parser && parser.eq(value, parser.defaultValue))
)

/**
 * The state kept here after `update`: `null`, or a parser's default, takes a key out.
 *
 * @category combinators
 */
export const updateTableState: {
  /**
   * Data-last. Removing the page key when the page returns to its default.
   *
   * **Example** (Removing the page key when the page returns to its default)
   *
   * ```ts
   * import { updateTableState, parseAsInteger } from "@inventory/ui/components/data-table/data-table-state"
   *
   * const reset = updateTableState({ page: parseAsInteger.withDefault(1) }, { page: 1 })
   * reset({ page: 3, search: "steel" }) // => { search: "steel" }
   * ```
   */
  <P extends Record<string, AnyParser>>(
    parsers: P,
    update: ParserUpdate<P>
  ): (previous: TableStateRecord) => TableStateRecord
  /**
   * Data-first. Keeping the previous search snapshot when the query changes.
   *
   * **Example** (Keeping the previous search snapshot when the query changes)
   *
   * ```ts
   * import { updateTableState, parseAsString } from "@inventory/ui/components/data-table/data-table-state"
   *
   * const previous = { search: "brass" }
   * const next = updateTableState(previous, { search: parseAsString }, { search: "steel" })
   * next // => { search: "steel" }
   * previous // => { search: "brass" }
   * ```
   */
  <P extends Record<string, AnyParser>>(
    previous: TableStateRecord,
    parsers: P,
    update: ParserUpdate<P>
  ): TableStateRecord
} = dual(
  3,
  <P extends Record<string, AnyParser>>(
    previous: TableStateRecord,
    parsers: P,
    update: ParserUpdate<P>
  ): TableStateRecord => {
    const next: Record<string, unknown> = { ...previous }
    for (const [key, value] of R.toEntries(update)) {
      const parser = parsers[key] as AnyParser | undefined
      if (parser === undefined) continue
      if (isUnset(value, parser)) {
        delete next[key]
      } else {
        next[key] = value
      }
    }
    return next
  }
)

/**
 * Writes `update` into the address under the names `urlKeys` gives, replacing the address in place so a change of
 * page or sort does not pile up in the back button. It reads the address as it is now, not as it was at the last
 * draw: two updates in one tick (the filters, then the page) both land.
 *
 * @category programs
 */
export const writeTableState: {
  /**
   * Data-last. Replacing a search under its public query key.
   *
   * **Example** (Replacing a search under its public query key)
   *
   * ```ts
   * import { writeTableState, parseAsString } from "@inventory/ui/components/data-table/data-table-state"
   * import { onTestFinished, vi } from "vitest"
   *
   * const address = new URL("https://example.test/items?tab=stock&q=brass")
   * const history = { replaceState: (_state: unknown, _title: string, to: string) => { address.href = new URL(to, address).href } }
   * vi.stubGlobal("window", { location: address, history })
   * onTestFinished(() => { vi.unstubAllGlobals() })
   * writeTableState({ search: parseAsString }, { search: "q" })({ search: "steel" })
   * address.search // => "?tab=stock&q=steel"
   * ```
   */
  <P extends Record<string, AnyParser>>(
    parsers: P,
    urlKeys: Partial<Record<string, string>>
  ): (update: ParserUpdate<P>) => void
  /**
   * Data-first. Removing the search while preserving the selected tab.
   *
   * **Example** (Removing the search while preserving the selected tab)
   *
   * ```ts
   * import { writeTableState, parseAsString } from "@inventory/ui/components/data-table/data-table-state"
   * import { onTestFinished, vi } from "vitest"
   *
   * const address = new URL("https://example.test/items?tab=stock&q=brass")
   * const history = { replaceState: (_state: unknown, _title: string, to: string) => { address.href = new URL(to, address).href } }
   * vi.stubGlobal("window", { location: address, history })
   * onTestFinished(() => { vi.unstubAllGlobals() })
   * writeTableState({ search: null }, { search: parseAsString }, { search: "q" })
   * address.search // => "?tab=stock"
   * ```
   */
  <P extends Record<string, AnyParser>>(
    update: ParserUpdate<P>,
    parsers: P,
    urlKeys: Partial<Record<string, string>>
  ): void
} = dual(
  3,
  <P extends Record<string, AnyParser>>(
    update: ParserUpdate<P>,
    parsers: P,
    urlKeys: Partial<Record<string, string>>
  ): void => {
    const next = new URLSearchParams(window.location.search)
    for (const [key, value] of R.toEntries(update)) {
      const parser = parsers[key] as AnyParser | undefined
      if (parser === undefined) continue
      const name = urlKeys[key] ?? key
      next.delete(name)
      if (isUnset(value, parser)) continue
      const text = parser.serialize(value) as string | string[]
      for (const item of A.isArray(text) ? text : [text]) next.append(name, item)
    }
    const query = next.toString()
    navigate(`${window.location.pathname}${Str.isEmpty(query) ? "" : `?${query}`}`, { replace: true })
  }
)

/**
 * What `useTableStates` is given besides its parsers: the address's names for the keys kept in the address.
 *
 * @category models
 */
export interface TableStatesOptions {
  readonly urlKeys?: Partial<Record<string, string>> | undefined
}

/**
 * What `useTableStates` returns: the values, the setter, the keys that are set, and a read of the first and third now.
 *
 * @category models
 */
export type TableStates<P extends Record<string, AnyParser>> = readonly [
  ParserValues<P>,
  (update: ParserUpdate<P>) => void,
  string[],
  () => { values: ParserValues<P>; setKeys: string[] }
]

function useTableStatesOf<P extends Record<string, AnyParser>>(
  parsers: P,
  options: TableStatesOptions
): TableStates<P> {
  const { urlKeys } = options
  const local = localTableState(React.useId())
  const registry = useAtomValue(atomRegistry)
  const [kept, setKept] = useAtom(local)
  const { params } = useAtomValue(location)

  const stateOf: {
    (paramsNow: URLSearchParams): (keptNow: TableStateRecord) => TableStateRecord
    (keptNow: TableStateRecord, paramsNow: URLSearchParams): TableStateRecord
  } = dual(2, (keptNow: TableStateRecord, paramsNow: URLSearchParams): TableStateRecord =>
    urlKeys === undefined ? keptNow : tableStateFromAddress(paramsNow, parsers, urlKeys)
  )
  const state = stateOf(kept, params)

  const setValues = (update: ParserUpdate<P>) => {
    if (urlKeys !== undefined) {
      writeTableState(update, parsers, urlKeys)
      return
    }
    setKept((previous) => updateTableState(previous, parsers, update))
  }

  const now = () => {
    const current = stateOf(registry.get(local), registry.get(location).params)
    return { values: tableStateValues(current, parsers), setKeys: tableStateKeys(current) }
  }

  return [tableStateValues(state, parsers), setValues, tableStateKeys(state), now] as const
}

/**
 * The table's state, shaped like nuqs's `useQueryStates`: each key reads its parser's default until set, `null`
 * sets it back to the default. The third value lists the keys that are set, in the order they were first set (the
 * order of the keys in the address, when the state is kept there). The fourth reads the first and third as they are
 * now, for a handler that runs before the next draw.
 *
 * **Details**
 *
 * Without `urlKeys` the state is an atom of this instance's own. With them, each key is read from and written to the
 * query string under the name `urlKeys` gives it (the key itself when it gives none).
 *
 * @category getters
 */
export const useTableStates: {
  /**
   * Data-last. Reading a renamed page key from the address.
   *
   * **Example** (Reading a renamed page key from the address)
   *
   * ```ts
   * import * as React from "react"
   * import * as ReactDOMServer from "react-dom/server"
   * import { RegistryContext } from "@effect/atom-react"
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   * import { onTestFinished, vi } from "vitest"
   * import { parseAsInteger, useTableStates } from "@inventory/ui/components/data-table/data-table-state"
   *
   * const registry = AtomRegistry.make()
   * vi.stubGlobal("window", Object.assign(new EventTarget(), { location: new URL("https://example.test/items?p=4") }))
   * onTestFinished(() => { registry.dispose(); vi.unstubAllGlobals() })
   * const parsers = { page: parseAsInteger.withDefault(1) }
   * function Page() {
   *   const [values] = useTableStates<typeof parsers>({ urlKeys: { page: "p" } })(parsers)
   *   return React.createElement("span", null, values.page)
   * }
   * const view = React.createElement(RegistryContext.Provider, { value: registry }, React.createElement(Page))
   * ReactDOMServer.renderToStaticMarkup(view) // => "<span>4</span>"
   * ```
   */
  <P extends Record<string, AnyParser>>(options: TableStatesOptions): (parsers: P) => TableStates<P>
  /**
   * Data-first. Starting local pagination at its default.
   *
   * **Example** (Starting local pagination at its default)
   *
   * ```ts
   * import * as React from "react"
   * import * as ReactDOMServer from "react-dom/server"
   * import { RegistryContext } from "@effect/atom-react"
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   * import { onTestFinished, vi } from "vitest"
   * import { parseAsInteger, useTableStates } from "@inventory/ui/components/data-table/data-table-state"
   *
   * const registry = AtomRegistry.make()
   * vi.stubGlobal("window", Object.assign(new EventTarget(), { location: new URL("https://example.test/items?p=4") }))
   * onTestFinished(() => { registry.dispose(); vi.unstubAllGlobals() })
   * const parsers = { page: parseAsInteger.withDefault(1) }
   * function Page() {
   *   const [values] = useTableStates(parsers, {})
   *   return React.createElement("span", null, values.page)
   * }
   * const view = React.createElement(RegistryContext.Provider, { value: registry }, React.createElement(Page))
   * ReactDOMServer.renderToStaticMarkup(view) // => "<span>1</span>"
   * ```
   */
  <P extends Record<string, AnyParser>>(parsers: P, options: TableStatesOptions): TableStates<P>
} = dual(2, useTableStatesOf)
