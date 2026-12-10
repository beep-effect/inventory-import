import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { NamedNode, ObjectTerm, Quad, Subject } from "@beep/rdf/Rdf"
import { Literal, MakeQuadOptionsInput, makeBlankNode, makeNamedNode, makeQuad } from "@beep/rdf/Rdf"
import { replaceAllWith } from "@beep/utils/Str"

const iriPattern = "<[^>]*>"
const blankPattern = "_:\\S+"
const literalPattern = '"(?:[^"\\\\]|\\\\.)*"(?:\\^\\^<[^>]*>|@[A-Za-z]+(?:-[A-Za-z0-9]+)*)?'
const termPattern = `(${iriPattern}|${blankPattern}|${literalPattern})`
const linePattern = new RegExp(
  `^${termPattern}\\s+${termPattern}\\s+${termPattern}(?:\\s+${termPattern})?\\s*\\.\\s*$`,
  "u"
)
const literalParts = /^"((?:[^"\\]|\\.)*)"(?:\^\^<([^>]*)>|@(.+))?$/u

const echar: Readonly<Record<string, string>> = {
  t: "\t",
  b: "\b",
  n: "\n",
  r: "\r",
  f: "\f",
  '"': '"',
  "'": "'",
  "\\": "\\"
}

const stripEdgeWhitespace: (text: string) => string = replaceAllWith(/^\s+|\s+$/g, () => "")

const matchGroup =
  (match: O.Option<RegExpExecArray>) =>
  (index: number): O.Option<string> =>
    O.flatMap(match, (parts) => O.fromUndefinedOr(parts[index]))

const optionText = (value: O.Option<string>): string => value.pipe(A.fromOption, A.join(""))

const unescape: (text: string) => string = replaceAllWith(
  /\\(?:u([0-9A-Fa-f]{4})|U([0-9A-Fa-f]{8})|(.))/gu,
  (_match, ...groups) => {
    const [short, long, single] = A.map(A.take(groups, 3), (group) => (P.isString(group) ? O.some(group) : O.none()))
    return A.get([short, long], 0).pipe(
      O.flatten,
      O.orElse(() => A.get([short, long], 1).pipe(O.flatten)),
      O.match({
        onSome: (hex) => String.fromCodePoint(Number.parseInt(hex, 16)),
        onNone: () =>
          A.get([short, long, single], 2).pipe(
            O.flatten,
            O.flatMap((key) => R.get(echar, key)),
            optionText
          )
      })
    )
  }
)

const iriOf = (token: string): NamedNode => makeNamedNode(unescape(Str.slice(1, -1)(token)))

const subjectOf = (token: string): Subject =>
  Str.startsWith("_:")(token) ? makeBlankNode(Str.slice(2)(token)) : iriOf(token)

const objectOf = (token: string): ObjectTerm => {
  if (!Str.startsWith('"')(token)) {
    return subjectOf(token)
  }
  const match = O.fromNullishOr(literalParts.exec(token))
  const group = matchGroup(match)
  const lexical = group(1).pipe(optionText, unescape)
  return group(3).pipe(
    O.match({
      onSome: (language) =>
        Literal.fromParts({
          value: lexical,
          datatype: "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
          language
        }),
      onNone: () =>
        O.match(group(2), {
          onSome: (datatype) => Literal.fromParts({ value: lexical, datatype }),
          onNone: () => Literal.fromParts({ value: lexical, datatype: "http://www.w3.org/2001/XMLSchema#string" })
        })
    }),
    Result.getOrThrow
  )
}

const quadOf = (line: string): Quad => {
  const match = O.fromNullishOr(linePattern.exec(line))
  const group = matchGroup(match)
  const subject = group(1).pipe(optionText, subjectOf)
  const predicate = group(2).pipe(optionText, iriOf)
  const object = group(3).pipe(optionText, objectOf)
  return group(4).pipe(
    O.map(subjectOf),
    O.match({
      onNone: () => makeQuad(subject, predicate, MakeQuadOptionsInput.make({ object })),
      onSome: (graph) => makeQuad(subject, predicate, MakeQuadOptionsInput.make({ object, graph }))
    })
  )
}

export const parseNQuads = (text: string): ReadonlyArray<Quad> =>
  pipe(
    Str.split("\n")(text),
    A.map(stripEdgeWhitespace),
    A.filter((line) => Str.isNonEmpty(line) && !Str.startsWith("#")(line)),
    A.map(quadOf)
  )
