/**
 * What every safe fix's test asks: that the fix, run on a file until it settles, leaves its own output alone, so a
 * second run of the hook or of `lint:fix` makes no edit.
 *
 * @packageDocumentation
 */

import { expect } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"

import type { RepoError } from "../../src/Cli.errors.ts"
import type { Repo } from "../../src/Repo.service.ts"
import { FixEnd, FixSubject } from "../../src/commands/Fix/Fix.schema.ts"
import { fixedOnce, fixedPoint, fixesFile } from "../../src/commands/Fix/SafeFixes.rules.ts"
import type { SafeFixes } from "../../src/commands/Fix/SafeFixes.service.ts"
import type { ListedSpec } from "../../src/commands/Laws/internal/listed.ts"
import { parsedAs } from "../../src/commands/Laws/internal/tryCode.ts"

/** The file a fix is tried on: code in a package's source, which a law that reads code reads. */
export const fixedFile = "packages/fixed/src/Fixed.ts"

/** The test file a fix is tried on, for a law that reads only tests. */
export const fixedTestFile = "packages/fixed/test/Fixed.test.ts"

/** The offsets of `at.source`, read as `at.file`, that `spec`'s law refuses; none for a text that does not parse. */
export const refusedAt: {
  (at: { readonly file: string; readonly source: string }): (spec: ListedSpec) => ReadonlyArray<number>
  (spec: ListedSpec, at: { readonly file: string; readonly source: string }): ReadonlyArray<number>
} = dual(2, (spec: ListedSpec, at: { readonly file: string; readonly source: string }): ReadonlyArray<number> => {
  const parsed = parsedAs(at)
  return O.match(parsed.program, {
    onNone: () => A.empty(),
    onSome: (program) => spec.offsets(program, { file: at.file, source: at.source, comments: parsed.comments })
  })
})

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

/**
 * Runs `rule` with the safe fixes `layer` gives, built for the one test: a test is no entry point, so the layer is
 * built and its services handed over, never provided as a layer.
 */
export const withFixes =
  (layer: Layer.Layer<SafeFixes, RepoError, Repo>) =>
  <A, E, R>(
    rule: Effect.Effect<A, E, R>
  ): Effect.Effect<A, E | RepoError, Exclude<R, SafeFixes> | Repo | Scope.Scope> =>
    Layer.build(layer).pipe(Effect.flatMap((built) => Effect.provideContext(rule, built)))
