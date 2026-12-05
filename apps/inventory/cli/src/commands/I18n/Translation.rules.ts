/**
 * Check translated catalog rows before any catalog is written.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { Model } from "messageformat"
import { isMarkup, isSelectMessage, parseMessage, validate } from "messageformat"

const readPattern = (pattern: Model.Pattern) => {
  // Placeholders can move within a markup span, but moving across a tag changes what that tag applies to.
  const markup = A.flatMap(pattern, (part, index) => (isMarkup(part) ? [{ part, index }] : []))
  const expressions = (start: number, end: number) =>
    A.reduce(pattern.slice(start, end), HashMap.empty<Model.Expression, number>(), (counts, part) =>
      P.isString(part) || isMarkup(part)
        ? counts
        : HashMap.modifyAt(counts, part, (count) => O.some(O.getOrElse(count, () => 0) + 1))
    )
  const structure = [
    ...A.flatMap(markup, ({ part, index }, position) => [
      expressions((markup[position - 1]?.index ?? -1) + 1, index),
      part
    ]),
    expressions(
      A.last(markup).pipe(
        O.map(({ index }) => index),
        O.getOrElse(() => -1)
      ) + 1,
      pattern.length
    )
  ]
  return { structure, phrases: A.filter(pattern, P.isString) }
}

const read = O.liftThrowable((text: string) => {
  const message = parseMessage(text)
  const { variables } = validate(message)
  const variants: ReadonlyArray<Model.Variant> = isSelectMessage(message)
    ? message.variants
    : [{ keys: [], value: message.pattern }]
  const patterns = HashMap.fromIterable(
    A.map(variants, (variant) => [variant.keys, readPattern(variant.value)] as const)
  )
  return {
    variables: A.sort(A.fromIterable(variables), Order.String),
    declarations: HashMap.fromIterable(
      A.map(message.declarations, (declaration) => [declaration.name, declaration] as const)
    ),
    selectors: isSelectMessage(message) ? message.selectors : [],
    patterns,
    phrases: patterns.pipe(
      HashMap.values,
      A.fromIterable,
      A.flatMap((pattern) => pattern.phrases)
    )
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
  if (!A.makeEquivalence(Str.Equivalence)(english.value.variables, translated.value.variables)) {
    return Result.fail(`${row.key} needs the English variables: ${A.join(english.value.variables, ", ")}`)
  }
  const structureError = `${row.key} must keep the English message structure and placeholders`
  if (
    !Eq.equals(english.value.declarations, translated.value.declarations) ||
    !Eq.equals(english.value.selectors, translated.value.selectors) ||
    HashMap.size(english.value.patterns) !== HashMap.size(translated.value.patterns)
  ) {
    return Result.fail(structureError)
  }
  for (const [keys, source] of english.value.patterns) {
    const target = HashMap.get(translated.value.patterns, keys)
    if (O.isNone(target) || !Eq.equals(source.structure, target.value.structure)) {
      return Result.fail(structureError)
    }
    // Keep file spellings in the branch that tells the reader which values to enter.
    for (const word of ["true", "false"]) {
      const spelling = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}_])${word}(?![\\p{L}\\p{M}\\p{N}_])`, "u")
      if (
        A.some(source.phrases, (text) => spelling.test(text)) &&
        !A.some(target.value.phrases, (text) => spelling.test(text))
      ) {
        return Result.fail(`${row.key} must keep the accepted file spelling ${word}`)
      }
    }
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
