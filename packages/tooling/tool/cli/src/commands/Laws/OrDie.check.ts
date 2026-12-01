/**
 * A failure is a defect only where right code or a good deploy rules it out: a broken invariant, encoding or decoding a
 * value our own code made, a setting at start (decision "a failure may be a defect only where right code or a good
 * deploy rules it out", 2026-12-01; `docs/standards/errors.md`, "A defect is a broken invariant"). So a defect is named
 * at its place: the error caught by its tag and answered with `Effect.die(Invariant.make({ message }))`, which
 * `die:check` reads, never `Effect.orDie` or `Effect.orDieWith`, which make every failure of an effect a defect without
 * saying which (decision "a defect is named at its place", 2026-12-01). The law refuses each of those two in every code
 * file git would commit under `apps/` and `packages/` that is not a test. Each place is 1.
 *
 * A test is not read: a test's layer may die on what it never expects. How a file is read, and what that reading
 * cannot see, is in `internal/orDieCode.ts`. Not read: the files of beep-effect's kit that `vendor:check` holds by
 * their hashes (`kit.ts`).
 *
 * `ledgers/or-die.json`, in each package: the files that held places on 2026-12-01, each with how many, which only
 * falls (`internal/ledger.ts`, compared with the ledger where the branch left main); a file not listed is refused for
 * its first place. A file's line comes off in the commit that rewrites its places: a typed failure the screen words
 * through `sayError`, or a named defect (reference-grade, step 6).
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
import { readOrDie } from "./internal/orDieCode.ts"

const $I = $RepoCliId.create("commands/Laws/OrDie.rules")

/** The ledger's file, from the root. */
export const orDieLedger = ledgerShard("or-die")

/** The standard the law holds, from the root: every sentence points to it. */
const standard = "docs/standards/errors.md"

/** The folders the law reads, from the root, each with its closing slash. */
export const orDieRead: ReadonlyArray<string> = ["apps/", "packages/"]

/**
 * What `laws unchecked` finds: nothing; a refusal and each place; a listed file whose number moved; what the ledger
 * says; and a file it could not read.
 *
 * @category schemas
 */
export const OrDieFinding = S.TaggedUnion({
  Clean: {
    listed: S.Int.pipe(
      S.annotateKey({ description: "How many files the ledger still lists, each holding its number of places" })
    )
  },
  ...ledgerLawCases,
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" }))
  },
  Standing: {
    file: S.String.pipe(S.annotateKey({ description: "A listed file whose number of places moved" })),
    grew: S.Boolean.pipe(
      S.annotateKey({ description: "Whether its number rose above the ledger's, which is a new place" })
    ),
    ...standingFindingFields()
  },
  Unread: unreadFindingCase()
}).pipe(
  $I.annoteSchema("OrDieFinding", {
    description: "No failure is made a defect without naming it (Effect.orDie), or a refusal and each place"
  })
)

/**
 * The decoded value of `OrDieFinding`.
 *
 * @category models
 */
export type OrDieFinding = typeof OrDieFinding.Type

/**
 * The encoded value of `OrDieFinding`, written out.
 *
 * @category models
 */
export declare namespace OrDieFinding {
  export type Encoded =
    | { readonly _tag: "Clean"; readonly listed: number }
    | { readonly _tag: "Refused"; readonly broken: boolean }
    | { readonly _tag: "Unlisted"; readonly why: string }
    | { readonly _tag: "At"; readonly place: string }
    | { readonly _tag: "Standing"; readonly file: string; readonly grew: boolean; readonly words: string }
    | { readonly _tag: "Ledger"; readonly said: string }
    | { readonly _tag: "Unread"; readonly place: string; readonly why: string }
}

/** What a place is, and what to write instead. */
const instead = `every failure made a defect unnamed (Effect.orDie): a failure a person can meet (storage, an outside system, a stored row that no longer decodes, outside input, a refusal, a timeout) is a typed failure the screen words through sayError; one right code or a good deploy rules out (a broken invariant, our own value's encode or decode, a setting at start) is caught by its tag and answered with Effect.die(Invariant.make({ message })), saying what broke; see ${standard}, "A defect is a broken invariant"`

