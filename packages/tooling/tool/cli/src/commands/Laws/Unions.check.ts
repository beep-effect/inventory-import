/**
 * A union is told apart by its own `.match`, never by hand (Benjamin, 2026-11-30, "unions:check holds SF-6 and the
 * census closes the rest"; `docs/standards/schema-first.md`, SF-6; goals/schema-and-unions, step 3). The law refuses,
 * in every code file git would commit under `apps/` and `packages/` that is not a test, three forms: a `switch`
 * statement (but one on a `_tag`, which `tags:check` holds), a discriminator (`kind`, `type`, `status`, `state`,
 * `mode`, `variant`, `step`, `outcome`) compared by hand with a word, and an `S.Union` of structs that no
 * `S.toTaggedUnion` closes. Each place is 1.
 *
 * A test is not read: a test compares what it is handed on purpose. How a file is read, and what that reading cannot
 * see, is in `internal/unionsCode.ts`. Not read: the vendored ui components and hooks (`uiPackages.ts`), and the
 * files of beep-effect's kit that `vendor:check` holds by their hashes (`kit.ts`).
 *
 * `ledgers/unions.json`, in each package: the files that held places on 2026-12-01, each with how many, which only
 * falls (`internal/ledger.ts`, compared with the ledger where the branch left main); a file not listed is refused for
 * its first place. A file's line comes off in the commit of its package's lane (goals/schema-and-unions, step 6).
 *
 * "Every file git would commit" is git's answer, so this asks git, and fails when git does not answer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { unreadSentence } from "./internal/budget.ts"
import { isTest } from "./internal/idiomsCode.ts"
import { hashedKitFiles } from "./internal/kit.ts"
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
import { isVendoredUi } from "./internal/uiPackages.ts"
import type { UnionsRead } from "./internal/unionsCode.ts"
import { UnionsForm, readUnions } from "./internal/unionsCode.ts"

const $I = $RepoCliId.create("commands/Laws/Unions.rules")

/** The ledger's file, from the root. */
export const unionsLedger = ledgerShard("unions")

/** The standard the law holds, from the root: every sentence points to it. */
const standard = "docs/standards/schema-first.md"

/** The folders the law reads, from the root, each with its closing slash. */
export const unionsRead: ReadonlyArray<string> = ["apps/", "packages/"]

/**
 * What `laws unions` finds: nothing; a refusal and each place; a listed file whose number moved; what the ledger
 * says; and a file it could not read.
 *
 * @category schemas
 */
export const UnionsFinding = S.TaggedUnion({
  Clean: {
    listed: S.Int.pipe(
      S.annotateKey({ description: "How many files the ledger still lists, each holding its number of places" })
    )
  },
  ...ledgerLawCases,
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" })),
    form: UnionsForm.pipe(S.annotateKey({ description: "Which form the place has" }))
  },
  Standing: {
    file: S.String.pipe(S.annotateKey({ description: "A listed file whose number of places moved" })),
    standing: Standing.pipe(S.annotateKey({ description: "How its number stands against the ledger's" })),
    ...standingFindingFields()
  },
  Unread: unreadFindingCase()
}).pipe(
  $I.annoteSchema("UnionsFinding", {
    description: "No union told apart by hand or left open, or a refusal and each place"
  })
)

/**
 * The decoded value of `UnionsFinding`.
 *
 * @category models
 */
export type UnionsFinding = typeof UnionsFinding.Type

/**
 * The encoded value of `UnionsFinding`, written out.
 *
 * @category models
 */
export declare namespace UnionsFinding {
  export type Encoded =
    | { readonly _tag: "Clean"; readonly listed: number }
    | { readonly _tag: "Broken" }
    | { readonly _tag: "Unheld" }
    | { readonly _tag: "Unlisted"; readonly why: string }
    | { readonly _tag: "At"; readonly place: string; readonly form: UnionsForm.Encoded }
    | { readonly _tag: "Standing"; readonly file: string; readonly standing: Standing.Encoded; readonly words: string }
    | { readonly _tag: "Ledger"; readonly said: string }
    | { readonly _tag: "Unread"; readonly place: string; readonly why: string }
}

/** What each form of place is, and what to write instead. */
const instead: (form: UnionsForm) => string = UnionsForm.match({
  switch: () =>
    `a switch statement: tell the cases with the union's .match (or a LiteralKit's .match), which names each case and is checked for all of them; see ${standard}, SF-6`,
  compare: () =>
    `a discriminator compared by hand with a word: write the union's .match, .matchOrElse, .guards.<case>(x) or .isAnyOf([...])(x), or a LiteralKit's .is.<word>(x); see ${standard}, SF-6`,
  union: () =>
    `an S.Union of structs with no S.toTaggedUnion: close it with .pipe(S.toTaggedUnion("<tag>")) so it has .match, .guards and .cases; see ${standard}, SF-6`
})

