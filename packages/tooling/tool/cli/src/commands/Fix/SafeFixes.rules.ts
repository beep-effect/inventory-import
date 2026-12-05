/**
 * The one-parse runner of the safe fixes: a file's text parsed once a pass, the one tree given to every law that has a
 * `fix` and reads the file, the rewrites written through the one applier, and the passes repeated until one writes
 * nothing or the cap is reached. The one thing not to break: it never throws on a file and never writes what it could
 * not read, so a text that does not parse, or a pass that makes one, leaves the last text that parsed.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { ListedSpec } from "../Laws/internal/listed.ts"
import { exceptedIn } from "../Laws/internal/listed.ts"
import { readProgram } from "../Laws/internal/tryCode.ts"
import { accepted, appliedTo } from "./Fix.rules.ts"
import type { Rewrite } from "./Fix.schema.ts"
import { FixEnd, FixOutcome, FixSubject } from "./Fix.schema.ts"
import { maxFixPasses } from "./SafeFixes.data.ts"

/** A law's fix, once it is known to have one. */
type Fix = Exclude<ListedSpec["fix"], undefined>

/** Whether a path is a file of code, as the laws list them. */
const isCode = (file: string): boolean => Str.match(/\.[cm]?[jt]sx?$/)(file).pipe(O.isSome)

/**
 * Whether a law's fix is given a file: the law has a `fix` and reads the file, as its run over the tree would.
 *
 * **Details**
 *
 * The law reads the file when it is code, sits in no folder of `leftOut`, is not a file the kit holds by its hash when
 * the law leaves the kit out, and passes `readsFile` when the law has one. A file the law's exceptions name is not
 * fixed either: an exception holds an exact number of places, which a fix would leave wrong.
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
   * import type { Rewrite } from "./Fix.schema.ts"
   * import { FixSubject } from "./Fix.schema.ts"
   * import { fixesFile } from "./SafeFixes.rules.ts"
   *
   * const fixing: ListedSpec = {
   *   ...emptyChecksSpec,
   *   fix: dual(2, (_program: Node, _read: ListedSource): ReadonlyArray<Rewrite> => A.empty())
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
    isCode(subject.file) &&
    !A.some(spec.leftOut, (path) => Str.startsWith(path)(subject.file)) &&
    !(spec.leavesHashedKit && A.contains(subject.hashedKit, subject.file)) &&
    (spec.readsFile === undefined || spec.readsFile(subject.file)) &&
    exceptedIn(spec)(subject.file) === 0
)

/** A law's rewrites by the offset each stands at; rewrites at one offset keep the order the fix gave. */
const byAt: Order.Order<Rewrite> = Order.mapInput(Order.Number, (rewrite: Rewrite) => rewrite.at)

/** The text as it was given, with nothing written, and how that ended. */
const untouched = (at: { readonly source: string; readonly end: FixEnd }): FixOutcome =>
  FixOutcome.make({ text: at.source, applied: [], deferred: [], passes: 0, end: at.end })

