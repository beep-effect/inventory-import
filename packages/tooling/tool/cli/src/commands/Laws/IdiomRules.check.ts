/**
 * Benjamin's idiom rules of 2026-11-29 (goals/idiom-rules, I2 and I3), each held by a law over every code file
 * (`internal/listed.ts`), as the shape-rules laws are (`ShapeRules.check.ts`), but with no ledger: the sweep emptied
 * both and deleted them, so every place is refused but a named exception. The one thing a reader must not break: each
 * reads syntax only, so its words name both fixes and the type-check settles which one fits.
 *
 * - `empty-checks:check` (I2): every emptiness test is a predicate of `effect/Array` or `effect/String`, never a
 *   `.length` against zero or one, a `.length` as a condition, or a comparison with `""`. I1, an emptiness rule on data
 *   made a schema's check, has no law: a reader cannot tell a rule on data from a branch on a result.
 * - `module-headers:check` (I3): a module opens with a JSDoc header closed by `@packageDocumentation`, never a `//`
 *   comment, and every source module has one.
 *
 * What neither reads is what the shapes laws leave out (`shapesLeftOut`), the kit's hashed files among it.
 *
 * @packageDocumentation
 */
import * as O from "effect/Option"
import { emptinessTests, headersBroken } from "./internal/idiomsCode.ts"
import { listedLawOf, listedSentence } from "./internal/listed.ts"
import type { ListedSpec } from "./internal/listed.ts"
import { shapesLeftOut } from "./Shapes.check.ts"

/** What the emptiness-test law is (I2). */
export const emptyChecksSpec: ListedSpec = {
  check: "empty-checks:check",
  rule: "every emptiness test is a predicate of effect/Array or effect/String",
  instead:
    'an emptiness test by .length or by "": first, if the data must not be empty, say so in the schema where it comes in (S.NonEmptyArray, S.NonEmptyString, .check(S.isNonEmpty())) and delete the test; otherwise write A.isReadonlyArrayEmpty(xs) or A.isReadonlyArrayNonEmpty(xs) for a list, Str.isEmpty(s) or Str.isNonEmpty(s) for a text',
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: emptinessTests,
  // Each a `.length` on a value that is neither a list nor a text, which the law reads by syntax only (Benjamin,
  // "idiom rules, round three").
  exceptions: [
    {
      file: "packages/catalog/domain/src/Review/CellReading.rules.ts",
      places: 1,
      reason: "sizes.length is an item's measured length, beside its width and height, not a count"
    },
    {
      file: "packages/foundation/modeling/csv/src/internal/machine.ts",
      places: 1,
      reason:
        "this.cells is a MutableList, which has no emptiness predicate; copying it to test it would allocate per record"
    }
  ]
}

/** What the module-header law is (I3). */
export const moduleHeadersSpec: ListedSpec = {
  check: "module-headers:check",
  rule: "every module opens with a JSDoc header closed by @packageDocumentation, and every source module has one",
  instead:
    'a header that is not JSDoc, a source module with none, or a header after "use client": open the file with /** a lead on what the module is for and the one thing a reader must not break, then a line @packageDocumentation */, with no @since; only a hashbang or a tool\'s directive comment (// @ts-…, /// <reference …>, // oxlint-…) comes before it, and "use client" after it',
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: headersBroken,
  exceptions: []
}

/** `laws empty-checks [file...]`: over the files named, or every file when none is. */
export const emptyChecks = (only: ReadonlyArray<string>) => listedLawOf({ spec: emptyChecksSpec, only })
/** `laws module-headers [file...]`: over the files named, or every file when none is. */
export const moduleHeaders = (only: ReadonlyArray<string>) => listedLawOf({ spec: moduleHeadersSpec, only })

/** The lines `laws empty-checks` prints. */
export const emptyChecksSentence = listedSentence(emptyChecksSpec)
/** The lines `laws module-headers` prints. */
export const moduleHeadersSentence = listedSentence(moduleHeadersSpec)
