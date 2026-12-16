/**
 * The words law: a `...Words` value is a table of constants in a `.data.ts` and a `...Sentence` function sits in a
 * `.rules.ts`. Each refused kind at its file and line with its sentence; what passes (a table in a `.data.ts`, a type,
 * an interface or a schema class named `...Words`, a schema or a guard named `...Sentence`, a local, a parameter, a
 * re-export, a name with `Words` in its middle); what is not read (tests, the vendored kit, a package that is no UI);
 * the ledger that only shrinks; and the pilot, read from the repository as it is.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { Report } from "../src/Report.schema.ts"
import { render } from "../src/Report.schema.ts"
import { WordsFinding, words, wordsLedger } from "../src/commands/Laws/Words.check.ts"
import { foundIn } from "../src/commands/Laws/internal/budget.ts"
import { readWords } from "../src/commands/Laws/internal/wordsCode.ts"
import { stoppedIn } from "./support/shapes.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, onMain, printed } from "./support/tree.ts"

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

/** Each place a file holds, as `line name kind`. */
const at = (file: string) => (source: string) =>
  A.map(foundIn(readWords({ file, source })), ({ kind, line, name }) => `${line} ${name} ${kind}`)

/** A web package the law reads, as its workspace declares it. */
const web = "packages/x/web"
const webManifest = json({ name: "@x/web", beep: { family: "context", layer: "web" } })
/** The web package's part of the ledger. */
const webLedger = `${web}/${wordsLedger}`

// git answers "every file git would commit", and the ledger is compared with main: main holds what `inTree` wrote and
// the web package's manifest, and `after` is the branch's change.
const inRepositoryAfter = Effect.fn("inRepositoryAfter")(function* (
  after: Tree
): Effect.fn.Return<Report, RepoError, Repo> {
  const repo = yield* Repo
  const path = (file: string) => repo.join(repo.root, file)
  yield* repo.write(path(`${web}/package.json`), webManifest)
  yield* onMain()
  yield* Effect.forEach(R.toEntries(after), ([file, text]) => repo.write(path(file), text), {
    concurrency: 1,
    discard: true
  })
  const found = yield* words()
  return render(WordsFinding.wordsSentence)(found)
})

const inRepository = inRepositoryAfter({})

/** Each printed line up to its place: the stream and the file, with its line where there is one. */
const places = (report: Report) =>
  A.map(printed(report), (line) => O.getOrElse(A.head(Str.split("  ")(line)), () => line))

const notRead = `UI package source and scratchpad experiment source are read but tests and the kit's vendored folders; the files in ${wordsLedger} are listed`

const clean = `out: words:check OK  every ...Words value is a table in a .data.ts and every ...Sentence function is in a .rules.ts (${notRead})`

const refused = "err: words:check FAIL"

/** A screen with a table of words, and a function named for words: two places. */
const wordyScreen = `import * as Atom from "effect/unstable/reactivity/Atom"
const statusWords = { ready: "Ready", out: "Left out" } as const
export const rowWords = (row: string) => \`Row \${row}\`
`

