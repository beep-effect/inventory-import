/**
 * A value typed as a schema's class is valid wherever it is held (Benjamin, 2026-11-30, "an unchecked value is decoded
 * or proved"; `docs/standards/schema-first.md`, SF-11). So a constructor's checks are turned off
 * (`X.make({ … }, { disableChecks: true })`) only inside a schema's decode, where the value was just decoded by the
 * schema the transformation starts from (Benjamin, 2026-12-01, "inside a schema's decode"). The law refuses every
 * property named `disableChecks` anywhere else, in every code file git would commit under `apps/` and `packages/`
 * that is not a test. Each place is 1.
 *
 * A test is not read: a test builds a value its checks would refuse on purpose, to show what refuses it. How a file is
 * read, and what that reading cannot see, is in `internal/uncheckedCode.ts`. Not read: the files of beep-effect's kit
 * that `vendor:check` holds by their hashes (`kit.ts`).
 *
 * `ledgers/unchecked.json`, in each package: the files that held places on 2026-12-01, each with how many, which only
 * falls (`internal/ledger.ts`, compared with the ledger where the branch left main); a file not listed is refused for
 * its first place. A file's line comes off in the commit that rewrites its places to decode or to a checked
 * constructor (reference-grade, step 5).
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
import { readUnchecked } from "./internal/uncheckedCode.ts"

const $I = $RepoCliId.create("commands/Laws/Unchecked.rules")

/** The ledger's file, from the root. */
export const uncheckedLedger = ledgerShard("unchecked")

/** The standard the law holds, from the root: every sentence points to it. */
const standard = "docs/standards/schema-first.md"

/** The folders the law reads, from the root, each with its closing slash. */
export const uncheckedRead: ReadonlyArray<string> = ["apps/", "packages/"]

/**
 * What `laws unchecked` finds: nothing; a refusal and each place; a listed file whose number moved; what the ledger
 * says; and a file it could not read.
 *
 * @category schemas
 */
