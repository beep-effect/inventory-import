/**
 * An atom is built only in a `.atoms.ts` or a `.runtime.ts` file, and `Atom.family` only in the package that holds
 * `perKey` (goals/ui-grammar, step 6; explorations/module-taxonomy/decisions/2026-11-29-atoms-are-built-only-in-an-
 * atoms-file.md as refined after the dry run, 2026-11-29-perkey-is-the-one-way-to-key-an-atom.md,
 * 2026-11-30-the-atoms-law-reads-source-not-tests.md and 2026-11-30-a-modules-runtime-file-holds-free-named-registry-
 * functions.md). A screen, a component or a hook reads atoms and builds none, so state has one home; a keyed atom is
 * made with `perKey`, which keeps every entry while the page is open.
 *
 * The law reads the source of every UI package (`internal/uiPackages.ts`): a package's `src/`, an app's `src/web/`.
 * Tests are not read (Benjamin, 2026-11-30: an atom a test builds is the case's input), nor the kit's vendored folders,
 * nor a declaration file. Which calls are builds, how one place is counted, and what it cannot see are in
 * `internal/atomBuildsCode.ts`; in short, it reads a file's syntax tree alone, so a builder reached through another file
 * (a re-export, a helper such as `perKey`, `ofMember` or a kit's `query` and `write`, a runtime known only by its type)
 * is not seen: that is the type-checker half, left for a follow-up.
 *
 * The package that holds `perKey` is found from the code, never written here: the one workspace whose source (`src/`,
 * not a test) has a file that exports a value named `perKey`: `@beep/browser`
 * (`packages/foundation/browser/browser/src/PerKey.runtime.ts`) since step 7 of goals/ui-grammar moved it there from the
 * client, which the law followed with no edit. No such package, or more than one, refuses the run, since the law cannot
 * say where `Atom.family` may be called.
 *
 * `ledgers/atom-builds.json`, in each package: the files that held places on 2026-11-30, each with how many, which only
 * falls (`internal/ledger.ts`, compared with the ledger where the branch left main); a file not listed is refused for
 * its first place. The places leave in steps 7 to 13 of goals/ui-grammar, as atoms move to their module's `.atoms.ts`
 * and `Atom.family` becomes `perKey`. The law has no exception.
 *
 * "Every file git would commit" is git's answer, so this asks git, and fails when git does not answer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { readEntries, readLine } from "../../Text.schema.ts"
import { AtomBuildFault, readAtomBuilds, sourceDeclaresPerKey } from "./internal/atomBuildsCode.ts"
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
import type { UiPackage } from "./internal/uiPackages.ts"
import { isUiFile, uiPackages } from "./internal/uiPackages.ts"

const $I = $RepoCliId.create("commands/Laws/AtomBuilds.rules")

/** The ledger's file, from the root. */
export const atomBuildsLedger = ledgerShard("atom-builds")

/** Where the rule is written, from the root: every sentence points to it. */
const standard = `docs/ui.md, "State is atoms"`

/**
 * Whether the law reads a file, from the root: a UI file (`isUiFile`, the vendored folders left out) in a package's
 * `src/` or an app's `src/web/`, not a test and not a declaration.
 *
 * @example atomBuildsRead(packages)("packages/catalog/web/src/ReviewStep.screen.tsx") // true
 */
export const atomBuildsRead =
  (packages: ReadonlyArray<UiPackage>) =>
  (file: string): boolean =>
    isUiFile(file, packages) &&
    !isTest(file) &&
    !Str.endsWith(".d.ts")(file) &&
    A.some(packages, (ui) => Str.startsWith(ui.layer === "app" ? ui.folder : `${ui.dir}src/`)(file))

/**
 * What `laws atom-builds` finds: nothing; a refusal and each build, with what is wrong; a listed file whose number
 * moved; what the ledger says; a file it could not read; and why it could not find the package that holds `perKey`.
 *
 * @category schemas
 */
