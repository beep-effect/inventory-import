/**
 * The words for the public cases of a refused request.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"
import type { LocatedIssue } from "@beep/locale/Issue"
import { Issue } from "@beep/locale/Issue"

const Label = S.String.annotateKey({ description: "The field and its location in the request" })
const Bound = S.Finite.annotateKey({ description: "A numeric limit specified by the schema" })
const Row = S.String.check(S.isPattern(/^row-[1-9][0-9]{0,6}(\.[1-9][0-9]{0,3})?$/))
const Field = S.String.check(S.isPattern(/^[A-Za-z][A-Za-z0-9_]{0,47}$/))
const ReadableField = Field.pipe(
  S.decode(SchemaTransformation.transform({ decode: Str.replace(/([a-z])([A-Z])/g, "$1 $2"), encode: (key) => key })),
  S.decode(SchemaTransformation.toLowerCase())
)

const RequestIssueText = S.TaggedUnion({
  Value: {},
  OnRow: { label: Label, row: S.String.annotateKey({ description: "The item's row and optional part" }) },
  AtEntry: { label: Label, position: S.String.annotateKey({ description: "The one-based entry numbers" }) },
  Missing: { label: Label },
  Unexpected: { label: Label },
  InvalidType: { label: Label },
  InvalidValue: { label: Label },
  Forbidden: { label: Label },
  OneOf: { label: Label },
  AnyOf: { label: Label },
  WholeNumber: { label: Label },
  Pattern: { label: Label },
  Unique: { label: Label },
  Between: { label: Label, minimum: Bound, maximum: Bound },
  Minimum: { label: Label, bound: Bound },
  Maximum: { label: Label, bound: Bound },
  Greater: { label: Label, bound: Bound },
  Less: { label: Label, bound: Bound },
  MinimumLength: { label: Label, bound: Bound },
  MaximumLength: { label: Label, bound: Bound },
  MaximumProperties: { label: Label, bound: Bound },
  SetAndClear: { row: S.String.annotateKey({ description: "The item in both decision lists" }) },
  More: {}
})
const requestIssueText = {
  cases: RequestIssueText,
  en: {
    Value: "This value",
    OnRow: "{$label} on row {$row}",
    AtEntry: "{$label} at entry {$position}",
    Missing: "{$label} is required.",
    Unexpected: "{$label} is not allowed here.",
    InvalidType: "{$label} has the wrong type.",
    InvalidValue: "{$label} was not accepted. Check it and try again.",
    Forbidden: "{$label} is not allowed.",
    OneOf: "{$label} must match exactly one allowed choice.",
    AnyOf: "{$label} must match an allowed choice.",
    WholeNumber: "{$label} must be a whole number.",
    Pattern: "{$label} does not match the required format.",
    Unique: "{$label} must contain distinct entries.",
    Between: "{$label} must be between {$minimum} and {$maximum}.",
    Minimum: "{$label} must be at least {$bound}.",
    Maximum: "{$label} must be at most {$bound}.",
    Greater: "{$label} must be greater than {$bound}.",
    Less: "{$label} must be less than {$bound}.",
    MinimumLength: "{$label} must have a length of at least {$bound}.",
    MaximumLength: "{$label} must have a length of at most {$bound}.",
    MaximumProperties: "{$label} must have at most {$bound} entries.",
    SetAndClear: "Row {$row} cannot be both set and cleared in one request.",
    More: "There are more validation issues. Fix these first and try again."
  },
  es: {},
  "es-MX": {},
  parameters: {
    minimum: ({ value }) => String(value),
    maximum: ({ value }) => String(value),
    bound: ({ value }) => String(value)
  }
} satisfies Book<typeof RequestIssueText>

const say = English.words.say(requestIssueText)
const text = RequestIssueText.cases

/** Tell the reader the server reached its limit while collecting issues. */
export const moreRequestIssues = say(text.More.make({}))