/**
 * One pass of the safe fixes over one file: its text parsed once, the tree given to the fix of every law that reads
 * the file, and the rewrites they give written through the one applier.
 *
 * **When to use**
 *
 * Where one pass is wanted, as `fixedPoint` runs it; the hook and `lint:fix` run `fixedPoint`.
 *
 * **Details**
 *
 * The rewrites are taken law by law in the order of `specs`, each law's by the offset they stand at, and `accepted`
 * decides which are written. A file no law's fix reads is not parsed: its text comes back with no pass and `Settled`. A
 * text that cannot be read comes back as it was, with no pass and `Unreadable`, saying why. Otherwise one pass ran, and
 * it ends `Settled` when it wrote nothing and `Unsettled` when it wrote.
 *
 * **Gotchas**
 *
 * The text it gives is not parsed again: whether the rewrites left code that parses is for the next pass to find, as
 * `fixedPoint` does.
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
   * import { FixSubject, Rewrite, SpanEdit } from "./Fix.schema.ts"
   * import { fixedOnce } from "./SafeFixes.rules.ts"
   *
   * const lets: ListedSpec = {
   *   ...emptyChecksSpec,
   *   check: "lets:check",
   *   fix: dual(2, (_program: Node, read: ListedSource): ReadonlyArray<Rewrite> =>
   *     Str.startsWith("var ")(read.source)
   *       ? A.of(Rewrite.make({ law: "lets:check", at: 0, what: "let for var", edits: [SpanEdit.make({ start: 0, end: 3, text: "let" })] }))
   *       : A.empty()
   *   )
   * }
   * pipe(FixSubject.make({ file: "src/a.ts", source: "var a = 1", hashedKit: [] }), fixedOnce([lets])).text // => "let a = 1"
   * ```
   */
  (specs: ReadonlyArray<ListedSpec>): (subject: FixSubject) => FixOutcome
  /**
   * Data-first. Giving back a text that does not parse.
   *
   * **Example** (Giving back a text that does not parse)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { dual } from "effect/Function"
   * import { emptyChecksSpec } from "../Laws/IdiomRules.check.ts"
   * import type { ListedSource, ListedSpec } from "../Laws/internal/listed.ts"
   * import type { Node } from "../Laws/internal/tryCode.ts"
   * import type { Rewrite } from "./Fix.schema.ts"
   * import { FixSubject } from "./Fix.schema.ts"
   * import { fixedOnce } from "./SafeFixes.rules.ts"
   *
   * const fixing: ListedSpec = {
   *   ...emptyChecksSpec,
   *   fix: dual(2, (_program: Node, _read: ListedSource): ReadonlyArray<Rewrite> => A.empty())
   * }
   * fixedOnce(FixSubject.make({ file: "src/a.ts", source: "let = = 1", hashedKit: [] }), [fixing]).end._tag // => "Unreadable"
   * ```
   */
  (subject: FixSubject, specs: ReadonlyArray<ListedSpec>): FixOutcome
} = dual(2, (subject: FixSubject, specs: ReadonlyArray<ListedSpec>): FixOutcome => {
  const fixes = A.flatMap(specs, (spec): ReadonlyArray<Fix> =>
    spec.fix !== undefined && fixesFile(spec, subject) ? A.of(spec.fix) : A.empty()
  )
  if (A.isReadonlyArrayEmpty(fixes)) return untouched({ source: subject.source, end: FixEnd.cases.Settled.make({}) })
  return Result.match(readProgram(subject), {
    onFailure: (stopped) =>
      untouched({ source: subject.source, end: FixEnd.cases.Unreadable.make({ unread: stopped.unread }) }),
    onSuccess: ({ program, comments }) => {
      const read = { file: subject.file, source: subject.source, comments }
      const pass = accepted(A.flatMap(fixes, (fix) => A.sort(fix(program, read), byAt)))
      return FixOutcome.make({
        text: appliedTo(
          subject.source,
          A.flatMap(pass.applied, (rewrite) => rewrite.edits)
        ),
        applied: pass.applied,
        deferred: pass.deferred,
        passes: 1,
        end: A.isReadonlyArrayEmpty(pass.applied) ? FixEnd.cases.Settled.make({}) : FixEnd.cases.Unsettled.make({})
      })
    }
  })
})

/**
 * The passes from one text on, until one writes nothing, a text cannot be read, or the cap is reached.
 *
 * **Details**
 *
 * `kept` holds the rewrites of every pass before the last, and `last` the text the last pass read and what it wrote,
 * none before the first pass: a pass that cannot read the last one's text drops it and keeps the text it read.
 */
