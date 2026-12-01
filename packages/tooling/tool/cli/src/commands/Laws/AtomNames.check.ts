/**
 * An atom is named for what it is, never for being an atom (goals/ui-grammar, step 6;
 * explorations/module-taxonomy/decisions/2026-11-29-how-an-atom-is-named.md and
 * 2026-11-29-perkey-is-the-one-way-to-key-an-atom.md). The law reads the exported names of every `.atoms.ts` file of
 * the UI packages (`internal/uiPackages.ts`), their tests and the kit's vendored folders left out, and refuses:
 *
 * 1. an exported name made by `perKey(…)` or `Atom.family(…)` that does not end in `Of` (`rowsOf(id)`);
 * 2. an exported name made by `ScopedAtom.make(…)` that does not end in `Scope` (`RegionScope`);
 * 3. an exported name that ends in `Atom`, which the file's ending already says (`region`, not `regionAtom`).
 *
 * It reads each file's syntax tree alone: it opens no other file and asks no type (`internal/atomNamesCode.ts` says
 * how a maker is told). So it cannot read, and review holds (docs/ui.md, "State is atoms"):
 *
 * - noun against verb: whether a read is a noun (`notices`) and a write an imperative verb (`dismissNotice`);
 * - the converse of `Of` and `Scope`: a name ending in `Of` made otherwise (`lockOf`, a plain function) passes;
 * - an atom keyed or scoped through a helper of another file, and a name the file does not export;
 * - a name in any other file: a screen's or a component's atoms are `atom-builds`' (they move to a `.atoms.ts` and are
 *   named right there), and a `.runtime.ts` holds free names.
 *
 * `ledgers/atom-names.json`, in each package, names the files that broke the rule on 2026-11-30, each with how many
 * names, which only falls (`internal/ledger.ts`, compared with the ledger where the branch left main); a file not
 * listed is refused for its first name. A file's line comes off in the commit that renames its last name.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { $RepoCliId } from "@beep/identity/packages"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { AtomNameFault, isAtomsFile, readAtomNames } from "./internal/atomNamesCode.ts"
import { unreadSentence } from "./internal/budget.ts"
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
import { isUiFile, uiPackages } from "./internal/uiPackages.ts"

const $I = $RepoCliId.create("commands/Laws/AtomNames.rules")

/** The ledger's file, from the root. */
export const atomNamesLedger = ledgerShard("atom-names")

/** Where the rule is written, from the root: every sentence points to it. */
const standard = `docs/ui.md, "State is atoms"`

/**
 * What `laws atom-names` finds: nothing; a refusal and each misnamed export, with what is wrong and the name to write;
 * a listed file whose number moved; what the ledger says; and a file it could not read.
 *
 * @category schemas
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
  Standing: {
    file: S.String.pipe(S.annotateKey({ description: "A listed file whose number of names moved" })),
    grew: S.Boolean.pipe(
      S.annotateKey({ description: "Whether its number rose above the ledger's, which is a new misnamed export" })
    ),
    ...standingFindingFields()
  },
  Unread: unreadFindingCase()
}).pipe(
  $I.annoteSchema("AtomNamesFinding", {
    description: "Every exported name of an atoms file is named for what it is, or a refusal and each one that is not"
  })
)

/**
 * The decoded value of `AtomNamesFinding`.
 *
 * @category models
 */
export type AtomNamesFinding = typeof AtomNamesFinding.Type

/**
 * The encoded value of `AtomNamesFinding`, written out.
 *
 * @category models
 */
export declare namespace AtomNamesFinding {
  export type Encoded =
    | { readonly _tag: "Clean"; readonly listed: number }
    | { readonly _tag: "Refused"; readonly broken: boolean }
    | { readonly _tag: "Unlisted"; readonly why: string }
    | {
        readonly _tag: "At"
        readonly place: string
        readonly name: string
        readonly fault: AtomNameFault.Encoded
        readonly instead: string
      }
    | { readonly _tag: "Standing"; readonly file: string; readonly grew: boolean; readonly words: string }
    | { readonly _tag: "Ledger"; readonly said: string }
    | { readonly _tag: "Unread"; readonly place: string; readonly why: string }
}

/** What is wrong with one name, and what to write instead. */
const insteadOf = (at: { readonly name: string; readonly fault: AtomNameFault; readonly instead: string }): string => {
  switch (at.fault) {
    case "keyed":
      return `\`${at.name}\` is a keyed atom (made by perKey or Atom.family) and does not end in Of: name it \`${at.instead}\`, so a reader sees it takes a key; see ${standard}`
    case "scoped":
      return `\`${at.name}\` is a scoped atom (made by ScopedAtom.make) and does not end in Scope: name it \`${at.instead}\`; see ${standard}`
    case "suffix":
      return `\`${at.name}\` ends in Atom, which the file's ending already says: name it \`${at.instead}\`, a noun for what it reads or a verb for what it writes; see ${standard}`
  }
}

