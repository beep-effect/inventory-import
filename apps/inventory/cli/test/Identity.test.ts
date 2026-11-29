/**
 * `build identity` on a planted `dist/`: a clean Worker build passes and says how many files it read, a marker of a
 * test session in the Worker's entry or in one of its chunks fails it with the file and the marker, and a `dist/`
 * that holds no Worker, or two, fails it before anything is read.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"

import { CommandFailed } from "../src/Cli.errors.ts"
import { cleanSentence, foundSentence, identity, notOneSentence } from "../src/commands/Build/Identity.command.ts"
import type { Tree } from "./support/folder.ts"
import { inFolder } from "./support/folder.ts"

const worker: Tree = {
  "dist/inventory/wrangler.json": "{}",
  "dist/inventory/index.js": "export default { fetch() {} }",
  "dist/inventory/assets/a.js": "const a = 1",
  "dist/inventory/assets/a.js.map": "x-test-person",
  "dist/client/index.html": "<html></html>"
}

const failedWith = (message: string) => Result.fail(CommandFailed.make({ message }))

describe("build identity", () => {
  it.effect("passes a clean Worker build and counts the entry and each chunk, not a map beside them", () =>
    inFolder({ tree: worker, command: identity() }).pipe(
      Effect.map((ran) => {
        expect(ran.out).toEqual([cleanSentence(2)])
        expect(ran.result).toEqual(Result.succeed(undefined))
      })
    )
  )

  it.effect("fails on a test session's marker in the entry and in a chunk, naming each", () =>
    inFolder({
      tree: {
        ...worker,
        "dist/inventory/index.js": `n("session given by a test, with no sign-in")`,
        "dist/inventory/assets/zz.js": "h.get('x-test-person')"
      },
      command: identity()
    }).pipe(
      Effect.map((ran) => {
        expect(ran.out).toEqual([])
        expect(ran.result).toEqual(
          failedWith(
            foundSentence([
              { file: "index.js", marker: "session given by a test, with no sign-in" },
              { file: "assets/zz.js", marker: "x-test-person" }
            ])
          )
        )
      })
    )
  )

  it.effect("fails when dist/ holds two Worker builds, or none, or is not there", () =>
    Effect.all(
      [
        inFolder({ tree: { ...worker, "dist/other/wrangler.json": "{}" }, command: identity() }),
        inFolder({ tree: { "dist/client/index.html": "" }, command: identity() }),
        inFolder({ tree: { "package.json": "{}" }, command: identity() })
      ],
      { concurrency: 1 }
    ).pipe(
      Effect.map(([two, none, missing]) => {
        expect(two.result).toEqual(failedWith(notOneSentence(2)))
        expect(none.result).toEqual(failedWith(notOneSentence(0)))
        expect(missing.result).toEqual(failedWith(notOneSentence(0)))
      })
    )
  )
})