/** What the law reads, and what it leaves, as the output names them each time. */
const notRead = `${A.join(unionsRead, " and ")} are read but tests, the vendored ui components and hooks and the kit's hashed files; the files in ${unionsLedger} are listed`

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const unionsSentence: (finding: UnionsFinding) => Line = UnionsFinding.match({
  // While the ledger lists a file, its places are still there: the sentence says how many files hold them.
  Clean: ({ listed }) =>
    out(
      listed === 0
        ? `unions:check OK  no union is told apart by hand or left open (${notRead})`
        : `unions:check OK  no new union told apart by hand or left open: ${unionsLedger} still lists ${listed === 1 ? "1 file that holds one" : `${listed} files that hold one`}, each at its number (${notRead})`
    ),
  Broken: () =>
    err(
      `unions:check FAIL  a union is told apart by hand or left open. Write what each line says instead (${notRead}):`
    ),
  Unheld: () => err(`unions:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`),
  Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
  At: ({ place, form }) => err(`${place}  ${instead(form)}`),
  Standing: ({ file, words }) => err(`${file}  ${words}`),
  Ledger: ({ said }) => err(said),
  Unread: ({ place, why }) => err(`${place}  ${why}`)
})

/** A refusal and its problems, or a clean answer, with how many files the ledger lists, when there are none. */
const answered = (input: {
  readonly problems: ReadonlyArray<UnionsFinding>
  readonly listed: number
}): ReadonlyArray<UnionsFinding> =>
  A.isReadonlyArrayNonEmpty(input.problems)
    ? A.prepend(
        input.problems,
        A.some(
          input.problems,
          (problem) =>
            UnionsFinding.guards.At(problem) ||
            (UnionsFinding.guards.Standing(problem) && Standing.guards.Grew(problem.standing))
        )
          ? UnionsFinding.cases.Broken.make({})
          : UnionsFinding.cases.Unheld.make({})
      )
    : A.of(UnionsFinding.cases.Clean.make({ listed: input.listed }))

/** What one file's places say against the ledger: its places when it is not listed, else how its number moved. */
const againstLedger =
  (ledger: Ledger) => (at: { readonly file: string; readonly found: ReadonlyArray<UnionsFinding> }) =>
    O.match(standingOf(ledger, { file: at.file, now: A.length(at.found) }), {
      onNone: () => at.found,
      onSome: (standing) =>
        O.match(standingWords(standing, unionsLedger), {
          onNone: () => A.empty<UnionsFinding>(),
          // A file that gained a place shows them all, so the new one is found among them.
          onSome: (words) => {
            const said = UnionsFinding.cases.Standing.make({ file: at.file, words, standing })
            return Standing.guards.Grew(standing) ? A.prepend(at.found, said) : A.of<UnionsFinding>(said)
          }
        })
    })

/** One file as read: its places and the words its schemas declare, or why it was not read. */
const readIn = Effect.fn("Unions.readIn")(function* (
  file: string
): Effect.fn.Return<{ readonly file: string; readonly read: UnionsRead }, RepoError, Repo> {
  const repo = yield* Repo
  const source = yield* repo.text(repo.join(repo.root, file))
  return { file, read: readUnions({ file, source }) }
})

/**
 * One file's places as findings, or why it was not read. A word compared by hand, or a `switch` whose every case tests
 * a word, is a place only where a schema the law reads declares the word, or one of them, in any package
 * (goals/schema-and-unions, PLAN.md, step 3: any word refused the parser's own node types, which no schema declares; the
 * words of the same package only missed a web package's words declared in its contract; the switch since
 * explorations/ideal-architecture/decisions/2026-12-02-a-switch-counts-only-declared-words.md).
 */
const placesIn = (input: {
  readonly file: string
  readonly read: UnionsRead
  readonly declared: ReadonlyArray<string>
}): ReadonlyArray<UnionsFinding> =>
  O.match(input.read.unread, {
    onNone: () =>
      A.filterMap(input.read.found, ({ line, form, words }) =>
        A.isReadonlyArrayNonEmpty(words) && !A.some(words, (said) => A.contains(input.declared, said))
          ? Result.failVoid
          : Result.succeed(UnionsFinding.cases.At.make({ place: `${input.file}:${line}`, form }))
      ),
    onSome: ({ line, unread }) =>
      A.of<UnionsFinding>(
        UnionsFinding.cases.Unread.make({ place: `${input.file}:${line}`, why: unreadSentence(unread) })
      )
  })

