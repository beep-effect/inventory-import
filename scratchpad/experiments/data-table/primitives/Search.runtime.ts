/**
 * The search box's link to the table's query: the design system's search box (`TableSearch`'s atoms) follows a
 * table's search through `get` and `subscribe` and asks for another with `setGlobalFilter`. This gives it that shape
 * over the query's `search`, through the registry.
 *
 * @packageDocumentation
 */
import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import type * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type * as React from "react"

import type { BoxScope } from "@inventory/ui/TableSearch.atoms"

import { setSearch } from "../table/QueryEdit.rules.ts"
import type { TableQuery } from "@beep/table-schema/TableQuery"

/**
 * The part of a table the design system's search box works with, as its scope takes it.
 *
 * @category models
 */
export type Searched = React.ComponentProps<typeof BoxScope.Provider>["value"]["table"]

// A listener as the box hands it: a function, or an observer with `next` (called on the observer, as it expects);
// anything else hears nothing.
const listenerOf = (listener: unknown): ((search: string) => void) => {
  if (P.isFunction(listener)) {
    return (search) => {
      Reflect.apply(listener, undefined, [search])
    }
  }
  if (P.hasProperty(listener, "next")) {
    const next = listener.next
    if (P.isFunction(next)) {
      return (search) => {
        Reflect.apply(next, listener, [search])
      }
    }
  }
  return () => undefined
}

/**
 * The query's search as the box reads a table's: `get` the words held now, `subscribe` to hear them change (another
 * control, Clear filters and search), and `setGlobalFilter` to ask for new ones (cut at 200 characters).
 *
 * @category runtime
 */
export const searchedOf: {
  (registry: AtomRegistry.AtomRegistry): (query: Atom.Writable<TableQuery>) => Searched
  (query: Atom.Writable<TableQuery>, registry: AtomRegistry.AtomRegistry): Searched
} = dual(
  2,
  (query: Atom.Writable<TableQuery>, registry: AtomRegistry.AtomRegistry): Searched => ({
    atoms: {
      globalFilter: {
        get: () => registry.get(query).search,
        subscribe: (listener: unknown) => {
          const hear = listenerOf(listener)
          const unsubscribe = registry.subscribe(query, (next) => hear(next.search))
          return { unsubscribe }
        }
      }
    },
    setGlobalFilter: (updater: unknown) =>
      registry.update(query, (now) => setSearch(now, P.isString(updater) ? updater : ""))
  })
)
