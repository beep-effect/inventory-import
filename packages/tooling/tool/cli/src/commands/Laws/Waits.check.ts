/**
 * No test waits in real time, and no source reads the wall clock where `TestClock` cannot reach it
 * (`docs/standards/engineering.md`, "Tests"). A real wait makes a
 * test slow, and on a busy machine lets the code's next timer fire first, so a right test fails now and then; a read
 * of the wall clock in source is one no test can set. The law refuses, in every code file git would commit under
 * `apps/` and `packages/`:
 *
 * 1. In a test (its support and fixtures included): `Effect.sleep`, and a call of `setTimeout`, bare or through
 *    `globalThis`, `window` or `self`. vi's fake timers are not refused: they are for a test where a library reads the
 *    real clock (decision "the law has named exceptions"). Each place is 1.
 * 2. In source: `DateTime.nowUnsafe`. Each read is 1.
 *
 * How a file is read, and what that reading cannot see, is in `internal/waitsCode.ts`. Not read: the files of
 * beep-effect's kit that `vendor:check` holds by their hashes (`kit.ts`), its copied tests among them.
 *
 * Two lists. `waitsExceptions`: each path that keeps its waits on purpose, with why; each is given by the repository's
 * owner, and an exception that names no file fails the run. It holds none yet. `ledgers/waits.json`: the files that
 * held places when the law came, each with how many, which only falls (`internal/ledger.ts`, compared with the ledger
 * where the branch left main); a file not listed is refused for its first place. A file's line comes off in the commit
 * that fixes it.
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

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { isCoveredBy } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { LawRead, unreadSentence } from "./internal/budget.ts"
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
import { WaitKind, readWaits } from "./internal/waitsCode.ts"

/** The ledger's file, from the root. */
export const waitsLedger = ledgerShard("waits")

/** The standard the law holds, from the root: every sentence points to it. */
const standard = "docs/standards/engineering.md"

/** The folders the law reads, from the root, each with its closing slash. */
export const waitsRead: ReadonlyArray<string> = ["apps/", "packages/"]

/**
 * One path that keeps its waits on purpose: a file, or a folder with its closing slash, and why.
 *
 * @category models
 */
export interface WaitsException {
  readonly path: string
  readonly why: string
}

/**
 * The paths that keep their waits on purpose, each Benjamin's decision: the library that reads the real clock there,
 * or why the wait is the point. None is given yet; the places are put to him in goals/test-services, pull request 4.
 */
export const waitsExceptions: ReadonlyArray<WaitsException> = []

/** Whether a path from the root is under an exception. */
const isExcepted =
  (exceptions: ReadonlyArray<WaitsException>) =>
  (file: string): boolean =>
    A.some(exceptions, ({ path }) => isCoveredBy(path)(file))

/**
 * No test waits in real time and no source reads the wall clock, or a refusal and each place
 *
 * **Details**
 *
 * What `laws waits` finds: nothing; a refusal and each place, with its kind; a listed file whose number moved; what the
 * ledger says; and a file or an exception it could not read.
 *
 * @category models
 */
export const WaitsFinding = S.TaggedUnion({
  Clean: {
    listed: S.Int.pipe(
      S.annotateKey({ description: "How many files the ledger still lists, each holding its number of places" })
    )
  },
  ...ledgerLawCases,
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" })),
    kind: WaitKind.pipe(S.annotateKey({ description: "What kind of place waits in real time or reads the wall clock" }))
  },
  Standing: {
    file: S.String.pipe(S.annotateKey({ description: "A listed file whose number of places moved" })),
    standing: Standing.pipe(S.annotateKey({ description: "How its number stands against the ledger's" })),
    ...standingFindingFields()
  },
  Unread: unreadFindingCase()
}).pipe(
  $I.annotate("WaitsFinding", {
    description: "No test waits in real time and no source reads the wall clock, or a refusal and each place"
  })
)

/**
 * The decoded value of `WaitsFinding`.
 *
 * @category models
 */
export type WaitsFinding = typeof WaitsFinding.Type

/**
 * The encoded value of `WaitsFinding`, written out.
 *
 * @category models
 */
