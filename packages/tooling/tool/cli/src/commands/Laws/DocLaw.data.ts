/**
 * The documentation law names and their package checks. The CLI reads the names for help and loads a check on demand.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as R from "effect/Record"

/**
 * Loads the check for each law that reads documentation blocks.
 *
 * @category constants
 */
export const docChecks = {
  "doc-blocks": Effect.map(
    Effect.promise(() => import("./DocBlocks.check.ts")),
    ({ docBlocks }) => docBlocks
  ),
  "doc-layout": Effect.map(
    Effect.promise(() => import("./DocLayout.check.ts")),
    ({ docLayout }) => docLayout
  ),
  "doc-links": Effect.map(
    Effect.promise(() => import("./DocLinks.check.ts")),
    ({ docLinks }) => docLinks
  ),
  "doc-overloads": Effect.map(
    Effect.promise(() => import("./DocOverloads.check.ts")),
    ({ docOverloads }) => docOverloads
  ),
  "doc-tags": Effect.map(
    Effect.promise(() => import("./DocTags.check.ts")),
    ({ docTags }) => docTags
  )
}

/**
 * A documentation law that contributes to the workspace ledger gate.
 *
 * @category models
 */
export type DocLaw = keyof typeof docChecks | "doc-categories" | "doc-annotation-leads"

/**
 * The documentation laws that have package findings and a workspace ledger.
 *
 * @category constants
 */
export const docLawNames: ReadonlyArray<DocLaw> = [...R.keys(docChecks), "doc-categories", "doc-annotation-leads"]
