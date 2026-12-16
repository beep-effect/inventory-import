/**
 * The one-parse runner of the safe fixes: a file's text parsed once a pass, the one tree given to every law that has a
 * `fix` and reads the file, the rewrites written through the one applier, and the passes repeated until one writes
 * nothing or the cap is reached. The one thing not to break: it never throws on a file and never gives back text it
 * could not read, so a text that does not parse is left as it was, and a pass that breaks the text keeps only the laws
 * before the one that broke it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { Unread } from "../Laws/internal/budget.ts"
import { linesOf } from "../Laws/internal/lines.ts"
import type { ListedSource, ListedSpec } from "../Laws/internal/listed.ts"
import { exceptedIn, readsFileOf } from "../Laws/internal/listed.ts"
import type { Node } from "../Laws/internal/tryCode.ts"
import { readProgram } from "../Laws/internal/tryCode.ts"
import { accepted, appliedTo } from "./Fix.rules.ts"
import type { Deferral, RewriteDraft } from "./Fix.schema.ts"
import { AppliedRewrite, FixEnd, FixFailure, FixOutcome, FixSubject, Rewrite } from "./Fix.schema.ts"
import { maxFixPasses } from "./SafeFixes.data.ts"

/**
 * Whether a law's fix is given a file: the law has a `fix` and reads the file, as its run over the tree would.
 *
 * **Details**
 *
 * The law reads the file as `readsFileOf` says: code, in no folder of `leftOut`, not a file the kit holds by its hash
 * when the law leaves the kit out, and passing `readsFile` when the law has one. A file the law's exceptions name is
 * not fixed either: an exception holds an exact number of places, which a fix would leave wrong. Nor is a file the
 * subject's `ledgered` names the law for: its ledger holds a number of places for the file, which the whole tree's
 * check would refuse as fallen once the fix lowered it; a sweep, which lowers the ledger, gives a subject with no
 * `ledgered`.
 *
 * @category predicates
 */
export const fixesFile: {
  /**
   * Data-last. Leaving a file the law's exceptions name.
   *
   * **Example** (Leaving a file the law's exceptions name)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { dual } from "effect/Function"
   * import { emptyChecksSpec } from "../Laws/IdiomRules.check.ts"
   * import type { ListedSource, ListedSpec } from "../Laws/internal/listed.ts"
   * import type { Node } from "../Laws/internal/tryCode.ts"
   * import type { RewriteDraft } from "./Fix.schema.ts"
   * import { FixSubject } from "./Fix.schema.ts"
   * import { fixesFile } from "./SafeFixes.rules.ts"
   *
   * const fixing: ListedSpec = {
   *   ...emptyChecksSpec,
   *   fix: dual(2, (_program: Node, _read: ListedSource): ReadonlyArray<RewriteDraft> => A.empty())
   * }
   * const excepted = "packages/catalog/domain/src/Review/CellReading.rules.ts"
   * fixesFile(FixSubject.make({ file: excepted, source: "", hashedKit: [] }))(fixing) // => false
   * ```
   */
  (subject: FixSubject): (spec: ListedSpec) => boolean
  /**
   * Data-first. Leaving every file to a law with no fix.
   *
   * **Example** (Leaving every file to a law with no fix)
   *
   * ```ts
   * import { emptyChecksSpec } from "../Laws/IdiomRules.check.ts"
   * import { FixSubject } from "./Fix.schema.ts"
   * import { fixesFile } from "./SafeFixes.rules.ts"
   *
   * fixesFile(emptyChecksSpec, FixSubject.make({ file: "src/a.ts", source: "", hashedKit: [] })) // => false
   * ```
   */
  (spec: ListedSpec, subject: FixSubject): boolean
} = dual(
  2,
  (spec: ListedSpec, subject: FixSubject): boolean =>
    spec.fix !== undefined &&
    readsFileOf(spec, subject) &&
    exceptedIn(spec)(subject.file) === 0 &&
    !A.contains(subject.ledgered, spec.check)
)