describe("laws words, read from one file", () => {
  it("passes a table of constants in a .data.ts, however it is written", () => {
    const source = `import * as S from "effect/Schema"
import { ReviewWords } from "./ReviewRegion.schema.ts"
export const plainWords = { ready: "Ready" }
export const constWords = { ready: "Ready", nested: { out: "Left out" } } as const
export const satisfiedWords = { ready: "Ready" } satisfies Record<string, string>
export const typedWords: Readonly<Record<string, string>> = { ready: "Ready" }
export const listWords = ["Ready", "Left out"] as const
export const defaultReviewWords: ReviewWords = ReviewWords.make({})
export const spreadWords = { ...constWords, all: "All" }
`
    expect(at("packages/x/web/src/Review.data.ts")(source)).toEqual([])
  })

  it("refuses a function named ...Words, wherever it is: it builds a sentence", () => {
    const source = `import { dual } from "effect/Function"
export const rowWords = (row: string) => \`Row \${row}\`
export function fieldWords(field: string) { return field }
const expressionWords = function (n: number) { return \`\${n}\` }
export const valueWords: { (a: string): string } = dual(1, (a: string) => a)
`
    const kinds = [
      "2 rowWords FunctionWords",
      "3 fieldWords FunctionWords",
      "4 expressionWords FunctionWords",
      "5 valueWords FunctionWords"
    ]
    expect(at("packages/x/web/src/Rows.rules.ts")(source)).toEqual(kinds)
    // In a .data.ts too: reviewWords is a function beside the table, in ReviewWords.data.ts.
    expect(at("packages/x/web/src/Rows.data.ts")(source)).toEqual(kinds)
  })

  it("refuses a value named ...Words that is no table: an atom, a schema, a decoder, a template, another name", () => {
    const source = `import * as Atom from "effect/unstable/reactivity/Atom"
import * as S from "effect/Schema"
export const ownWords = Atom.make({})
export const lineWords = Atom.make({ needs: "Needs you" })
const FieldWords = S.String.pipe(S.check(S.isNonEmpty()))
const readFieldWords = S.decodeUnknownResult(FieldWords)
export const heldWords = \`Held \${1}\`
export const aliasWords = lineWords
export const { pageWords } = { pageWords: { a: "A" } }
export const actionWords = { run: () => "Run" }
let laterWords
`
    expect(at("packages/x/web/src/Words.data.ts")(source)).toEqual([
      "3 ownWords ValueWords",
      "4 lineWords ValueWords",
      "5 FieldWords ValueWords",
      "6 readFieldWords ValueWords",
      "7 heldWords ValueWords",
      "8 aliasWords ValueWords",
      "9 pageWords ValueWords",
      "10 actionWords ValueWords",
      "11 laterWords ValueWords"
    ])
  })

  it("refuses a table of words outside a .data.ts", () => {
    expect(at("packages/x/web/src/Status.screen.tsx")(wordyScreen)).toEqual([
      "2 statusWords TableOutsideData",
      "3 rowWords FunctionWords"
    ])
    expect(at("packages/x/web/src/Status.rules.ts")('export const statusWords = { ready: "Ready" }\n')).toEqual([
      "1 statusWords TableOutsideData"
    ])
  })

  it("refuses a function named ...Sentence outside a .rules.ts, and passes it in one", () => {
    const source = `import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
export const crashedSentence = (file: string) => \`\${file} could not be read\`
export function heldSentence() { return "Held" }
const boxSentence = dual(2, (a: string, b: string) => a + b)
const loadSentence = Effect.fn("load")(function* () { return "Loaded" })
`
    const kinds = [
      "3 crashedSentence SentenceOutsideRules",
      "4 heldSentence SentenceOutsideRules",
      "5 boxSentence SentenceOutsideRules",
      "6 loadSentence SentenceOutsideRules"
    ]
    expect(at("packages/x/web/src/Upload.atoms.ts")(source)).toEqual(kinds)
    expect(at("packages/x/web/src/internal/format.tsx")(source)).toEqual(kinds)
    expect(at("packages/x/web/src/Upload.rules.ts")(source)).toEqual([])
  })

  it("passes a type, an interface and a schema class named ...Words, and a schema or a guard named ...Sentence", () => {
    const source = `import * as S from "effect/Schema"
export type RefusalWords = { readonly title: string }
export interface Words { readonly ready: string }
export class ReviewWords extends S.Opaque<ReviewWords>()(S.Struct({ ready: S.String })) {}
class SourceWords extends S.Class<SourceWords>("SourceWords")({ rule: S.String }) {}
export declare namespace ReviewWords { export type Encoded = { readonly ready: string } }
const FieldSentence = S.String.check(S.isNonEmpty())
const isFieldSentence = S.is(FieldSentence)
export class FormSentence extends S.Opaque<FormSentence>()(S.Struct({ sentence: S.String })) {}
declare const ambientWords: Record<string, string>
`
    expect(at("packages/x/web/src/Form.ts")(source)).toEqual([])
  })

  it("does not read a local, a parameter, a re-export, a property or a name with Words in its middle", () => {
    const source = `export { importWords } from "./format.tsx"
import { roleWords } from "./internal/roleWords.ts"
export { roleWords }
export const Panel = (props: { readonly words: string; readonly labelWords: string }) => {
  const heldWords = \`\${props.words} held\`
  const inSentence = (label: string) => label
  return heldWords + inSentence(props.labelWords)
}
export function sourceWordsFor(source: string) { return source }
export const rowsWord = (rows: number) => \`\${rows} rows\`
export const sentences = { words: "Words" }
export const table = { headWords: () => "Head" }
`
    expect(at("packages/x/web/src/Panel.component.tsx")(source)).toEqual([])
  })

  it("counts a function with overloads once, at its body", () => {
    const source = `export function rowsWords(rows: number): string
export function rowsWords(rows: ReadonlyArray<string>): string
export function rowsWords(rows: unknown): string { return String(rows) }
`
    expect(at("packages/x/web/src/internal/leftOver.ts")(source)).toEqual(["3 rowsWords FunctionWords"])
  })

  it("names a file it cannot parse, never passing it as clean", () => {
    const read = readWords({ file: "packages/x/web/src/a.ts", source: "const = ;\n" })
    expect(foundIn(read)).toEqual([])
    expect(O.isSome(stoppedIn(read))).toBe(true)
  })
})

