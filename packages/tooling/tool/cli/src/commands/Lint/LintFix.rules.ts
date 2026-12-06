/**
 * What `lint:fix` makes of the safe fixes' outcome for each file, and what it prints for them. The one thing not to
 * break: a file is written back only when every fix that reads it settled with no fix stopping, so a file a fix
 * could not finish is left as it was and named.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"

import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import type { FixOutcome } from "../Fix/Fix.schema.ts"
import { Deferral, FixEnd } from "../Fix/Fix.schema.ts"
import { unreadSentence } from "../Laws/internal/budget.ts"
import { LintLawFixed, SafeFixFile, SafeFixesRun } from "./LintFix.schema.ts"

/** Why a file is left as it was: the laws concerned and what happened. */
interface LeftWhy {
  readonly laws: ReadonlyArray<string>
  readonly why: string
}

/** The laws whose rewrites the last pass wrote: the ones still writing when the cap was reached. */
const lastPassLaws = (outcome: FixOutcome): ReadonlyArray<string> =>
  pipe(
    A.filter(outcome.applied, (written) => written.pass === outcome.passes),
    A.map((written) => written.rewrite.law),
    A.dedupe
  )

/** Why the way the fixing ended leaves the file as it was; none when it settled. */
const endLeft = (outcome: FixOutcome): O.Option<LeftWhy> =>
  FixEnd.match(outcome.end, {
    Settled: () => O.none<LeftWhy>(),
    Unsettled: () =>
      O.some({ laws: lastPassLaws(outcome), why: `the fixes still wrote at the last of ${outcome.passes} passes` }),
    Unreadable: ({ unread }) =>
      O.some({ laws: A.empty<string>(), why: `it could not be read: ${unreadSentence(unread)}` }),
    Broken: ({ law, unread }) =>
      O.some({ laws: A.of(law), why: `the rewrites made text that could not be read: ${unreadSentence(unread)}` })
  })

/** A law that stopped on the file, and what was said of it. */
interface Stop {
  readonly law: string
  readonly message: string
}

/** A rewrite its own fix could not write, as a stop of that fix; none for one only left to a later pass. */
const faultStop: (deferral: Deferral) => O.Option<Stop> = Deferral.match({
  Overlapped: () => O.none<Stop>(),
  SelfOverlapping: ({ rewrite }) => O.some({ law: rewrite.law, message: `${rewrite.what}: two of its own edits meet` }),
  OutOfText: ({ rewrite }) =>
    O.some({
      law: rewrite.law,
      message: `${rewrite.what}: an edit ends before it starts or past the end of the text`
    })
})

/** Every stop on the file: each fix that stopped, then each rewrite a fix gave and could not write. */
const stopsOf = (outcome: FixOutcome): ReadonlyArray<Stop> =>
  A.appendAll(outcome.failed, A.filterMap(outcome.deferred, Filter.fromPredicateOption(faultStop)))

/** Why the file is left as it was: a fix that stopped first, then the way the fixing ended. */
const leftWhy = (outcome: FixOutcome): O.Option<LeftWhy> =>
  A.match(stopsOf(outcome), {
    onEmpty: () => endLeft(outcome),
    onNonEmpty: (failed) =>
      O.some({
        laws: A.dedupe(A.map(failed, (stopped) => stopped.law)),
        why: `a fix stopped: ${A.join(
          A.map(failed, (stopped) => stopped.message),
          "; "
        )}`
      })
  })

/** A file whose fixing settled: `Fixed` with each place's law when the text changed, else `Unchanged`. */
const settledFile = (at: {
  readonly file: string
  readonly before: string
  readonly outcome: FixOutcome
}): SafeFixFile =>
  A.match(at.outcome.applied, {
    onEmpty: () => SafeFixFile.cases.Unchanged.make({ file: at.file }),
    onNonEmpty: (applied): SafeFixFile =>
      at.outcome.text === at.before
        ? SafeFixFile.cases.Unchanged.make({ file: at.file })
        : SafeFixFile.cases.Fixed.make({ file: at.file, laws: A.map(applied, (written) => written.rewrite.law) })
  })

/**
 * What `lint:fix` makes of the safe fixes' outcome for one file: `Fixed` when they settled and changed its text,
 * `Unchanged` when they wrote nothing, and `Left`, with the laws and why, when a fix stopped or gave a rewrite it could
 * not write (its own edits meet, or one ends before it starts or past the text), the fixes did not settle, or a text
 * could not be read.
 *
 * **When to use**
 *
 * For each file `SafeFixes.fixFile` was given: only a `Fixed` file is written back.
 *
 * **Example** (Leaving a file whose text could not be read)
 *
 * ```ts
 * import { FixEnd, FixOutcome } from "../Fix/Fix.schema.ts"
 * import { Unread } from "../Laws/internal/budget.ts"
 * import { safeFixFileOf } from "./LintFix.rules.ts"
 *
 * const outcome = FixOutcome.make({
 *   text: "let = = 1",
 *   applied: [],
 *   deferred: [],
 *   failed: [],
 *   passes: 0,
 *   end: FixEnd.cases.Unreadable.make({ unread: Unread.cases.Names.make({}) })
 * })
 * safeFixFileOf({ file: "src/a.ts", before: "let = = 1", outcome })._tag // => "Left"
 * ```
 *
 * @category constructors
 */
export const safeFixFileOf = (at: {
  readonly file: string
  readonly before: string
  readonly outcome: FixOutcome
}): SafeFixFile =>
  O.match(leftWhy(at.outcome), {
    onNone: () => settledFile(at),
    onSome: (left): SafeFixFile => SafeFixFile.cases.Left.make({ file: at.file, laws: left.laws, why: left.why })
  })

