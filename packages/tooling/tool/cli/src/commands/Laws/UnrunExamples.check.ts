/**
 * `unrun-examples:check`: every `ts` fence of a doc block runs as a test, but in the files its ledger lists. A fence
 * opened ```` ```ts check ```` needs a service a test cannot give it and is type-checked only; one opened
 * ```` ```ts broken ```` fails today and is neither. Each is one place, read over every code file git would commit but
 * what the shapes laws leave out and the kit's hashed files, so the fences not run stay visible and rare, and the
 * ledger only falls: a broken fence fixed comes off it, and one that needs a service may take a broken one's place in
 * its file. `docs examples` writes the fences that run as the package's tests.
 *
 * decision: an-example-is-a-titled-fence-run-as-a-test
 * decision: a-fence-that-needs-a-service-is-type-checked-only
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"

import { fenceOffsets } from "../Docs/Examples.rules.ts"
import { commentsLeftOut, firstLedger } from "./Comments.check.ts"
import { ledgerShard } from "./internal/ledger.ts"
import type { ListedSource, ListedSpec } from "./internal/listed.ts"
import { listedLawOf, listedSentence } from "./internal/listed.ts"
import type { Node } from "./internal/tryCode.ts"

/**
 * The law of the fences not run.
 *
 * @category rules
 */
export const unrunExamplesSpec: ListedSpec = {
  check: "unrun-examples:check",
  rule: "every ts fence of a doc block runs as a test",
  instead:
    "a fence opened ts check (type-checked only) or ts broken (failing today): make it run, with a // => line on what it shows, and open it ```ts; a fence that needs a service a test cannot give stays ts check only in place of one its file already holds; see docs/laws.md",
  ledger: O.some(ledgerShard("unrun-examples")),
  leftOut: commentsLeftOut,
  leavesHashedKit: true,
  offsets: dual(2, (_program: Node, read: ListedSource) => fenceOffsets(read.comments, ["check", "broken"])),
  exceptions: []
}

/**
 * `laws unrun-examples`: the fences not run, held to their ledger.
 *
 * @category rules
 */
export const unrunExamples = listedLawOf({ spec: unrunExamplesSpec, only: [] })

/**
 * The lines `laws unrun-examples` prints.
 *
 * @category rendering
 */
export const unrunExamplesSentence = listedSentence(unrunExamplesSpec)

/**
 * `laws example-ledger`: the ledger of the fences not run written from the tree, until main holds it; then it only
 * falls.
 *
 * @category rules
 */
export const exampleLedger = firstLedger(unrunExamplesSpec)
