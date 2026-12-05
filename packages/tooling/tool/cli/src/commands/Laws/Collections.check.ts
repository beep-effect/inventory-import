/**
 * `collections:check`: Effect's collections, never the native `Map` or `Set`, held over every code file git would
 * commit (`internal/listed.ts`), scripts, `.mjs` and the vendored ui kit included. It replaced five nested oxlint
 * `no-restricted-globals` blocks that left most packages unread and could not see a type. The one thing a reader must
 * not break: it has no ledger, so every place is refused but a named exception, and adding one is the repository
 * owner's decision.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"

import { shapesLeftOut } from "./Shapes.check.ts"
import { collectionPlaces } from "./internal/collectionsCode.ts"
import type { ListedSource, ListedSpec } from "./internal/listed.ts"
import { listedLawOf, listedSentence } from "./internal/listed.ts"
import type { Node } from "./internal/tryCode.ts"

/**
 * What the collections law is.
 *
 * @category constants
 */
export const collectionsSpec: ListedSpec = {
  check: "collections:check",
  rule: "every collection is Effect's (HashMap, HashSet, MutableHashMap, MutableHashSet), never the native Map or Set, as a value or as a type",
  instead:
    "a native Map or Set: write HashMap or HashSet (effect/HashMap, effect/HashSet) for a value handed on, React state and atoms included, MutableHashMap or MutableHashSet for one a function fills, A.dedupe for a list without repeats, or a Record keyed by text; the types are HashMap.HashMap<K, V> and HashSet.HashSet<A>. WeakMap and WeakSet stay where an entry must go with its key",
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: dual(2, (program: Node, _read: ListedSource): ReadonlyArray<number> => collectionPlaces(program)),
  // The one exception (Oxigraph's solutions as native Maps, Benjamin, "Effect's collections, round two") went when the
  // ontology's question runner read SPARQL Results JSON instead.
  exceptions: []
}

/**
 * `laws collections [file...]`: over the files named, or every file when none is.
 *
 * @category programs
 */
export const collections = (only: ReadonlyArray<string>) => listedLawOf({ spec: collectionsSpec, only })

/**
 * The lines `laws collections` prints.
 *
 * @category formatting
 */
export const collectionsSentence = listedSentence(collectionsSpec)
