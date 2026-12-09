/**
 * Source with diagnostic directives in it, for the tests of the law that counts them and of its ledger.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import { diagnosticDirective } from "../../src/commands/Scratch/ScratchTemplates.data.ts"

/** `count` lines, each a directive comment and an export after it: the law counts each directive once. */
export const directives = (count: number) =>
  A.join(
    A.makeBy(count, (i) => `/* ${diagnosticDirective} floatingEffect:off */ export const a${i} = ${i}\n`),
    ""
  )
