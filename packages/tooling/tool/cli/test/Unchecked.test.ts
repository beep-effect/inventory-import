/**
 * The law for unchecked values: each place outside a schema's decode at its file and line with its exact sentence, the
 * allowed form (inside the `decode` of `S.decodeTo`, `S.decode` or a `SchemaTransformation`), what is not read (tests,
 * the kit's hashed files, a word in a comment or a string), and the ledger that only shrinks.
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
import { UncheckedFinding, unchecked, uncheckedLedger } from "../src/commands/Laws/Unchecked.check.ts"
import { readUnchecked } from "../src/commands/Laws/internal/uncheckedCode.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, onMain, printed } from "./support/tree.ts"

// git answers "every file git would commit", and the ledger is compared with main: main holds what `inTree` wrote
// (an empty ledger unless the tree has one), and `after` is the branch's change.
const inRepositoryAfter = Effect.fn("inRepositoryAfter")(function* (
  after: Tree
): Effect.fn.Return<Report, RepoError, Repo> {
  const repo = yield* Repo
  const here = (path: string) => repo.join(repo.root, path)
  if (!(yield* repo.exists(here(uncheckedLedger)))) yield* repo.write(here(uncheckedLedger), json({}))
  yield* onMain()
  yield* Effect.forEach(R.toEntries(after), ([file, text]) => repo.write(here(file), text), {
    concurrency: 1,
    discard: true
  })
  const found = yield* unchecked()
  return render(UncheckedFinding.uncheckedSentence)(found)
})

const inRepository = inRepositoryAfter({})

/** Each printed line up to its place: the stream and the file, with its line where there is one. */
const places = (report: Report) =>
  A.map(printed(report), (line) => O.getOrElse(A.head(Str.split("  ")(line)), () => line))

const notRead =
  "apps/ and packages/ and scratchpad/ are read but tests and the kit's hashed files; the files in ledgers/unchecked.json are listed"

const clean = `out: unchecked:check OK  no constructor's checks are turned off outside a schema's decode (${notRead})`

const refused = "err: unchecked:check FAIL"

const words =
  "a constructor's checks turned off outside a schema's decode (disableChecks): decode the data through the schema (S.decodeEffect(X)) and handle its refusal, or build it with X.make({ … }) and its checks on; the unchecked constructor stays only inside the decode of S.decodeTo or a SchemaTransformation, on a value just decoded; see docs/standards/schema-first.md, SF-11"

/** Source that builds two values unchecked, one through an options object written apart. */
const uncheckedSource = `import * as S from "effect/Schema"
export const a = Item.make({ sku }, { disableChecks: true })
const unchecked = { disableChecks: true }
export const b = Item.make({ sku }, unchecked)
export const c = Item.make({ sku }, { "disableChecks": false })
`

/** Source that builds a value unchecked only inside a schema's decode, and names the word only in words. */
const decodingSource = `import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
// Item.make(row, { disableChecks: true }) in a comment is no place.
export const said = "{ disableChecks: true }"
export const FromRow = S.Struct(Item.fields).pipe(
  S.decodeTo(S.toType(Item), {
    decode: SchemaGetter.transform((row) => Item.make(row, { disableChecks: true })),
    encode: SchemaGetter.forbiddenEncoding
  })
)
export const Same = Item.pipe(
  S.decode({
    decode: SchemaGetter.transform((item) => Item.make(item, { disableChecks: true })),
    encode: SchemaGetter.passthrough()
  })
)
export const Through = SchemaTransformation.transform({
  decode: (row) => Item.make(row, { disableChecks: true }),
  encode: (item) => item
})
`