/** What the law reads, and what it leaves, as the output names them each time. */
const notRead = `the exported names of every .atoms.ts file of the UI packages are read, not their tests or the kit's vendored folders, and not noun against verb nor a name ending in Of or Scope made otherwise, which review holds; the files in ${atomNamesLedger} are listed`

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const atomNamesSentence: (finding: AtomNamesFinding) => Line = AtomNamesFinding.match({
  // While the ledger lists a file, its names are still there: the sentence says how many files hold them.
  Clean: ({ listed }) =>
    out(
      listed === 0
        ? `atom-names:check OK  every exported name of an atoms file is named for what it is (${notRead})`
        : `atom-names:check OK  no new misnamed export in an atoms file: ${atomNamesLedger} still lists ${listed === 1 ? "1 file that holds one" : `${listed} files that hold one`}, each at its number (${notRead})`
    ),
  Refused: ({ broken }) =>
    broken
      ? err(`atom-names:check FAIL  an atoms file exports a misnamed atom. Name each as its line says (${notRead}):`)
      : err(`atom-names:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`),
  Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
  At: ({ place, ...at }) => err(`${place}  ${insteadOf(at)}`),
  Standing: ({ file, words }) => err(`${file}  ${words}`),
  Ledger: ({ said }) => err(said),
  Unread: ({ place, why }) => err(`${place}  ${why}`)
})

/** A refusal and its problems, or a clean answer, with how many files the ledger lists, when there are none. */
const answered = (input: {
  readonly problems: ReadonlyArray<AtomNamesFinding>
  readonly listed: number
}): ReadonlyArray<AtomNamesFinding> =>
  A.isReadonlyArrayNonEmpty(input.problems)
    ? A.prepend(
        input.problems,
        AtomNamesFinding.cases.Refused.make({
          broken: A.some(
            input.problems,
            (problem) =>
              AtomNamesFinding.guards.At(problem) || (AtomNamesFinding.guards.Standing(problem) && problem.grew)
          )
        })
      )
    : A.of(AtomNamesFinding.cases.Clean.make({ listed: input.listed }))

/** What one file's names say against the ledger: its names when it is not listed, else how its number moved. */
const againstLedger =
  (ledger: Ledger) => (at: { readonly file: string; readonly found: ReadonlyArray<AtomNamesFinding> }) =>
    O.match(standingOf(ledger, { file: at.file, now: A.length(at.found) }), {
      onNone: () => at.found,
      onSome: (standing) =>
        O.match(standingWords(standing, atomNamesLedger), {
          onNone: () => A.empty<AtomNamesFinding>(),
          // A file that gained a name shows them all, so the new one is found among them.
          onSome: (words) => {
            const grew = Standing.$is("Grew")(standing)
            const said = AtomNamesFinding.cases.Standing.make({ file: at.file, words, grew })
            return grew ? A.prepend(at.found, said) : A.of<AtomNamesFinding>(said)
          }
        })
    })

/** The misnamed exports of one file, each as a finding at its line, or why it was not read. */
const namesIn = Effect.fn("AtomNames.namesIn")(function* (
  file: string
): Effect.fn.Return<ReadonlyArray<AtomNamesFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const read = readAtomNames({ file, source: yield* repo.text(repo.join(repo.root, file)) })
  return O.match(read.unread, {
    onNone: () =>
      A.map(read.found, ({ fault, instead, line, name }) =>
        AtomNamesFinding.cases.At.make({ place: `${file}:${line}`, name, fault, instead })
      ),
    onSome: ({ line, unread }) =>
      A.of<AtomNamesFinding>(
        AtomNamesFinding.cases.Unread.make({ place: `${file}:${line}`, why: unreadSentence(unread) })
      )
  })
})

/**
 * Reads the exported names of every `.atoms.ts` file git would commit in a UI package, not a test and not in the kit's
 * vendored folders, from the repository's root, and holds what it finds to the ledger.
 *
 * @category rules
 */
export const atomNames = Effect.fn("AtomNames.atomNames")(function* (): Effect.fn.Return<
  ReadonlyArray<AtomNamesFinding>,
  RepoError,
  Repo
> {
  const ledger = yield* readLedger(atomNamesLedger)
  if (Result.isFailure(ledger)) {
    return A.make(
      AtomNamesFinding.cases.Refused.make({ broken: false }),
      AtomNamesFinding.cases.Ledger.make({ said: ledger.failure })
    )
  }
  const packages = yield* uiPackages()
  const listed = yield* codeFiles((file) => isAtomsFile(file) && !isTest(file) && isUiFile(file, packages))
  if (Result.isFailure(listed)) {
    return A.make(
      AtomNamesFinding.cases.Refused.make({ broken: false }),
      AtomNamesFinding.cases.Unlisted.make({ why: listed.failure })
    )
  }
  const files = listed.success
  const found = yield* Effect.forEach(files, (file) => Effect.map(namesIn(file), (names) => ({ file, found: names })), {
    concurrency: 16
  })
  // A file the law could not read says only that, as `Waits.check.ts` does: its names are unknown, so it is never held
  // to the ledger, where it would read as clean and be told to take its line off, which the ledger cannot give back.
  const held = A.flatMap(found, ({ file, found: names }) =>
    A.some(names, AtomNamesFinding.guards.Unread) ? names : againstLedger(ledger.success)({ file, found: names })
  )
  const against = yield* ledgerAgainst({ path: atomNamesLedger, now: ledger.success, files })
  return answered({
    problems: A.appendAll(
      A.map(against, (said) => AtomNamesFinding.cases.Ledger.make({ said })),
      held
    ),
    listed: A.length(ledgerFiles(ledger.success))
  })
})
