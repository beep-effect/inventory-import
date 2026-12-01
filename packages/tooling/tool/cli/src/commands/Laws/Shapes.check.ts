/**
 * Two of Benjamin's rules on how code is shaped, each held by a law (`internal/listed.ts`).
 *
 * - Helpers take the value they act on first and are `dual` (2026-11-22: "If we are going to make helpers. We make
 *   them dual & pipe friendly with properly ordered parameters. i.e `cause` should be first parameter"). The law
 *   reads the clear case: a helper declared with a name (`const f = (…) =>`, `function f(…)`), of two values or more,
 *   that names one `cause`, `error`, `self` or `input` and is not written `dual(…)`, wherever that one stands. A
 *   helper of two values that names none of them is not read here: R3 and its widening ("dual, widened", 2026-11-29,
 *   `ShapeRules.check.ts`) read every named generator, and every plain function named at module scope, whatever its
 *   values are called. A function
 *   handed to a call as an argument is not read: the call sets its order. Service contracts declared with
 *   `Context.Service<Self, Shape>()` are ours: their multi-value methods require data-first (`self` first) and
 *   data-last signatures. Inline shapes and local interfaces/object aliases are read, imported types are not.
 *   Methods on the exact objects supplied through `Layer.effect` or `Layer.succeed` must use Effect Function's
 *   `dual`, including local shorthand implementations and memory layers.
 * - Properties are `readonly` (2026-11-22: "All object types & interfaces should have readonly properties in the bast
 *   majority of cases"), React props among them. The law refuses, without `readonly`: a property of an object type
 *   or an interface, an index signature, a class's field, a mapped type's properties, and an array type (`T[]`,
 *   `Array<T>`) inside a property's own type. An array type elsewhere (a local list a function fills) is no property,
 *   so it is not read. The one kind of exception is another library's types, augmented in `declare global` or
 *   `declare module "…"`, whose shape is not ours; a `declare namespace` of our own is read.
 *
 * Not read by either, each by name: vendored code that another check holds byte for byte to its source (each file a
 * kit manifest under `packages/foundation/` hashes, read from the manifests, `bun run vendor:check`; a manifest's
 * `local` files are read; the Alchemy packages under `vendor/`, `bun run alchemy:check`), the agent skills (`.agents/`,
 * `.codex/`), and the scratchpad, where the laws apply when an experiment graduates. The components and hooks under `packages/foundation/ui-system/ui/` came from registries, but every one has been
 * changed here since it was first committed and nothing holds it to its registry, so they are read and listed like
 * any other file.
 *
 * The readonly law's ledger (`ledgers/readonly.json`) names a file with the number of places it breaks its rule,
 * which only falls, held against the files there are and against main (`internal/ledger.ts`). The dual law's ledger
 * was emptied and deleted by the shape-rules sweep (goals/shape-rules, step 7), so it refuses every place.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"

import { scratchpadFolder } from "../../Repo.schema.ts"
import { ledgerShard } from "./internal/ledger.ts"
import type { ListedSource, ListedSpec } from "./internal/listed.ts"
import { listedLaw, listedSentence } from "./internal/listed.ts"
import { helpersNotDual, mutableProperties } from "./internal/shapesCode.ts"
import type { Node } from "./internal/tryCode.ts"

/** What neither law reads, from the root. */
export const shapesLeftOut: ReadonlyArray<string> = [".agents/", ".codex/", `${scratchpadFolder}/`, "vendor/"]

/** What the dual-helper law is. */
export const dualSpec: ListedSpec = {
  check: "dual:check",
  rule: "helpers naming their subject and multi-value service methods are dual, with self first and data-last calls",
  instead:
    "a helper or multi-value service method is not dual: put the subject first (self for a service), declare matching data-first and data-last signatures, and implement with dual from effect/Function. Write: readonly method: { (query: Query): (self: Self) => Effect.Effect<Result>; (self: Self, query: Query): Effect.Effect<Result> }; method: dual(2, (self: Self, query: Query) => body)",
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: dual(2, (program: Node, _read: ListedSource): ReadonlyArray<number> => helpersNotDual(program)),
  exceptions: []
}

/** What the readonly law is. */
export const readonlySpec: ListedSpec = {
  check: "readonly:check",
  rule: "every property, index signature, class field and mapped property is readonly, with readonly arrays",
  instead:
    "a property that is not readonly, or a mutable array in one: write readonly (ReadonlyArray for an array), and keep a value that must change in a Ref or a MutableRef",
  ledger: O.some(ledgerShard("readonly")),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: dual(2, (program: Node, _read: ListedSource): ReadonlyArray<number> => mutableProperties(program)),
  exceptions: []
}

/**
 * `laws dual`: what `dualSpec` asks, over every code file git would commit.
 *
 * @category rules
 */
export const dualHelpers = listedLaw(dualSpec)

/**
 * `laws readonly`: what `readonlySpec` asks, over every code file git would commit.
 *
 * @category rules
 */
export const readonlyProperties = listedLaw(readonlySpec)

/** The lines `laws dual` prints. */
export const dualSentence = listedSentence(dualSpec)

/** The lines `laws readonly` prints. */
export const readonlySentence = listedSentence(readonlySpec)