const labelOf = ({
  path,
  fields
}: {
  readonly path: LocatedIssue["path"]
  readonly fields: Readonly<Record<string, string>>
}): string => {
  const within = A.drop(path, 1)
  const row = A.findFirst(within, S.is(Row))
  const key = A.findLast(within, S.is(Field))
  const named = O.flatMap(key, (key) => O.orElse(R.get(fields, key), () => S.decodeOption(ReadableField)(key)))
  const label = O.match(named, {
    onNone: () => say(text.Value.make({})),
    onSome: Str.capitalize
  })
  const onRow = O.match(row, {
    onNone: () => label,
    onSome: (id) => say(text.OnRow.make({ label, row: Str.slice(id, 4) }))
  })
  const positions = A.filter(within, P.isNumber)
  return A.isReadonlyArrayEmpty(positions)
    ? onRow
    : say(
        text.AtEntry.make({
          label: onRow,
          position: A.join(
            A.map(positions, (index) => String(index + 1)),
            "."
          )
        })
      )
}

const sayCheck = ({
  check: { id, payload },
  label
}: {
  readonly check: Issue.Check
  readonly label: string
}): string => {
  const bound = (key: string) => (render: (value: number) => string) =>
    P.hasProperty(payload, key) && S.is(S.Finite)(payload[key])
      ? render(payload[key])
      : say(text.InvalidValue.make({ label }))
  return Match.value(id).pipe(
    Match.when("inventory/import/setAndClear", () =>
      P.hasProperty(payload, "row") && S.is(Row)(payload.row)
        ? say(text.SetAndClear.make({ row: Str.slice(payload.row, 4) }))
        : say(text.InvalidValue.make({ label }))
    ),
    Match.when("effect/schema/isInt", () => say(text.WholeNumber.make({ label }))),
    Match.when("effect/schema/isPattern", () => say(text.Pattern.make({ label }))),
    Match.when("effect/schema/isUnique", () => say(text.Unique.make({ label }))),
    Match.when("effect/schema/isBetween", () =>
      bound("minimum")((minimum) => bound("maximum")((maximum) => say(text.Between.make({ label, minimum, maximum }))))
    ),
    Match.when("effect/schema/isGreaterThanOrEqualTo", () =>
      bound("minimum")((bound) => say(text.Minimum.make({ label, bound })))
    ),
    Match.when("effect/schema/isLessThanOrEqualTo", () =>
      bound("maximum")((bound) => say(text.Maximum.make({ label, bound })))
    ),
    Match.when("effect/schema/isGreaterThan", () =>
      bound("exclusiveMinimum")((bound) => say(text.Greater.make({ label, bound })))
    ),
    Match.when("effect/schema/isLessThan", () =>
      bound("exclusiveMaximum")((bound) => say(text.Less.make({ label, bound })))
    ),
    Match.when("effect/schema/isMinLength", () =>
      bound("minLength")((bound) => say(text.MinimumLength.make({ label, bound })))
    ),
    Match.when("effect/schema/isMaxLength", () =>
      bound("maxLength")((bound) => say(text.MaximumLength.make({ label, bound })))
    ),
    Match.when("effect/schema/isMaxProperties", () =>
      bound("maxProperties")((bound) => say(text.MaximumProperties.make({ label, bound })))
    ),
    Match.orElse(() => say(text.InvalidValue.make({ label })))
  )
}

/** Say the safe location and the check or leaf absent from the old problem documents. */
export const sayLocatedIssue: {
  (fields: Readonly<Record<string, string>>): (issue: LocatedIssue) => string
  (issue: LocatedIssue, fields: Readonly<Record<string, string>>): string
} = dual(2, ({ path, issue }: LocatedIssue, fields: Readonly<Record<string, string>>): string => {
  const label = labelOf({ path, fields })
  return Issue.match(issue, {
    Check: (check) => sayCheck({ check, label }),
    MissingKey: () => say(text.Missing.make({ label })),
    UnexpectedKey: () => say(text.Unexpected.make({ label })),
    InvalidType: () => say(text.InvalidType.make({ label })),
    InvalidValue: () => say(text.InvalidValue.make({ label })),
    Forbidden: () => say(text.Forbidden.make({ label })),
    OneOf: () => say(text.OneOf.make({ label })),
    AnyOf: () => say(text.AnyOf.make({ label }))
  })
})