describe("laws words, over a repository", () => {
  it.effect(
    "passes word tables in .data.ts and sentences in .rules.ts in UI packages and experiments",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          [`${web}/src/Status.data.ts`]: 'export const statusWords = { ready: "Ready" } as const\n',
          [`${web}/src/Status.rules.ts`]: "export const rowSentence = (row: string) => `Row ${row}`\n",
          "scratchpad/experiments/probe/Status.data.ts": 'export const probeWords = { ready: "Ready" } as const\n',
          "scratchpad/experiments/probe/test/Status.tsx": wordyScreen
        },
        inRepository
      )
      expect(printed(report)).toEqual([clean])
    })
  )

  it.effect(
    "refuses a new place, each with its sentence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const scratch = "scratchpad/experiments/probe/Status.screen.tsx"
      const report = yield* inTree(
        { [`${web}/src/Status.screen.tsx`]: wordyScreen, [scratch]: wordyScreen },
        inRepository
      )
      expect(report.failed).toBe(true)
      expect(printed(report)).toEqual([
        `err: words:check FAIL  a ...Words value is not a table in a .data.ts, or a ...Sentence function is not in a .rules.ts. Write what each line says instead (${notRead}):`,
        `err: ${web}/src/Status.screen.tsx:2  statusWords is a table of words outside a .data.ts: move it to the .data.ts of its module, so every screen's words are set in one kind of file; see docs/ui.md`,
        `err: ${web}/src/Status.screen.tsx:3  rowWords is a function, and a name ending Words is a table of constants: it builds a sentence, so call it rowSentence and put it in a .rules.ts; see docs/ui.md`,
        `err: ${scratch}:2  statusWords is a table of words outside a .data.ts: move it to the .data.ts of its module, so every screen's words are set in one kind of file; see docs/ui.md`,
        `err: ${scratch}:3  rowWords is a function, and a name ending Words is a table of constants: it builds a sentence, so call it rowSentence and put it in a .rules.ts; see docs/ui.md`
      ])
    })
  )

  it.effect(
    "sends a table in a layer that holds no .data.ts to the web package that shows it, and names no .data.ts there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      // The client's layer holds no .data.ts (Kinds.schema.ts), so `laws block-files` would refuse the file the web
      // package's sentence names: the client holds no word tables.
      // decision: 2026-11-30-the-client-holds-no-word-tables
      const client = "packages/x/client"
      const report = yield* inTree(
        {
          [`${client}/package.json`]: json({ name: "@x/client", beep: { family: "web-kit" } }),
          [`${client}/src/SayError.rules.ts`]: `import * as S from "effect/Schema"
export const errorWords = { held: "Held" } as const
export const FieldWords = S.String
`
        },
        inRepository
      )
      expect(printed(report)).toEqual([
        `err: words:check FAIL  a ...Words value is not a table in a .data.ts, or a ...Sentence function is not in a .rules.ts. Write what each line says instead (${notRead}):`,
        `err: ${client}/src/SayError.rules.ts:2  errorWords is a table of words in a package whose layer holds no .data.ts (Kinds.schema.ts, heldBy), so it holds no words for a screen: move the table to the web package that shows them, into the .data.ts of its module; see docs/ui.md`,
        `err: ${client}/src/SayError.rules.ts:3  FieldWords is no table of constants (an atom, a schema, a decoder, a template or another value's name), and a name ending Words is one: name it for what it holds; see docs/ui.md`
      ])
    })
  )

  it("keeps each sentence of a layer that holds .data.ts as it was", () => {
    const said: {
      (tables: boolean): (kind: "TableOutsideData" | "ValueWords") => string
      (kind: "TableOutsideData" | "ValueWords", tables: boolean): string
    } = dual(
      2,
      (kind: "TableOutsideData" | "ValueWords", tables: boolean) =>
        WordsFinding.wordsSentence(WordsFinding.cases.At.make({ place: "a.ts:1", name: "statusWords", kind, tables }))
          .text
    )
    expect(said("TableOutsideData", true)).toContain("move it to the .data.ts of its module")
    expect(said("ValueWords", true)).toContain("or write the table as an object literal in a .data.ts")
    expect(said("TableOutsideData", false)).not.toContain("of its module, so every screen's words")
    expect(said("ValueWords", false)).not.toContain(".data.ts")
  })

  it.effect(
    "says what to write for a value that is no table, and for a sentence outside a .rules.ts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        R.singleton(
          `${web}/src/Upload.atoms.ts`,
          `import * as Atom from "effect/unstable/reactivity/Atom"
export const lineWords = Atom.make({ ready: "Ready" })
export const crashedSentence = (file: string) => file
`
        ),
        inRepository
      )
      expect(printed(report)).toEqual([
        `err: words:check FAIL  a ...Words value is not a table in a .data.ts, or a ...Sentence function is not in a .rules.ts. Write what each line says instead (${notRead}):`,
        `err: ${web}/src/Upload.atoms.ts:2  lineWords is no table of constants (an atom, a schema, a decoder, a template or another value's name), and a name ending Words is one: name it for what it holds, or write the table as an object literal in a .data.ts; see docs/ui.md`,
        `err: ${web}/src/Upload.atoms.ts:3  crashedSentence builds a sentence outside a .rules.ts: move it to the .rules.ts of its module, beside the other functions of the screen; see docs/ui.md`
      ])
    })
  )

  it.effect(
    "does not read tests, the kit's vendored folders, a package's own folder outside src, or a package that is no UI",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          [`${web}/test/Status.test.ts`]: wordyScreen,
          [`${web}/test/support/rows.ts`]: wordyScreen,
          [`${web}/src/Status.test.tsx`]: wordyScreen,
          [`${web}/vitest.config.ts`]: wordyScreen,
          "packages/foundation/ui-system/ui/package.json": json({
            name: "@x/ui",
            beep: { family: "ui-system", layer: "library" }
          }),
          "packages/foundation/ui-system/ui/src/components/button.tsx": wordyScreen,
          "packages/foundation/ui-system/ui/src/hooks/use-words.ts": wordyScreen,
          "packages/x/domain/package.json": json({ name: "@x/domain", beep: { family: "context", layer: "domain" } }),
          "packages/x/domain/src/Rows.rules.ts": wordyScreen,
          "apps/shop/package.json": json({ name: "@x/shop" }),
          "apps/shop/src/web/Root.component.tsx": "export const Root = () => null\n",
          "apps/shop/src/server/words.ts": wordyScreen
        },
        inRepository
      )
      expect(printed(report)).toEqual([clean])
    })
  )

  it.effect(
    "reads an app's src/web, and the kit's own files beside its vendored folders",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "packages/foundation/ui-system/ui/package.json": json({
            name: "@x/ui",
            beep: { family: "ui-system", layer: "library" }
          }),
          "packages/foundation/ui-system/ui/src/AgentRun.component.tsx": wordyScreen,
          "apps/shop/package.json": json({ name: "@x/shop" }),
          "apps/shop/src/web/Jobs.screen.tsx": wordyScreen
        },
        inRepository
      )
      expect(places(report)).toEqual([
        refused,
        "err: apps/shop/src/web/Jobs.screen.tsx:2",
        "err: apps/shop/src/web/Jobs.screen.tsx:3",
        "err: packages/foundation/ui-system/ui/src/AgentRun.component.tsx:2",
        "err: packages/foundation/ui-system/ui/src/AgentRun.component.tsx:3"
      ])
    })
  )

  describe("the ledger", () => {
    const screen = `${web}/src/Status.screen.tsx`
    const atoms = `${web}/src/Upload.atoms.ts`
    const held: Tree = {
      [webLedger]: json({ [screen]: 2, [atoms]: 1 }),
      [screen]: wordyScreen,
      [atoms]: "export const crashedSentence = (file: string) => file\n"
    }
    const listed = `out: words:check OK  no new ...Words value outside a table in a .data.ts and no new ...Sentence function outside a .rules.ts: ${wordsLedger} still lists 2 files that hold one, each at its number (${notRead})`

    it.effect(
      "passes a listed file that holds its number, and says how many files the ledger still lists",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(held, inRepository)
        expect(printed(report)).toEqual([listed])
      })
    )

    it.effect(
      "refuses a listed file that gains a place, and shows its places",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          held,
          inRepositoryAfter(R.singleton(screen, `${wordyScreen}export const tabWords = ["All"]\n`))
        )
        expect(report.failed).toBe(true)
        expect(places(report)).toEqual([
          refused,
          `err: ${screen}`,
          `err: ${screen}:2`,
          `err: ${screen}:3`,
          `err: ${screen}:4`
        ])
        expect(printed(report)).toContain(
          `err: ${screen}  breaks the rule in 3 places, more than the 2 ${wordsLedger} holds it to: a listed file may only lose places. Fix the new ones`
        )
      })
    )

    it.effect(
      "asks for a number lowered when a listed file loses a place, and its line off when it has none",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          held,
          inRepositoryAfter({
            [screen]: "export const rowWords = (row: string) => row\n",
            [atoms]: "export const crashed = (file: string) => file\n"
          })
        )
        expect(printed(report)).toEqual([
          `err: words:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`,
          `err: ${screen}  breaks the rule in 1 places, fewer than the 2 ${wordsLedger} holds it to: lower its number to 1`,
          `err: ${atoms}  is listed in ${wordsLedger} but breaks the rule no more: take its line off`
        ])
      })
    )

    it.effect(
      "refuses a new file, which the ledger does not list",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          held,
          inRepositoryAfter(R.singleton(`${web}/src/Other.screen.tsx`, 'const tabWords = ["All"]\n'))
        )
        expect(places(report)).toEqual([refused, `err: ${web}/src/Other.screen.tsx:1`])
      })
    )

    it.effect(
      "refuses a line added to the ledger, and a number raised above main's",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const other = `${web}/src/Other.screen.tsx`
        const report = yield* inTree(
          held,
          inRepositoryAfter({
            [other]: 'const tabWords = ["All"]\n',
            [atoms]:
              "export const crashedSentence = (file: string) => file\nexport const heldSentence = () => 'Held'\n",
            [webLedger]: json({ [screen]: 2, [atoms]: 2, [other]: 1 })
          })
        )
        expect(report.failed).toBe(true)
        expect(printed(report)).toEqual([
          `err: words:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`,
          `err: ${other}  is in ${webLedger} but not on main: a ledger only loses files. Fix the file instead, or, if its places came from files main lists (a split, or a move git does not see), write its line as { "places": 1, "from": [those files] }`,
          `err: ${atoms}  is held at 2 in ${webLedger}, above the 1 main holds it to: a number only falls`
        ])
      })
    )

    it.effect(
      "refuses a file listed in another package's part",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          { [wordsLedger]: json(R.singleton(screen, 2)), [screen]: wordyScreen },
          inRepository
        )
        expect(printed(report)).toEqual([
          `err: words:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`,
          `err: ${screen}  is in ${wordsLedger} but is a file of another package: move its line to ${webLedger}`
        ])
      })
    )
  })
})

