import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as Str from "effect/String"

import manifest from "../package.json" with { type: "json" }

const moduleKeys = A.filter(R.keys(manifest.exports), (key) => key !== "./package.json")

describe("@beep/epistemics", () => {
  it.effect(
    "resolves every export key of the package through its alias",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      expect(A.isReadonlyArrayNonEmpty(moduleKeys)).toBe(true)
      const loaded = yield* Effect.forEach(
        moduleKeys,
        (key) => Effect.promise((): Promise<unknown> => import(`@beep/epistemics/${Str.slice(2)(key)}`)),
        { concurrency: 1 }
      )
      expect(A.every(loaded, (module) => typeof module === "object")).toBe(true)
    })
  )
})