export const AtomBuildsFinding = S.TaggedUnion({
  Clean: {
    listed: S.Int.pipe(
      S.annotateKey({ description: "How many files the ledger still lists, each holding its number of places" })
    ),
    home: S.String.pipe(
      S.annotateKey({ description: "The folder of the package that declares perKey, where Atom.family may be called" })
    )
  },
  ...ledgerLawCases,
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" })),
    built: S.String.pipe(S.annotateKey({ description: "The builder as the file writes it" })),
    fault: AtomBuildFault.pipe(S.annotateKey({ description: "What is wrong with the build" })),
    home: S.String.pipe(
      S.annotateKey({ description: "The folder of the package that declares perKey, where Atom.family may be called" })
    )
  },
  Standing: {
    file: S.String.pipe(S.annotateKey({ description: "A listed file whose number of places moved" })),
    grew: S.Boolean.pipe(
      S.annotateKey({ description: "Whether its number rose above the ledger's, which is a new place" })
    ),
    ...standingFindingFields()
  },
  Unread: unreadFindingCase(),
  Home: {
    said: S.String.pipe(S.annotateKey({ description: "Why the package that holds perKey could not be told" }))
  }
}).pipe(
  $I.annoteSchema("AtomBuildsFinding", {
    description:
      "Every atom is built in an atoms or a runtime file and keyed with perKey, or a refusal and each build that is not"
  })
)

/**
 * The decoded value of `AtomBuildsFinding`.
 *
 * @category models
 */
export type AtomBuildsFinding = typeof AtomBuildsFinding.Type

/**
 * The encoded value of `AtomBuildsFinding`, written out.
 *
 * @category models
 */
export declare namespace AtomBuildsFinding {
  export type Encoded =
    | { readonly _tag: "Clean"; readonly listed: number; readonly home: string }
    | { readonly _tag: "Refused"; readonly broken: boolean }
    | { readonly _tag: "Unlisted"; readonly why: string }
    | {
        readonly _tag: "At"
        readonly place: string
        readonly built: string
        readonly fault: AtomBuildFault.Encoded
        readonly home: string
      }
    | { readonly _tag: "Standing"; readonly file: string; readonly grew: boolean; readonly words: string }
    | { readonly _tag: "Ledger"; readonly said: string }
    | { readonly _tag: "Unread"; readonly place: string; readonly why: string }
    | { readonly _tag: "Home"; readonly said: string }
}

/** What is wrong with one build, and what to write instead. */
const insteadOf = (at: { readonly built: string; readonly fault: AtomBuildFault; readonly home: string }): string => {
  switch (at.fault) {
    case "outside":
      return `\`${at.built}\` builds an atom in a file that is not a .atoms.ts or a .runtime.ts, and a screen, a component or a hook reads atoms and builds none: move it to the module's .atoms.ts and import it here (a factory that makes a kit of atoms goes to the module's .runtime.ts); see ${standard}`
    case "family":
      return `\`${at.built}\` keys an atom outside ${at.home}, the package that declares perKey: key it with perKey, which keeps every entry while the page is open; see ${standard}`
    case "family-outside":
      return `\`${at.built}\` keys an atom outside ${at.home}, the package that declares perKey, in a file that is not a .atoms.ts or a .runtime.ts: key it with perKey in the module's .atoms.ts and import it here; see ${standard}`
  }
}

/** What the law reads, and what it leaves, as the output names them each time. */
const notRead = `the source of every UI package is read (a package's src/, an app's src/web/), its tests and the kit's vendored folders left out; a builder reached through another file (a re-export, a helper such as perKey, a kit's query or write, a runtime known only by its type) is not seen; the files in ${atomBuildsLedger} are listed`

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const atomBuildsSentence: (finding: AtomBuildsFinding) => Line = AtomBuildsFinding.match({
  // While the ledger lists a file, its builds are still there: the sentence says how many files hold them.
  Clean: ({ home, listed }) =>
    out(
      listed === 0
        ? `atom-builds:check OK  every atom is built in a .atoms.ts or a .runtime.ts, and Atom.family is called only in ${home}, which declares perKey (${notRead})`
        : `atom-builds:check OK  no new atom built outside a .atoms.ts or a .runtime.ts, nor Atom.family outside ${home}, which declares perKey: ${atomBuildsLedger} still lists ${listed === 1 ? "1 file that holds one" : `${listed} files that hold one`}, each at its number (${notRead})`
    ),
  Refused: ({ broken }) =>
    broken
      ? err(
          `atom-builds:check FAIL  an atom is built outside a .atoms.ts or a .runtime.ts, or keyed with Atom.family. Do what each line says (${notRead}):`
        )
      : err(`atom-builds:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`),
  Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
  At: ({ place, ...at }) => err(`${place}  ${insteadOf(at)}`),
  Standing: ({ file, words }) => err(`${file}  ${words}`),
  Ledger: ({ said }) => err(said),
  Unread: ({ place, why }) => err(`${place}  ${why}`),
  Home: ({ said }) => err(said)
})

