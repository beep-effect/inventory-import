/**
 * The law for PascalCase members: each member that is not PascalCase at its file and line with the word to write,
 * in every construct the law reads; a call marked with why passing, above itself or above what holds it; a mark with
 * no why refused; a word that looks like a third party's refused all the same when it is not marked; what is not read
 * (the vendored ui, a package with a vendor manifest, a call on a namespace the file does not import).
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { Report } from "../src/Report.schema.ts"
import { render } from "../src/Report.schema.ts"
import { LiteralCaseFinding, literalCase } from "../src/commands/Laws/LiteralCase.check.ts"
import { pascalWord, quoted, readLiteralCase } from "../src/commands/Laws/internal/literalCaseCode.ts"
import { inTree, json, onMain, printed } from "./support/tree.ts"

// git answers "every file git would commit": the tree is made a repository first.
const inRepository = Effect.fn("inRepository")(function* (): Effect.fn.Return<Report, RepoError, Repo> {
  yield* onMain()
  const found = yield* literalCase()
  return render(LiteralCaseFinding.literalCaseSentence)(found)
})

/** Each printed line up to its place: the stream and the file, with its line where there is one. */
const places = (report: Report) =>
  A.map(printed(report), (line) => O.getOrElse(A.head(Str.split("  ")(line)), () => line))

/** What one source gives: each member with its word, by line. */
const membersIn = (source: string) =>
  A.map(readLiteralCase({ file: "packages/x/src/a.ts", source }).found, ({ line, member, word }) => ({
    line,
    member,
    word
  }))

const imports = `import * as Data from "effect/Data"
import * as S from "effect/Schema"
import { LiteralKit } from "@beep/schema/LiteralKit"
`

const notRead =
  "apps/ and packages/ and scratchpad/ are read, tests included, but the vendored ui components and hooks, the packages with a vendor.json and the kit's hashed files"

const clean = `out: literal-case:check OK  every literal member and tag is PascalCase or marked with why (${notRead})`

const refused = "err: literal-case:check FAIL"

const atWords = ({ member, word }: { readonly member: string; readonly word: string }) =>
  `${quoted(member)} is not PascalCase: write ${word} (an acronym as one word), and rename every place that reads it; a word a third party defines or reads as written, or one a decision keeps, keeps its spelling with // literal-case: <why> on the line above the call; see docs/standards/schema-first.md, SF-12`

