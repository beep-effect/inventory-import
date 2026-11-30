/**
 * The pure parts of `beep mutants patches`: what a copy's vitest report comes to, how a mutant's old text is found and
 * replaced, and every line the run prints, word for word as `packages/patches/mutants/run.py` printed them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { VitestReport } from "./Mutants.schema.ts"
import type { PatchMutantsFinding } from "./PatchMutants.schema.ts"
import { PatchRunResult } from "./PatchMutants.schema.ts"

/** Where a patch's mutants file sits, from `packages/patches`: beside its test, two folders under `test`. */
export const patchMutantsDepth = 2

/** The name of a patch's mutants file. */
export const patchMutantsName = "mutants.json"

/** Where the copies go, from `packages/patches` (git ignores it). */
export const patchCopiesFolder = ".mutants"

/** Seconds before a copy's run is stopped and gives no result. */
export const patchRunLimit = 300

/**
 * What a copy's report comes to: the failed and passed tests, or nothing when a file ran no test (it did not load,
 * which is no result, not a mutant held).
 *
 * @example resultOf({ testResults: [] }) // O.some({ failed: 0, passed: 0 })
 */
export const resultOf = (report: VitestReport): O.Option<PatchRunResult> => {
  if (A.some(report.testResults, (file) => A.isReadonlyArrayEmpty(file.assertionResults))) return O.none()
  const tests = A.flatMap(report.testResults, (file) => file.assertionResults)
  return O.some(
    PatchRunResult.make({
      failed: A.length(A.filter(tests, (test) => test.status === "failed")),
      passed: A.length(A.filter(tests, (test) => test.status === "passed"))
    })
  )
}

/**
 * How many times `old` is in `text`, counted without overlaps, as Python's `str.count` counts.
 *
 * @example timesIn("a.a.a", ".") // 2
 */
export const timesIn: { (old: string): (text: string) => number; (text: string, old: string): number } = dual(
  2,
  (text: string, old: string): number => A.length(Str.split(text, old)) - 1
)

/**
 * `text` with every `old` replaced by `new`, taken literally (no `$` patterns).
 *
 * @example replacedIn("a-b", { old: "-", new: "$&" }) // "a$&b"
 */
export const replacedIn: {
  (change: { readonly old: string; readonly new: string }): (text: string) => string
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
 * @example patchMutantsLine({ _tag: "Summary", held: 3, total: 3 }) // "mutants OK  3 of 3 held by the patch's test"
 */
export const patchMutantsLine = (finding: PatchMutantsFinding): string => {
  switch (finding._tag) {
    case "Listed":
      return `${Str.padEnd(28)(finding.key)} ${finding.folder}  ${finding.why}`
    case "Unknown":
      return `mutants: no mutant named ${A.join(finding.keys, ", ")}`
    case "NoMutants":
      return "mutants OK  no patch has mutants"
    case "BaselineFailed":
      return `mutants: ${finding.folder} does not pass in an unchanged copy (${pythonResult(finding.result)}): nothing can be said of its mutants`
    case "BaselinePassed":
      return `baseline  ${finding.folder}: ${finding.passed} tests pass in an unchanged copy`
    case "NotApplied":
      return `NOT APPLIED   ${finding.key}: its old text is in ${finding.file} ${finding.times} times, not once`
    case "NotCode":
      return `NOT CODE      ${finding.key}: ${finding.file} no longer parses`
    case "NoResult":
      return `NO RESULT     ${finding.key}`
    case "LetThrough":
      return `LET THROUGH   ${finding.key}: ${finding.why}`
    case "Held":
      return `held          ${finding.key}: ${finding.failed} of ${finding.total} tests fail`
    case "Summary":
      return `mutants ${finding.held === finding.total ? "OK " : "failed:"} ${finding.held} of ${finding.total} held by the patch's test`
  }
}

/**
 * Whether the unchanged copy passes, so its mutants can be judged: nothing failed and something passed.
 *
 * @example baselinePasses({ failed: 0, passed: 4 }) // true
 */
export const baselinePasses = ({ failed, passed }: PatchRunResult): boolean => failed === 0 && passed > 0