export declare namespace WaitsFinding {
  /**
   * The encoded form accepted by the `WaitsFinding` schema.
   *
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Clean"; readonly listed: number }
    | { readonly _tag: "Broken" }
    | { readonly _tag: "Unheld" }
    | { readonly _tag: "Unlisted"; readonly why: string }
    | { readonly _tag: "At"; readonly place: string; readonly kind: WaitKind.Encoded }
    | { readonly _tag: "Standing"; readonly file: string; readonly standing: Standing.Encoded; readonly words: string }
    | { readonly _tag: "Ledger"; readonly said: string }
    | { readonly _tag: "Unread"; readonly place: string; readonly why: string }
}

/** What each kind of place is, and what to write instead. */
const insteadOf: (kind: WaitKind) => string = WaitKind.match({
  Sleep: () =>
    `a real wait in a test (Effect.sleep): put the test on TestClock instead. Fork the work (Effect.forkChild), move the clock with TestClock.adjust, then Fiber.join it; see ${standard}`,
  Timer: () =>
    `a real timer in a test (setTimeout): let the code under test wait on Effect's clock and move it with TestClock.adjust (fork, adjust, join); where a library reads the real clock, scope vi.useFakeTimers to the test and say which library in a comment; see ${standard}`,
  WallClock: () =>
    `a read of the wall clock in source (DateTime.nowUnsafe), which TestClock cannot move: yield* DateTime.now or Clock.currentTimeMillis in an Effect, so a test can set the time; see ${standard}`
})

/** What the law reads, and what it leaves, as the output names them each time. */
const notRead = (exceptions: ReadonlyArray<WaitsException>) =>
  `${A.join(waitsRead, " and ")} are read but the kit's hashed files; ${A.match(exceptions, {
    onEmpty: () => "no path is excepted",
    onNonEmpty: (all) =>
      `${A.join(
        A.map(all, ({ path }) => path),
        ", "
      )} are excepted`
  })}; the files in ${waitsLedger} are listed`

/**
 * The line each finding prints, for a law with `exceptions`.
 *
 * @category formatting
 */
export const waitsSentence = (exceptions: ReadonlyArray<WaitsException>): ((finding: WaitsFinding) => Line) =>
  WaitsFinding.match({
    // While the ledger lists a file, its places are still there: the sentence says how many files hold them.
    Clean: ({ listed }) =>
      out(
        listed === 0
          ? `waits:check OK  no test waits in real time and no source reads the wall clock (${notRead(exceptions)})`
          : `waits:check OK  no new real wait in a test and no new read of the wall clock in source: ${waitsLedger} still lists ${listed === 1 ? "1 file that holds one" : `${listed} files that hold one`}, each at its number (${notRead(exceptions)})`
      ),
    Broken: () =>
      err(
        `waits:check FAIL  a test waits in real time, or source reads the wall clock. Write what each line says instead (${notRead(exceptions)}):`
      ),
    Unheld: () => err(`waits:check FAIL  its ledger, or what it reads, does not hold (${notRead(exceptions)}):`),
    Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
    At: ({ kind, place }) => err(`${place}  ${insteadOf(kind)}`),
    Standing: ({ file, words }) => err(`${file}  ${words}`),
    Ledger: ({ said }) => err(said),
    Unread: ({ place, why }) => err(`${place}  ${why}`)
  })

/** A refusal and its problems, or a clean answer, with how many files the ledger lists, when there are none. */
const answered = (input: {
  readonly problems: ReadonlyArray<WaitsFinding>
  readonly listed: number
}): ReadonlyArray<WaitsFinding> =>
  A.isReadonlyArrayNonEmpty(input.problems)
    ? A.prepend(
        input.problems,
        A.some(
          input.problems,
          (problem) =>
            WaitsFinding.guards.At(problem) ||
            (WaitsFinding.guards.Standing(problem) && Standing.guards.Grew(problem.standing))
        )
          ? WaitsFinding.cases.Broken.make({})
          : WaitsFinding.cases.Unheld.make({})
      )
    : A.of(WaitsFinding.cases.Clean.make({ listed: input.listed }))

/** What one file's places say against the ledger: its places when it is not listed, else how its number moved. */
const againstLedger =
  (ledger: Ledger) => (at: { readonly file: string; readonly found: ReadonlyArray<WaitsFinding> }) =>
    O.match(standingOf(ledger, { file: at.file, now: A.length(at.found) }), {
      onNone: () => at.found,
      onSome: (standing) =>
        O.match(standingWords(standing, waitsLedger), {
          onNone: () => A.empty<WaitsFinding>(),
          // A file that gained a place shows them all, so the new one is found among them.
          onSome: (words) => {
            const said = WaitsFinding.cases.Standing.make({ file: at.file, words, standing })
            return Standing.guards.Grew(standing) ? A.prepend(at.found, said) : A.of<WaitsFinding>(said)
          }
        })
    })

/** The places in one file, each as a finding at its line, or why it was not read. */
const placesIn = Effect.fn("Waits.placesIn")(function* (
  file: string
): Effect.fn.Return<ReadonlyArray<WaitsFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const read = readWaits({ file, source: yield* repo.text(repo.join(repo.root, file)) })
  return LawRead.$match(read, {
    Read: ({ found }) =>
      A.map(found, ({ kind, line }) => WaitsFinding.cases.At.make({ place: `${file}:${line}`, kind })),
    Stopped: ({ line, unread }) =>
      A.of<WaitsFinding>(WaitsFinding.cases.Unread.make({ place: `${file}:${line}`, why: unreadSentence(unread) }))
  })
})