layer(here)("laws words, on the pilot as it is", (it) => {
  it.effect(
    "passes the Notices folder, noticeSentence (renamed from noticeWords by ruling) included, and the kit's PageHeader and Views",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const notices = "packages/catalog/web/src/Notices"
      const listed = yield* repo.run("git", ["ls-files", "--", notices])
      const files = A.appendAll(A.filter(Str.split("\n")(listed.stdout), Str.isNonEmpty), [
        "packages/foundation/ui-system/ui/src/PageHeader.component.tsx",
        "packages/foundation/ui-system/ui/src/Views.component.tsx"
      ])
      expect(A.length(files)).toBeGreaterThan(5)
      const found = yield* Effect.forEach(
        files,
        (file) =>
          Effect.map(repo.text(repo.join(repo.root, file)), (source) =>
            A.map(foundIn(readWords({ file, source })), ({ kind, name }) => `${file} ${name} ${kind}`)
          ),
        { concurrency: 1 }
      )
      expect(A.flatten(found)).toEqual([])
    })
  )

  it.effect(
    "passes the status words the documents name: defaultReviewWords in its .data.ts; importWords in its .data.ts too",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const read = (file: string) =>
        Effect.map(repo.text(repo.join(repo.root, file)), (source) =>
          A.map(foundIn(readWords({ file, source })), ({ name }) => name)
        )
      const review = yield* read("packages/review/src/Region/ReviewWords.data.ts")
      expect(review).not.toContain("defaultReviewWords")
      const imports = yield* read("packages/catalog/web/src/Import/ImportWords.data.ts")
      expect(imports).not.toContain("importWords")
    })
  )
})