describe("laws unchecked", () => {
  it("reads each place from the syntax tree, outside a decode, never from a comment or a string", () => {
    const at = (source: string) => readUnchecked({ file: "packages/x/src/a.ts", source }).found
    expect(at(uncheckedSource)).toEqual([2, 3, 5])
    expect(at(decodingSource)).toEqual([])
    // The encode side, or a decode under another call, is no decode.
    expect(
      at(`export const E = S.decodeTo(To, {
  decode: SchemaGetter.passthrough(),
  encode: SchemaGetter.transform((v) => Row.make(v, { disableChecks: true }))
})
export const O = other.pipe({ decode: () => Item.make(v, { disableChecks: true }) })
`)
    ).toEqual([3, 5])
  })

  it("passes a make of the encoded side, a draft, and nothing else of its shape", () => {
    const at = (source: string) => readUnchecked({ file: "packages/x/src/a.ts", source }).found
    expect(
      at(`export const opening = S.toEncoded(schema).make(initial, { disableChecks: true })
export const wrapped = (S.toEncoded(schema)).make(initial, { disableChecks: true })
`)
    ).toEqual([])
    // A class's or a struct's make, the typed side's, another receiver's toEncoded, or another method, is still a place.
    expect(
      at(`export const a = Item.make(v, { disableChecks: true })
export const b = S.Struct(fields).make(v, { disableChecks: true })
export const c = S.toType(schema).make(v, { disableChecks: true })
export const d = other.toEncoded(schema).make(v, { disableChecks: true })
export const e = S.toEncoded(schema).makeUnsafe(v, { disableChecks: true })
export const f = S.toEncoded(Item.make(v, { disableChecks: true })).make(w)
`)
    ).toEqual([1, 2, 3, 4, 5, 6])
  })

  it.effect(
    "passes a tree whose unchecked constructors are all inside a schema's decode",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree({ "packages/x/src/a.ts": decodingSource }, inRepository)
      expect(report.failed).toBe(false)
      expect(printed(report)).toEqual([clean])
    })
  )

  it.effect(
    "refuses each place in source, in apps/ and packages/, and reads no test",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "packages/x/src/a.ts": uncheckedSource,
          "apps/y/src/Screen.screen.tsx": "export const v = Row.make(r, { disableChecks: true })\n",
          "packages/x/test/a.test.ts": "export const v = Row.make(r, { disableChecks: true })\n",
          "packages/x/test/support/rows.ts": "export const v = Row.make(r, { disableChecks: true })\n",
          "packages/x/src/b.spec.ts": "export const v = Row.make(r, { disableChecks: true })\n",
          "tools/src/a.ts": "export const v = Row.make(r, { disableChecks: true })\n",
          "packages/foundation/x/vendor.json": json({ files: [{ path: "src/kit.ts", sha256: "0" }] }),
          "packages/foundation/x/src/kit.ts": "export const v = Row.make(r, { disableChecks: true })\n"
        },
        inRepository
      )
      expect(report.failed).toBe(true)
      expect(printed(report)).toEqual([
        `err: unchecked:check FAIL  a constructor's checks are turned off outside a schema's decode. Write what each line says instead (${notRead}):`,
        `err: apps/y/src/Screen.screen.tsx:1  ${words}`,
        `err: packages/x/src/a.ts:2  ${words}`,
        `err: packages/x/src/a.ts:3  ${words}`,
        `err: packages/x/src/a.ts:5  ${words}`
      ])
    })
  )

  describe("the ledger", () => {
    const held: Tree = {
      [uncheckedLedger]: json({ "packages/x/src/a.ts": 3 }),
      "packages/x/src/a.ts": uncheckedSource
    }

    it.effect(
      "passes a listed file that holds its number, and says how many files the ledger still lists",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(held, inRepository)
        expect(printed(report)).toEqual([
          `out: unchecked:check OK  no new constructor with its checks turned off outside a schema's decode: ${uncheckedLedger} still lists 1 file that holds one, each at its number (${notRead})`
        ])
      })
    )

    it.effect(
      "refuses a listed file that gains a place, and a new file the ledger does not list",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          held,
          inRepositoryAfter({
            "packages/x/src/a.ts": `${uncheckedSource}export const d = Item.make({ sku }, { disableChecks: true })\n`,
            "packages/x/src/new.ts": "export const v = Row.make(r, { disableChecks: true })\n"
          })
        )
        expect(report.failed).toBe(true)
        expect(places(report)).toEqual([
          refused,
          // In the order the law is given the files: the one main does not hold comes first.
          "err: packages/x/src/new.ts:1",
          "err: packages/x/src/a.ts",
          "err: packages/x/src/a.ts:2",
          "err: packages/x/src/a.ts:3",
          "err: packages/x/src/a.ts:5",
          "err: packages/x/src/a.ts:6"
        ])
      })
    )

    it.effect(
      "asks for a number lowered when a listed file loses a place",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          held,
          inRepositoryAfter({ "packages/x/src/a.ts": "export const a = Item.make({ sku }, { disableChecks: true })\n" })
        )
        expect(printed(report)).toEqual([
          `err: unchecked:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`,
          `err: packages/x/src/a.ts  breaks the rule in 1 places, fewer than the 3 ${uncheckedLedger} holds it to: lower its number to 1`
        ])
      })
    )
  })
})
