/**
 * A ledger is compared with where the branch left main. When git cannot read what was there, the comparison is
 * refused, naming the git step and what it said: a read that fails is never a ledger that was not there, which would
 * let a number rise unchecked.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { Repo, toolAnswer } from "../src/Repo.service.ts"
import { atBase, atBaseIs } from "../src/commands/Laws/internal/ledger.ts"
import { inTree, json, onMain, repoRunLayer } from "./support/tree.ts"

const ledger = "ledgers/waits.json"

describe("a ledger's base", () => {
  it.effect("refuses the comparison when git lists the ledger at the base but cannot read it", () =>
    inTree(
      R.singleton(ledger, json({ "src/a.ts": 2 })),
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* onMain()
        // The ledger's blob goes missing from the object store: its tree still lists it, and git cannot show it.
        const blob = Str.trim((yield* repo.run("git", ["rev-parse", `HEAD:${ledger}`])).stdout)
        yield* repo.remove(repo.join(repo.root, ".git", "objects", Str.slice(0, 2)(blob), Str.slice(2)(blob)))
        const base = yield* atBase(ledger, [])
        assertTrue(atBaseIs.Refused(base), "a ledger git could not read was taken for none")
        expect(base.problem).toMatch(
          new RegExp(`^${ledger} could not be compared with main: git show [0-9a-f]+:${ledger} failed \\(fatal: `)
        )
        expect(base.problem).toMatch(
          /\. Repair the checkout \(git fsck names what is missing\), so a number that rose is seen$/
        )
      })
    )
  )

  it.effect("refuses the comparison when git cannot say what was renamed since the base", () =>
    inTree(
      R.singleton(ledger, json({ "src/a.ts": 2 })),
      Effect.gen(function* () {
        yield* onMain()
        const repo = yield* Repo
        // git diff fails; every other git step is the repository's own.
        const failingDiff = yield* Layer.build(
          repoRunLayer((command, args) =>
            command === "git" && args[0] === "diff"
              ? Effect.succeed(
                  toolAnswer({ bytes: new Uint8Array(), stdout: "", stderr: "fatal: bad object\n", code: 128 })
                )
              : repo.run(command, args)
          )
        )
        const base = yield* atBase(ledger, []).pipe(Effect.provideContext(failingDiff))
        assertTrue(atBaseIs.Refused(base), "renames git could not list were taken for none")
        expect(base.problem).toMatch(
          new RegExp(
            `^${ledger} could not be compared with main: git diff --name-status -M [0-9a-f]+ failed \\(fatal: bad object\\), so a file renamed since is not known\\.`
          )
        )
      })
    )
  )

  it.effect("finds no ledger at the base when git says there was none", () =>
    inTree(
      { "src/a.ts": "" },
      Effect.gen(function* () {
        yield* onMain()
        const base = yield* atBase(ledger, [])
        assertTrue(atBaseIs.Found(base), "a ledger main never had was refused")
        assertNone(base.text)
      })
    )
  )
})
