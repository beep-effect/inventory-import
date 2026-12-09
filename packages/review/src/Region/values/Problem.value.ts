/**
 * `Problem`, as `ReviewRegion.schema.ts` first wrote it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { ColumnKey } from "../../Draft/values/ColumnKey.value.ts"
import { RowKey } from "../../Draft/values/RowKey.value.ts"
import { $I } from "../../internal/identity.ts"
import { Choice } from "./Choice.value.ts"
import { Fix } from "./Fix.value.ts"
import { ProblemAnswer } from "./ProblemAnswer.value.ts"
import { ProblemTone } from "./ProblemKind.value.ts"

const noAnswer: ProblemAnswer = { kind: "None" }

/**
 * Why a row needs the person, and what would settle it
 *
 * **Details**
 *
 * Why a row needs the person: its kind, its reason in a sentence, and what would settle it.
 *
 * @category models
 */
export class Problem extends S.Opaque<Problem, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.String.pipe(S.annotateKey({ description: "The id of its problem kind" })),
    tone: ProblemTone.pipe(
      S.annotateKey({
        description:
          "This problem's own tone, when it differs from its kind's: a `Blocker` is a value that must be typed " +
          "before the row can be imported, so the row is counted under `words.cannot` and still offers its answers."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    reason: S.String.pipe(
      S.annotateKey({
        description:
          'The reason in one sentence, naming the column and the value ("Code is empty."): shown on the row whatever ' +
          "its kind, a fix or none, and in the file of rows not imported. Without it the kind's `help`, then its " +
          "label, stand in."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    answer: ProblemAnswer.pipe(
      S.annotateKey({
        description:
          "What would settle it: a fix, a pick between choices, a value to type into its column, or none (the " +
          "person edits nothing here and leaves the row out)."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed(noAnswer)),
      S.withConstructorDefault(Effect.succeed(noAnswer))
    ),
    ask: S.String.pipe(
      S.annotateKey({
        description:
          'What the edit button says when the only honest option is typing ("Type a cost"), and what opens a pick.'
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    note: S.String.pipe(
      S.annotateKey({ description: 'A few words beside the value ("also row 31").' }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    rivals: S.Array(RowKey)
      .check(S.isMinLength(1))
      .pipe(
        S.annotateKey({
          description:
            "Rows that cannot all be imported (copies). Keeping this row leaves those out. Never empty: a problem with " +
            "no rival would make the row Ready without a word (Benjamin, 2026-12-01)."
        }),
        S.OptionFromOptionalKey,
        S.withConstructorDefault(Effect.succeedNone)
      )
  }).pipe($I.annotate("Problem", { description: "Why a row needs the person, and what would settle it" }))
) {
  /** The cell the problem is in, when it is in one. */
  static readonly columnOf = (problem: Problem): O.Option<ColumnKey> =>
    ProblemAnswer.match(problem.answer, {
      Fix: (answer) => answer.column,
      Pick: (answer) => O.some(answer.column),
      Type: (answer) => O.some(answer.column),
      None: () => O.none()
    })

  /** The fix that would settle the problem, when it has one. */
  static readonly fixOf = (problem: Problem): O.Option<Fix> =>
    ProblemAnswer.matchOrElse(problem.answer, { Fix: (answer) => O.some(answer.fix) }, () => O.none())

  /** The values the person picks between, when the problem is a pick. */
  static readonly choicesOf = (problem: Problem): O.Option<ReadonlyArray<Choice>> =>
    ProblemAnswer.matchOrElse(problem.answer, { Pick: (answer) => O.some(answer.choices) }, () => O.none())

  /**
   * The problem with its proposal taken off: what is left once the person rejected it. The value is typed into the
   * cell the problem is in, or, in none, the row is left out.
   */
  static readonly withoutFix = (problem: Problem): Problem =>
    ProblemAnswer.matchOrElse(
      problem.answer,
      {
        Fix: (answer) =>
          Problem.make(
            Struct.assign(problem, {
              answer: O.match(answer.column, {
                onNone: (): ProblemAnswer => noAnswer,
                onSome: (column): ProblemAnswer => ({ kind: "Type", column })
              })
            })
          )
      },
      () => problem
    )

  /** The problem naming only these rivals. */
  static readonly withRivals: {
    /**
     * Data-last. Keeping the original rival list intact.
     *
     * **Example** (Keeping the original rival list intact)
     *
     * ```ts
     * import { Problem } from "@inventory/review/Region/values/Problem.value"
     * import * as O from "effect/Option"
     *
     * const issue = Problem.make({ kind: "duplicate", rivals: O.some(["row-2"]) })
     *
     * const revised = Problem.withRivals(["row-6"])(issue)
     * Array.of(O.getOrNull(issue.rivals), O.getOrNull(revised.rivals)) // => [["row-2"], ["row-6"]]
     * ```
     */
    (rivals: ReadonlyArray<RowKey>): (problem: Problem) => Problem
    /**
     * Data-first. Replacing the rows named as duplicates.
     *
     * **Example** (Replacing the rows named as duplicates)
     *
     * ```ts
     * import { Problem } from "@inventory/review/Region/values/Problem.value"
     * import * as O from "effect/Option"
     *
     * const issue = Problem.make({ kind: "duplicate", rivals: O.some(["row-2"]) })
     *
     * O.getOrNull(Problem.withRivals(issue, ["row-8"]).rivals) // => ["row-8"]
     * ```
     */
    (problem: Problem, rivals: ReadonlyArray<RowKey>): Problem
  } = dual(2, (problem: Problem, rivals: ReadonlyArray<RowKey>): Problem =>
    Problem.make(Struct.assign(problem, { rivals: O.some(rivals) }))
  )

  /** The direct choice when the caller supplied exactly one. */
  static singleChoice(problem: Problem): O.Option<Choice> {
    return Problem.choicesOf(problem).pipe(
      O.filter((picks) => picks.length === 1),
      O.flatMap(A.head)
    )
  }

  /** The label for opening the choice picker. */
  static pickPrompt(problem: Problem): string {
    return O.match(problem.ask, { onNone: () => "Choose", onSome: (ask) => ask })
  }

  static readonly decodeOption = S.decodeOption(this)
  static readonly is = S.is(this)
}
export declare namespace Problem {
  /**
   * `Problem` as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: string
    readonly tone?: ProblemTone.Encoded
    readonly reason?: string
    readonly answer?: ProblemAnswer.Encoded
    readonly ask?: string
    readonly note?: string
    readonly rivals?: ReadonlyArray<RowKey.Encoded>
  }
}
