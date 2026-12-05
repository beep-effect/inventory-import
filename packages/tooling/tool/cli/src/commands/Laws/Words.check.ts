/**
 * `...Words` is a table of constants in a `.data.ts` file; a function that builds a sentence is named `...Sentence`
 * and sits in a `.rules.ts` file; the law reads values only. A screen's words are then found in one kind of file,
 * and a name says whether it is a table to read or a function to call. A layer that holds no `.data.ts` holds no
 * table of words: in the client a table is told to move to the web package that shows it (the client holds no word
 * tables), so this law never names a file `laws block-files` refuses. The law reads the house
 * source of every UI
 * package (`internal/uiPackages.ts`): each package's `src/`, the app's `src/web/`, never a test and never the kit's
 * vendored folders. What it reads in a file, and what that reading leaves out, is in `internal/wordsCode.ts`.
 *
 * **Details**
 *
 * `ledgers/words.json` (in each package) names the files that break the rule today, each with how many names, which only
 * falls (`internal/ledger.ts`, compared with the ledger where the branch left main); a file not listed is refused for
 * its first place. A file's line comes off in the commit that fixes it.
 *
 * "Every file git would commit" is git's answer, so this asks git, and fails when git does not answer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { kinds } from "./Kinds.schema.ts"
import { LawRead, Unread } from "./internal/budget.ts"
import { isTest } from "./internal/idiomsCode.ts"
import type { Ledger } from "./internal/ledger.ts"
import {
  Standing,
  ledgerAgainst,
  ledgerFiles,
  ledgerShard,
  readLedger,
  standingOf,
  standingWords
} from "./internal/ledger.ts"
import { codeFiles, ledgerLawCases, standingFindingFields, unreadFindingCase } from "./internal/listed.ts"
import type { UiPackage } from "./internal/uiPackages.ts"
import { isUiFile, uiPackages } from "./internal/uiPackages.ts"
import { WordsKind, readWords } from "./internal/wordsCode.ts"

/**
 * The ledger's file, from the root.
 *
 * @category constants
 */
export const wordsLedger = ledgerShard("words")

/** The rule's home, from the root: every sentence points to it. */
const standard = "docs/ui.md"

/**
 * Every ...Words value is a table in a .data.ts and every ...Sentence function is in a .rules.ts, or a refusal and each place
 *
 * **Details**
 *
 * What `laws words` finds: nothing; a refusal and each place, with its name and kind; a listed file whose number
 * moved; what the ledger says; and a file it could not read.
 *
 * @category models
 */
export const WordsFinding = S.TaggedUnion({
  Clean: {
    listed: S.Int.pipe(
      S.annotateKey({ description: "How many files the ledger still lists, each holding its number of places" })
    )
  },
  ...ledgerLawCases,
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" })),
    name: S.String.pipe(S.annotateKey({ description: "The name declared there, ending Words or Sentence" })),
    kind: WordsKind.pipe(S.annotateKey({ description: "What the name breaks" })),
    tables: S.Boolean.pipe(
      S.annotateKey({
        description: "Whether the file's layer may hold a table of words: a .data.ts, as the registry's data kind says"
      })
    )
  },
  Standing: {
    file: S.String.pipe(S.annotateKey({ description: "A listed file whose number of places moved" })),
    standing: Standing.pipe(S.annotateKey({ description: "How its number stands against the ledger's" })),
    ...standingFindingFields()
  },
  Unread: unreadFindingCase()
}).pipe(
  $I.annotate("WordsFinding", {
    description:
      "Every ...Words value is a table in a .data.ts and every ...Sentence function is in a .rules.ts, or a refusal and each place"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    wordsSentence: schema.match({
      // While the ledger lists a file, its places are still there: the sentence says how many files hold them.
      Clean: ({ listed }) =>
        out(
          listed === 0
            ? `words:check OK  every ...Words value is a table in a .data.ts and every ...Sentence function is in a .rules.ts (${notRead})`
            : `words:check OK  no new ...Words value outside a table in a .data.ts and no new ...Sentence function outside a .rules.ts: ${wordsLedger} still lists ${listed === 1 ? "1 file that holds one" : `${listed} files that hold one`}, each at its number (${notRead})`
        ),
      Broken: () =>
        err(
          `words:check FAIL  a ...Words value is not a table in a .data.ts, or a ...Sentence function is not in a .rules.ts. Write what each line says instead (${notRead}):`
        ),
      Unheld: () => err(`words:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`),
      Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
      At: ({ kind, name, place, tables }) => err(`${place}  ${insteadOf({ kind, name, tables })}`),
      Standing: ({ file, words }) => err(`${file}  ${words}`),
      Ledger: ({ said }) => err(said),
      Unread: ({ place, why }) => err(`${place}  ${why}`)
    })
  }))
)

