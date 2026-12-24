/**
 * The writer (report 14 section 6.1; report 12 section 3.1): one projection becomes the exact bytes of one Turtle
 * file. It is the package's own, so that the bytes are its to fix; no library serializer writes a file.
 *
 * **Details**
 *
 * Do not break: the same projection gives the same text on every machine and on every run. UTF-8, LF, one final
 * newline, no trailing space; two comment lines; only the prefixes the file uses, sorted; subjects by section and,
 * within one, by IRI in code-point order; predicates in the projection's order, `rdf:type` written `a`; a name
 * written with its prefix where one leaves a plain local name, and as `<iri>` otherwise; the objects of one
 * predicate one a line, in the order of their N-Triples form, which is used to sort and never written; no blank node, no `@base`, and no date, host, path outside the repository or
 * commit anywhere. A boolean is written `true` or `false`, Turtle's own form (report 12 section 3.1, rule 8), and a
 * date-time with its datatype. A predicate the projection's order lacks, words that are not NFC, a boolean that is not
 * `true` or `false` and a date-time that is no `xsd:dateTime`, a day past its month's end included, are refused: nothing is written around them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { Iri } from "./Graph.schema.ts"
import { ObjectNode, byCodePoint, quoted } from "./Graph.schema.ts"
import type { Projection } from "./Project.rules.ts"
import { term } from "./Project.rules.ts"
import { $I } from "./internal/identity.ts"

/**
 * A projection the writer will not turn into a file.
 *
 * **Details**
 *
 * A projection the writer will not turn into a file, and why.
 *
 * @see {@link WriteRefused.Encoded} for the `_tag` and `reason` fields
 * @category errors
 */
