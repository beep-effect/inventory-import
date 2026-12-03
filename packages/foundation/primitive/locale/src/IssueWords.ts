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
import type { WordsShape } from "./Words.ts"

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
})
const formIssues = {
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
  es: {},
  "es-MX": {},
  parameters: {
    bound: ({ value }) => String(value),
    minimum: ({ value }) => String(value),
    maximum: ({ value }) => String(value)
  }
} satisfies Book<typeof FormIssue>

/** Build once per reader. An explicit annotation keeps the field author's original instructions. */
export const formIssueFormatter = (words: WordsShape) => {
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
  const checkHook: SchemaIssue.CheckHook = (issue) => {
    const annotated = SchemaIssue.defaultCheckHook(issue)
    if (P.isString(annotated)) return annotated
    if (!(issue.issue instanceof SchemaIssue.InvalidValue) || P.isString(issue.issue.annotations?.expected))
      return undefined
    const annotations = issue.filter.annotations
    const representation = O.fromUndefinedOr(annotations?.representation)
    if (!P.isString(annotations?.expected)) return undefined
    const expected = FormIssue.cases.Expected.make({ expected: annotations.expected })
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
  return SchemaIssue.makeFormatterStandardSchemaV1({ leafHook, checkHook })
}
