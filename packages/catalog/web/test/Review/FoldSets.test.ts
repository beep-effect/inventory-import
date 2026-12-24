/**
 * The fold's files are two sets, each its own Vitest project and turbo task (`fold` and `fold:second`,
 * vitest.config.ts), so CI runs them on two runners. The fast tests leave out every fold file, so one in neither set
 * would run nowhere, and one in both would run twice: each is held in exactly one here.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { foldSets } from "../../vitest.config.ts"

/** Every fold file of the package, a path from it. */
const files = A.map(R.keys(import.meta.glob("/test/**/*.fold.test.ts")), Str.slice(1))

/** How every glob of a set starts: what comes after it is the end of the file names the glob takes. */
const anyStart = "test/**/*"

/** The sets whose globs take `file`. */
const setsOf = (file: string): ReadonlyArray<string> => {
  const takes = (glob: string): boolean => Str.endsWith(Str.slice(anyStart.length)(glob))(file)
  return A.filter(R.keys(foldSets), (name) => A.some(foldSets[name], takes))
}

it("reads a fold file by how its name ends, and every glob of a set as such an ending", () => {
  for (const glob of [...foldSets.first, ...foldSets.second])
    expect(glob).toMatch(/^test\/\*\*\/\*[A-Za-z]+\.fold\.test\.ts$/)
  expect(setsOf("test/Review/ReviewModelFoldTwoPeopleOddCases.fold.test.ts")).toEqual(["first"])
  expect(setsOf("test/Review/ReviewModelFoldTwoPeople.fold.test.ts")).toEqual(["second"])
  expect(setsOf("test/Review/ReviewModelFoldThreePeople.fold.test.ts")).toEqual([])
})

it("holds every fold file of the package in exactly one set, and leaves neither set empty", () => {
  const said = (file: string) => {
    const sets = setsOf(file)
    return A.isReadonlyArrayEmpty(sets) ? `${file}: no set` : `${file}: ${A.join(sets, ", ")}`
  }
  const misplaced = A.filter(files, (file) => A.length(setsOf(file)) !== 1)
  expect(A.map(misplaced, said)).toEqual([])
  for (const name of R.keys(foldSets)) {
    expect(
      A.some(files, (file) => A.contains(setsOf(file), name)),
      name
    ).toBe(true)
  }
})