/** How many times `law` stands in `laws`. */
const timesIn =
  (laws: ReadonlyArray<string>) =>
  (law: string): number =>
    A.length(A.filter(laws, (each) => each === law))

/** One law's count over the fixed files: the files it wrote in and the places it wrote. */
const lawFixedIn =
  (fixed: ReadonlyArray<SafeFixFile.Fixed>) =>
  (law: string): LintLawFixed =>
    LintLawFixed.make({
      law,
      files: A.length(A.filter(fixed, (file) => A.contains(file.laws, law))),
      places: timesIn(A.flatMap(fixed, (file) => file.laws))(law)
    })

/**
 * What the safe fixes did over a run: each law that wrote, by its check name in alphabetical order, with its files and
 * places; the files left as they were; the files a ledger names; and what was said of a ledger that could not be read.
 *
 * **Example** (Counting one law's places over two files)
 *
 * ```ts
 * import { SafeFixFile } from "./LintFix.schema.ts"
 * import { safeFixesRun } from "./LintFix.rules.ts"
 *
 * const files = [
 *   SafeFixFile.cases.Fixed.make({ file: "src/a.ts", laws: ["hazards:check", "hazards:check"] }),
 *   SafeFixFile.cases.Fixed.make({ file: "src/b.ts", laws: ["hazards:check"] })
 * ]
 * safeFixesRun({ files, ledgered: [], unreadLedgers: [] }).fixed[0]?.places // => 3
 * ```
 *
 * @category constructors
 */
export const safeFixesRun = (at: {
  readonly files: ReadonlyArray<SafeFixFile>
  readonly ledgered: ReadonlyArray<string>
  readonly unreadLedgers: ReadonlyArray<string>
}): SafeFixesRun => {
  const fixed = A.filter(at.files, SafeFixFile.guards.Fixed)
  const laws = pipe(
    A.flatMap(fixed, (file) => file.laws),
    A.dedupe,
    A.sort(Order.String)
  )
  return SafeFixesRun.make({
    fixed: A.map(laws, lawFixedIn(fixed)),
    left: A.filter(at.files, SafeFixFile.guards.Left),
    ledgered: at.ledgered,
    unreadLedgers: at.unreadLedgers
  })
}

/** `count` of a thing, with the word for one or for many. */
const counted =
  (words: { readonly one: string; readonly many: string }) =>
  (count: number): string =>
    `${count} ${count === 1 ? words.one : words.many}`

const places = counted({ one: "place", many: "places" })

const files = counted({ one: "file", many: "files" })

/** The laws a left file names, after its path; nothing when none is named. */
const lawsWords = (laws: ReadonlyArray<string>): string =>
  A.isReadonlyArrayEmpty(laws) ? "" : ` (${A.join(laws, ", ")})`

/** The line for the files a ledger names, when there are any. */
const ledgeredLines = (ledgered: ReadonlyArray<string>): ReadonlyArray<Line> =>
  A.match(ledgered, {
    onEmpty: () => A.empty<Line>(),
    onNonEmpty: (named) =>
      A.of(
        out(
          `lint:fix: safe fixes: ${files(A.length(named))} a law's ledger names left as they are, for a person or a sweep: ${A.join(named, ", ")}`
        )
      )
  })

/**
 * What `lint:fix` prints for the safe fixes: a line to standard output for each law that wrote, with its places and
 * files; a line to standard error for each file left as it was, with the laws and why, and for each ledger that could
 * not be read; and one line naming the files a ledger names.
 *
 * **Example** (Printing one law's places)
 *
 * ```ts
 * import { LintLawFixed, SafeFixesRun } from "./LintFix.schema.ts"
 * import { safeFixesLines } from "./LintFix.rules.ts"
 *
 * const run = SafeFixesRun.make({
 *   fixed: [LintLawFixed.make({ law: "hazards:check", files: 1, places: 2 })],
 *   left: [],
 *   ledgered: [],
 *   unreadLedgers: []
 * })
 * safeFixesLines(run)[0]?.text // => "lint:fix: safe fixes: hazards:check: 2 places in 1 file"
 * ```
 *
 * @category getters
 */
export const safeFixesLines = (run: SafeFixesRun): ReadonlyArray<Line> =>
  A.flatten([
    A.map(run.fixed, (law) => out(`lint:fix: safe fixes: ${law.law}: ${places(law.places)} in ${files(law.files)}`)),
    A.map(run.left, (left) =>
      err(`lint:fix: safe fixes: ${left.file}${lawsWords(left.laws)} left as it was: ${left.why}`)
    ),
    A.map(run.unreadLedgers, (said) =>
      err(`lint:fix: safe fixes: a ledger could not be read, so no file was fixed: ${said}`)
    ),
    ledgeredLines(run.ledgered)
  ])

/**
 * Whether the safe fixes left a problem: a file left as it was, or a ledger that could not be read. `lint:fix` counts
 * it as a fixer that left problems.
 *
 * **Example** (Finding no problem in a run that only wrote)
 *
 * ```ts
 * import { LintLawFixed, SafeFixesRun } from "./LintFix.schema.ts"
 * import { safeFixesLeftProblems } from "./LintFix.rules.ts"
 *
 * const run = SafeFixesRun.make({
 *   fixed: [LintLawFixed.make({ law: "hazards:check", files: 1, places: 1 })],
 *   left: [],
 *   ledgered: ["src/held.ts"],
 *   unreadLedgers: []
 * })
 * safeFixesLeftProblems(run) // => false
 * ```
 *
 * @category predicates
 */
export const safeFixesLeftProblems = (run: SafeFixesRun): boolean =>
  A.isReadonlyArrayNonEmpty(run.left) || A.isReadonlyArrayNonEmpty(run.unreadLedgers)
