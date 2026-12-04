/**
 * The law for unions: each place at its file and line with its exact sentence (a `switch`, a discriminator compared by
 * hand with a word some schema declares, an `S.Union` of structs left open), what passes (a `switch` on `_tag`, a word
 * no schema declares, a union closed by `S.toTaggedUnion`), what is not read (tests, the vendored ui, the kit's hashed
 * files), and the ledger that only shrinks.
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
import { unions, unionsFiles, unionsLedger, unionsSentence } from "../src/commands/Laws/Unions.check.ts"
import { readUnions } from "../src/commands/Laws/internal/unionsCode.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, onMain, printed } from "./support/tree.ts"

// git answers "every file git would commit", and the ledger is compared with main: main holds what `inTree` wrote
// (an empty ledger unless the tree has one), and `after` is the branch's change.
const branchWith = Effect.fn("branchWith")(function* (after: Tree): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const here = (path: string) => repo.join(repo.root, path)
  if (!(yield* repo.exists(here(unionsLedger)))) yield* repo.write(here(unionsLedger), json({}))
  yield* onMain()
  yield* Effect.forEach(R.toEntries(after), ([file, text]) => repo.write(here(file), text), {
    concurrency: 1,
    discard: true
  })
})

const inRepositoryAfter = Effect.fn("inRepositoryAfter")(function* (
  after: Tree
): Effect.fn.Return<Report, RepoError, Repo> {
  yield* branchWith(after)
  const found = yield* unions()
  return render(unionsSentence)(found)
})

/** The law on the files named after the branch's change, as `hook shapes` asks it of the file an edit wrote. */
const onFilesAfter = Effect.fn("onFilesAfter")(function* (input: {
  readonly after: Tree
  readonly files: ReadonlyArray<string>
}): Effect.fn.Return<Report, RepoError, Repo> {
  yield* branchWith(input.after)
  const found = yield* unionsFiles(input.files)
  return render(unionsSentence)(found)
})

const inRepository = inRepositoryAfter({})

/** Each printed line up to its place: the stream and the file, with its line where there is one. */
const places = (report: Report) =>
  A.map(printed(report), (line) => O.getOrElse(A.head(Str.split("  ")(line)), () => line))

const notRead =
  "apps/ and packages/ are read but tests, the vendored ui components and hooks and the kit's hashed files; the files in ledgers/unions.json are listed"

const clean = `out: unions:check OK  no union is told apart by hand or left open (${notRead})`

const refused = "err: unions:check FAIL"

const switchWords =
  "a switch statement: tell the cases with the union's .match (or a LiteralKit's .match), which names each case and is checked for all of them; see docs/standards/schema-first.md, SF-6"
const compareWords =
  "a discriminator compared by hand with a word: write the union's .match, .matchOrElse, .guards.<case>(x) or .isAnyOf([...])(x), or a LiteralKit's .is.<word>(x); see docs/standards/schema-first.md, SF-6"
const unionWords =
  'an S.Union of structs with no S.toTaggedUnion: close it with .pipe(S.toTaggedUnion("<tag>")) so it has .match, .guards and .cases; see docs/standards/schema-first.md, SF-6'

/** A schema that declares the words `Open` and `Done`. */
const declaring = `import * as S from "effect/Schema"
import { LiteralKit } from "@beep/schema/LiteralKit"
export const Status = LiteralKit(["Open", "Done"])
export const Moved = S.TaggedStruct("Moved", { to: S.String })
`

/** Source with one place of each form, and a word no schema declares. */
const byHand = `import * as S from "effect/Schema"
export const a = (x: Row) => x.status === "Open"
export const b = (x: Row) => "Done" !== x?.kind
switch (row.kind) {
  case "Open":
    break
}
export const U = S.Union([S.Struct({ kind: S.Literal("A") }), ImportedRow])
export const node = (n: Node) => n.type === "Identifier"
`

/** Source that tells its unions apart through the schemas, and closes its unions. */
const throughSchemas = `import * as S from "effect/Schema"
class Item extends S.Class<Item>("Item")({ sku: S.String }) {}
const Other = S.Struct({ kind: S.Literal("Other") })
export const U = S.Union([Item, Other]).pipe(S.toTaggedUnion("kind"))
export const V = S.toTaggedUnion("kind")(S.Union([Item, Other]))
export const W = S.Union([S.String, S.Number])
switch (event._tag) {
  case "Done":
    break
}
// x.status === "Open" in a comment is no place.
export const said = 'x.status === "Open"'
`