/**
 * The text as it was given, with nothing written and no pass run, `Settled`.
 *
 * **When to use**
 *
 * For a file no fix is given: no law's fix reads it, or it lies outside the repository.
 *
 * **Example** (Leaving a text as it was)
 *
 * ```ts
 * import { leftAsIs } from "./SafeFixes.rules.ts"
 *
 * leftAsIs("var a = 1").passes // => 0
 * ```
 *
 * @category constructors
 */
export const leftAsIs = (source: string): FixOutcome =>
  FixOutcome.make({
    text: source,
    applied: [],
    deferred: [],
    failed: [],
    passes: 0,
    end: FixEnd.cases.Settled.make({})
  })

/** A law's fix with the check name its rewrites carry. */
interface Fixing {
  readonly law: string
  readonly fix: Exclude<ListedSpec["fix"], undefined>
}

/** What one pass wrote: its text, and the rewrites it wrote, left and could not get. */
interface Written {
  readonly text: string
  readonly applied: ReadonlyArray<AppliedRewrite>
  readonly deferred: ReadonlyArray<Deferral>
  readonly failed: ReadonlyArray<FixFailure>
}

/** The passes from one parsed text on, with what the passes before it wrote. */
interface Settling {
  readonly subject: FixSubject
  readonly fixings: ReadonlyArray<Fixing>
  readonly program: Node
  readonly comments: ReadonlyArray<unknown>
  readonly kept: ReadonlyArray<AppliedRewrite>
  readonly passes: number
  readonly cap: number
}

/** A fix's drafts by the offset each stands at; drafts at one offset keep the order the fix gave. */
const byAt: Order.Order<RewriteDraft> = Order.mapInput(Order.Number, (draft: RewriteDraft) => draft.at)

/** What a fix said when it threw: its message, or a sentence of ours. */
const thrownSaid = (cause: unknown): string =>
  P.hasProperty(cause, "message") && P.isString(cause.message) && /\S/.test(cause.message)
    ? cause.message
    : "the fix stopped without saying why"

/** A draft named by the law whose fix made it. */
const stamped =
  (law: string) =>
  (draft: RewriteDraft): Rewrite =>
    Rewrite.make({ law, at: draft.at, what: draft.what, edits: draft.edits })

/** One law's fix given the tree: its rewrites by offset, each named by the law, or what the fix said when it stopped. */
const rewritesOf =
  (tree: { readonly program: Node; readonly read: ListedSource }) =>
  (fixing: Fixing): Result.Result<ReadonlyArray<Rewrite>, FixFailure> =>
    Result.try({
      try: () => pipe(fixing.fix(tree.program, tree.read), A.sort(byAt), A.map(stamped(fixing.law))),
      catch: (cause) => FixFailure.make({ law: fixing.law, message: thrownSaid(cause) })
    })

/** The fixes of the laws that read the file, each with its law's check name. */
const fixingsOf =
  (subject: FixSubject) =>
  (spec: ListedSpec): ReadonlyArray<Fixing> =>
    spec.fix !== undefined && fixesFile(spec, subject) ? A.of({ law: spec.check, fix: spec.fix }) : A.empty()

/** One pass: the tree given to every law's fix, the rewrites accepted, and the text with them written. */
const passWith = (at: { readonly settling: Settling; readonly pass: number }): Written => {
  const { subject, program, comments } = at.settling
  const read = { file: subject.file, source: subject.source, comments }
  const [given, failed] = pipe(at.settling.fixings, A.map(rewritesOf({ program, read })), A.separate)
  const pass = pipe(A.flatten(given), accepted(Str.length(subject.source)))
  const lineOf = linesOf(subject.source)
  const edits = A.flatMap(pass.applied, (rewrite) => rewrite.edits)
  return {
    text: appliedTo(subject.source, edits),
    applied: A.map(pass.applied, (rewrite) =>
      AppliedRewrite.make({ rewrite, pass: at.pass, line: lineOf(rewrite.at) })
    ),
    deferred: pass.deferred,
    failed
  }
}

