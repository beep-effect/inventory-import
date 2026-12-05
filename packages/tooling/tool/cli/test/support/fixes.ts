/**
 * What every safe fix's test asks: that the fix, run on a file until it settles, leaves its own output alone, so a
 * second run of the hook or of `lint:fix` makes no edit.
 *
 * @packageDocumentation
 */

import { expect } from "@effect/vitest"
import { dual } from "effect/Function"

import { FixEnd, FixSubject } from "../../src/commands/Fix/Fix.schema.ts"
import { fixedOnce, fixedPoint, fixesFile } from "../../src/commands/Fix/SafeFixes.rules.ts"
import type { ListedSpec } from "../../src/commands/Laws/internal/listed.ts"

/** The file a fix is tried on: code in a package's source, which a law that reads code reads. */
export const fixedFile = "packages/fixed/src/Fixed.ts"

/** The test file a fix is tried on, for a law that reads only tests. */
export const fixedTestFile = "packages/fixed/test/Fixed.test.ts"

/**
 * Asserts that `spec`'s fix reads `at.source` as `at.file`, settles it within the passes allowed, and writes nothing
 * on a second run over what it wrote: for a law that reads only some files.
 */
export const expectFixedPointAt: {
  (at: { readonly file: string; readonly source: string }): (spec: ListedSpec) => void
  (spec: ListedSpec, at: { readonly file: string; readonly source: string }): void
} = dual(2, (spec: ListedSpec, at: { readonly file: string; readonly source: string }): void => {
  const subject = FixSubject.make({ file: at.file, source: at.source, hashedKit: [] })
  expect(fixesFile(spec, subject)).toBe(true)
  const settled = fixedPoint(subject, [spec])
  expect(settled.end).toEqual(FixEnd.cases.Settled.make({}))
  const again = fixedOnce(FixSubject.make({ file: at.file, source: settled.text, hashedKit: [] }), [spec])
  expect(again.applied).toEqual([])
  expect(again.text).toBe(settled.text)
})

/**
 * Asserts that `spec`'s fix reads `source` as `fixedFile`, settles it within the passes allowed, and writes nothing
 * on a second run over what it wrote.
 */
export const expectFixedPoint: {
  (source: string): (spec: ListedSpec) => void
  (spec: ListedSpec, source: string): void
} = dual(2, (spec: ListedSpec, source: string): void => expectFixedPointAt(spec, { file: fixedFile, source }))
