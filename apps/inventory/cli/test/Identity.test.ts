/**
 * Runs the production identity check against fixture Worker bundles. A clean bundle reports the number of files
 * scanned. A test-session marker in an entry or chunk reports both the marker and its file. Output containing
 * zero or multiple Worker builds is rejected before scanning.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as Result from "effect/Result"

import { testUtilsMarker } from "../../src/build/ProductionIdentity.rules.ts"
import { CommandFailed } from "../src/Cli.errors.ts"
import { buildCommand } from "../src/commands/Build/Build.command.ts"
import { cleanSentence, foundSentence, notOneSentence, workersFolder } from "../src/commands/Build/Identity.command.ts"
import type { Tree } from "./support/folder.ts"
import { cliOf, ranIn } from "./support/folder.ts"

const identity = (tree: Tree) => ranIn({ tree, run: cliOf(buildCommand)(["build", "identity"]) })

const worker: Tree = {
  [`${workersFolder}/default/worker.config.json`]: "{}",
  [`${workersFolder}/default/bundle/index.js`]: "export default { fetch() {} }",
  [`${workersFolder}/default/bundle/assets/a.js`]: "const a = 1",
  [`${workersFolder}/default/bundle/assets/a.js.map`]: "x-test-person",
  [`${workersFolder}/default/assets/index.html`]: "<html></html>"
}

const failedWith = (message: string) => Result.fail(CommandFailed.make({ message }))

describe("build identity", () => {
  it.effect("passes a clean Worker build and counts the entry and each chunk, not a map beside them", () =>
    identity(worker).pipe(
      Effect.map((ran) => {
        expect(ran.out).toEqual([cleanSentence(2)])
        expect(ran.result).toEqual(Result.succeed(undefined))
      })
    )
  )

  it.effect("fails on a test session's marker in the entry and in a chunk, naming each", () =>
    identity({
      ...worker,
      [`${workersFolder}/default/bundle/index.js`]: `n("session given by a test, with no sign-in")`,
      [`${workersFolder}/default/bundle/assets/zz.js`]: "h.get('x-test-person')"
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

  it.effect("fails on Better Auth's Test Utils plugin in a chunk, as it fails on the header identity", () =>
    identity(
      R.set(
        worker,
        `${workersFolder}/default/bundle/assets/auth.js`,
        `const t=(e={})=>({id:"test-utils",init(n){const s=["sign-in-otp-","${testUtilsMarker}"]}})`
      )
    ).pipe(
      Effect.map((ran) => {
        expect(ran.out).toEqual([])
        expect(ran.result).toEqual(failedWith(foundSentence([{ file: "assets/auth.js", marker: testUtilsMarker }])))
      })
    )
  )

  it.effect("fails when the build output holds two Worker builds, or none, or is not there", () =>
    Effect.all(
      [
        identity(R.set(worker, `${workersFolder}/other/worker.config.json`, "{}")),
        identity(R.singleton(`${workersFolder}/default/assets/index.html`, "")),
        identity({ "package.json": "{}" })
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
