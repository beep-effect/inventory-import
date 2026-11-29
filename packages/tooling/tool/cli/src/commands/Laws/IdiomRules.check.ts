/**
 * Benjamin's idiom rules of 2026-11-29 (goals/idiom-rules, I2 and I3, and ID-3 of docs/standards/idioms.md), each held
 * by a law over every code file (`internal/listed.ts`), as the shape-rules laws are (`ShapeRules.check.ts`), but with
 * no ledger: each sweep left none, so every place is refused but a named exception. The one thing a reader must not break: each
 * reads syntax only, so its words name both fixes and the type-check settles which one fits.
 *
 * - `empty-checks:check` (I2): every emptiness test is a predicate of `effect/Array` or `effect/String`, never a
 *   `.length` against zero or one, a `.length` as a condition, or a comparison with `""`. I1, an emptiness rule on data
 *   made a schema's check, has no law: a reader cannot tell a rule on data from a branch on a result.
 * - `module-headers:check` (I3): a module opens with a JSDoc header closed by `@packageDocumentation`, never a `//`
 *   comment, and every source module has one; a blank line follows the header (`docs/standards/imports.md`, IM-2).
 * - `native-arrays:check` (ID-3): an array method `@effect/tsgo`'s `preferEffectArray` does not flag (`.includes`,
 *   `.slice`, `.at`, `.indexOf`, `.lastIndexOf`, `.sort`, `.reverse`, `.concat`) and `Array.from`/`Array.of` are
 *   `effect/Array` calls (Benjamin, 2026-11-29, "native array and string methods"). It reads TypeScript only, and
 *   leaves the vendored ui components out too.
 *
 * What none reads is what the shapes laws leave out (`shapesLeftOut`), the kit's hashed files among it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import { shapesLeftOut } from "./Shapes.check.ts"
import { emptinessTests, headersBroken, nativeArrayCalls } from "./internal/idiomsCode.ts"
import type { ListedSpec } from "./internal/listed.ts"
import { listedLawOf, listedSentence } from "./internal/listed.ts"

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
  rule: "every module opens with a JSDoc header closed by @packageDocumentation, every source module has one, and a blank line follows it",
  instead:
    'a header that is not JSDoc, a source module with none, or a header after "use client": open the file with /** a lead on what the module is for and the one thing a reader must not break, then a line @packageDocumentation */, with no @since; only a hashbang or a tool\'s directive comment (// @ts-…, /// <reference …>, // oxlint-…) comes before it, and "use client" after it; a header with no blank line after it: add one (imports.md, IM-2)',
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: headersBroken,
  exceptions: []
}

/** The vendored ui components and hooks, stage D of the type-check, which keep their upstream code (`docs/laws.md`). */
const vendoredUi: ReadonlyArray<string> = [
  "packages/foundation/ui-system/ui/src/components/",
  "packages/foundation/ui-system/ui/src/hooks/"
]

/** What the native-array law is (ID-3). */
export const nativeArraysSpec: ListedSpec = {
  check: "native-arrays:check",
  rule: "every array method the type-check's preferEffectArray leaves alone is an effect/Array call",
  instead:
    "a native array method on a list (on a text, the type-check names the Str function instead): write A.contains(xs, x) for .includes, A.take / A.drop / A.takeRight / A.dropRight for .slice, A.get(xs, i) or A.last(xs) for .at, A.findFirstIndex / A.findLastIndex for .indexOf / .lastIndexOf, A.sort(xs, order) for .sort (a copy: never rely on the sort in place), A.reverse(xs) for .reverse, A.appendAll(xs, ys) for .concat, A.fromIterable(it) or A.makeBy(n, f) for Array.from and A.make(…) for Array.of; a typed array or a class of its own with these methods is an exception, named with its reason",
  ledger: O.none(),
  leftOut: A.appendAll(shapesLeftOut, vendoredUi),
  leavesHashedKit: true,
  offsets: nativeArrayCalls,
  exceptions: [
    {
      file: "packages/catalog/web/src/internal/spreadsheet/read.ts",
      places: 3,
      reason:
        "a Uint8Array of a file's bytes, which effect/Array does not cover; copying it into a list would slow every read (Benjamin, 2026-11-29)"
    },
    {
      file: "packages/foundation/modeling/csv/src/Csv.ts",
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

/** `laws empty-checks [file...]`: over the files named, or every file when none is. */
export const emptyChecks = (only: ReadonlyArray<string>) => listedLawOf({ spec: emptyChecksSpec, only })
/** `laws module-headers [file...]`: over the files named, or every file when none is. */
export const moduleHeaders = (only: ReadonlyArray<string>) => listedLawOf({ spec: moduleHeadersSpec, only })

/** `laws native-arrays [file...]`: over the files named, or every file when none is. */
export const nativeArrays = (only: ReadonlyArray<string>) => listedLawOf({ spec: nativeArraysSpec, only })

/** The lines `laws empty-checks` prints. */
export const emptyChecksSentence = listedSentence(emptyChecksSpec)
/** The lines `laws module-headers` prints. */
export const moduleHeadersSentence = listedSentence(moduleHeadersSpec)
/** The lines `laws native-arrays` prints. */
export const nativeArraysSentence = listedSentence(nativeArraysSpec)