export class WriteRefused extends S.TaggedError<WriteRefused, { readonly brand: unique symbol }>($I.id("WriteRefused"))(
  "WriteRefused",
  { reason: S.String.pipe(S.annotateKey({ description: "What the projection holds that is not written" })) },
  { description: "A projection the writer will not turn into a file." }
) {}
export declare namespace WriteRefused {
  /**
   * `WriteRefused` on the wire.
   *
   * @see {@link WriteRefused} for the schema that checks the `_tag` and `reason` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "WriteRefused"
    readonly reason: string
  }
}

/** A local name written after a prefix without escaping: a letter or `_`, then letters, digits, `_` and `-`. */
const LocalName = S.String.check(S.isPattern(/^[A-Za-z_][A-Za-z0-9_-]*$/)).pipe(
  $I.annotate("LocalName", { description: "A local name that can be written without escaping" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/** A prefix Turtle reads before the colon. `_` is not one: `_:x` is a blank node. */
const PrefixName = S.String.check(S.isPattern(/^[A-Za-z][A-Za-z0-9]*$/)).pipe(
  $I.annotate("PrefixName", { description: "A letter followed by letters and digits" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

const HeaderLine = S.String.check(
  S.makeFilter((line) => !/[\n\r]/.test(line), {
    title: "Single comment line",
    description: "The comment must hold neither a line feed nor a carriage return."
  })
).pipe(
  $I.annotate("HeaderLine", { description: "One line of a Turtle file header" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

type Rendering = { readonly text: string; readonly prefix: O.Option<string> }

/** An IRI as the file writes it: `prefix:local` under the longest prefix that leaves a plain local name, else `<iri>`. */
const renderIri: {
  (prefixes: ReadonlyArray<readonly [string, Iri]>): (iri: Iri) => Rendering
  (iri: Iri, prefixes: ReadonlyArray<readonly [string, Iri]>): Rendering
} = dual(2, (iri: Iri, prefixes: ReadonlyArray<readonly [string, Iri]>): Rendering =>
  O.match(
    A.findFirst(
      prefixes,
      ([, namespace]) => Str.startsWith(namespace)(iri) && LocalName.is(Str.slice(namespace.length)(iri))
    ),
    {
      onNone: () => ({ text: `<${iri}>`, prefix: O.none() }),
      onSome: ([prefix, namespace]) => ({
        text: `${prefix}:${Str.slice(namespace.length)(iri)}`,
        prefix: O.some(prefix)
      })
    }
  )
)

/**
 * Words in Unicode normalization form C
 *
 * **Details**
 *
 * Words in Unicode's composed form (NFC), the one form the files write, so one text has one spelling.
 *
 * @see {@link NfcText.Encoded} for the nfc text supplied as a string
 * @category models
 */
export const NfcText = S.String.check(
  S.makeFilter((value: string) => Str.normalize("NFC")(value) === value, {
    expected: "words in Unicode's composed form, NFC",
    title: "Composed words",
    description: "The words must be in Unicode's composed form, NFC."
  })
).pipe(
  $I.annotate("NfcText", { description: "Words in Unicode normalization form C" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type NfcText = typeof NfcText.Type
export declare namespace NfcText {
  /**
   * `NfcText` on the wire.
   *
   * @see {@link NfcText} for the schema that checks the nfc text supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The two Boolean spellings written as Turtle keywords
 *
 * **Details**
 *
 * The one spelling of each boolean the files write; XSD's `1` and `0` are refused, so a value has one text.
 *
 * @see {@link BooleanLexical.Encoded} for the input alternatives `"true"` and `"false"`
 * @category models
 */
// literal-case: XML Schema lexical forms for xsd:boolean, written as Turtle
export const BooleanLexical = LiteralKit(["true", "false"]).pipe(
  $I.annotate("BooleanLexical", { description: "The two Boolean spellings written as Turtle keywords" })
)
export type BooleanLexical = typeof BooleanLexical.Type
export declare namespace BooleanLexical {
  /**
   * The `true` or `false` spelling of `BooleanLexical` on the wire.
   *
   * @see {@link BooleanLexical} for the schema that distinguishes the cases `"true"` and `"false"`
   * @category models
   */
  // literal-case: XML Schema lexical forms for xsd:boolean, written as Turtle
  export type Encoded = "true" | "false"
}

/**
 * A boolean read as its Turtle keyword
 *
 * **Details**
 *
 * A boolean value as the word the files write for it: `true` is `true`, `false` is `false`.
 *
 * @see {@link BooleanText.Encoded} for the `boolean` input
 * @category models
 */
export const BooleanText = S.Literals([true, false])
  .transform(["true", "false"])
  .pipe(
    $I.annotate("BooleanText", { description: "A boolean read as its Turtle keyword" }),
    withStatics((schema) => ({
      decodeUnknownOption: S.decodeUnknownOption(schema)
    }))
  )
export type BooleanText = typeof BooleanText.Type
export declare namespace BooleanText {
  /**
   * `BooleanText` on the wire.
   *
   * @see {@link BooleanText} for the schema that checks the `boolean` input
   * @category models
   */
  export type Encoded = boolean
}

/**
 * The shape of the lexical space of `xsd:dateTime` (XML Schema 1.1 part 2, section 3.3.7): a year of four digits or
 * more, the month, a day from 01 to 31, the time to the second with an optional fraction, or 24:00:00, and an optional
 * zone. A day alone is none. The day's fit to its month is {@link dayFits}'s, not this pattern's.
 */
const dateTimeForm =
  /^-?([1-9][0-9]{3,}|0[0-9]{3})-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])T(?:(?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](?:\.[0-9]+)?|24:00:00(?:\.0+)?)(?:Z|[+-](?:(?:0[0-9]|1[0-3]):[0-5][0-9]|14:00))?$/

/** The days of each month of a common year, January first. */
const monthLengths: ReadonlyArray<number> = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

/**
 * Whether a year, given as its digits without a sign, is a leap year: a multiple of 4 that is not a multiple of 100,
 * or a multiple of 400. Its last four digits decide it, since 10000 is a multiple of 400, so a year of any length is
 * read exactly; the sign changes no multiple.
 */
const isLeapYear = (digits: string): boolean => {
  const year = Number(Str.takeRight(digits, 4))
  return year % 400 === 0 || (year % 4 === 0 && year % 100 !== 0)
}

/**
 * XML Schema 1.1 part 2, section 3.3.7.2, "Day-of-month Values": the day is not past the end of its month, 29
 * February in a leap year only. So `2026-02-30T00:00:00Z` and `2026-02-29T00:00:00Z` are outside the lexical space,
 * and `2024-02-29T00:00:00Z` is in it.
 */
const dayFits = (value: string): boolean =>
  Str.match(dateTimeForm)(value).pipe(
    O.flatMap((parts) => O.all([A.get(parts, 1), A.get(parts, 2), A.get(parts, 3)])),
    O.exists(([year, month, day]) =>
      O.exists(
        A.get(monthLengths, Number(month) - 1),
        (length) => Number(day) <= length || (month === "02" && Number(day) === 29 && isLeapYear(year))
      )
    )
  )

/**
 * The as-written text of an xsd:dateTime literal
 *
 * **Details**
 *
 * An XML Schema date-time lexical value, with its original time and zone spellings.
 *
 * @see {@link DateTimeLexical.Encoded} for the date time lexical supplied as a string
 * @category models
 */
export const DateTimeLexical = S.String.check(
  S.isPattern(dateTimeForm),
  S.makeFilter(dayFits, {
    title: "Calendar day",
    description: "The day must fit the month, including February 29 in leap years."
  })
).pipe(
  $I.annotate("DateTimeLexical", { description: "The as-written text of an xsd:dateTime literal" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type DateTimeLexical = typeof DateTimeLexical.Type
export declare namespace DateTimeLexical {
  /**
   * `DateTimeLexical` on the wire.
   *
   * @see {@link DateTimeLexical} for the schema that checks the date time lexical supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Why a literal's text is not one its datatype writes, or none when it is. The writer refuses such a literal, and the
 * lift asks the same before it states one, so the two refuse the same misreadings of a datatype. Whether the text is
 * NFC is the writer's check alone: a lifted literal that is not NFC is refused only when it is written.
 *
 * @category getters
 */
export const misread: {
  /**
   * Data-last. Refusing an impossible February date.
   *
   * **Example** (Refusing an impossible February date)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { term } from "./Project.rules.ts"
   * import { misread } from "./Write.rules.ts"
   *
   * const dateTime = term("xsd", "dateTime")
   * const why = misread(dateTime)("2026-02-30T00:00:00Z")
   * why // => O.some('is no xsd:dateTime: "2026-02-30T00:00:00Z"')
   * ```
   */
  (datatype: Iri): (value: string) => O.Option<string>
  /**
   * Data-first. Refusing an impossible February date.
   *
   * **Example** (Refusing an impossible February date)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { term } from "./Project.rules.ts"
   * import { misread } from "./Write.rules.ts"
   *
   * const dateTime = term("xsd", "dateTime")
   * const why = misread("2026-02-30T00:00:00Z", dateTime)
   * why // => O.some('is no xsd:dateTime: "2026-02-30T00:00:00Z"')
   * ```
   */
  (value: string, datatype: Iri): O.Option<string>
} = dual(2, (value: string, datatype: Iri): O.Option<string> => {
  if (datatype === term("xsd", "boolean") && !BooleanLexical.is(value)) {
    return O.some(`is no boolean the files write: "${value}" is neither true nor false`)
  }
  if (datatype === term("xsd", "dateTime") && !DateTimeLexical.is(value)) {
    return O.some(`is no xsd:dateTime: "${value}"`)
  }
  return O.none()
})

/**
 * The file's text for one projection, or a refusal.
 *
 * **Example** (Writing the header and refusing embedded line breaks)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Str from "effect/String"
 *
 * import { Projection } from "./Project.rules.ts"
 * import { writeTurtle } from "./Write.rules.ts"
 *
 * const projection = Projection.make({ header: ["GENERATED", "v1"], prefixes: {}, sections: [], predicates: [] })
 * const text = Effect.runSync(writeTurtle(projection))
 * Str.startsWith("# GENERATED\n# v1\n")(text) // => true
 *
 * const invalid = Projection.make({ ...projection, header: ["GENERATED", "extra\nline"] })
 * writeTurtle(invalid).pipe(Effect.flip, Effect.runSync).reason // => "a header line holds a line break"
 * ```
 *
 * @category programs
 */
export const writeTurtle = Effect.fnUntraced(function* (
  projection: Projection
): Effect.fn.Return<string, WriteRefused> {
  const type = term("rdf", "type")
  const plain = term("xsd", "string")
  // Longest namespace first, so an IRI under two prefixes takes the nearer one.
  const prefixes = A.sort(
    R.toEntries(projection.prefixes),
    Order.mapInput(Order.flip(Order.Number), ([, namespace]: readonly [string, Iri]) => namespace.length)
  )
  const iri = (value: Iri) => renderIri(value, prefixes)
  const object = (node: ObjectNode) =>
    ObjectNode.match(node, {
      Iri: (thing) => iri(thing.iri),
      Literal: (value) => {
        if (value.datatype === plain) {
          return { text: `"${quoted(value.value)}"`, prefix: O.none<string>() }
        }
        // Checked below to be `true` or `false`, so the bare word is Turtle's boolean and nothing else.
        if (value.datatype === term("xsd", "boolean")) {
          return { text: value.value, prefix: O.none<string>() }
        }
        const datatype = iri(value.datatype)
        return { text: `"${quoted(value.value)}"^^${datatype.text}`, prefix: datatype.prefix }
      },
      Text: (words) => ({ text: `"${quoted(words.value)}"@${words.language}`, prefix: O.none<string>() })
    })
  const markPrefix: {
    (prefix: O.Option<string>): (used: HashSet.HashSet<string>) => HashSet.HashSet<string>
    (used: HashSet.HashSet<string>, prefix: O.Option<string>): HashSet.HashSet<string>
  } = dual(2, (used: HashSet.HashSet<string>, prefix: O.Option<string>) =>
    O.isSome(prefix) ? HashSet.add(used, prefix.value) : used
  )
  if (O.isSome(A.findFirst(projection.header, (line) => !HeaderLine.is(line)))) {
    return yield* WriteRefused.make({ reason: "a header line holds a line break" })
  }
  const badPrefix = A.findFirst(prefixes, ([prefix]) => !PrefixName.is(prefix))
  if (O.isSome(badPrefix)) {
    const [prefix] = badPrefix.value
    return yield* WriteRefused.make({
      reason: `${prefix} is no prefix Turtle reads: a letter, then letters and digits`
    })
  }
  const sections = yield* Effect.forEach(
    projection.sections,
    Effect.fnUntraced(function* (section): Effect.fn.Return<
      { readonly blocks: ReadonlyArray<string>; readonly used: HashSet.HashSet<string> },
      WriteRefused
    > {
      const refusal = A.findFirst(section, (triple): O.Option<string> => {
        if (!A.contains(projection.predicates, triple.predicate)) {
          return O.some(`${triple.predicate} is not a predicate this file writes`)
        }
        if (!ObjectNode.guards.Iri(triple.object) && !NfcText.is(triple.object.value)) {
          return O.some(`a value of ${triple.subject} is not NFC`)
        }
        return ObjectNode.guards.Literal(triple.object)
          ? O.map(
              misread(triple.object.value, triple.object.datatype),
              (reason) => `a value of ${triple.subject} ${reason}`
            )
          : O.none()
      })
      if (O.isSome(refusal)) {
        return yield* WriteRefused.make({ reason: refusal.value })
      }
      const subjects = A.sort(A.dedupe(A.map(section, (triple) => triple.subject)), byCodePoint)
      const [used, blocks] = A.mapAccum(subjects, HashSet.empty<string>(), (used, subject) => {
        const own = A.filter(section, (triple) => triple.subject === subject)
        const [withPredicates, lines] = A.mapAccum(projection.predicates, used, (used, predicate) => {
          const objects = pipe(
            A.filter(own, (triple) => triple.predicate === predicate),
            A.map((triple) => triple.object),
            A.dedupeWith((self, that) => ObjectNode.objectLine(self) === ObjectNode.objectLine(that)),
            A.sort(Order.mapInput(byCodePoint, ObjectNode.objectLine))
          )
          if (A.isReadonlyArrayEmpty(objects)) return [used, O.none<string>()]
          const [withObjects, texts] = A.mapAccum(objects, used, (used, node) => {
            const rendered = object(node)
            return [markPrefix(used, rendered.prefix), rendered.text]
          })
          const rendered = predicate === type ? { text: "a", prefix: O.none<string>() } : iri(predicate)
          return [markPrefix(withObjects, rendered.prefix), O.some(`${rendered.text} ${A.join(texts, " ,\n        ")}`)]
        })
        const rendered = iri(subject)
        return [
          markPrefix(withPredicates, rendered.prefix),
          `${rendered.text} ${A.join(A.getSomes(lines), " ;\n    ")} .`
        ]
      })
      return { blocks, used }
    }),
    { concurrency: 1 }
  )
  const blocks = A.flatMap(sections, ({ blocks }) => blocks)
  const used = HashSet.fromIterable(Iterable.flatMap(sections, ({ used }) => used))
  const declared = A.map(
    A.sort(
      A.filter(R.toEntries(projection.prefixes), ([prefix]) => HashSet.has(used, prefix)),
      Order.mapInput(byCodePoint, ([prefix]: readonly [string, Iri]) => prefix)
    ),
    ([prefix, namespace]) => `@prefix ${prefix}: <${namespace}> .`
  )
  const header = A.map(projection.header, (line) => `# ${line}`)
  return `${A.join([A.join(header, "\n"), A.join(declared, "\n"), ...blocks], "\n\n")}\n`
})
