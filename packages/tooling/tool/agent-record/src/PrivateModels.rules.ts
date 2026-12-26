/**
 * Which sessions of Claude Code are kept out because of the model that ran them. One launcher asks for every
 * model under one prefix, and nothing that is said there is kept or looked into.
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

import { UnknownValue } from "@beep/schema/Wire"

/** What the launcher puts before the name of every model it asks for. */
const prefix = "private/"

/** A request as the harness wrote it down. */
const request = S.decodeUnknownOption(
  S.Struct({ type: S.Literal("api-request"), params: S.Struct({ model: S.NonEmptyString }) })
)

/** The model that the harness told the session it runs on. It stands before the first answer. */
const identity = S.decodeUnknownOption(
  S.Struct({
    type: S.Literal("attachment"),
    attachment: S.Struct({ identity: S.Struct({ modelId: S.NonEmptyString }) })
  })
)

/** The model that an answer was asked of. */
const asked = S.decodeUnknownOption(S.Struct({ type: S.Literal("assistant"), requestedModel: S.NonEmptyString }))

/** The model that an answer came from, which older versions wrote down alone. */
const answered = S.decodeUnknownOption(
  S.Struct({ type: S.Literal("assistant"), message: S.Struct({ model: S.NonEmptyString }) })
)

/** What the harness names as the model of an answer that it wrote itself. */
const ownAnswer = "<synthetic>"

/** The models that one line names. A line that is no JSON, or was cut off, names none. */
const modelsOf = (line: string): ReadonlyArray<string> =>
  pipe(
    O.toArray(UnknownValue.FromJson.decodeUnknownOption(line)),
    A.flatMap((value) =>
      A.getSomes([
        O.map(request(value), ({ params }) => params.model),
        O.map(identity(value), ({ attachment }) => attachment.identity.modelId),
        O.map(asked(value), ({ requestedModel }) => requestedModel),
        O.map(answered(value), ({ message }) => message.model)
      ])
    ),
    A.filter((model) => model !== ownAnswer)
  )

const isPrivate = Str.startsWith(prefix)

/**
 * Whether any of some lines names a private model.
 *
 * @see {@link firstModelIsPrivate} for a session of which only the beginning is read
 * @category predicates
 */
export const namesPrivateModel = (lines: string): boolean =>
  // Nearly every transcript lacks the prefix, and then no line of it is decoded.
  Str.includes(prefix)(lines) &&
  A.some(Str.split(lines, "\n"), (line) => Str.includes(prefix)(line) && A.some(modelsOf(line), isPrivate))

/**
 * Whether the first model that some lines name is a private one, or nothing where they name none.
 *
 * **Details**
 *
 * What a person typed first stands before any model. Until a line names one, nobody can say whose the words are.
 *
 * @see {@link namesPrivateModel} for the lines that come later
 * @category predicates
 */
export const firstModelIsPrivate = (lines: string): O.Option<boolean> =>
  A.findFirst(Str.split(lines, "\n"), (line) => {
    const models = modelsOf(line)
    return A.isReadonlyArrayNonEmpty(models) ? O.some(A.some(models, isPrivate)) : O.none()
  })