/** A refusal and its problems, or a clean answer, with how many files the ledger lists, when there are none. */
const answered = (input: {
  readonly problems: ReadonlyArray<AtomBuildsFinding>
  readonly listed: number
  readonly home: string
}): ReadonlyArray<AtomBuildsFinding> =>
  A.isReadonlyArrayNonEmpty(input.problems)
    ? A.prepend(
        input.problems,
        AtomBuildsFinding.cases.Refused.make({
          broken: A.some(
            input.problems,
            (problem) =>
              AtomBuildsFinding.guards.At(problem) || (AtomBuildsFinding.guards.Standing(problem) && problem.grew)
          )
        })
      )
    : A.of(AtomBuildsFinding.cases.Clean.make({ listed: input.listed, home: input.home }))

/** What one file's builds say against the ledger: its builds when it is not listed, else how its number moved. */
const againstLedger =
  (ledger: Ledger) => (at: { readonly file: string; readonly found: ReadonlyArray<AtomBuildsFinding> }) =>
    O.match(standingOf(ledger, { file: at.file, now: A.length(at.found) }), {
      onNone: () => at.found,
      onSome: (standing) =>
        O.match(standingWords(standing, atomBuildsLedger), {
          onNone: () => A.empty<AtomBuildsFinding>(),
          // A file that gained a build shows them all, so the new one is found among them.
          onSome: (words) => {
            const grew = Standing.$is("Grew")(standing)
            const said = AtomBuildsFinding.cases.Standing.make({ file: at.file, words, grew })
            return grew ? A.prepend(at.found, said) : A.of<AtomBuildsFinding>(said)
          }
        })
    })

/** The builds of one file that break the rule, each as a finding at its line, or why it was not read. */
const buildsIn = Effect.fn("AtomBuilds.buildsIn")(function* (input: {
  readonly file: string
  readonly home: string
}): Effect.fn.Return<ReadonlyArray<AtomBuildsFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const { file, home } = input
  const read = readAtomBuilds({ file, source: yield* repo.text(repo.join(repo.root, file)), home })
  return O.match(read.unread, {
    onNone: () =>
      A.map(read.found, ({ built, fault, line }) =>
        AtomBuildsFinding.cases.At.make({ place: `${file}:${line}`, built, fault, home })
      ),
    onSome: ({ line, unread }) =>
      A.of<AtomBuildsFinding>(
        AtomBuildsFinding.cases.Unread.make({ place: `${file}:${line}`, why: unreadSentence(unread) })
      )
  })
})

const longestFirst: Order.Order<string> = Order.flip(Order.mapInput(Order.Number, (dir: string) => dir.length))

/**
 * The folder, from the root with its closing slash, of the one package whose source exports `perKey`, or why there is
 * not one. git finds the files that write `const perKey` or `function perKey`; each in a workspace's `src/` (not a test,
 * not a declaration) is parsed, and kept when it exports a value named `perKey`.
 *
 * @category rules
 */
