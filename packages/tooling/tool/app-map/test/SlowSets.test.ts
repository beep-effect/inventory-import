/**
 * The package's slow tests are two sets, each its own Vitest project and turbo task (`test:slow` and
 * `test:slow:second`, vitest.config.ts), so CI runs them on two runners. The fast tests leave out every slow file, so
 * one in neither set would run nowhere, and one in both would run twice: each is held in exactly one here.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import type { PlatformError } from "effect/PlatformError"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { slowSets } from "../vitest.config.ts"

interface SlowSetPatterns {
  readonly include: ReadonlyArray<string>
  readonly exclude: ReadonlyArray<string>
}

const allSlowGlob = "test/**/*.slow.test.ts"
const exactSlowPattern = /^test\/[A-Za-z0-9_./-]+\.slow\.test\.ts$/

/** Whether a glob pattern matches `file` using the two shapes the config declares. */
const matchesGlob = ({ glob, file }: { readonly glob: string; readonly file: string }): boolean =>
  glob === allSlowGlob ? Str.startsWith("test/")(file) && Str.endsWith(".slow.test.ts")(file) : glob === file

/** The sets whose include globs take `file` and whose exclude globs leave it in. */
const setsOf = ({
  sets,
  file
}: {
  readonly sets: R.ReadonlyRecord<string, SlowSetPatterns>
  readonly file: string
}): ReadonlyArray<string> =>
  A.map(
    A.filter(
      R.toEntries(sets),
      ([, patterns]) =>
        A.some(patterns.include, (glob) => matchesGlob({ glob, file })) &&
        !A.some(patterns.exclude, (glob) => matchesGlob({ glob, file }))
    ),
    ([name]) => name
  )

/** Files belonging to zero sets or more than one set, formatted with the reason each failed. */
const misplacedFiles = ({
  sets,
  files
}: {
  readonly sets: R.ReadonlyRecord<string, SlowSetPatterns>
  readonly files: ReadonlyArray<string>
}): ReadonlyArray<string> =>
  A.map(
    A.filter(files, (file) => A.length(setsOf({ sets, file })) !== 1),
    (file) => {
      const held = setsOf({ sets, file })
      return A.isReadonlyArrayEmpty(held) ? `${file}: no set` : `${file}: ${A.join(held, ", ")}`
    }
  )

layer(NodeServices.layer)("the app-map slow test sets", (it) => {
  it("uses recognized glob shapes and splits Attack.slow.test.ts into its own set", () => {
    for (const name of R.keys(slowSets)) {
      for (const glob of [...slowSets[name].include, ...slowSets[name].exclude]) {
        expect(glob === allSlowGlob || exactSlowPattern.test(glob), `${name}: ${glob}`).toBe(true)
      }
    }
    expect(setsOf({ sets: slowSets, file: "test/Attack.slow.test.ts" })).toEqual(["second"])
    expect(setsOf({ sets: slowSets, file: "test/Rules.slow.test.ts" })).toEqual(["first"])
    expect(setsOf({ sets: slowSets, file: "test/Rules.test.ts" })).toEqual([])
  })

  it("reports a slow file in neither set and a slow file in both sets", () => {
    const missing = misplacedFiles({
      sets: {
        first: { include: [allSlowGlob], exclude: ["test/Attack.slow.test.ts", "test/Missing.slow.test.ts"] },
        second: { include: ["test/Attack.slow.test.ts"], exclude: [] }
      },
      files: ["test/Attack.slow.test.ts", "test/Missing.slow.test.ts"]
    })
    expect(missing).toEqual(["test/Missing.slow.test.ts: no set"])

    const doubled = misplacedFiles({
      sets: {
        first: { include: [allSlowGlob], exclude: [] },
        second: { include: ["test/Attack.slow.test.ts"], exclude: [] }
      },
      files: ["test/Attack.slow.test.ts"]
    })
    expect(doubled).toEqual(["test/Attack.slow.test.ts: first, second"])
  })

  it.effect(
    "holds every slow test file on disk in exactly one set, and leaves neither set empty",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem> {
      const fs = yield* FileSystem.FileSystem
      const raw = yield* fs.readDirectory(import.meta.dirname, { recursive: true })
      const files = A.map(
        A.filter(raw, (entry) => Str.endsWith(".slow.test.ts")(entry)),
        (entry) => `test/${entry}`
      )
      expect(A.isReadonlyArrayNonEmpty(files)).toBe(true)
      expect(misplacedFiles({ sets: slowSets, files })).toEqual([])
      for (const name of R.keys(slowSets)) {
        expect(
          A.some(files, (file) => A.contains(setsOf({ sets: slowSets, file }), name)),
          name
        ).toBe(true)
      }
    })
  )
})
