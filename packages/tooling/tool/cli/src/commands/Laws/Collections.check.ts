/**
 * The collections law finds native Map and Set uses in both types and values. It scans tracked source,
 * including scripts and the vendored UI kit. The repository owner approves named exceptions.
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