const passedFrom = (at: {
  readonly subject: FixSubject
  readonly specs: ReadonlyArray<ListedSpec>
  readonly kept: ReadonlyArray<Rewrite>
  readonly passes: number
  readonly last: O.Option<{ readonly source: string; readonly applied: ReadonlyArray<Rewrite> }>
}): FixOutcome => {
  const pass = fixedOnce(at.subject, at.specs)
  const end = pass.end
  if (FixEnd.guards.Unreadable(end)) {
    const unread = end.unread
    return O.match(at.last, {
      onNone: () => pass,
      onSome: (last) =>
        FixOutcome.make({
          text: last.source,
          applied: at.kept,
          deferred: [],
          passes: at.passes,
          end: FixEnd.cases.Broken.make({ laws: A.dedupe(A.map(last.applied, (rewrite) => rewrite.law)), unread })
        })
    })
  }
  // The file and the laws do not change from pass to pass, so only the first finds no fix that reads the file.
  if (pass.passes === 0) return pass
  const written = O.match(at.last, { onNone: () => at.kept, onSome: (last) => A.appendAll(at.kept, last.applied) })
  const passes = at.passes + 1
  const applied = A.appendAll(written, pass.applied)
  if (A.isReadonlyArrayEmpty(pass.applied) || passes >= maxFixPasses) {
    return FixOutcome.make({ text: pass.text, applied, deferred: pass.deferred, passes, end })
  }
  return passedFrom({
    subject: FixSubject.make({ ...at.subject, source: pass.text }),
    specs: at.specs,
    kept: written,
    passes,
    last: O.some({ source: at.subject.source, applied: pass.applied })
  })
}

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
 * Each pass is `fixedOnce` over the text the last one gave. It ends `Settled` at the first pass that writes nothing,
 * `Unsettled` when the last pass the cap allows (`maxFixPasses`) still wrote, which a fix that fights itself or another
 * reaches, and keeps the text of that pass. `applied` holds every rewrite written, each at offsets of the text its own
 * pass read; `deferred` what the last pass left. A text given that cannot be read ends `Unreadable`, unchanged. When a
 * pass makes a text that cannot be read, that pass is dropped: the outcome keeps the text it read and ends `Broken`,
 * naming the laws whose rewrites it wrote.
 *
 * **Gotchas**
 *
 * The text of the last pass at the cap is not parsed again, so `Unsettled` does not say it parses. Nothing is formatted:
 * the caller runs oxfmt once after.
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
   * import { FixSubject, Rewrite, SpanEdit } from "./Fix.schema.ts"
   * import { fixedPoint } from "./SafeFixes.rules.ts"
   *
   * const lets: ListedSpec = {
   *   ...emptyChecksSpec,
   *   check: "lets:check",
   *   fix: dual(2, (_program: Node, read: ListedSource): ReadonlyArray<Rewrite> =>
   *     Str.startsWith("var ")(read.source)
   *       ? A.of(Rewrite.make({ law: "lets:check", at: 0, what: "let for var", edits: [SpanEdit.make({ start: 0, end: 3, text: "let" })] }))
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
   * import { FixSubject, Rewrite, SpanEdit } from "./Fix.schema.ts"
   * import { fixedPoint } from "./SafeFixes.rules.ts"
   *
   * const lets: ListedSpec = {
   *   ...emptyChecksSpec,
   *   check: "lets:check",
   *   fix: dual(2, (_program: Node, read: ListedSource): ReadonlyArray<Rewrite> =>
   *     Str.startsWith("var ")(read.source)
   *       ? A.of(Rewrite.make({ law: "lets:check", at: 0, what: "let for var", edits: [SpanEdit.make({ start: 0, end: 3, text: "let" })] }))
   *       : A.empty()
   *   )
   * }
   * fixedPoint(FixSubject.make({ file: "src/a.ts", source: "var a = 1", hashedKit: [] }), [lets]).passes // => 2
   * ```
   */
  (subject: FixSubject, specs: ReadonlyArray<ListedSpec>): FixOutcome
} = dual(2, (subject: FixSubject, specs: ReadonlyArray<ListedSpec>): FixOutcome =>
  passedFrom({ subject, specs, kept: A.empty(), passes: 0, last: O.none() })
)