/** What the law reads, and what it leaves, as the output names them each time. */
const notRead = `${A.join(orDieRead, " and ")} are read but tests and the kit's hashed files; the files in ${orDieLedger} are listed`

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const orDieSentence: (finding: OrDieFinding) => Line = OrDieFinding.match({
  // While the ledger lists a file, its places are still there: the sentence says how many files hold them.
  Clean: ({ listed }) =>
    out(
      listed === 0
        ? `or-die:check OK  no failure is made a defect unnamed (${notRead})`
        : `or-die:check OK  no new failure made a defect unnamed: ${orDieLedger} still lists ${listed === 1 ? "1 file that holds one" : `${listed} files that hold one`}, each at its number (${notRead})`
    ),
  Refused: ({ broken }) =>
    broken
      ? err(`or-die:check FAIL  a failure is made a defect unnamed. Write what each line says instead (${notRead}):`)
      : err(`or-die:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`),
  Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
  At: ({ place }) => err(`${place}  ${instead}`),
  Standing: ({ file, words }) => err(`${file}  ${words}`),
  Ledger: ({ said }) => err(said),
  Unread: ({ place, why }) => err(`${place}  ${why}`)
})

/** A refusal and its problems, or a clean answer, with how many files the ledger lists, when there are none. */
const answered = (input: {
  readonly problems: ReadonlyArray<OrDieFinding>
  readonly listed: number
}): ReadonlyArray<OrDieFinding> =>
  A.isReadonlyArrayNonEmpty(input.problems)
    ? A.prepend(
        input.problems,
        OrDieFinding.cases.Refused.make({
          broken: A.some(
            input.problems,
            (problem) => OrDieFinding.guards.At(problem) || (OrDieFinding.guards.Standing(problem) && problem.grew)
          )
        })
      )
    : A.of(OrDieFinding.cases.Clean.make({ listed: input.listed }))

/** What one file's places say against the ledger: its places when it is not listed, else how its number moved. */
const againstLedger =
  (ledger: Ledger) => (at: { readonly file: string; readonly found: ReadonlyArray<OrDieFinding> }) =>
    O.match(standingOf(ledger, { file: at.file, now: A.length(at.found) }), {
      onNone: () => at.found,
      onSome: (standing) =>
        O.match(standingWords(standing, orDieLedger), {
          onNone: () => A.empty<OrDieFinding>(),
          // A file that gained a place shows them all, so the new one is found among them.
          onSome: (words) => {
            const grew = Standing.$is("Grew")(standing)
            const said = OrDieFinding.cases.Standing.make({ file: at.file, words, grew })
            return grew ? A.prepend(at.found, said) : A.of<OrDieFinding>(said)
          }
        })
    })

/** The places in one file, each as a finding at its line, or why it was not read. */
const placesIn = Effect.fn("OrDie.placesIn")(function* (
  file: string
): Effect.fn.Return<ReadonlyArray<OrDieFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const source = yield* repo.text(repo.join(repo.root, file))
  const read = readOrDie({ file, source })
  return O.match(read.unread, {
    onNone: () => A.map(read.found, (line) => OrDieFinding.cases.At.make({ place: `${file}:${line}` })),
    onSome: ({ line, unread }) =>
      A.of<OrDieFinding>(OrDieFinding.cases.Unread.make({ place: `${file}:${line}`, why: unreadSentence(unread) }))
  })
})

/**
 * Reads every code file git would commit under `apps/` and `packages/` that is not a test, from the repository's root,
 * but the kit's hashed files.
 *
 * @category rules
 */
export const orDie = Effect.fn("OrDie.orDie")(function* (): Effect.fn.Return<
  ReadonlyArray<OrDieFinding>,
  RepoError,
  Repo
> {
  const ledger = yield* readLedger(orDieLedger)
  if (Result.isFailure(ledger)) {
    return A.make(
      OrDieFinding.cases.Refused.make({ broken: false }),
      OrDieFinding.cases.Ledger.make({ said: ledger.failure })
    )
  }
  const hashed = yield* hashedKitFiles()
  const listed = yield* codeFiles(
    (file) => A.some(orDieRead, (folder) => Str.startsWith(folder)(file)) && !A.contains(hashed, file) && !isTest(file)
  )
  if (Result.isFailure(listed)) {
    return A.make(
      OrDieFinding.cases.Refused.make({ broken: false }),
      OrDieFinding.cases.Unlisted.make({ why: listed.failure })
    )
  }
  const read = listed.success
  const found = yield* Effect.forEach(
    read,
    (file) => Effect.map(placesIn(file), (places) => ({ file, found: places })),
    { concurrency: 16 }
  )
  // A file the law could not read says only that, as `Waits.check.ts` does: its places are unknown, so it is never
  // held to the ledger, where it would read as clean and be told to take its line off.
  const held = A.flatMap(found, ({ file, found: places }) =>
    A.some(places, OrDieFinding.guards.Unread) ? places : againstLedger(ledger.success)({ file, found: places })
  )
  const against = yield* ledgerAgainst({ path: orDieLedger, now: ledger.success, files: read })
  return answered({
    problems: A.appendAll(
      A.map(against, (said) => OrDieFinding.cases.Ledger.make({ said })),
      held
    ),
    listed: A.length(ledgerFiles(ledger.success))
  })
})