export type WordsFinding = typeof WordsFinding.Type

export declare namespace WordsFinding {
  /**
   * The encoded form accepted by the `WordsFinding` schema.
   *
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Clean"; readonly listed: number }
    | { readonly _tag: "Broken" }
    | { readonly _tag: "Unheld" }
    | { readonly _tag: "Unlisted"; readonly why: string }
    | {
        readonly _tag: "At"
        readonly place: string
        readonly name: string
        readonly kind: WordsKind.Encoded
        readonly tables: boolean
      }
    | { readonly _tag: "Standing"; readonly file: string; readonly standing: Standing.Encoded; readonly words: string }
    | { readonly _tag: "Ledger"; readonly said: string }
    | { readonly _tag: "Unread"; readonly place: string; readonly why: string }
}

/** The name with its ending put in place of `Words`: what a function named `...Words` is called instead. */
const asSentence = (name: string): string => `${Str.slice(0, name.length - "Words".length)(name)}Sentence`

/** What each kind of place is, and what to write instead. */
const insteadOf = (at: { readonly kind: WordsKind; readonly name: string; readonly tables: boolean }): string =>
  WordsKind.match(at.kind, {
    FunctionWords: () =>
      `${at.name} is a function, and a name ending Words is a table of constants: it builds a sentence, so call it ${asSentence(at.name)} and put it in a .rules.ts; see ${standard}`,
    ValueWords: () =>
      at.tables
        ? `${at.name} is no table of constants (an atom, a schema, a decoder, a template or another value's name), and a name ending Words is one: name it for what it holds, or write the table as an object literal in a .data.ts; see ${standard}`
        : `${at.name} is no table of constants (an atom, a schema, a decoder, a template or another value's name), and a name ending Words is one: name it for what it holds; see ${standard}`,
    TableOutsideData: () =>
      at.tables
        ? `${at.name} is a table of words outside a .data.ts: move it to the .data.ts of its module, so every screen's words are set in one kind of file; see ${standard}`
        : `${at.name} is a table of words in a package whose layer holds no .data.ts (Kinds.schema.ts, heldBy), so it holds no words for a screen: move the table to the web package that shows them, into the .data.ts of its module; see ${standard}`,
    SentenceOutsideRules: () =>
      `${at.name} builds a sentence outside a .rules.ts: move it to the .rules.ts of its module, beside the other functions of the screen; see ${standard}`
  })

/** What the law reads, and what it leaves, as the output names them each time. */
const notRead = `the UI packages' src/ and the app's src/web/ are read but tests and the kit's vendored folders; the files in ${wordsLedger} are listed`

/**
 * Whether a file, from the root, is one the law reads: house source of a UI package, under its `src/` (the app's
 * `src/web/`), and no test.
 *
 * **Example** (Including a notices rule in the UI words check)
 *
 * ```ts
 * import { UiPackage } from "./internal/uiPackages.ts"
 * import { isWordsRead } from "./Words.check.ts"
 *
 * const ui = UiPackage.make({ dir: "packages/catalog/web/", layer: "web", folder: "packages/catalog/web/" })
 * isWordsRead([ui])("packages/catalog/web/src/Notices/Notices.rules.ts") // => true
 * ```
 *
 * @category predicates
 */
export const isWordsRead =
  (packages: ReadonlyArray<UiPackage>) =>
  (file: string): boolean =>
    isUiFile(file, packages) &&
    A.some(packages, (ui) => Str.startsWith(`${ui.dir}src/`)(file)) &&
    !isTest(file) &&
    !Str.endsWith(".d.ts")(file)

/** A refusal and its problems, or a clean answer, with how many files the ledger lists, when there are none. */
const answered = (input: {
  readonly problems: ReadonlyArray<WordsFinding>
  readonly listed: number
}): ReadonlyArray<WordsFinding> =>
  A.isReadonlyArrayNonEmpty(input.problems)
    ? A.prepend(
        input.problems,
        A.some(
          input.problems,
          (problem) =>
            WordsFinding.guards.At(problem) ||
            (WordsFinding.guards.Standing(problem) && Standing.guards.Grew(problem.standing))
        )
          ? WordsFinding.cases.Broken.make({})
          : WordsFinding.cases.Unheld.make({})
      )
    : A.of(WordsFinding.cases.Clean.make({ listed: input.listed }))

/** What one file's places say against the ledger: its places when it is not listed, else how its number moved. */
const againstLedger =
  (ledger: Ledger) => (at: { readonly file: string; readonly found: ReadonlyArray<WordsFinding> }) =>
    O.match(standingOf(ledger, { file: at.file, now: A.length(at.found) }), {
      onNone: () => at.found,
      onSome: (standing) =>
        O.match(standingWords(standing, wordsLedger), {
          onNone: () => A.empty<WordsFinding>(),
          // A file that gained a place shows them all, so the new one is found among them.
          onSome: (words) => {
            const said = WordsFinding.cases.Standing.make({ file: at.file, words, standing })
            return Standing.guards.Grew(standing) ? A.prepend(at.found, said) : A.of<WordsFinding>(said)
          }
        })
    })

/**
 * Whether a file's package may hold a table of words: its layer is one the registry's `data` kind names, so a
 * `.data.ts` there passes `laws block-files`. The client's is not.
 *
 * **Example** (Keeping word tables out of the client package)
 *
 * ```ts
 * import { UiPackage } from "./internal/uiPackages.ts"
 * import { holdsTables } from "./Words.check.ts"
 *
 * const ui = UiPackage.make({ dir: "packages/client/", layer: "client", folder: "packages/client/" })
 * holdsTables([ui])("packages/client/src/SayError.rules.ts") // => false
 * ```
 *
 * @category predicates
 */
export const holdsTables =
  (packages: ReadonlyArray<UiPackage>) =>
  (file: string): boolean =>
    O.exists(
      A.findFirst(packages, (ui) => Str.startsWith(ui.folder)(file)),
      (ui) => O.exists(R.get(kinds, "data"), (data) => A.contains(data.heldBy, ui.layer))
    )

/** The places in one file, each as a finding at its line, or why it was not read. */
const placesIn = Effect.fn("Words.placesIn")(function* (at: {
  readonly file: string
  readonly tables: boolean
}): Effect.fn.Return<ReadonlyArray<WordsFinding>, RepoError, Repo> {
  const { file, tables } = at
  const repo = yield* Repo
  const read = readWords({ file, source: yield* repo.text(repo.join(repo.root, file)) })
  return LawRead.$match(read, {
    Read: ({ found }) =>
      A.map(found, ({ kind, line, name }) =>
        WordsFinding.cases.At.make({ place: `${file}:${line}`, name, kind, tables })
      ),
    Stopped: ({ line, unread }) =>
      A.of<WordsFinding>(
        WordsFinding.cases.Unread.make({ place: `${file}:${line}`, why: Unread.unreadSentence(unread) })
      )
  })
})

/**
 * Reads the house source of every UI package git would commit, from the repository's root, and holds what it finds to
 * the ledger.
 *
 * @category programs
 */
export const words = Effect.fn("Words.words")(function* (): Effect.fn.Return<
  ReadonlyArray<WordsFinding>,
  RepoError,
  Repo
> {
  const ledger = yield* readLedger(wordsLedger)
  if (Result.isFailure(ledger)) {
    return A.make(WordsFinding.cases.Unheld.make({}), WordsFinding.cases.Ledger.make({ said: ledger.failure }))
  }
  const packages = yield* uiPackages()
  const listed = yield* codeFiles(isWordsRead(packages))
  if (Result.isFailure(listed)) {
    return A.make(WordsFinding.cases.Unheld.make({}), WordsFinding.cases.Unlisted.make({ why: listed.failure }))
  }
  const files = listed.success
  const found = yield* Effect.forEach(
    files,
    (file) =>
      Effect.map(placesIn({ file, tables: holdsTables(packages)(file) }), (places) => ({ file, found: places })),
    { concurrency: 16 }
  )
  // A file the law could not read says only that: its places are unknown, so it is never held to the ledger, where it
  // would read as clean and be told to take its line off, which the ledger cannot give back.
  const held = A.flatMap(found, ({ file, found: places }) =>
    A.some(places, WordsFinding.guards.Unread) ? places : againstLedger(ledger.success)({ file, found: places })
  )
  const against = yield* ledgerAgainst({ path: wordsLedger, now: ledger.success, files })
  return answered({
    problems: A.appendAll(
      A.map(against, (said) => WordsFinding.cases.Ledger.make({ said })),
      held
    ),
    listed: A.length(ledgerFiles(ledger.success))
  })
})
