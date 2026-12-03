/**
 * Check translated catalog rows before any catalog is written.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { isSelectMessage, parseMessage, validate } from "messageformat"

const read = O.liftThrowable((text: string) => {
  const message = parseMessage(text)
  const { variables } = validate(message)
  const patterns = isSelectMessage(message) ? A.map(message.variants, (variant) => variant.value) : [message.pattern]
  return {
    variables: A.sort(A.fromIterable(variables), Order.String),
    phrases: A.flatMap(patterns, (pattern) => A.filter(pattern, P.isString))
  }
})

const tokens = (text: string) =>
  O.getOrElse(Str.match(Str.toLowerCase(Str.normalize("NFC")(text)), /[\p{L}\p{M}\p{N}]+/gu), A.empty<string>)
const mentions = (term: string) => {
  const wanted = tokens(term)
  return (phrase: string) => {
    const words = tokens(phrase)
    return (
      A.isReadonlyArrayNonEmpty(wanted) &&
      A.some(words, (_, start) => A.every(wanted, (word, offset) => words[start + offset] === word))
    )
  }
}

/** Refuse malformed messages, changed inputs, or a missing approved translation of a term used in the English. */
export const checkTranslation = (row: {
  readonly key: string
  readonly english: string
  readonly translated: string
  readonly terms: ReadonlyArray<{ readonly english: string; readonly translated: string }>
}): Result.Result<string, string> => {
  const english = read(row.english)
  if (O.isNone(english)) return Result.fail(`${row.key} has invalid English MessageFormat 2`)
  const translated = read(row.translated)
  if (O.isNone(translated) || Str.isEmpty(Str.trim(row.translated))) {
    return Result.fail(`${row.key} needs a nonempty MessageFormat 2 translation`)
  }
  // These are the spellings the inventory file parser accepts; a translated word would reject the row again.
  for (const word of ["true", "false"]) {
    const spelling = new RegExp(`(?<![\\p{L}\\p{N}_])${word}(?![\\p{L}\\p{N}_])`, "u")
    if (
      A.some(english.value.phrases, (text) => spelling.test(text)) &&
      !A.some(translated.value.phrases, (text) => spelling.test(text))
    ) {
      return Result.fail(`${row.key} must keep the accepted file spelling ${word}`)
    }
  }
  if (!A.makeEquivalence(Str.Equivalence)(english.value.variables, translated.value.variables)) {
    return Result.fail(`${row.key} needs the English variables: ${A.join(english.value.variables, ", ")}`)
  }
  const missing = A.findFirst(
    row.terms,
    (term) =>
      A.some(english.value.phrases, mentions(term.english)) &&
      !A.some(translated.value.phrases, mentions(term.translated))
  )
  return O.match(missing, {
    onNone: () => Result.succeed(row.translated),
    onSome: (term) => Result.fail(`${row.key} needs the approved term "${term.translated}" for "${term.english}"`)
  })
}
