/**
 * Checks exported names in UI atom modules. Keyed atoms created with `perKey` or `Atom.family` must end in
 * `Of`, and scopes created with `ScopedAtom.make` must end in `Scope`. An exported name cannot end in `Atom`.
 *
 * **Details**
 *
 * The check recognizes constructors in the file it reads and skips tests and vendored code. Review determines
 * whether a read has a noun for its name or a write has an imperative verb. A suffix on its own does not prove
 * which constructor produced a value.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { AtomNameFault, isAtomsFile, readAtomNames } from "./internal/atomNamesCode.ts"
import { LawRead, Unread } from "./internal/budget.ts"
import { isTest } from "./internal/idiomsCode.ts"
import { Standing, ledgerAgainst, ledgerFiles, ledgerShard, readLedger } from "./internal/ledger.ts"
import {
  codeFiles,
  heldFindings,
  ledgerFindingLines,
  ledgerLawCases,
  standingFindingFields,
  unreadFindingCase
} from "./internal/listed.ts"
import { isScratchSource, isUiFile, uiPackages } from "./internal/uiPackages.ts"

/**
 * The ledger's file, from the root.
 *
 * @category constants
 */
export const atomNamesLedger = ledgerShard("atom-names")

/** Where the rule is written, from the root: every sentence points to it. */
const standard = `docs/ui.md, "State is atoms"`

/**
 * Every exported name of an atoms file is named for what it is, or a refusal and each one that is not
 *
 * **Details**
 *
 * What `laws atom-names` finds: nothing; a refusal and each misnamed export, with what is wrong and the name to write;
 * a listed file whose number moved; what the ledger says; and a file it could not read.
 *
 * @category models
 */
export const AtomNamesFinding = S.TaggedUnion({
  Clean: {
    listed: S.Int.pipe(
      S.annotateKey({ description: "How many files the ledger still lists, each holding its number of names" })
    )
  },
  ...ledgerLawCases,
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" })),
    name: S.String.pipe(S.annotateKey({ description: "The name as the file exports it" })),
    fault: AtomNameFault.pipe(S.annotateKey({ description: "What is wrong with the name" })),
    instead: S.String.pipe(S.annotateKey({ description: "The name to write instead" }))
  },
  Standing: standingFindingFields("A listed file whose number of names moved"),
  Unread: unreadFindingCase()
}).pipe(
  $I.annotate("AtomNamesFinding", {
    description: "Every exported name of an atoms file is named for what it is, or a refusal and each one that is not"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    atomNamesSentence: schema.match({
      // While the ledger lists a file, its names are still there: the sentence says how many files hold them.
      Clean: ({ listed }) =>
        out(
          listed === 0
            ? `atom-names:check OK  every exported name of an atoms file is named for what it is (${notRead})`
            : `atom-names:check OK  no new misnamed export in an atoms file: ${atomNamesLedger} still lists ${listed === 1 ? "1 file that holds one" : `${listed} files that hold one`}, each at its number (${notRead})`
        ),
      Broken: () =>
        err(`atom-names:check FAIL  an atoms file exports a misnamed atom. Name each as its line says (${notRead}):`),
      Unheld: () => err(`atom-names:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`),
      Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
      At: ({ place, ...at }) => err(`${place}  ${insteadOf(at)}`),
      ...ledgerFindingLines
    })
  }))
)

export type AtomNamesFinding = typeof AtomNamesFinding.Type