/**
 * The outcome of a pass whose text did not parse: the pass's rewrites written again law by law, in order, the longest
 * run of laws whose text parses kept, and the first law past it named.
 */
const brokenAt = (at: {
  readonly settling: Settling
  readonly written: Written
  readonly applied: A.NonEmptyReadonlyArray<AppliedRewrite>
  readonly pass: number
  readonly unread: Unread
}): FixOutcome => {
  const { subject } = at.settling
  const laws = pipe(
    at.applied,
    A.map((written) => written.rewrite.law),
    A.dedupe
  )
  const upTo = (count: number): ReadonlyArray<AppliedRewrite> => {
    const taken = A.take(laws, count)
    return A.filter(at.applied, (written) => A.contains(taken, written.rewrite.law))
  }
  const textUpTo = (count: number): string => {
    const edits = A.flatMap(upTo(count), (written) => written.rewrite.edits)
    return appliedTo(subject.source, edits)
  }
  // The text with every law's rewrites is known not to parse: the last law needs no parse of its own to be named.
  const breaking = pipe(
    A.dropRight(laws, 1),
    A.findFirst((law, before) =>
      pipe(
        readProgram({ file: subject.file, source: textUpTo(before + 1) }),
        Result.getFailure,
        O.map((stopped) => ({ law, before, unread: stopped.unread }))
      )
    )
  )
  const found = O.getOrElse(breaking, () => ({
    law: A.lastNonEmpty(laws),
    before: A.length(laws) - 1,
    unread: at.unread
  }))
  const keptOfPass = upTo(found.before)
  return FixOutcome.make({
    text: textUpTo(found.before),
    applied: A.appendAll(at.settling.kept, keptOfPass),
    deferred: at.written.deferred,
    failed: at.written.failed,
    passes: at.pass,
    end: FixEnd.cases.Broken.make({ law: found.law, unread: found.unread })
  })
}

/** The passes from a parsed text on, until one writes nothing, breaks the text, or is the last the cap allows. */
const settled = (settling: Settling): FixOutcome => {
  const pass = settling.passes + 1
  const written = passWith({ settling, pass })
  const applied = written.applied
  const outcome = (last: { readonly text: string; readonly end: FixEnd }): FixOutcome =>
    FixOutcome.make({
      text: last.text,
      applied: A.appendAll(settling.kept, applied),
      deferred: written.deferred,
      failed: written.failed,
      passes: pass,
      end: last.end
    })
  if (!A.isReadonlyArrayNonEmpty(applied)) {
    return outcome({ text: settling.subject.source, end: FixEnd.cases.Settled.make({}) })
  }
  return Result.match(readProgram({ file: settling.subject.file, source: written.text }), {
    onFailure: (stopped) => brokenAt({ settling, written, applied, pass, unread: stopped.unread }),
    onSuccess: (tree) =>
      pass >= settling.cap
        ? outcome({ text: written.text, end: FixEnd.cases.Unsettled.make({}) })
        : settled({
            subject: FixSubject.make({
              file: settling.subject.file,
              source: written.text,
              hashedKit: settling.subject.hashedKit,
              ledgered: settling.subject.ledgered
            }),
            fixings: settling.fixings,
            program: tree.program,
            comments: tree.comments,
            kept: A.appendAll(settling.kept, applied),
            passes: pass,
            cap: settling.cap
          })
  })
}

/** The passes over one file, at most `cap` of them. */
const fixedWithin = (at: {
  readonly subject: FixSubject
  readonly specs: ReadonlyArray<ListedSpec>
  readonly cap: number
}): FixOutcome => {
  const fixings = A.flatMap(at.specs, fixingsOf(at.subject))
  if (A.isReadonlyArrayEmpty(fixings)) return leftAsIs(at.subject.source)
  return Result.match(readProgram(at.subject), {
    onFailure: (stopped) =>
      FixOutcome.make({
        text: at.subject.source,
        applied: [],
        deferred: [],
        failed: [],
        passes: 0,
        end: FixEnd.cases.Unreadable.make({ unread: stopped.unread })
      }),
    onSuccess: (tree) =>
      settled({
        subject: at.subject,
        fixings,
        program: tree.program,
        comments: tree.comments,
        kept: A.empty(),
        passes: 0,
        cap: at.cap
      })
  })
}