export const UncheckedFinding = S.TaggedUnion({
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
  $I.annoteSchema("UncheckedFinding", {
    description: "No constructor's checks are turned off outside a schema's decode, or a refusal and each place"
  })
)

/**
 * The decoded value of `UncheckedFinding`.
 *
 * @category models
 */
export type UncheckedFinding = typeof UncheckedFinding.Type

/**
 * The encoded value of `UncheckedFinding`, written out.
 *
 * @category models
 */
export declare namespace UncheckedFinding {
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
const instead = `a constructor's checks turned off outside a schema's decode (disableChecks): decode the data through the schema (S.decodeEffect(X)) and handle its refusal, or build it with X.make({ … }) and its checks on; the unchecked constructor stays only inside the decode of S.decodeTo or a SchemaTransformation, on a value just decoded; see ${standard}, SF-11`

/** What the law reads, and what it leaves, as the output names them each time. */
const notRead = `${A.join(uncheckedRead, " and ")} are read but tests and the kit's hashed files; the files in ${uncheckedLedger} are listed`

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const uncheckedSentence: (finding: UncheckedFinding) => Line = UncheckedFinding.match({
  // While the ledger lists a file, its places are still there: the sentence says how many files hold them.
  Clean: ({ listed }) =>
    out(
      listed === 0
        ? `unchecked:check OK  no constructor's checks are turned off outside a schema's decode (${notRead})`
        : `unchecked:check OK  no new constructor with its checks turned off outside a schema's decode: ${uncheckedLedger} still lists ${listed === 1 ? "1 file that holds one" : `${listed} files that hold one`}, each at its number (${notRead})`
    ),
  Refused: ({ broken }) =>
    broken
      ? err(
          `unchecked:check FAIL  a constructor's checks are turned off outside a schema's decode. Write what each line says instead (${notRead}):`
        )
      : err(`unchecked:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`),
  Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
  At: ({ place }) => err(`${place}  ${instead}`),
  Standing: ({ file, words }) => err(`${file}  ${words}`),
  Ledger: ({ said }) => err(said),
  Unread: ({ place, why }) => err(`${place}  ${why}`)
})

/** A refusal and its problems, or a clean answer, with how many files the ledger lists, when there are none. */
const answered = (input: {
  readonly problems: ReadonlyArray<UncheckedFinding>
  readonly listed: number
}): ReadonlyArray<UncheckedFinding> =>
  A.isReadonlyArrayNonEmpty(input.problems)
    ? A.prepend(
        input.problems,
        UncheckedFinding.cases.Refused.make({
          broken: A.some(
            input.problems,
            (problem) =>
              UncheckedFinding.guards.At(problem) || (UncheckedFinding.guards.Standing(problem) && problem.grew)
          )
        })
      )
    : A.of(UncheckedFinding.cases.Clean.make({ listed: input.listed }))

/** What one file's places say against the ledger: its places when it is not listed, else how its number moved. */
const againstLedger =
  (ledger: Ledger) => (at: { readonly file: string; readonly found: ReadonlyArray<UncheckedFinding> }) =>
    O.match(standingOf(ledger, { file: at.file, now: A.length(at.found) }), {
      onNone: () => at.found,
      onSome: (standing) =>
        O.match(standingWords(standing, uncheckedLedger), {
          onNone: () => A.empty<UncheckedFinding>(),
          // A file that gained a place shows them all, so the new one is found among them.
          onSome: (words) => {
            const grew = Standing.$is("Grew")(standing)
            const said = UncheckedFinding.cases.Standing.make({ file: at.file, words, grew })
            return grew ? A.prepend(at.found, said) : A.of<UncheckedFinding>(said)
          }
        })
    })

/** The places in one file, each as a finding at its line, or why it was not read. */
const placesIn = Effect.fn("Unchecked.placesIn")(function* (
  file: string
): Effect.fn.Return<ReadonlyArray<UncheckedFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const source = yield* repo.text(repo.join(repo.root, file))
  const read = readUnchecked({ file, source })
  return O.match(read.unread, {
    onNone: () => A.map(read.found, (line) => UncheckedFinding.cases.At.make({ place: `${file}:${line}` })),
    onSome: ({ line, unread }) =>
      A.of<UncheckedFinding>(
        UncheckedFinding.cases.Unread.make({ place: `${file}:${line}`, why: unreadSentence(unread) })
      )
  })
})

/**
 * Reads every code file git would commit under `apps/` and `packages/` that is not a test, from the repository's root,
 * but the kit's hashed files.
 *
 * @category rules
 */
export const unchecked = Effect.fn("Unchecked.unchecked")(function* (): Effect.fn.Return<
  ReadonlyArray<UncheckedFinding>,
  RepoError,
  Repo
> {
  const ledger = yield* readLedger(uncheckedLedger)
  if (Result.isFailure(ledger)) {
    return A.make(
      UncheckedFinding.cases.Refused.make({ broken: false }),
      UncheckedFinding.cases.Ledger.make({ said: ledger.failure })
    )
  }
  const hashed = yield* hashedKitFiles()
  const listed = yield* codeFiles(
    (file) =>
      A.some(uncheckedRead, (folder) => Str.startsWith(folder)(file)) && !A.contains(hashed, file) && !isTest(file)
  )
  if (Result.isFailure(listed)) {
    return A.make(
      UncheckedFinding.cases.Refused.make({ broken: false }),
      UncheckedFinding.cases.Unlisted.make({ why: listed.failure })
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
    A.some(places, UncheckedFinding.guards.Unread) ? places : againstLedger(ledger.success)({ file, found: places })
  )
  const against = yield* ledgerAgainst({ path: uncheckedLedger, now: ledger.success, files: read })
  return answered({
    problems: A.appendAll(
      A.map(against, (said) => UncheckedFinding.cases.Ledger.make({ said })),
      held
    ),
    listed: A.length(ledgerFiles(ledger.success))
  })
})
