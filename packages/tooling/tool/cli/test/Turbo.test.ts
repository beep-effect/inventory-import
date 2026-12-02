/**
 * The turbo codecs of schema-and-unions step 7 (C09): a task key and an input, each read into its union as the hand
 * code it replaces read it, and written back as it was.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { TurboGlob, TurboInput, TurboInputText, TurboTask, TurboTaskKey, rootTaskOf } from "../src/Turbo.schema.ts"

describe("a turbo task key", () => {
  it.effect(
    "reads a root task, a package's task and a task of every package, and writes each back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(TurboTaskKey)
      yield* asserts.decoding().succeedEffect("//#lint", TurboTask.cases.Root.make({ name: "lint" }))
      yield* asserts
        .decoding()
        .succeedEffect(
          "@inventory/web#build",
          TurboTask.cases.InPackage.make({ package: "@inventory/web", task: "build" })
        )
      yield* asserts.decoding().succeedEffect("check", TurboTask.cases.Every.make({ task: "check" }))
      yield* asserts.decoding().succeedEffect("a#b#c", TurboTask.cases.InPackage.make({ package: "a", task: "b#c" }))
      yield* asserts.encoding().succeedEffect(TurboTask.cases.Root.make({ name: "lint" }), "//#lint")
      yield* asserts.encoding().succeedEffect(TurboTask.cases.InPackage.make({ package: "a", task: "b#c" }), "a#b#c")
    })
  )

  it("names the root task of a key, and none of a package's", () => {
    expect(A.map(["//#patches:check", "check", "web#build"], rootTaskOf)).toEqual([
      O.some("patches:check"),
      O.none(),
      O.none()
    ])
  })
})

describe("a turbo input", () => {
  it.effect(
    "reads the package's files, a glob from the root, a glob from the package and one taken out, and writes each back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(TurboInputText)
      const reads = (files: TurboGlob) => TurboInput.cases.Reads.make({ files })
      yield* asserts.decoding().succeedEffect("$TURBO_DEFAULT$", reads(TurboGlob.cases.Default.make({})))
      yield* asserts
        .decoding()
        .succeedEffect(
          "$TURBO_ROOT$/tsconfig.base.json",
          reads(TurboGlob.cases.FromRoot.make({ glob: "tsconfig.base.json" }))
        )
      yield* asserts.decoding().succeedEffect("src/**", reads(TurboGlob.cases.Local.make({ glob: "src/**" })))
      yield* asserts
        .decoding()
        .succeedEffect(
          "!$TURBO_ROOT$/dist/**",
          TurboInput.cases.TakesOut.make({ files: TurboGlob.cases.FromRoot.make({ glob: "dist/**" }) })
        )
      A.forEach(["$TURBO_DEFAULT$", "$TURBO_ROOT$/a.ts", "src/**", "!$TURBO_DEFAULT$", "!!x"], (written) => {
        expect(O.flatMap(S.decodeOption(TurboInputText)(written), S.encodeOption(TurboInputText))).toEqual(
          O.some(written)
        )
      })
    })
  )
})
