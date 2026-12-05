/**
 * Each file has separate counts for its type-checked and broken fences. Lowering one count gives the other no room
 * to grow. Once the last broken fence runs, the empty ledger keeps the mark from returning.
 *
 * **Details**
 *
 * decision: an-example-is-a-titled-fence-run-as-a-test
 * decision: a-fence-that-needs-a-service-is-type-checked-only
 * decision: a-broken-example-has-its-own-count
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import { fenceOffsets } from "../Docs/Examples.rules.ts"
import type { FenceMode } from "../Docs/Examples.schema.ts"
import { commentsLeftOut, firstLedger } from "./Comments.check.ts"
import { ledgerShard } from "./internal/ledger.ts"
import type { ListedSource, ListedSpec } from "./internal/listed.ts"
import { listedLaw, listedSentence } from "./internal/listed.ts"
import type { Node } from "./internal/tryCode.ts"

const fenceMarker = { Check: "check", Broken: "broken" } as const

/**
 * The per-file allowance for one fence mark.
 *
 * @category constructors
 */
export const unrunExamplesSpec = (mode: Exclude<FenceMode, "Run">): ListedSpec => ({
  check: "unrun-examples:check",
  rule: `every ts ${fenceMarker[mode]} fence stays within its file's allowance`,
  instead: `this file has no allowance for a ts ${fenceMarker[mode]} fence: fix the example and run it as ts`,
  ledger: O.some(ledgerShard(`unrun-examples-${fenceMarker[mode]}`)),
  leftOut: commentsLeftOut,
  leavesHashedKit: true,
  offsets: dual(2, (_program: Node, read: ListedSource) => fenceOffsets(read.comments, [mode])),
  exceptions: []
})

const specs = [unrunExamplesSpec("Check"), unrunExamplesSpec("Broken")]

/**
 * The lines for both marks, each rendered with its own ledger and remedy.
 *
 * @category programs
 */
export const unrunExamples = Effect.map(
  Effect.forEach(specs, (spec) => Effect.map(listedLaw(spec), A.map(listedSentence(spec))), { concurrency: 1 }),
  A.flatten
)

/**
 * Write both first ledgers, including an empty one for a mark with no fences.
 *
 * @category programs
 */
export const exampleLedger = Effect.forEach(specs, firstLedger, { concurrency: 1 })
