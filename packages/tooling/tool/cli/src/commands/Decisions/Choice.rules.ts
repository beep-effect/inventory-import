/**
 * Who chose a decision, how it was asked, what was offered, what was recommended and what was answered: five
 * frontmatter keys, read from a decision's YAML and held to their shapes. A decision `main` does not hold yet must
 * carry them: all five once answered, `options` and `recommended` only while open. A decision `main` holds is never
 * refused for lacking them, and whatever of them it carries is held to the same shapes.
 *
 * **Details**
 *
 * The one thing not to break: nothing here reads the disk or git. Whether a decision is new is the caller's answer,
 * from the comparison with `main` the freeze makes (`againstMain`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import {
  Choice,
  ChoiceFinding,
  ChoiceKey,
  ChoiceText,
  DecisionState,
  HowAsked,
  OfferedOptions,
  WhoChose,
  isOffered
} from "./Decisions.schema.ts"
import { saidOf, stateOf } from "./Supersession.rules.ts"

/** One key's value decoded by its schema: none when the key is absent, the schema's words when it is not its shape. */
const readKey = <T>(input: {
  readonly fields: { readonly [key: string]: unknown }
  readonly key: ChoiceKey
  readonly schema: S.Decoder<T>
}): Result.Result<O.Option<T>, string> =>
  O.match(R.get(input.fields, input.key), {
    onNone: () => Result.succeed(O.none<T>()),
    onSome: (value) => S.decodeUnknownResult(input.schema)(value).pipe(Result.mapError(saidOf), Result.map(O.some))
  })

/**
 * The five fields a frontmatter gives, each decoded by its own schema, and the keys whose value is not its shape with
 * the schema's words. A key that does not decode is none in the choice.
 *
 * @category getters
 */
export const choiceOf = (fields: {
  readonly [key: string]: unknown
}): { readonly choice: Choice; readonly unread: ReadonlyArray<{ readonly key: ChoiceKey; readonly said: string }> } => {
  const chose = readKey({ fields, key: ChoiceKey.Enum.chose, schema: WhoChose })
  const asked = readKey({ fields, key: ChoiceKey.Enum.asked, schema: HowAsked })
  const options = readKey({ fields, key: ChoiceKey.Enum.options, schema: OfferedOptions })
  const recommended = readKey({ fields, key: ChoiceKey.Enum.recommended, schema: ChoiceText })
  const answer = readKey({ fields, key: ChoiceKey.Enum.answer, schema: ChoiceText })
  const kept = <T>(read: Result.Result<O.Option<T>, string>): O.Option<T> => Result.getOrElse(read, () => O.none<T>())
  const failed = ({ key, read }: { readonly key: ChoiceKey; readonly read: Result.Result<unknown, string> }) =>
    Result.match(read, { onFailure: (said) => [{ key, said }], onSuccess: () => [] })
  return {
    choice: Choice.make({
      chose: kept(chose),
      asked: kept(asked),
      options: kept(options),
      recommended: kept(recommended),
      answer: kept(answer)
    }),
    unread: A.flatten([
      failed({ key: ChoiceKey.Enum.chose, read: chose }),
      failed({ key: ChoiceKey.Enum.asked, read: asked }),
      failed({ key: ChoiceKey.Enum.options, read: options }),
      failed({ key: ChoiceKey.Enum.recommended, read: recommended }),
      failed({ key: ChoiceKey.Enum.answer, read: answer })
    ])
  }
}

/** The keys an open decision may carry, and the keys it must carry when it is new. */
const openKeys: ReadonlyArray<ChoiceKey> = [ChoiceKey.Enum.options, ChoiceKey.Enum.recommended]

/** The keys an answered decision carries, in the order they are written. */
const allKeys: ReadonlyArray<ChoiceKey> = ChoiceKey.literals

/**
 * `chose: orchestrator` without `asked: delegated`, or the reverse, on a decision that is no longer open.
 */