export const perKeyHome = Effect.fn("AtomBuilds.perKeyHome")(function* (): Effect.fn.Return<
  Result.Result<string, AtomBuildsFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const grep = yield* repo.run("git", [
    "grep",
    "-l",
    "-z",
    "--untracked",
    "-E",
    "(const|function)[[:space:]]+perKey([^A-Za-z0-9_$]|$)",
    "--",
    "*.ts",
    "*.tsx"
  ])
  // git grep answers 1 when nothing matches, and more for a failure.
  if (grep.code > 1) {
    const why = yield* readLine(grep.stderr)
    return Result.fail(AtomBuildsFinding.cases.Unlisted.make({ why }))
  }
  const declared = yield* repo.workspaces
  const workspaces = A.sort(
    A.map(declared, (workspace) => `${repo.relative(workspace.dir, repo.root)}/`),
    longestFirst
  )
  const homeOf = (file: string): O.Option<string> =>
    A.findFirst(workspaces, (dir) => Str.startsWith(`${dir}src/`)(file))
  const grepped = yield* readEntries(grep.stdout)
  const candidates = A.filter(
    grepped,
    (file) => !isTest(file) && !Str.endsWith(".d.ts")(file) && O.isSome(homeOf(file))
  )
  const declaring = yield* Effect.filter(
    candidates,
    (file) => Effect.map(repo.text(repo.join(repo.root, file)), (source) => sourceDeclaresPerKey({ file, source })),
    { concurrency: 4 }
  )
  const homes = A.dedupe(A.getSomes(A.map(declaring, homeOf)))
  if (A.length(homes) === 1 && A.isReadonlyArrayNonEmpty(homes)) return Result.succeed(A.headNonEmpty(homes))
  return Result.fail(
    AtomBuildsFinding.cases.Home.make({
      said: A.isReadonlyArrayNonEmpty(declaring)
        ? `perKey is exported from the source of ${A.length(homes)} packages (${A.join(declaring, ", ")}), and the law needs one, where Atom.family may be called: keep one perKey; see ${standard}`
        : `no package's source exports perKey, so the law cannot tell where Atom.family may be called: export it from one package's src/ (@beep/browser, src/PerKey.runtime.ts); see ${standard}`
    })
  )
})

/**
 * Reads every source file git would commit in a UI package, not a test and not in the kit's vendored folders, from the
 * repository's root, and holds the builds it finds to the ledger.
 *
 * @category rules
 */
export const atomBuilds = Effect.fn("AtomBuilds.atomBuilds")(function* (): Effect.fn.Return<
  ReadonlyArray<AtomBuildsFinding>,
  RepoError,
  Repo
> {
  const ledger = yield* readLedger(atomBuildsLedger)
  if (Result.isFailure(ledger)) {
    return A.make(
      AtomBuildsFinding.cases.Refused.make({ broken: false }),
      AtomBuildsFinding.cases.Ledger.make({ said: ledger.failure })
    )
  }
  const home = yield* perKeyHome()
  if (Result.isFailure(home)) return A.make(AtomBuildsFinding.cases.Refused.make({ broken: false }), home.failure)
  const packages = yield* uiPackages()
  const listed = yield* codeFiles(atomBuildsRead(packages))
  if (Result.isFailure(listed)) {
    return A.make(
      AtomBuildsFinding.cases.Refused.make({ broken: false }),
      AtomBuildsFinding.cases.Unlisted.make({ why: listed.failure })
    )
  }
  const files = listed.success
  const found = yield* Effect.forEach(
    files,
    (file) => Effect.map(buildsIn({ file, home: home.success }), (builds) => ({ file, found: builds })),
    { concurrency: 16 }
  )
  // A file the law could not read says only that: its builds are unknown, so it is never held to the ledger, where it
  // would read as clean and be told to take its line off, which the ledger cannot give back.
  const held = A.flatMap(found, ({ file, found: builds }) =>
    A.some(builds, AtomBuildsFinding.guards.Unread) ? builds : againstLedger(ledger.success)({ file, found: builds })
  )
  const against = yield* ledgerAgainst({ path: atomBuildsLedger, now: ledger.success, files })
  return answered({
    problems: A.appendAll(
      A.map(against, (said) => AtomBuildsFinding.cases.Ledger.make({ said })),
      held
    ),
    listed: A.length(ledgerFiles(ledger.success)),
    home: home.success
  })
})