describe("laws unions", () => {
  it("allows one struct alongside a string and still checks multiple struct cases", () => {
    const source = `const Piece = S.Struct({ prefix: S.String })
const Text = S.Union([S.String, Piece])
const Open = S.Union([S.String, Piece, OtherPiece])`
    expect(
      A.map(readUnions({ file: "packages/x/src/text.ts", source }).found, ({ line, form }) => [line, form])
    ).toEqual([[3, "Union"]])
  })

  it("reads each form from the syntax tree, with the word compared and the words the file declares", () => {
    const read = readUnions({ file: "packages/x/src/a.ts", source: byHand })
    expect(A.map(read.found, ({ line, form }) => [line, form])).toEqual([
      [2, "Compare"],
      [3, "Compare"],
      [4, "Switch"],
      [8, "Union"],
      [9, "Compare"]
    ])
    expect(A.map(read.found, ({ words }) => words)).toEqual([["Open"], ["Done"], ["Open"], [], ["Identifier"]])
    expect(read.declared).toEqual(["A"])
    expect(readUnions({ file: "packages/x/src/s.ts", source: declaring }).declared).toEqual(["Done", "Moved", "Open"])
    expect(readUnions({ file: "packages/x/src/b.ts", source: throughSchemas }).found).toEqual([])
  })

  it.effect(
    "passes a tree that tells its unions apart through the schemas",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree({ "packages/x/src/a.ts": throughSchemas }, inRepository)
      expect(report.failed).toBe(false)
      expect(printed(report)).toEqual([clean])
    })
  )

  it.effect(
    "refuses each place in source, a word declared in another package's schema too, and reads no test",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "packages/x/src/Status.schema.ts": declaring,
          "packages/x/src/a.ts": byHand,
          "apps/y/src/Screen.screen.tsx": 'export const v = (r: Row) => r.kind === "Moved"\n',
          "packages/x/test/a.test.ts": 'export const v = (r: Row) => r.kind === "Moved"\n',
          "packages/x/src/b.spec.ts": 'export const v = (r: Row) => r.kind === "Moved"\n',
          "tools/src/a.ts": 'export const v = (r: Row) => r.kind === "Moved"\n',
          "packages/foundation/x/vendor.json": json({ files: [{ path: "src/kit.ts", sha256: "0" }] }),
          "packages/foundation/x/src/kit.ts": 'export const v = (r: Row) => r.kind === "Moved"\n'
        },
        inRepository
      )
      expect(report.failed).toBe(true)
      expect(printed(report)).toEqual([
        `err: unions:check FAIL  a union is told apart by hand or left open. Write what each line says instead (${notRead}):`,
        `err: apps/y/src/Screen.screen.tsx:1  ${compareWords}`,
        `err: packages/x/src/a.ts:2  ${compareWords}`,
        `err: packages/x/src/a.ts:3  ${compareWords}`,
        `err: packages/x/src/a.ts:4  ${switchWords}`,
        `err: packages/x/src/a.ts:8  ${unionWords}`
      ])
    })
  )

  describe("the ledger", () => {
    const held: Tree = {
      [unionsLedger]: json({ "packages/x/src/a.ts": 4 }),
      "packages/x/src/Status.schema.ts": declaring,
      "packages/x/src/a.ts": byHand
    }

    it.effect(
      "passes a listed file that holds its number, and says how many files the ledger still lists",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(held, inRepository)
        expect(printed(report)).toEqual([
          `out: unions:check OK  no new union told apart by hand or left open: ${unionsLedger} still lists 1 file that holds one, each at its number (${notRead})`
        ])
      })
    )

    it.effect(
      "refuses a listed file that gains a place, and a new file the ledger does not list",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          held,
          inRepositoryAfter({
            "packages/x/src/a.ts": `${byHand}export const c = (x: Row) => x.mode !== "Done"\n`,
            "packages/x/src/new.ts": "switch (x) {}\n"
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
          "err: packages/x/src/a.ts:4",
          "err: packages/x/src/a.ts:8",
          "err: packages/x/src/a.ts:10"
        ])
      })
    )

    it.effect(
      "asks for a number lowered when a listed file loses a place",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          held,
          inRepositoryAfter({ "packages/x/src/a.ts": 'export const a = (x: Row) => x.status === "Open"\n' })
        )
        expect(printed(report)).toEqual([
          `err: unions:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`,
          `err: packages/x/src/a.ts  breaks the rule in 1 places, fewer than the 4 ${unionsLedger} holds it to: lower its number to 1`
        ])
      })
    )
  })

  describe("on the file an edit wrote (hook shapes)", () => {
    const held: Tree = {
      [unionsLedger]: json({ "packages/x/src/a.ts": 4 }),
      "packages/x/src/Status.schema.ts": declaring,
      "packages/x/src/a.ts": byHand
    }
    const listedOne = `out: unions:check OK  no new union told apart by hand or left open: ${unionsLedger} still lists 1 file that holds one, each at its number (${notRead})`

    it.effect(
      "passes a listed file at its number and one that fell, which its commit takes off the ledger",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const holds = yield* inTree(held, onFilesAfter({ after: {}, files: ["packages/x/src/a.ts"] }))
        const fell = yield* inTree(
          held,
          onFilesAfter({
            after: { "packages/x/src/a.ts": 'export const a = (x: Row) => x.status === "Open"\n' },
            files: ["packages/x/src/a.ts"]
          })
        )
        expect(printed(holds)).toEqual([listedOne])
        expect(printed(fell)).toEqual([listedOne])
      })
    )

    it.effect(
      "refuses a new file's place and a listed file that grew, and reads only the files named",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const after: Tree = {
          "packages/x/src/a.ts": `${byHand}export const c = (x: Row) => x.mode !== "Done"\n`,
          "packages/x/src/new.ts": "switch (x) {}\n"
        }
        const added = yield* inTree(held, onFilesAfter({ after, files: ["packages/x/src/new.ts"] }))
        const grew = yield* inTree(held, onFilesAfter({ after, files: ["packages/x/src/a.ts"] }))
        expect(added.failed).toBe(true)
        expect(printed(added)).toEqual([
          `err: unions:check FAIL  a union is told apart by hand or left open. Write what each line says instead (${notRead}):`,
          `err: packages/x/src/new.ts:1  ${switchWords}`
        ])
        expect(places(grew)).toEqual([
          refused,
          "err: packages/x/src/a.ts",
          "err: packages/x/src/a.ts:2",
          "err: packages/x/src/a.ts:3",
          "err: packages/x/src/a.ts:4",
          "err: packages/x/src/a.ts:8",
          "err: packages/x/src/a.ts:10"
        ])
      })
    )

    it.effect(
      "refuses a word some schema declares, and passes one no schema declares, a test and a file outside apps/ and packages/",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const compared = 'export const v = (r: Row) => r.kind === "Moved"\n'
        const after: Tree = {
          "packages/x/src/Status.schema.ts": declaring,
          "packages/x/src/declared.ts": compared,
          "packages/x/src/node.ts": 'export const v = (n: Node) => n.type === "Identifier"\n',
          "packages/x/test/a.test.ts": compared,
          "tools/src/a.ts": compared
        }
        const declared = yield* inTree({}, onFilesAfter({ after, files: ["packages/x/src/declared.ts"] }))
        const passed = yield* inTree(
          {},
          onFilesAfter({ after, files: ["packages/x/src/node.ts", "packages/x/test/a.test.ts", "tools/src/a.ts"] })
        )
        expect(printed(declared)).toEqual([
          `err: unions:check FAIL  a union is told apart by hand or left open. Write what each line says instead (${notRead}):`,
          `err: packages/x/src/declared.ts:1  ${compareWords}`
        ])
        expect(printed(passed)).toEqual([clean])
      })
    )

    it.effect(
      "keeps a switch only where a schema declares one of its case words, and any switch with a case that is no word",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const after: Tree = {
          "packages/x/src/Status.schema.ts": declaring,
          "packages/x/src/nodes.ts":
            'export const v = (n: Node) => {\n  switch (n.type) {\n    case "Identifier":\n    case "Literal":\n      return 1\n    default:\n      return 0\n  }\n}\n',
          "packages/x/src/kit.ts":
            'export const v = (r: Row) => {\n  switch (r.status) {\n    case "Open":\n      return 1\n    case "Done":\n      return 2\n  }\n}\n',
          "packages/x/src/mixed.ts":
            'export const v = (n: Node) => {\n  switch (n.type) {\n    case "Identifier":\n      return 1\n    case "Done":\n      return 2\n  }\n}\n',
          "packages/x/src/number.ts":
            'export const v = (n: number) => {\n  switch (n) {\n    case 1:\n      return 1\n    case "Identifier":\n      return 2\n  }\n}\n'
        }
        const counted = yield* inTree(
          {},
          onFilesAfter({
            after,
            files: ["packages/x/src/kit.ts", "packages/x/src/mixed.ts", "packages/x/src/number.ts"]
          })
        )
        const passed = yield* inTree({}, onFilesAfter({ after, files: ["packages/x/src/nodes.ts"] }))
        expect(printed(counted)).toEqual([
          `err: unions:check FAIL  a union is told apart by hand or left open. Write what each line says instead (${notRead}):`,
          `err: packages/x/src/kit.ts:2  ${switchWords}`,
          `err: packages/x/src/mixed.ts:2  ${switchWords}`,
          `err: packages/x/src/number.ts:2  ${switchWords}`
        ])
        expect(printed(passed)).toEqual([clean])
      })
    )
  })
})
