/**
 * Each file has its own count of type-checked fences, held by a ledger that only falls. A broken fence has no
 * ledger: the last one runs, so the law refuses the mark wherever it returns.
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
import { commentsLeftOut } from "./Comments.check.ts"
import { ledgerShard } from "./internal/ledger.ts"
import type { ListedSource, ListedSpec } from "./internal/listed.ts"
import { listedLaw, listedSentence } from "./internal/listed.ts"
import type { Node } from "./internal/tryCode.ts"

const fenceMarker = { Check: "check", Broken: "broken" } as const

/** The ledger each mark is held to: a type-checked fence keeps its count, a broken one has none to keep. */
const fenceLedger = { Check: O.some(ledgerShard("unrun-examples-check")), Broken: O.none<string>() } as const

/**
 * The per-file allowance for one fence mark.
 *
 * @category constructors
 */
export const unrunExamplesSpec = (mode: Exclude<FenceMode, "Run">): ListedSpec => ({
  check: "unrun-examples:check",
  rule: `every ts ${fenceMarker[mode]} fence stays within its file's allowance`,
  instead: `this file has no allowance for a ts ${fenceMarker[mode]} fence: fix the example and run it as ts`,
  ledger: fenceLedger[mode],
  leftOut: commentsLeftOut,
  leavesHashedKit: true,
  offsets: dual(2, (_program: Node, read: ListedSource) => fenceOffsets(read.comments, [mode])),
  exceptions: []
})

/**
 * The law's two specs: a `ts check` fence held to its ledger, and a `ts broken` one with none.
 *
 * @category constants
 */
export const unrunExamplesSpecs = A.make(unrunExamplesSpec("Check"), unrunExamplesSpec("Broken"))

/**
 * The lines for both marks, each rendered with its own rule and remedy.
 *
 * @category programs
 */
export const unrunExamples = Effect.map(
  Effect.forEach(unrunExamplesSpecs, (spec) => Effect.map(listedLaw(spec), A.map(listedSentence(spec))), {
    concurrency: 1
  }),
  A.flatten
)
