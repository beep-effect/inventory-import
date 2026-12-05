/**
 * The pure parts of `beep mutants patches`: what a copy's vitest report comes to, how a mutant's old text is found and
 * replaced, and every line the run prints, word for word as the Python script it replaced printed them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { VitestReport } from "./Mutants.schema.ts"
import { TestStatus } from "./Mutants.schema.ts"
import { PatchMutantsFinding, PatchRunResult } from "./PatchMutants.schema.ts"

/**
 * The name of a patch's mutants file, beside its test, one folder under `test`.
 *
 * @category constants
 */
export const patchMutantsName = "mutants.json"

/**
 * Where the copies go, from the patches package's folder (git ignores it).
 *
 * @category constants
 */
export const patchCopiesFolder = ".mutants"

/**
 * Seconds before a copy's run is stopped and gives no result.
 *
 * @category constants
 */
export const patchRunLimit = Duration.minutes(5)

/**
 * What a copy's report comes to: the failed and passed tests, or nothing when a file ran no test (it did not load,
 * which is no result, not a mutant held).
 *
 * **Example** (Reading the result of an empty test run)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { PatchRunResult } from "./PatchMutants.schema.ts"
 * import { VitestReport } from "./Mutants.schema.ts"
 * import { resultOf } from "./PatchMutants.rules.ts"
 *
 * resultOf(VitestReport.make({ testResults: [] })) // => O.some(PatchRunResult.make({ failed: 0, passed: 0 }))
 * ```
 *
 * @category converting
 */
export const resultOf = (report: VitestReport): O.Option<PatchRunResult> => {
  if (A.some(report.testResults, (file) => A.isReadonlyArrayEmpty(file.assertionResults))) return O.none()
  const tests = A.flatMap(report.testResults, (file) => file.assertionResults)
  return O.some(
    PatchRunResult.make({
      failed: A.length(A.filter(tests, (test) => TestStatus.is.failed(test.status))),
      passed: A.length(A.filter(tests, (test) => TestStatus.is.passed(test.status)))
    })
  )
}

/**
 * How many times `old` is in `text`, counted without overlaps, as Python's `str.count` counts.
 *
 * **Example** (Counting literal separators in text)
 *
 * ```ts
 * import { timesIn } from "./PatchMutants.rules.ts"
 *
 * timesIn("a.a.a", ".") // => 2
 * ```
 *
 * @category getters
 */
export const timesIn: {
  /**
   * Data-last. Recognizing a patch target that no longer exists.
   *
   * **Example** (Recognizing a patch target that no longer exists)
   *
   * ```ts
   * import { timesIn } from "./PatchMutants.rules.ts"
   *
   * timesIn("before")("after") // => 0
   * ```
   */
  (old: string): (text: string) => number
  /**
   * Data-first. Counting nonoverlapping patch targets.
   *
   * **Example** (Counting nonoverlapping patch targets)
   *
   * ```ts
   * import { timesIn } from "./PatchMutants.rules.ts"
   *
   * timesIn("aaaa", "aa") // => 2
   * ```
   */
  (text: string, old: string): number
} = dual(2, (text: string, old: string): number => A.length(Str.split(text, old)) - 1)

/**
 * `text` with every `old` replaced by `new`, taken literally (no `$` patterns).
 *
 * @category combinators
 */
export const replacedIn: {
  /**
   * Data-last. Keeping the text when the target is absent.
   *
   * **Example** (Keeping the text when the target is absent)
   *
   * ```ts
   * import { replacedIn } from "./PatchMutants.rules.ts"
   *
   * replacedIn({ old: "-", new: "+" })("abc") // => "abc"
   * ```
   */
  (change: { readonly old: string; readonly new: string }): (text: string) => string
  /**
   * Data-first. Keeping a replacement string literal.
   *
   * **Example** (Keeping a replacement string literal)
   *
   * ```ts
   * import { replacedIn } from "./PatchMutants.rules.ts"
   *
   * replacedIn("a-b", { old: "-", new: "$&" }) // => "a$&b"
   * ```
   */
  (text: string, change: { readonly old: string; readonly new: string }): string
} = dual(2, (text: string, change: { readonly old: string; readonly new: string }): string =>
  A.join(Str.split(text, change.old), change.new)
)

/** A result as Python printed the tuple it was: `(1, 3)`, or `None`. */
const pythonResult = (result: O.Option<PatchRunResult>): string =>
  O.match(result, { onNone: () => "None", onSome: ({ failed, passed }) => `(${failed}, ${passed})` })

/**
 * The line a finding prints, on standard output, as the script printed it.
 *
 * **Example** (The line a finding prints, on standard output, as the script printed it)
 *
 * ```ts
 * import { PatchMutantsFinding } from "./PatchMutants.schema.ts"
 * import { patchMutantsLine } from "./PatchMutants.rules.ts"
 *
 * patchMutantsLine(PatchMutantsFinding.cases.Summary.make({ held: 3, total: 3 })) // => "mutants OK  3 of 3 held by the patch's test"
 * ```
 *
 * @category formatting
 */
export const patchMutantsLine: (finding: PatchMutantsFinding) => string = PatchMutantsFinding.match({
  Listed: (finding) => `${Str.padEnd(28)(finding.key)} ${finding.folder}  ${finding.why}`,
  Unknown: (finding) => `mutants: no mutant named ${A.join(finding.keys, ", ")}`,
  NoMutants: () => "mutants OK  no patch has mutants",
  BaselineFailed: (finding) =>
    `mutants: ${finding.folder} does not pass in an unchanged copy (${pythonResult(finding.result)}): nothing can be said of its mutants`,
  BaselinePassed: (finding) => `baseline  ${finding.folder}: ${finding.passed} tests pass in an unchanged copy`,
  NotApplied: (finding) =>
    `NOT APPLIED   ${finding.key}: its old text is in ${finding.file} ${finding.times} times, not once`,
  NotCode: (finding) => `NOT CODE      ${finding.key}: ${finding.file} no longer parses`,
  NoResult: (finding) => `NO RESULT     ${finding.key}`,
  LetThrough: (finding) => `LET THROUGH   ${finding.key}: ${finding.why}`,
  Held: (finding) => `held          ${finding.key}: ${finding.failed} of ${finding.total} tests fail`,
  Summary: (finding) =>
    `mutants ${finding.held === finding.total ? "OK " : "failed:"} ${finding.held} of ${finding.total} held by the patch's test`
})

/**
 * Whether the unchanged copy passes, so its mutants can be judged: nothing failed and something passed.
 *
 * **Example** (Recognizing a passing mutation baseline)
 *
 * ```ts
 * import { PatchRunResult } from "./PatchMutants.schema.ts"
 * import { baselinePasses } from "./PatchMutants.rules.ts"
 *
 * baselinePasses(PatchRunResult.make({ failed: 0, passed: 4 })) // => true
 * ```
 *
 * @category predicates
 */
export const baselinePasses = ({ failed, passed }: PatchRunResult): boolean => failed === 0 && passed > 0
