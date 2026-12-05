/**
 * Decode the original review vocabulary inside the text kept by Durable Objects.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

const Json = S.fromJsonString(S.Unknown)
const readJson = S.decodeUnknownOption(Json)
const writeJson = S.encodeOption(Json)
const choices: Readonly<Record<string, string>> = { keep: "Keep", replace: "Replace" }
const patches: Readonly<Record<string, string>> = {
  accept: "Accept",
  edit: "Edit",
  leaveOut: "LeaveOut",
  keep: "Keep",
  putBack: "PutBack",
  revert: "Revert",
  stored: "Stored"
}
const columns: Readonly<Record<string, string>> = {
  column: "Column",
  noneOnPurpose: "NoneOnPurpose",
  notMatched: "NotMatched"
}

/** Replace a stored literal at a known property, preserving every other value on the object. */
const wordAt = (input: {
  readonly key: string
  readonly words: Readonly<Record<string, string>>
  readonly value: unknown
}): unknown => {
  const { key, words, value } = input
  if (!P.isReadonlyObject(value)) return value
  const word = value[key]
  if (typeof word !== "string") return value
  const next = R.get(words, word)
  return O.match(next, { onNone: () => value, onSome: (word) => ({ ...value, [key]: word }) })
}

const changeText =
  (convert: (value: unknown) => unknown) =>
  (text: string): string =>
    O.match(readJson(text), {
      onNone: () => text,
      onSome: (decoded) => {
        const canonical = convert(decoded)
        const rewritten = O.filter(writeJson(canonical), (encoded) =>
          writeJson(decoded).pipe(
            O.filter((original) => original === encoded),
            O.isNone
          )
        )
        return O.isSome(rewritten) ? rewritten.value : text
      }
    })

/**
 * Preserve the bounded text model while reading old decision flags with their canonical choices.
 *
 * @category models
 */
export const flagsVocabulary = SchemaTransformation.transform({
  decode: (text: string) => changeText((flags) => wordAt({ key: "stored", words: choices, value: flags }))(text),
  encode: (text: string) => text
})

/**
 * Preserve the order of a group's patches and the text of the values its author typed.
 *
 * @category models
 */
export const patchVocabulary = SchemaTransformation.transform({
  decode: (text: string) =>
    changeText((value) =>
      A.isArray(value)
        ? A.map(value, (patch) =>
            wordAt({ key: "choice", words: choices, value: wordAt({ key: "kind", words: patches, value: patch }) })
          )
        : value
    )(text),
  encode: (text: string) => text
})

/**
 * Keep the field names and their order while reading the previous column cases.
 *
 * @category models
 */
export const columnsVocabulary = SchemaTransformation.transform({
  decode: (text: string) =>
    changeText((value) =>
      P.isReadonlyObject(value)
        ? R.map(value, (column) => wordAt({ key: "kind", words: columns, value: column }))
        : value
    )(text),
  encode: (text: string) => text
})
