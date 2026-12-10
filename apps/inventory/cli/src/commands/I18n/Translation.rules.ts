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
  type Counts = HashMap.HashMap<Model.Expression, number>
  const [trailing, spans] = A.mapAccum(
    pattern,
    HashMap.empty<Model.Expression, number>(),
    (counts, part): readonly [Counts, ReadonlyArray<Counts | Model.Markup>] => {
      if (P.isString(part)) return [counts, []]
      if (isMarkup(part)) return [HashMap.empty(), [counts, part]]
      return [HashMap.modifyAt(counts, part, (count) => O.some(O.getOrElse(count, () => 0) + 1)), []]
    }
  )
  const structure = A.append(A.flatten(spans), trailing)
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

/** A message read from its MessageFormat 2 text: its variables, declarations, selectors, patterns and phrases. */
type ReadMessage = O.Option.Value<ReturnType<typeof read>>

/** Two readings of one catalog row: the English message and its translation. */
type Pair = { readonly key: string; readonly english: ReadMessage; readonly translated: ReadMessage }

/** Whether a phrase of a pattern spells one of the accepted file values (`true`, `false`) as a word of its own. */
const spells = (word: string) => {
  const spelling = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}_])${word}(?![\\p{L}\\p{M}\\p{N}_])`, "u")
  return (phrases: ReadonlyArray<string>) => A.some(phrases, (text) => spelling.test(text))
}

/** The variables problem: the translation uses other variables than the English. */
const variablesProblem = ({ key, english, translated }: Pair): O.Option<string> =>
  A.makeEquivalence(Str.Equivalence)(english.variables, translated.variables)
    ? O.none()
    : O.some(`${key} needs the English variables: ${A.join(english.variables, ", ")}`)

/**
 * The first problem with one English pattern: its translated pattern is missing or moves a placeholder across a
 * tag, or it drops a file spelling. Keep file spellings in the branch that tells the reader which values to enter.
 */
const patternProblem =
  ({ key, translated }: Pair) =>
  ([keys, source]: readonly [Model.Variant["keys"], ReturnType<typeof readPattern>]): O.Option<string> => {
    const target = HashMap.get(translated.patterns, keys)
    if (O.isNone(target) || !Eq.equals(source.structure, target.value.structure))
      return O.some(`${key} must keep the English message structure and placeholders`)
    return O.map(
      A.findFirst(["true", "false"], (word) => spells(word)(source.phrases) && !spells(word)(target.value.phrases)),
      (word) => `${key} must keep the accepted file spelling ${word}`
    )
  }

/** The structure problem: other declarations, selectors or variants, or a pattern that changed. */
const structureProblem = (pair: Pair): O.Option<string> => {
  const { key, english, translated } = pair
  if (
    !Eq.equals(english.declarations, translated.declarations) ||
    !Eq.equals(english.selectors, translated.selectors) ||
    HashMap.size(english.patterns) !== HashMap.size(translated.patterns)
  )
    return O.some(`${key} must keep the English message structure and placeholders`)
  return A.findFirst(english.patterns, patternProblem(pair))
}

/** The terms problem: an approved term the English uses whose approved translation the translation lacks. */
const termProblem = ({
  key,
  english,
  translated,
  terms
}: Pair & {
  readonly terms: ReadonlyArray<{ readonly english: string; readonly translated: string }>
}): O.Option<string> =>
  O.map(
    A.findFirst(
      terms,
      (term) =>
        A.some(english.phrases, mentions(term.english)) && !A.some(translated.phrases, mentions(term.translated))
    ),
    (term) => `${key} needs the approved term "${term.translated}" for "${term.english}"`
  )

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
  const pair = { key: row.key, english: english.value, translated: translated.value }
  const problem = variablesProblem(pair).pipe(
    O.orElse(() => structureProblem(pair)),
    O.orElse(() => termProblem({ ...pair, terms: row.terms }))
  )
  return O.match(problem, { onNone: () => Result.succeed(row.translated), onSome: Result.fail })
}