/**
 * One pass of the safe fixes over one file: its text parsed once, the tree given to the fix of every law that reads
 * the file, the rewrites they give written through the one applier, and the text they make parsed.
 *
 * **When to use**
 *
 * Where one pass is wanted, as a test of one fix runs it; the hook and `lint:fix` run `fixedPoint`.
 *
 * **Details**
 *
 * It is `fixedPoint` with a cap of one pass, and ends as it does: `Settled` when the pass wrote nothing, `Unsettled`
 * when it wrote and its text parses, `Broken` when its text does not parse, and `Unreadable`, with no pass, when the
 * text given does not.
 *
 * @category getters
 */
export const fixedOnce: {
  /**
   * Data-last. Running one pass in a pipe.
   *
   * **Example** (Running one pass in a pipe)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { dual, pipe } from "effect/Function"
   * import * as Str from "effect/String"
   * import { emptyChecksSpec } from "../Laws/IdiomRules.check.ts"
   * import type { ListedSource, ListedSpec } from "../Laws/internal/listed.ts"
   * import type { Node } from "../Laws/internal/tryCode.ts"
   * import { FixSubject, RewriteDraft, SpanEdit } from "./Fix.schema.ts"
   * import { fixedOnce } from "./SafeFixes.rules.ts"
   *
   * const lets: ListedSpec = {
   *   ...emptyChecksSpec,
   *   check: "lets:check",
   *   fix: dual(2, (_program: Node, read: ListedSource): ReadonlyArray<RewriteDraft> =>
   *     Str.startsWith("var ")(read.source)
   *       ? A.of(RewriteDraft.make({ at: 0, what: "let for var", edits: [SpanEdit.make({ start: 0, end: 3, text: "let" })] }))
   *       : A.empty()
   *   )
   * }
   * pipe(FixSubject.make({ file: "src/a.ts", source: "var a = 1", hashedKit: [] }), fixedOnce([lets])).text // => "let a = 1"
   * ```
   */
  (specs: ReadonlyArray<ListedSpec>): (subject: FixSubject) => FixOutcome
  /**
   * Data-first. Leaving a text that does not parse.
   *
   * **Example** (Leaving a text that does not parse)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { dual } from "effect/Function"
   * import { emptyChecksSpec } from "../Laws/IdiomRules.check.ts"
   * import type { ListedSource, ListedSpec } from "../Laws/internal/listed.ts"
   * import type { Node } from "../Laws/internal/tryCode.ts"
   * import type { RewriteDraft } from "./Fix.schema.ts"
   * import { FixSubject } from "./Fix.schema.ts"
   * import { fixedOnce } from "./SafeFixes.rules.ts"
   *
   * const fixing: ListedSpec = {
   *   ...emptyChecksSpec,
   *   fix: dual(2, (_program: Node, _read: ListedSource): ReadonlyArray<RewriteDraft> => A.empty())
   * }
   * fixedOnce(FixSubject.make({ file: "src/a.ts", source: "let = = 1", hashedKit: [] }), [fixing]).end._tag // => "Unreadable"
   * ```
   */
  (subject: FixSubject, specs: ReadonlyArray<ListedSpec>): FixOutcome
} = dual(2, (subject: FixSubject, specs: ReadonlyArray<ListedSpec>): FixOutcome =>
  fixedWithin({ subject, specs, cap: 1 })
)

