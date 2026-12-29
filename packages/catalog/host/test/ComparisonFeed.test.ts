/**
 * The shared tests of the inventory's copy, on the in-memory twins. An adapter's own test file calls the same three
 * with its layer, so a twin cannot promise what the database does not do.
 *
 * @packageDocumentation
 */

import { changeLogContract } from "./support/changeLogContract.ts"
import { feedMemory } from "./support/comparisonBench.ts"
import { comparisonCopyContract } from "./support/comparisonCopyContract.ts"
import { comparisonFeedContract } from "./support/comparisonFeedContract.ts"

const subject = { name: "in memory", layer: feedMemory }

changeLogContract(subject)
comparisonCopyContract(subject)
comparisonFeedContract(subject)
