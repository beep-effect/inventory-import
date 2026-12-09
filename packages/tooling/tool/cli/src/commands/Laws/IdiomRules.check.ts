/**
 * The idiom rules I2 and I3 (and ID-3 of docs/standards/idioms.md), each held
 * by a law over every code file (`internal/listed.ts`), as the shape-rules laws are (`ShapeRules.check.ts`), but with
 * no ledger: each sweep left none, so every place is refused but a named exception. The one thing a reader must not
 * break: each reads syntax only, so its words name both fixes and the type-check settles which one fits.
 *
 * **Details**
 *
 * - `empty-checks:check` (I2): every emptiness test is a predicate of `effect/Array` or `effect/String`, never a
 *   `.length` against zero or one, a `.length` as a condition, or a comparison with `""`. I1, an emptiness rule on data
 *   made a schema's check, has no law: a reader cannot tell a rule on data from a branch on a result.
 * - `module-headers:check` (I3): a module opens with a JSDoc header closed by `@packageDocumentation`, never a `//`
 *   comment, and every source module has one; a blank line follows the header (`docs/standards/imports.md`, IM-2).
 *   Its safe fix (`moduleHeaderRewrites`) writes an opening `//` run or `/* *\/` block that a blank line follows as
 *   the header, word for word, and adds the blank line a header lacks.
 * - `native-arrays:check` (ID-3): an array method `@effect/tsgo`'s `preferEffectArray` does not flag (`.includes`,
 *   `.slice`, `.at`, `.indexOf`, `.lastIndexOf`, `.sort`, `.reverse`, `.concat`) and `Array.from`/`Array.of` are
 *   `effect/Array` calls. It reads TypeScript only, the
 *   vendored ui components among it.
 *
 * What none reads is what the shapes laws leave out (`shapesLeftOut`), the kit's hashed files among it.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"

import { shapesLeftOut } from "./Shapes.check.ts"
import { emptinessTests, headersBroken, nativeArrayCalls } from "./internal/idiomsCode.ts"
import type { ListedSource, ListedSpec } from "./internal/listed.ts"
import { listedLawOf, listedSentence } from "./internal/listed.ts"
import { moduleHeaderRewrites } from "./internal/moduleHeadersFix.ts"
import type { Node } from "./internal/tryCode.ts"

/**
 * What the emptiness-test law is (I2).
 *
 * @category constants
 */
export const emptyChecksSpec: ListedSpec = {
  check: "empty-checks:check",
  rule: "every emptiness test is a predicate of effect/Array or effect/String",
  instead:
    'an emptiness test by .length or by "": first, if the data must not be empty, say so in the schema where it comes in (S.NonEmptyArray, S.NonEmptyString, .check(S.isNonEmpty())) and delete the test; otherwise write A.isReadonlyArrayEmpty(xs) or A.isReadonlyArrayNonEmpty(xs) for a list, Str.isEmpty(s) or Str.isNonEmpty(s) for a text',
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: dual(2, (program: Node, _read: ListedSource): ReadonlyArray<number> => emptinessTests(program)),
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

/**
 * What the module-header law is (I3).
 *
 * @category constants
 */
export const moduleHeadersSpec: ListedSpec = {
  check: "module-headers:check",
  rule: "every module opens with a JSDoc header closed by @packageDocumentation, every source module has one, and a blank line follows it",
  instead:
    'a header that is not JSDoc, a source module with none, or a header after "use client": open the file with /** a lead on what the module is for and the one thing a reader must not break, then a line @packageDocumentation */, with no @since; only a hashbang or a tool\'s directive comment (// @ts-…, /// <reference …>, // oxlint-…) comes before it, and "use client" after it; a header with no blank line after it: add one (imports.md, IM-2)',
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: headersBroken,
  fix: moduleHeaderRewrites,
  exceptions: []
}

/**
 * What the native-array law is (ID-3).
 *
 * @category constants
 */
export const nativeArraysSpec: ListedSpec = {
  check: "native-arrays:check",
  rule: "every array method the type-check's preferEffectArray leaves alone is an effect/Array call",
  instead:
    "a native array method on a list (on a text, the type-check names the Str function instead): write A.contains(xs, x) for .includes, A.take / A.drop / A.takeRight / A.dropRight for .slice, A.get(xs, i) or A.last(xs) for .at, A.findFirstIndex / A.findLastIndex for .indexOf / .lastIndexOf, A.sort(xs, order) for .sort (a copy: never rely on the sort in place), A.reverse(xs) for .reverse, A.appendAll(xs, ys) for .concat, A.fromIterable(it) or A.makeBy(n, f) for Array.from and A.make(…) for Array.of; a typed array or a class of its own with these methods is an exception, named with its reason",
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: nativeArrayCalls,
  exceptions: [
    {
      file: "packages/catalog/web/src/Reading/SpreadsheetReader.rules.ts",
      places: 3,
      reason:
        "a Uint8Array of a file's bytes, which effect/Array does not cover; copying it into a list would slow every read (Benjamin, 2026-11-29)"
    },
    {
      file: "packages/tooling/tool/cli/src/commands/Vendor/VendorCheck.check.ts",
      places: 1,
      reason:
        "a Uint8Array of a file's bytes, which effect/Array does not cover; copying it into a list would slow every read (Benjamin, 2026-11-29)"
    }
  ]
}

/**
 * `laws empty-checks [file...]`: over the files named, or every file when none is.
 *
 * @category programs
 */
export const emptyChecks = (only: ReadonlyArray<string>) => listedLawOf({ spec: emptyChecksSpec, only })
/**
 * `laws module-headers [file...]`: over the files named, or every file when none is.
 *
 * @category programs
 */
export const moduleHeaders = (only: ReadonlyArray<string>) => listedLawOf({ spec: moduleHeadersSpec, only })

/**
 * `laws native-arrays [file...]`: over the files named, or every file when none is.
 *
 * @category programs
 */
export const nativeArrays = (only: ReadonlyArray<string>) => listedLawOf({ spec: nativeArraysSpec, only })

/**
 * The lines `laws empty-checks` prints.
 *
 * @category formatting
 */
export const emptyChecksSentence = listedSentence(emptyChecksSpec)
/**
 * The lines `laws module-headers` prints.
 *
 * @category formatting
 */
export const moduleHeadersSentence = listedSentence(moduleHeadersSpec)
/**
 * The lines `laws native-arrays` prints.
 *
 * @category formatting
 */
export const nativeArraysSentence = listedSentence(nativeArraysSpec)