describe("laws literal-case", () => {
  it("refuses sign-in and says to write SignIn", () => {
    expect(membersIn(`${imports}export const ShownForm = LiteralKit(["sign-in", "SignUp"])\n`)).toEqual([
      { line: 4, member: "sign-in", word: "SignIn" }
    ])
  })

  it("reads each construct, each member at its own line", () => {
    const source = `${imports}export const Kit = LiteralKit([
  "kit-word",
  "Kept"
])
export const Many = S.Literals(["many_word", 3, true])
export const One = S.Literal("one")
export const Tagged = S.Struct({ _tag: S.tag("tagWord") })
export const Struct = S.TaggedStruct("struct", { a: S.String })
export class Klass extends S.TaggedClass<Klass>()("klass", { a: S.String }) {}
export class Fault extends S.TaggedError<Fault>()("fault", { a: S.String }) {}
export class Faulty extends S.TaggedErrorClass<Faulty>()("faulty", { a: S.String }) {}
export class Plain extends Data.TaggedError("plain")<{}> {}
export class Value extends Data.TaggedClass("value")<{}> {}
export type Cases = Data.TaggedEnum<{
  readonly named: {}
  readonly "quoted-key": {}
  readonly Fine: {}
}>
`
    expect(membersIn(source)).toEqual([
      { line: 5, member: "kit-word", word: "KitWord" },
      { line: 8, member: "many_word", word: "ManyWord" },
      { line: 9, member: "one", word: "One" },
      { line: 10, member: "tagWord", word: "TagWord" },
      { line: 11, member: "struct", word: "Struct" },
      { line: 12, member: "klass", word: "Klass" },
      { line: 13, member: "fault", word: "Fault" },
      { line: 14, member: "faulty", word: "Faulty" },
      { line: 15, member: "plain", word: "Plain" },
      { line: 16, member: "value", word: "Value" },
      { line: 18, member: "named", word: "Named" },
      { line: 19, member: "quoted-key", word: "QuotedKey" }
    ])
  })

  it("casts each word of a member as one, an acronym too", () => {
    expect(A.map(["sign-in", "taken_back", "takenBack", "HTTPError", "csv", "text/csv", "a.b c"], pascalWord)).toEqual([
      "SignIn",
      "TakenBack",
      "TakenBack",
      "HttpError",
      "Csv",
      "TextCsv",
      "ABC"
    ])
  })

  it("refuses an acronym in capitals, and passes one cased as one word or a single capital", () => {
    const source = `${imports}export const Kit = LiteralKit(["CSV", "XLSX", "HTTPError", "LF", "Csv", "HttpError", "M", "AToZ", "Step2"])\n`
    expect(membersIn(source)).toEqual([
      { line: 4, member: "CSV", word: "Csv" },
      { line: 4, member: "XLSX", word: "Xlsx" },
      { line: 4, member: "HTTPError", word: "HttpError" },
      { line: 4, member: "LF", word: "Lf" }
    ])
  })

  it("reads each key of an S.TaggedUnion, named or quoted, and the tag of S.tagDefaultOmit", () => {
    const source = `${imports}export const Write = S.TaggedUnion({
  "sign-in": {},
  signUp: {},
  Fine: {},
  [computed]: {},
  ...spread
})
export const Omitted = S.Struct({ _tag: S.tagDefaultOmit("omitted") })
`
    expect(membersIn(source)).toEqual([
      { line: 5, member: "sign-in", word: "SignIn" },
      { line: 6, member: "signUp", word: "SignUp" },
      { line: 11, member: "omitted", word: "Omitted" }
    ])
  })

  it("passes PascalCase, the empty string, a string the law does not read, and a computed member", () => {
    const source = `${imports}export const Kit = LiteralKit(["", "SignIn", "HttpError", "Csv2"])
export const said = "sign-in"
export const Words = LiteralKit([first, ...Other.literals, \`\${prefix}-x\`])
export const Fields = S.Struct({ "sign-in": S.String })
`
    expect(membersIn(source)).toEqual([])
  })

  it("knows S, Data and LiteralKit by the file's imports, under any local name", () => {
    const named = `import * as Schema from "effect/Schema"
import { LiteralKit as Kit } from "@beep/schema/LiteralKit"
export const A = Schema.Literal("a")
export const B = Kit(["b"])
`
    expect(A.map(membersIn(named), ({ member }) => member)).toEqual(["a", "b"])
    // Not imported as the law reads it: another namespace, or a kit from elsewhere.
    const elsewhere = `import * as S from "./mine.ts"
import { LiteralKit } from "./kit.ts"
export const A = S.Literal("a")
export const B = LiteralKit(["b"])
export const C = Data.TaggedError("c")
`
    expect(membersIn(elsewhere)).toEqual([])
  })

  it("passes a call marked with why above it, or above the statement, property or array element that holds it", () => {
    const source = `${imports}// literal-case: the DOM (HTMLInputElement.autocomplete)
const Autocomplete = LiteralKit(["email", "current-password"])
export const Fields = S.Struct({
  // literal-case: Better Auth's role
  role: S.Literals(["admin", "member"]),
  // literal-case: an HTTP method
  method: S.Literal("get")
})
export const Either = S.Union([
  // literal-case: a MIME type
  S.Literal("text/csv"),
  S.Literal("unmarked")
])
`
    expect(membersIn(source)).toEqual([{ line: 15, member: "unmarked", word: "Unmarked" }])
  })

  it("keeps one call for a mark: never a call inside the call, a field of the statement, or a second call on its line", () => {
    const source = `${imports}// literal-case: an HTTP method
export class Req extends S.TaggedClass<Req>()("get", { status: S.Literals(["not-found"]) }) {}
// literal-case: the DOM
export const Fields = S.Struct({
  kind: S.Literals(["raw-material"])
})
// literal-case: the DOM
export const make = () => S.Struct({ a: S.Literal("one"), b: S.Literal("two") })
// literal-case: an HTTP method
export class Outer extends S.TaggedClass<Outer>()("post", {
  nested: S.Struct({ _tag: S.tag("ours") })
}) {}
`
    expect(membersIn(source)).toEqual([
      { line: 5, member: "not-found", word: "NotFound" },
      { line: 8, member: "raw-material", word: "RawMaterial" },
      { line: 11, member: "two", word: "Two" },
      { line: 14, member: "ours", word: "Ours" }
    ])
  })

  it("keeps no call for a mark that is not directly above it", () => {
    const source = `${imports}// literal-case: the DOM

const Autocomplete = LiteralKit(["email"])
`
    expect(A.map(membersIn(source), ({ member }) => member)).toEqual(["email"])
  })

  it("refuses a word a third party seems to define when it carries no mark", () => {
    const source = `${imports}export const Mime = LiteralKit(["text/csv", "application/json"])
export const Method = S.Literal("get")
`
    expect(membersIn(source)).toEqual([
      { line: 4, member: "text/csv", word: "TextCsv" },
      { line: 4, member: "application/json", word: "ApplicationJson" },
      { line: 5, member: "get", word: "Get" }
    ])
  })

  it("refuses a mark with no why, which keeps nothing", () => {
    const source = `${imports}//   literal-case:
export const Mime = LiteralKit(["text/csv"])
`
    const read = readLiteralCase({ file: "packages/x/src/a.ts", source })
    expect(read.emptyMarks).toEqual([4])
    expect(A.map(read.found, ({ member }) => member)).toEqual(["text/csv"])
  })

  it.effect(
    "passes a tree whose members are PascalCase or marked",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "packages/x/src/a.ts": `${imports}export const ShownForm = LiteralKit(["SignIn", "SignUp"])\n// literal-case: the DOM\nexport const Autocomplete = LiteralKit(["email"])\n`
        },
        inRepository()
      )
      expect(report.failed).toBe(false)
      expect(printed(report)).toEqual([clean])
    })
  )

  it.effect(
    "refuses each member in apps/ and packages/, tests included, with its word, and leaves out what it does not read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const kitWord = `${imports}export const K = LiteralKit(["sign-in"])\n`
      const report = yield* inTree(
        {
          "packages/x/src/a.ts": `${imports}export const ShownForm = LiteralKit(["sign-in", "SignUp"])\n//literal-case:\n`,
          "apps/y/test/a.test.ts": `${imports}export const T = S.Literal("in-test")\n`,
          "tools/src/a.ts": kitWord,
          "packages/foundation/ui-system/ui/src/components/button.tsx": kitWord,
          "packages/foundation/modeling/kit/vendor.json": json({ files: [] }),
          "packages/foundation/modeling/kit/src/local.ts": kitWord,
          "packages/foundation/z/vendor.json": json({ files: [{ path: "src/kit.ts", sha256: "0" }] }),
          "packages/foundation/z/src/kit.ts": kitWord,
          "packages/x/src/odd.ts": `${imports}export const Odd = LiteralKit(["/"])\n`
        },
        inRepository()
      )
      expect(report.failed).toBe(true)
      expect(places(report)).toEqual([
        refused,
        "err: apps/y/test/a.test.ts:4",
        "err: packages/x/src/a.ts:4",
        "err: packages/x/src/a.ts:5",
        "err: packages/x/src/odd.ts:4"
      ])
      expect(printed(report)).toContain(`err: packages/x/src/a.ts:4  ${atWords({ member: "sign-in", word: "SignIn" })}`)
      expect(printed(report)).toContain(
        'err: packages/x/src/a.ts:5  a literal-case mark says no why: write why the words keep their spelling after "literal-case:" (whose word it is, or the decision that keeps it), or rename them; see docs/standards/schema-first.md, SF-12'
      )
      expect(printed(report)).toContain(
        'err: packages/x/src/odd.ts:4  "/" is not PascalCase, and its letters and digits make no PascalCase word: a word a third party defines or reads as written, or one a decision keeps, keeps its spelling with // literal-case: <why> on the line above the call; otherwise name what it means; see docs/standards/schema-first.md, SF-12'
      )
    })
  )
})
