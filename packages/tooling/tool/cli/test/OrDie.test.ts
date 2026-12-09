/**
 * The law for defects: each `Effect.orDie` and `Effect.orDieWith` at its file and line with its exact sentence, a
 * defect named at its place (`Effect.die` with an `Invariant`) passing, what is not read (tests, the kit's hashed
 * files, the words in a comment or a string), and the ledger that only shrinks.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { Report } from "../src/Report.schema.ts"
import { render } from "../src/Report.schema.ts"
import { OrDieFinding, orDie, orDieLedger } from "../src/commands/Laws/OrDie.check.ts"
import { readOrDie } from "../src/commands/Laws/internal/orDieCode.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, onMain, printed } from "./support/tree.ts"

// git answers "every file git would commit", and the ledger is compared with main: main holds what `inTree` wrote
// (an empty ledger unless the tree has one), and `after` is the branch's change.
const inRepositoryAfter = Effect.fn("inRepositoryAfter")(function* (
  after: Tree
): Effect.fn.Return<Report, RepoError, Repo> {
  const repo = yield* Repo
  const here = (path: string) => repo.join(repo.root, path)
  if (!(yield* repo.exists(here(orDieLedger)))) yield* repo.write(here(orDieLedger), json({}))
  yield* onMain()
  yield* Effect.forEach(R.toEntries(after), ([file, text]) => repo.write(here(file), text), {
    concurrency: 1,
    discard: true
  })
  const found = yield* orDie()
  return render(OrDieFinding.orDieSentence)(found)
})

const inRepository = inRepositoryAfter({})

/** Each printed line up to its place: the stream and the file, with its line where there is one. */
const places = (report: Report) =>
  A.map(printed(report), (line) => O.getOrElse(A.head(Str.split("  ")(line)), () => line))

const notRead =
  "apps/ and packages/ and scratchpad/ are read but tests and the kit's hashed files; the files in ledgers/or-die.json are listed"

const clean = `out: or-die:check OK  no failure is made a defect unnamed (${notRead})`

const refused = "err: or-die:check FAIL"

const words =
  'every failure made a defect unnamed (Effect.orDie): a failure a person can meet (storage, an outside system, a stored row that no longer decodes, outside input, a refusal, a timeout) is a typed failure the screen words through sayError; one right code or a good deploy rules out (a broken invariant, our own value\'s encode or decode, a setting at start) is caught by its tag and answered with Effect.die(Invariant.make({ message })), saying what broke; see docs/standards/errors.md, "A defect is a broken invariant"'

/** Source that makes failures defects unnamed: called, handed on, and with a mapping. */
const orDieSource = `import * as Effect from "effect/Effect"
export const a = Effect.orDie(read)
export const b = read.pipe(
  Effect.orDie
)
export const c = read.pipe(Effect.orDieWith((error) => error))
`

/** Source that names its defect at its place, and names the words only in a comment and a string. */
const namedSource = `import * as Effect from "effect/Effect"
import { Invariant } from "@inventory/kernel/Invariant"
// Effect.orDie in a comment is no place.
export const said = "read.pipe(Effect.orDie)"
export const a = encode(columns).pipe(
  Effect.catchTag("SchemaError", () => Effect.die(Invariant.make({ message: "the import's own columns did not encode" })))
)
`

describe("laws or-die", () => {
  it("reads each place from the syntax tree, called or handed on, never from a comment or a string", () => {
    const at = (source: string) => readOrDie({ file: "packages/x/src/a.ts", source }).found
    expect(at(orDieSource)).toEqual([2, 4, 6])
    expect(at(namedSource)).toEqual([])
    // Another module's orDie, and a computed member, are not read (internal/orDieCode.ts).
    expect(at('export const L = layer.pipe(Layer.orDie)\nexport const C = Effect["orDie"](read)\n')).toEqual([])
  })

  it.effect(
    "passes a tree whose defects are named at their place",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree({ "packages/x/src/a.ts": namedSource }, inRepository)
      expect(report.failed).toBe(false)
      expect(printed(report)).toEqual([clean])
    })
  )

  it.effect(
    "refuses each place in source, in apps/ and packages/, and reads no test",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "packages/x/src/a.ts": orDieSource,
          "apps/y/src/Screen.screen.tsx": "export const v = read.pipe(Effect.orDie)\n",
          "packages/x/test/a.test.ts": "export const v = read.pipe(Effect.orDie)\n",
          "packages/x/test/support/rows.ts": "export const v = read.pipe(Effect.orDie)\n",
          "packages/x/src/b.spec.ts": "export const v = read.pipe(Effect.orDie)\n",
          "tools/src/a.ts": "export const v = read.pipe(Effect.orDie)\n",
          "packages/foundation/x/vendor.json": json({ files: [{ path: "src/kit.ts", sha256: "0" }] }),
          "packages/foundation/x/src/kit.ts": "export const v = read.pipe(Effect.orDie)\n"
        },
        inRepository
      )
      expect(report.failed).toBe(true)
      expect(printed(report)).toEqual([
        `err: or-die:check FAIL  a failure is made a defect unnamed. Write what each line says instead (${notRead}):`,
        `err: apps/y/src/Screen.screen.tsx:1  ${words}`,
        `err: packages/x/src/a.ts:2  ${words}`,
        `err: packages/x/src/a.ts:4  ${words}`,
        `err: packages/x/src/a.ts:6  ${words}`
      ])
    })
  )

  describe("the ledger", () => {
    const held: Tree = {
      [orDieLedger]: json({ "packages/x/src/a.ts": 3 }),
      "packages/x/src/a.ts": orDieSource
    }

    it.effect(
      "passes a listed file that holds its number, and says how many files the ledger still lists",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(held, inRepository)
        expect(printed(report)).toEqual([
          `out: or-die:check OK  no new failure made a defect unnamed: ${orDieLedger} still lists 1 file that holds one, each at its number (${notRead})`
        ])
      })
    )

    it.effect(
      "refuses a listed file that gains a place, and a new file the ledger does not list",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          held,
          inRepositoryAfter({
            "packages/x/src/a.ts": `${orDieSource}export const d = Effect.orDie(write)\n`,
            "packages/x/src/new.ts": "export const v = read.pipe(Effect.orDie)\n"
          })
        )
        expect(report.failed).toBe(true)
        expect(places(report)).toEqual([
          refused,
          // In the order the law is given the files: the one main does not hold comes first.
          "err: packages/x/src/new.ts:1",
          "err: packages/x/src/a.ts",
          "err: packages/x/src/a.ts:2",
          "err: packages/x/src/a.ts:4",
          "err: packages/x/src/a.ts:6",
          "err: packages/x/src/a.ts:7"
        ])
      })
    )

    it.effect(
      "asks for a number lowered when a listed file loses a place",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          held,
          inRepositoryAfter({ "packages/x/src/a.ts": "export const a = Effect.orDie(read)\n" })
        )
        expect(printed(report)).toEqual([
          `err: or-die:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`,
          `err: packages/x/src/a.ts  breaks the rule in 1 places, fewer than the 3 ${orDieLedger} holds it to: lower its number to 1`
        ])
      })
    )
  })
})
