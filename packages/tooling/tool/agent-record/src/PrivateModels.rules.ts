/**
 * Which sessions of Claude Code are kept out because of the model that ran them. A machine's
 * own list says how the names of the private ones begin, and nothing that is said to one is kept or looked into.
 *
 * **Details**
 *
 * The one thing not to break: only the keys in which the harness itself names a model count. An ordinary session can hold
 * the same names in what a tool answered, and it is kept.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { MessageAuthor } from "@beep/agent-record-model/Message"
import { UnknownValue } from "@beep/schema/Wire"

import { SignLine } from "./ClaudeLine.schema.ts"
import { isCommand, markOf } from "./HarnessWords.rules.ts"
import { lastNewline } from "./LineEnds.rules.ts"
import type { PrivateModelList } from "./PrivateModelList.schema.ts"

/**
 * Some whole lines of a transcript, and the list of the private models
 *
 * @category models
 */
export interface LinesToJudge {
  readonly lines: string
  readonly models: PrivateModelList
}

/** A request as the harness wrote it down. */
const request = S.decodeUnknownOption(
  // literal-case: Claude Code writes these transcript record types.
  S.Struct({ type: S.Literal("api-request"), params: S.Struct({ model: S.NonEmptyString }) })
)

/** The model that the harness told the session it runs on. It stands before the first answer. */
const identity = S.decodeUnknownOption(
  S.Struct({
    // literal-case: Claude Code writes these transcript record types.
    type: S.Literal("attachment"),
    attachment: S.Struct({ identity: S.Struct({ modelId: S.NonEmptyString }) })
  })
)

/** The model that an answer was asked of. */
const asked = S.decodeUnknownOption(
  // literal-case: Claude Code writes these transcript record types.
  S.Struct({ type: S.Literal("assistant"), requestedModel: S.NonEmptyString })
)

/** The model that an answer came from, which older versions wrote down alone. */
const answered = S.decodeUnknownOption(
  // literal-case: Claude Code writes these transcript record types.
  S.Struct({ type: S.Literal("assistant"), message: S.Struct({ model: S.NonEmptyString }) })
)

/** What the harness names as the model of an answer that it wrote itself. */
const ownAnswer = "<synthetic>"

/** The models that a decoded line names. */
const modelsIn = (value: unknown): ReadonlyArray<string> =>
  pipe(
    A.getSomes([
      O.map(request(value), ({ params }) => params.model),
      O.map(identity(value), ({ attachment }) => attachment.identity.modelId),
      O.map(asked(value), ({ requestedModel }) => requestedModel),
      O.map(answered(value), ({ message }) => message.model)
    ]),
    A.filter((model) => model !== ownAnswer)
  )

/** The models that one line names. A line that is no JSON, or was cut off, names none for certain. */
const modelsOf = (line: string): ReadonlyArray<string> =>
  A.flatMap(O.toArray(UnknownValue.FromJson.decodeUnknownOption(line)), modelsIn)

/** The keys in which the harness names a model. Inside a text the quotes are escaped. */
const namedAsModel = /"(?:model|requestedModel|modelId)":"([^"\\]+)/g

/** The models that one line may name: where it was cut off, those that stand under a key of the harness. */
const perhapsModelsOf = (line: string): ReadonlyArray<string> =>
  O.match(UnknownValue.FromJson.decodeUnknownOption(line), {
    onNone: () => A.map(A.fromIterable(Str.matchAll(namedAsModel)(line)), ([, model = ""]) => model),
    onSome: modelsIn
  })

/**
 * Whether any of some lines names a private model, in whatever case.
 *
 * **Details**
 *
 * A line that was cut off counts by the keys it still shows. It can only hold a session back: it never shows that one is
 * ordinary.
 *
 * @see {@link runsPrivately} for lines that may name no model at all
 * @category predicates
 */
export const namesPrivateModel = ({ lines, models }: LinesToJudge): boolean =>
  A.some(models.prefixes, (prefix) => {
    const holdsPrefix = (text: string) => pipe(text, Str.toLowerCase, Str.includes(prefix))
    const isPrivate = (model: string) => pipe(model, Str.toLowerCase, Str.startsWith(prefix))
    return (
      // Nearly every transcript lacks the prefix, and then no line of it is decoded.
      holdsPrefix(lines) &&
      A.some(Str.split(lines, "\n"), (line) => holdsPrefix(line) && A.some(perhapsModelsOf(line), isPrivate))
    )
  })

/** What a tool answered. A model has asked for it, so it stands on that model's side of a change. */
const toolAnswer = S.decodeUnknownOption(
  S.Struct({
    // literal-case: Claude Code writes these transcript record types.
    type: S.Literal("user"),
    message: S.Struct({ content: S.Array(S.Struct({ type: S.String })) })
  })
)

/**
 * Whether a private model ran in some lines, or nothing where they name no model.
 *
 * **Details**
 *
 * What a person typed first stands before any model. Until a line names one, nobody can say whose the words are.
 *
 * @see {@link settledLength} for the last lines of a session that has run before
 * @category predicates
 */
export const runsPrivately = (judged: LinesToJudge): O.Option<boolean> =>
  namesPrivateModel(judged)
    ? O.some(true)
    : O.map(
        A.findFirst(Str.split(judged.lines, "\n"), (line) => A.isReadonlyArrayNonEmpty(modelsOf(line))),
        () => false
      )

/** Whether it is known under which model a line was written: it names one, or gives a tool's answer to one. */
const isSettled = (line: string): boolean =>
  A.isReadonlyArrayNonEmpty(modelsOf(line)) ||
  UnknownValue.FromJson.decodeUnknownOption(line).pipe(
    O.flatMap(toolAnswer),
    O.exists(({ message }) => A.some(message.content, ({ type }) => type === "tool_result"))
  )

/** Whether a line asks something of a model. A command to the harness does not, nor does what the harness wrote. */
const asksModel = (line: string): boolean =>
  SignLine.spoken(line).pipe(
    O.flatMap(SignLine.opens),
    O.exists(({ words }) => !isCommand(words) && !O.exists(markOf(words), MessageAuthor.guards.Harness))
  )

/**
 * Whether a model has answered the last message in some lines, or nothing where they hold neither a message nor an
 * answer.
 *
 * **Details**
 *
 * What the harness writes when a turn or a session ends stands after the answer and changes nothing.
 *
 * @see {@link settledLength} for the lines that wait with such a message
 * @category predicates
 */
export const isAnswered = (lines: string): O.Option<boolean> =>
  A.findLast(Str.split(lines, "\n"), (line) => {
    const settled = isSettled(line)
    return settled || asksModel(line) ? O.some(settled) : O.none()
  })

/**
 * How many bytes of some whole lines may be kept: up to the last line of which it is known under which model it was
 * written.
 *
 * **Details**
 *
 * A session can go on under a private model, and the words typed there stand before the first line that names it. So
 * what follows the last answer waits until the next one.
 *
 * @see {@link runsPrivately} for a whole session
 * @category getters
 */
export const settledLength = (bytes: Uint8Array): number => {
  // A typed array, which effect/Array does not take: the lines are looked at from the last one back.
  let end = bytes.length
  while (end > 0) {
    const start = O.match(lastNewline(bytes.subarray(0, end - 1)), { onNone: () => 0, onSome: (at) => at + 1 })
    if (isSettled(new TextDecoder().decode(bytes.subarray(start, end)))) return end
    end = start
  }
  return 0
}