/** Whether the law reads a file, named from the root: under `apps/` or `packages/`, and no test, vendored ui or kit's hashed file. */
const readByLaw =
  (hashed: ReadonlyArray<string>) =>
  (file: string): boolean =>
    A.some(unionsRead, (folder) => Str.startsWith(folder)(file)) &&
    !A.contains(hashed, file) &&
    !isTest(file) &&
    !isVendoredUi(file)

/**
 * Reads every code file git would commit under `apps/` and `packages/` that is not a test, from the repository's root,
 * but the kit's hashed files.
 *
 * @category rules
 */
export const unions = Effect.fn("Unions.unions")(function* (): Effect.fn.Return<
  ReadonlyArray<UnionsFinding>,
  RepoError,
  Repo
> {
  const ledger = yield* readLedger(unionsLedger)
  if (Result.isFailure(ledger)) {
    return A.make(UnionsFinding.cases.Unheld.make({}), UnionsFinding.cases.Ledger.make({ said: ledger.failure }))
  }
  const hashed = yield* hashedKitFiles()
  const listed = yield* codeFiles(readByLaw(hashed))
  if (Result.isFailure(listed)) {
    return A.make(UnionsFinding.cases.Unheld.make({}), UnionsFinding.cases.Unlisted.make({ why: listed.failure }))
  }
  const read = listed.success
  const files = yield* Effect.forEach(read, readIn, { concurrency: 16 })
  // The words the schemas of every file the law reads declare.
  const declared = A.dedupe(A.flatMap(files, ({ read: one }) => one.declared))
  const found = A.map(files, ({ file, read: one }) => ({
    file,
    found: placesIn({ file, read: one, declared })
  }))
  // A file the law could not read says only that, as `Waits.check.ts` does: its places are unknown, so it is never
  // held to the ledger, where it would read as clean and be told to take its line off.
  const held = A.flatMap(found, ({ file, found: places }) =>
    A.some(places, UnionsFinding.guards.Unread) ? places : againstLedger(ledger.success)({ file, found: places })
  )
  const against = yield* ledgerAgainst({ path: unionsLedger, now: ledger.success, files: read })
  return answered({
    problems: A.appendAll(
      A.map(against, (said) => UnionsFinding.cases.Ledger.make({ said })),
      held
    ),
    listed: A.length(ledgerFiles(ledger.success))
  })
})

/**
 * The words the schemas of every file the law reads declare; none when git does not list the files, so a word
 * compared by hand is then let through rather than refused on a guess.
 */
const declaredWords = Effect.fn("Unions.declaredWords")(function* (
  hashed: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const listed = yield* codeFiles(readByLaw(hashed))
  if (Result.isFailure(listed)) return A.empty<string>()
  const files = yield* Effect.forEach(listed.success, readIn, { concurrency: 16 })
  return A.dedupe(A.flatMap(files, ({ read }) => read.declared))
})

/** Whether a finding is a new break: a place in a file the ledger does not list, a listed file that grew, or a file not read. */
const isNewBreak = (finding: UnionsFinding): boolean =>
  UnionsFinding.guards.At(finding) ||
  UnionsFinding.guards.Unread(finding) ||
  (UnionsFinding.guards.Standing(finding) && Standing.guards.Grew(finding.standing))

/**
 * The law on the files named, as the edit hook asks it of the one file an edit wrote (`hook shapes`): only a new break
 * of each file, never a listed file that fell, which its commit takes off the ledger, and nothing when the ledger does
 * not hold, which `laws unions` says. The words every schema declares are read only when a named file compares a word
 * by hand or switches on words, so an edit that does neither reads one file.
 *
 * @category rules
 */
export const unionsFiles = Effect.fn("Unions.files")(function* (
  files: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<UnionsFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const ledger = yield* readLedger(unionsLedger)
  if (Result.isFailure(ledger)) return A.empty<UnionsFinding>()
  const hashed = yield* hashedKitFiles()
  const asked = A.filter(
    A.map(files, (file) => repo.relative(repo.resolve(repo.cwd, file), repo.root)),
    readByLaw(hashed)
  )
  const read = yield* Effect.forEach(asked, readIn, { concurrency: 1 })
  const comparesAWord = A.some(read, ({ read: one }) =>
    A.some(one.found, ({ words }) => A.isReadonlyArrayNonEmpty(words))
  )
  const declared = comparesAWord ? yield* declaredWords(hashed) : A.empty<string>()
  const held = A.flatMap(read, ({ file, read: one }) => {
    const places = placesIn({ file, read: one, declared })
    return A.some(places, UnionsFinding.guards.Unread) ? places : againstLedger(ledger.success)({ file, found: places })
  })
  return answered({ problems: A.filter(held, isNewBreak), listed: A.length(ledgerFiles(ledger.success)) })
})