const mismatchedOf = (input: {
  readonly file: string
  readonly line: number
  readonly open: boolean
  readonly choice: Choice
}): ReadonlyArray<ChoiceFinding> => {
  const { file, line, choice } = input
  if (input.open) return A.empty<ChoiceFinding>()
  return O.match(O.all({ chose: choice.chose, asked: choice.asked }), {
    onNone: () => A.empty<ChoiceFinding>(),
    onSome: ({ chose, asked }) =>
      WhoChose.is.orchestrator(chose) === HowAsked.is.delegated(asked)
        ? A.empty<ChoiceFinding>()
        : [ChoiceFinding.cases.Mismatched.make({ file, line, chose, asked })]
  })
}

/**
 * What one decision's who-chose fields lack or get wrong. `fresh` says whether `main` does not hold the decision yet:
 * only then is a missing key refused. A decision whose frontmatter has no state it can read is left to the check that
 * refuses that.
 *
 * **Details**
 *
 * - Every key present is held to its shape (`Unread`).
 * - New and open: `options` and `recommended` are required; new and answered or superseded (a superseded decision was
 *   answered first): all five (`Missing`, at the line of `state:`, where they are written).
 * - Open, new or not: `chose`, `asked` and `answer` are refused, since nobody has chosen or answered yet
 *   (`OpenCarries`).
 * - `recommended` is one of `options` when both are given; an answer outside the options is the owner's own words, so
 *   when the orchestrator chose, `answer` is one of `options` too (`NotOffered`).
 * - The orchestrator chooses only under delegation: `chose: orchestrator` goes with `asked: delegated` and nothing
 *   else, both ways (`Mismatched`).
 *
 * @category getters
 */
export const choiceFindings = (input: {
  readonly file: string
  readonly fields: { readonly [key: string]: unknown }
  readonly keys: { readonly [key: string]: number }
  readonly fresh: boolean
}): ReadonlyArray<ChoiceFinding> => {
  const { file, fields, keys, fresh } = input
  const state = stateOf(fields)
  if (O.isNone(state)) return A.empty()
  const lineOf = (key: string): number =>
    pipe(
      R.get(keys, key),
      O.getOrElse(() => 2)
    )
  const has = (key: ChoiceKey): boolean => R.has(fields, key)
  const { choice, unread } = choiceOf(fields)
  const open = DecisionState.is.open(state.value)
  const unreadable = A.map(unread, ({ key, said }) =>
    ChoiceFinding.cases.Unread.make({ file, line: lineOf(key), key, said, state: state.value })
  )
  const lacking = A.filter(open ? openKeys : allKeys, (key) => !has(key))
  const missing =
    fresh && A.isReadonlyArrayNonEmpty(lacking)
      ? [ChoiceFinding.cases.Missing.make({ file, line: lineOf("state"), state: state.value, keys: lacking })]
      : A.empty<ChoiceFinding>()
  const carried = open
    ? A.map(A.filter(ChoiceKey.pick(["chose", "asked", "answer"]).literals, has), (key) =>
        ChoiceFinding.cases.OpenCarries.make({ file, line: lineOf(key), key })
      )
    : A.empty<ChoiceFinding>()
  const offered = ({
    key,
    value
  }: {
    readonly key: ChoiceFinding.NotOffered["key"]
    readonly value: O.Option<string>
  }): ReadonlyArray<ChoiceFinding> =>
    value.pipe(
      O.filter((label) => O.isSome(choice.options) && !isOffered({ options: choice.options, label })),
      O.match({
        onNone: () => A.empty(),
        onSome: (label) => [
          ChoiceFinding.cases.NotOffered.make({ file, line: lineOf(key), key, state: state.value, value: label })
        ]
      })
    )
  const byOrchestrator = O.exists(choice.chose, WhoChose.is.orchestrator)
  const notOffered = A.appendAll(
    offered({ key: ChoiceKey.Enum.recommended, value: choice.recommended }),
    byOrchestrator ? offered({ key: ChoiceKey.Enum.answer, value: choice.answer }) : A.empty()
  )
  const mismatched = mismatchedOf({ file, line: lineOf(ChoiceKey.Enum.chose), open, choice })
  return A.flatten([unreadable, missing, carried, notOffered, mismatched])
}