/**
 * Reads every code file git would commit under `apps/` and `packages/`, from the repository's root, but the kit's
 * hashed files and what `exceptions` names: the command passes `waitsExceptions`, a test the ones its tree holds.
 *
 * @category programs
 */
export const waits = Effect.fn("Waits.waits")(function* (
  exceptions: ReadonlyArray<WaitsException>
): Effect.fn.Return<ReadonlyArray<WaitsFinding>, RepoError, Repo> {
  const ledger = yield* readLedger(waitsLedger)
  if (Result.isFailure(ledger)) {
    return A.make(WaitsFinding.cases.Unheld.make({}), WaitsFinding.cases.Ledger.make({ said: ledger.failure }))
  }
  const hashed = yield* hashedKitFiles()
  const listed = yield* codeFiles(
    (file) => A.some(waitsRead, (folder) => Str.startsWith(folder)(file)) && !A.contains(hashed, file)
  )
  if (Result.isFailure(listed)) {
    return A.make(WaitsFinding.cases.Unheld.make({}), WaitsFinding.cases.Unlisted.make({ why: listed.failure }))
  }
  const files = listed.success
  const excepted = isExcepted(exceptions)
  const stale = A.filterMap(exceptions, ({ path }) =>
    A.some(files, (file) => isExcepted([{ path, why: "" }])(file))
      ? Result.failVoid
      : Result.succeed(
          WaitsFinding.cases.Unread.make({
            place: path,
            why: "is an exception of the law, but no file it reads is there: take it off"
          })
        )
  )
  const read = A.filter(files, (file) => !excepted(file))
  const found = yield* Effect.forEach(
    read,
    (file) => Effect.map(placesIn(file), (places) => ({ file, found: places })),
    { concurrency: 16 }
  )
  // A file the law could not read says only that, as `Promises.check.ts` does: its places are unknown, so it is never
  // held to the ledger, where it would read as clean and be told to take its line off, which the ledger cannot give back.
  const held = A.flatMap(found, ({ file, found: places }) =>
    A.some(places, WaitsFinding.guards.Unread) ? places : againstLedger(ledger.success)({ file, found: places })
  )
  const against = yield* ledgerAgainst({ path: waitsLedger, now: ledger.success, files: read })
  return answered({
    problems: A.appendAll(
      A.appendAll(
        stale,
        A.map(against, (said) => WaitsFinding.cases.Ledger.make({ said }))
      ),
      held
    ),
    listed: A.length(ledgerFiles(ledger.success))
  })
})