export declare namespace AtomNamesFinding {
  /**
   * The encoded form accepted by the `AtomNamesFinding` schema.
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
        readonly fault: AtomNameFault.Encoded
        readonly instead: string
      }
    | { readonly _tag: "Standing"; readonly file: string; readonly standing: Standing.Encoded; readonly words: string }
    | { readonly _tag: "Ledger"; readonly said: string }
    | { readonly _tag: "Unread"; readonly place: string; readonly why: string }
}

/** What is wrong with one name, and what to write instead. */
const insteadOf = (at: { readonly name: string; readonly fault: AtomNameFault; readonly instead: string }): string =>
  AtomNameFault.match(at.fault, {
    Keyed: () =>
      `\`${at.name}\` is a keyed atom (made by perKey or Atom.family) and does not end in Of: name it \`${at.instead}\`, so a reader sees it takes a key; see ${standard}`,
    Scoped: () =>
      `\`${at.name}\` is a scoped atom (made by ScopedAtom.make) and does not end in Scope: name it \`${at.instead}\`; see ${standard}`,
    Suffix: () =>
      `\`${at.name}\` ends in Atom, which the file's ending already says: name it \`${at.instead}\`, a noun for what it reads or a verb for what it writes; see ${standard}`
  })

/** What the law reads, and what it leaves, as the output names them each time. */
const notRead = `the exported names of .atoms.ts files in UI packages and scratchpad experiment source are read, not their tests or the kit's vendored folders, and not noun against verb nor a name ending in Of or Scope made otherwise, which review holds; the files in ${atomNamesLedger} are listed`

/** A refusal and its problems, or a clean answer, with how many files the ledger lists, when there are none. */
const answered = (input: {
  readonly problems: ReadonlyArray<AtomNamesFinding>
  readonly listed: number
}): ReadonlyArray<AtomNamesFinding> =>
  A.isReadonlyArrayNonEmpty(input.problems)
    ? A.prepend(
        input.problems,
        A.some(
          input.problems,
          (problem) =>
            AtomNamesFinding.guards.At(problem) ||
            (AtomNamesFinding.guards.Standing(problem) && Standing.guards.Grew(problem.standing))
        )
          ? AtomNamesFinding.cases.Broken.make({})
          : AtomNamesFinding.cases.Unheld.make({})
      )
    : A.of(AtomNamesFinding.cases.Clean.make({ listed: input.listed }))

/** The misnamed exports of one file, each as a finding at its line, or why it was not read. */
const namesIn = Effect.fn("AtomNames.namesIn")(function* (
  file: string
): Effect.fn.Return<ReadonlyArray<AtomNamesFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const read = readAtomNames({ file, source: yield* repo.text(repo.join(repo.root, file)) })
  return LawRead.$match(read, {
    Read: ({ found }) =>
      A.map(found, ({ fault, instead, line, name }) =>
        AtomNamesFinding.cases.At.make({ place: `${file}:${line}`, name, fault, instead })
      ),
    Stopped: ({ line, unread }) =>
      A.of<AtomNamesFinding>(
        AtomNamesFinding.cases.Unread.make({ place: `${file}:${line}`, why: Unread.unreadSentence(unread) })
      )
  })
})

/**
 * Reads the exported names of every `.atoms.ts` file git would commit in a UI package, not a test and not in the kit's
 * vendored folders, from the repository's root, and holds what it finds to the ledger.
 *
 * @category programs
 */
export const atomNames = Effect.fn("AtomNames.atomNames")(function* (): Effect.fn.Return<
  ReadonlyArray<AtomNamesFinding>,
  RepoError,
  Repo
> {
  const ledger = yield* readLedger(atomNamesLedger)
  if (Result.isFailure(ledger)) {
    return A.make(AtomNamesFinding.cases.Unheld.make({}), AtomNamesFinding.cases.Ledger.make({ said: ledger.failure }))
  }
  const packages = yield* uiPackages()
  const listed = yield* codeFiles(
    (file) => isAtomsFile(file) && !isTest(file) && (isScratchSource(file) || isUiFile(file, packages))
  )
  if (Result.isFailure(listed)) {
    return A.make(AtomNamesFinding.cases.Unheld.make({}), AtomNamesFinding.cases.Unlisted.make({ why: listed.failure }))
  }
  const files = listed.success
  const held = yield* heldFindings({
    files,
    ledger: ledger.success,
    path: atomNamesLedger,
    read: namesIn,
    isUnread: AtomNamesFinding.guards.Unread,
    report: (at) => AtomNamesFinding.cases.Standing.make(at)
  })
  const against = yield* ledgerAgainst({ path: atomNamesLedger, now: ledger.success, files })
  return answered({
    problems: A.appendAll(
      A.map(against, (said) => AtomNamesFinding.cases.Ledger.make({ said })),
      held
    ),
    listed: A.length(ledgerFiles(ledger.success))
  })
})
