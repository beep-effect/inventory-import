/**
 * A form issue formatter for one reader. Effect supplies the paths outside the leaf and check hooks.
 *
 * @packageDocumentation
 */

import * as Formatter from "effect/Formatter"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Str from "effect/String"

import type { Book } from "./Catalog.ts"
import * as English from "./English.ts"
import { modelEntry } from "./Entry.schema.ts"
import type { WordsShape } from "./Words.ts"
import { $I } from "./internal/identity.ts"

const FormIssue = S.TaggedUnion({
  MissingKey: {},
  UnexpectedKey: {},
  InvalidValue: {},
  Forbidden: {},
  OneOf: {},
  Integer: {},
  Minimum: { bound: S.Finite },
  Maximum: { bound: S.Finite },
  Greater: { bound: S.Finite },
  Less: { bound: S.Finite },
  Between: { minimum: S.Finite, maximum: S.Finite },
  Got: { expected: S.String, input: S.String },
  MinimumLength: { bound: S.Natural },
  MaximumLength: { bound: S.Natural },
  Expected: { expected: S.String }
}).pipe($I.annotate("FormIssue", { description: "Messages for individual field validation errors." }))
/**
 * Messages for individual field validation errors.
 *
 * @category constants
 */
export const formIssues = {
  cases: FormIssue,
  en: {
    MissingKey: "Missing key",
    UnexpectedKey: "Expected no excess property",
    InvalidValue: "Expected a valid value",
    Forbidden: "Forbidden operation",
    OneOf: "Expected exactly one member to match",
    Integer: "Expected an integer",
    Minimum: "Expected a value greater than or equal to {$bound}",
    Maximum: "Expected a value less than or equal to {$bound}",
    Greater: "Expected a value greater than {$bound}",
    Less: "Expected a value less than {$bound}",
    Between: "Expected a value between {$minimum} and {$maximum}",
    Got: "{$expected}, got {$input}",
    MinimumLength: "Expected a value with a length of at least {$bound}",
    MaximumLength: "Expected a value with a length of at most {$bound}",
    Expected: "Expected {$expected}"
  },
  es: {
    MissingKey: modelEntry({
      text: "Falta la clave",
      sourceHash: "0c8a17a63a322df1c40693b8469227cf5426b024673da9065f42c6cbb7c58370",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    UnexpectedKey: modelEntry({
      text: "Se esperaba que no hubiera ninguna propiedad adicional",
      sourceHash: "6716c283a5fc1593221b53e637f566f15565625a13cd8ee28c747c6262e2262c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    InvalidValue: modelEntry({
      text: "Se esperaba un valor válido",
      sourceHash: "115b9983afa6a76daedb57b97ac426574b9b20f85aa76efdb0401f6d38c20942",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Forbidden: modelEntry({
      text: "Operación prohibida",
      sourceHash: "02286d0ef72cd5f6b0fa7950f12db918a969b21a50e9e8743cf3adab75d54a7a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    OneOf: modelEntry({
      text: "Se esperaba que coincidiera exactamente un miembro",
      sourceHash: "43acc706d357d790499e30df922ff1f8b1fceffb500376b3584ce7de01f5b071",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Integer: modelEntry({
      text: "Se esperaba un número entero",
      sourceHash: "4c2a5d7090e02a8e3ce290b2f92e3da9c2417737bd259b93f3e7bb8073b83a09",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Minimum: modelEntry({
      text: "Se esperaba un valor mayor o igual que {$bound}",
      sourceHash: "b6f3473a2914e2b819298549b57dcb30c49f8a772845fb0bc3646e942108c03c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Maximum: modelEntry({
      text: "Se esperaba un valor menor o igual que {$bound}",
      sourceHash: "325ce401ceb8c18a1c64ec6360c62974c511d1290d725a22d1a5d9dacc425ed7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Greater: modelEntry({
      text: "Se esperaba un valor mayor que {$bound}",
      sourceHash: "d96d30b88678de718d40152f713a13d3a0cf139098b2dbc8591303d9126d8f76",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Less: modelEntry({
      text: "Se esperaba un valor menor que {$bound}",
      sourceHash: "cb32d93ac7919745e6ce6506ddbb2518a1a943b7b21b3351883d4834585d980a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Between: modelEntry({
      text: "Se esperaba un valor entre {$minimum} y {$maximum}",
      sourceHash: "e93c2623790816bdb183eda5a16eda9e1e001ce9bdd38cfecb5842aae4065867",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Got: modelEntry({
      text: "{$expected}, se recibió {$input}",
      sourceHash: "518af59811a0477e0cc8ae6ba18a20c75cd15d2f953970bc218f5b3a781eea27",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MinimumLength: modelEntry({
      text: "Se esperaba un valor con una longitud de al menos {$bound}",
      sourceHash: "f40cec2cdb58af9856507f06617b1f6d1345a38d1093e757e7315867a5ca9a95",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MaximumLength: modelEntry({
      text: "Se esperaba un valor con una longitud de como máximo {$bound}",
      sourceHash: "4a36efd9d7bdd90c245184b4de740956c6926b20f37ac8aa07571302f24266e8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Expected: modelEntry({
      text: "Se esperaba {$expected}",
      sourceHash: "fded539707c1f5ee92555dc4b86b48c6231bd91f7f22260e37ca14e0d7a4d582",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    })
  },
  "es-MX": {},
  parameters: {
    bound: ({ value }) => String(value),
    minimum: ({ value }) => String(value),
    maximum: ({ value }) => String(value)
  }
} satisfies Book<typeof FormIssue>

/**
 * Format validation failures in the reader's language, with field-specific wording for recognized checks.
 *
 * @category constructors
 */
export const formIssueFormatterWith = ({
  words,
  fieldCheck
}: {
  readonly words: WordsShape
  readonly fieldCheck: SchemaIssue.CheckHook
}) => {
  const say = words.say(formIssues)
  const leafHook: SchemaIssue.LeafHook = (issue) => {
    const original = SchemaIssue.defaultLeafHook(issue)
    const simple = (kind: "MissingKey" | "UnexpectedKey" | "InvalidValue" | "Forbidden" | "OneOf") =>
      original === formIssues.en[kind] ? say(FormIssue.cases[kind].make({})) : original
    return Match.valueTags(issue, {
      InvalidType: () =>
        Str.startsWith(original, "Expected ")
          ? say(FormIssue.cases.Expected.make({ expected: Str.slice(original, 9) }))
          : original,
      MissingKey: () => simple("MissingKey"),
      UnexpectedKey: () => simple("UnexpectedKey"),
      InvalidValue: () => simple("InvalidValue"),
      Forbidden: () => simple("Forbidden"),
      OneOf: () => simple("OneOf")
    })
  }
  /** A filter's own expected text and its representation, for an invalid value whose schema did not word it. */
  const filterExpected = (issue: Parameters<SchemaIssue.CheckHook>[0]) => {
    if (!(issue.issue instanceof SchemaIssue.InvalidValue) || P.isString(issue.issue.annotations?.expected))
      return O.none()
    const annotations = issue.filter.annotations
    const representation = O.fromUndefinedOr(annotations?.representation)
    if (!P.isString(annotations?.expected)) return O.none()
    return O.some({ expected: FormIssue.cases.Expected.make({ expected: annotations.expected }), representation })
  }
  const checkHook: SchemaIssue.CheckHook = (issue) => {
    const field = fieldCheck(issue)
    if (P.isString(field)) return field
    const annotated = SchemaIssue.defaultCheckHook(issue)
    if (P.isString(annotated)) return annotated
    return O.match(filterExpected(issue), {
      onNone: () => undefined,
      onSome: ({ expected, representation }) => {
        const represented = () => {
          if (O.isNone(representation)) return expected
          const { id, payload } = representation.value
          return Match.value(id).pipe(
            Match.when("effect/schema/isInt", () => FormIssue.cases.Integer.make({})),
            Match.when("effect/schema/isMinLength", () =>
              P.hasProperty(payload, "minLength") && S.is(S.Natural)(payload.minLength)
                ? FormIssue.cases.MinimumLength.make({ bound: payload.minLength })
                : expected
            ),
            Match.when("effect/schema/isMaxLength", () =>
              P.hasProperty(payload, "maxLength") && S.is(S.Natural)(payload.maxLength)
                ? FormIssue.cases.MaximumLength.make({ bound: payload.maxLength })
                : expected
            ),
            Match.when("effect/schema/isGreaterThanOrEqualTo", () =>
              P.hasProperty(payload, "minimum") && S.is(S.Finite)(payload.minimum)
                ? FormIssue.cases.Minimum.make({ bound: payload.minimum })
                : expected
            ),
            Match.when("effect/schema/isLessThanOrEqualTo", () =>
              P.hasProperty(payload, "maximum") && S.is(S.Finite)(payload.maximum)
                ? FormIssue.cases.Maximum.make({ bound: payload.maximum })
                : expected
            ),
            Match.when("effect/schema/isGreaterThan", () =>
              P.hasProperty(payload, "exclusiveMinimum") && S.is(S.Finite)(payload.exclusiveMinimum)
                ? FormIssue.cases.Greater.make({ bound: payload.exclusiveMinimum })
                : expected
            ),
            Match.when("effect/schema/isLessThan", () =>
              P.hasProperty(payload, "exclusiveMaximum") && S.is(S.Finite)(payload.exclusiveMaximum)
                ? FormIssue.cases.Less.make({ bound: payload.exclusiveMaximum })
                : expected
            ),
            Match.when("effect/schema/isBetween", () =>
              P.hasProperty(payload, "minimum") &&
              S.is(S.Finite)(payload.minimum) &&
              P.hasProperty(payload, "maximum") &&
              S.is(S.Finite)(payload.maximum)
                ? FormIssue.cases.Between.make({ minimum: payload.minimum, maximum: payload.maximum })
                : expected
            ),
            Match.orElse(() => expected)
          )
        }
        const standard = represented()
        // A field may override the expected value while retaining the built-in representation.
        const message = say(
          English.words.say(standard, formIssues) === English.words.say(expected, formIssues) ? standard : expected
        )
        return SchemaIssue.hasInput(issue)
          ? say(FormIssue.cases.Got.make({ expected: message, input: Formatter.format(issue.input) }))
          : message
      }
    })
  }
  return SchemaIssue.makeFormatterStandardSchemaV1({ leafHook, checkHook })
}

/**
 * Build the standard formatter once per reader. An explicit annotation keeps the field author's original instructions.
 *
 * @category constructors
 */
export const formIssueFormatter = (words: WordsShape) => formIssueFormatterWith({ words, fieldCheck: () => undefined })