/**
 * The safe fixes of one file, pass after pass, until a pass writes nothing or the cap is reached.
 *
 * **When to use**
 *
 * For every file the edit hook or `lint:fix` fixes: a rewrite left because it met another, and a place one fix makes
 * that another repairs, land in a later pass.
 *
 * **Details**
 *
 * The laws are taken in the order of `specs`, each law's rewrites by the offset they stand at, and `accepted` decides
 * which are written. Each pass reads the text the last one gave and parses what it writes, once; that tree is the next
 * pass's. It ends `Settled` at the first pass that writes nothing, and `Unsettled` when the last pass the cap allows
 * (`maxFixPasses`) still wrote, which a fix that fights itself or another reaches; its text parses either way. A text
 * given that cannot be read ends `Unreadable`, unchanged, with no pass. When a pass makes a text that cannot be read,
 * its rewrites are written again law by law, in order: the text keeps the laws before the first whose rewrites break
 * it, and the outcome ends `Broken`, naming that law. A fix that throws is listed in `failed`, and the other laws'
 * rewrites are written. `applied` holds every rewrite written, with its pass and its line in the text that pass read.
 *
 * **Gotchas**
 *
 * Nothing is formatted: the caller runs oxfmt once after.
 *
 * @category getters
 */
export const fixedPoint: {
  /**
   * Data-last. Settling a file in a pipe.
   *
   * **Example** (Settling a file in a pipe)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { dual, pipe } from "effect/Function"
   * import * as Str from "effect/String"
   * import { emptyChecksSpec } from "../Laws/IdiomRules.check.ts"
   * import type { ListedSource, ListedSpec } from "../Laws/internal/listed.ts"
   * import type { Node } from "../Laws/internal/tryCode.ts"
   * import { FixSubject, RewriteDraft, SpanEdit } from "./Fix.schema.ts"
   * import { fixedPoint } from "./SafeFixes.rules.ts"
   *
   * const lets: ListedSpec = {
   *   ...emptyChecksSpec,
   *   check: "lets:check",
   *   fix: dual(2, (_program: Node, read: ListedSource): ReadonlyArray<RewriteDraft> =>
   *     Str.startsWith("var ")(read.source)
   *       ? A.of(RewriteDraft.make({ at: 0, what: "let for var", edits: [SpanEdit.make({ start: 0, end: 3, text: "let" })] }))
   *       : A.empty()
   *   )
   * }
   * pipe(FixSubject.make({ file: "src/a.ts", source: "var a = 1", hashedKit: [] }), fixedPoint([lets])).end._tag // => "Settled"
   * ```
   */
  (specs: ReadonlyArray<ListedSpec>): (subject: FixSubject) => FixOutcome
  /**
   * Data-first. Counting the passes a file took.
   *
   * **Example** (Counting the passes a file took)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { dual } from "effect/Function"
   * import * as Str from "effect/String"
   * import { emptyChecksSpec } from "../Laws/IdiomRules.check.ts"
   * import type { ListedSource, ListedSpec } from "../Laws/internal/listed.ts"
   * import type { Node } from "../Laws/internal/tryCode.ts"
   * import { FixSubject, RewriteDraft, SpanEdit } from "./Fix.schema.ts"
   * import { fixedPoint } from "./SafeFixes.rules.ts"
   *
   * const lets: ListedSpec = {
   *   ...emptyChecksSpec,
   *   check: "lets:check",
   *   fix: dual(2, (_program: Node, read: ListedSource): ReadonlyArray<RewriteDraft> =>
   *     Str.startsWith("var ")(read.source)
   *       ? A.of(RewriteDraft.make({ at: 0, what: "let for var", edits: [SpanEdit.make({ start: 0, end: 3, text: "let" })] }))
   *       : A.empty()
   *   )
   * }
   * fixedPoint(FixSubject.make({ file: "src/a.ts", source: "var a = 1", hashedKit: [] }), [lets]).passes // => 2
   * ```
   */
  (subject: FixSubject, specs: ReadonlyArray<ListedSpec>): FixOutcome
} = dual(2, (subject: FixSubject, specs: ReadonlyArray<ListedSpec>): FixOutcome =>
  fixedWithin({ subject, specs, cap: maxFixPasses })
)
