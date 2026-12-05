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
import * as Struct from "effect/Struct"

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"
import { modelEntry } from "@beep/locale/Entry"
import type { LocatedIssue } from "@beep/locale/Issue"
import { Issue } from "@beep/locale/Issue"
import type { WordsShape } from "@beep/locale/Words"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

const Label = S.String.annotateKey({ description: "The field and its location in the request" })
const Bound = S.Finite.annotateKey({ description: "A numeric limit specified by the schema" })
const Row = S.String.check(S.isPattern(/^row-[1-9][0-9]{0,6}(\.[1-9][0-9]{0,3})?$/)).pipe(
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
const Field = S.String.check(S.isPattern(/^[A-Za-z][A-Za-z0-9_]{0,47}$/)).pipe(
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
const ReadableField = Field.pipe(
  S.decode(SchemaTransformation.transform({ decode: Str.replace(/([a-z])([A-Z])/g, "$1 $2"), encode: (key) => key })),
  S.decode(SchemaTransformation.toLowerCase()),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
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
}).pipe($I.annotate("RequestIssueText", { description: "Labels and explanations used to present a rejected request." }))
/**
 * Labels, row locations and explanations used to present a rejected request.
 *
 * @category constants
 */
export const requestIssueText = {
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
  es: {
    Value: modelEntry({
      text: "Este valor",
      sourceHash: "d38780f3317555ee698316cad7f3de4c5bca747ffe8d4aa29d765700427b1a77",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    OnRow: modelEntry({
      text: "{$label} en la fila {$row}",
      sourceHash: "1a769540c218fe98b895b4044180d6f7e1f50cbb7284d08c4573449c8af79ee2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    AtEntry: modelEntry({
      text: "{$label} en la entrada {$position}",
      sourceHash: "463a0c37323a24c7e21a0733a05ad04dada5cf14ddebbd0710dc5fc8f9bdbdf0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Missing: modelEntry({
      text: "{$label} es obligatorio.",
      sourceHash: "c266d7c93eefcad43ae35ccce428ab7fcc163633757a5a5e43bf883020734fa5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Unexpected: modelEntry({
      text: "{$label} no está permitido aquí.",
      sourceHash: "2b2c7b7871b634cafde3cdc54825985f33017bf9f3f3cd64fbe0c094399eb811",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    InvalidType: modelEntry({
      text: "{$label} tiene un tipo incorrecto.",
      sourceHash: "fada0c5fa1a79625347dd391007781388b39821058bc5be8a36a595d703fb49e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    InvalidValue: modelEntry({
      text: "{$label} no se aceptó. Revísalo e inténtalo de nuevo.",
      sourceHash: "b891448ad655ac6dfade59b5c0ad0ad2ff1e05120276d357ea43eec3505a03c5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Forbidden: modelEntry({
      text: "{$label} no está permitido.",
      sourceHash: "074717f19dbdbfe6d03c51039af7fa846a6a4f7f39679b3d5087abd700c2ba3c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    OneOf: modelEntry({
      text: "{$label} debe coincidir con exactamente una opción permitida.",
      sourceHash: "049c7aff5d015d58326d27a0d2584b4ee13ede3ad565a0f2931c9c79f211e927",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    AnyOf: modelEntry({
      text: "{$label} debe coincidir con una opción permitida.",
      sourceHash: "7f768d31fbfc4eec797da7f7302ac7792cb5dc319b7651e6044d64e1f160ffc6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    WholeNumber: modelEntry({
      text: "{$label} debe ser un número entero.",
      sourceHash: "0aed852aa3d8f10e9e74cde9ef2ceb6366f4e1b8d0f34cfcb472ad0d41d7e4d1",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Pattern: modelEntry({
      text: "{$label} no coincide con el formato requerido.",
      sourceHash: "8cfdaa8baf78dc400968a82f8aa5bbfb2ff0da609d54397cff2f55fd306f83c7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Unique: modelEntry({
      text: "{$label} debe contener entradas distintas.",
      sourceHash: "3a5cf28914dcd84ac753bb248cb6de244f37408e19eb2cacae562dc4db3ecb85",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Between: modelEntry({
      text: "{$label} debe estar entre {$minimum} y {$maximum}.",
      sourceHash: "95da6f3cdd9d797c344734e447fe4e84a76d1e5d00b54804e87b74bdf88a123a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Minimum: modelEntry({
      text: "{$label} debe ser como mínimo {$bound}.",
      sourceHash: "322d072d92ae6c5c558e62ee2759b8f833072f3d59e6dc6e562ede4ee1f0aabc",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Maximum: modelEntry({
      text: "{$label} debe ser como máximo {$bound}.",
      sourceHash: "7d03038b6e46beb0505851469f567cd8f7f1c54e3fb213c6e5269b20e1696dff",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Greater: modelEntry({
      text: "{$label} debe ser mayor que {$bound}.",
      sourceHash: "53e5cbb2fd364df5b4b43a359b7920fc7491aaaa645a1cd378692d991246b148",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Less: modelEntry({
      text: "{$label} debe ser menor que {$bound}.",
      sourceHash: "4542715164ece7f7c9fd8c0c358bf56127c484d00b1eb2c46d1422d702bbe21b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MinimumLength: modelEntry({
      text: "{$label} debe tener una longitud de al menos {$bound}.",
      sourceHash: "8250a94e1e101274e9846513e5d35e4ab227b55bd8f96e1f8c90724a68a42b62",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MaximumLength: modelEntry({
      text: "{$label} debe tener una longitud de como máximo {$bound}.",
      sourceHash: "97275e3c3bc2491918b09c8b3f07ae3389361d0018bdbe6e25c312f760f64edf",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MaximumProperties: modelEntry({
      text: "{$label} debe tener como máximo {$bound} entradas.",
      sourceHash: "01fdb0480188977a0971b3b54a1a38a94becdfa592da5f2a3ba630a5748eedee",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    SetAndClear: modelEntry({
      text: "La fila {$row} no puede establecerse y borrarse a la vez en una misma solicitud.",
      sourceHash: "cc967c116fc087d822c60303b616c43da94bd359113262e8e99932d567e7e06e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    More: modelEntry({
      text: "Hay más problemas de validación. Corríjalos primero e inténtelo de nuevo.",
      sourceHash: "524e02066111a933db8876657c2a104b8e2c4f3215e6cd71d84366555206cffd",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    })
  },
  "es-MX": {},
  parameters: {
    minimum: ({ value }) => String(value),
    maximum: ({ value }) => String(value),
    bound: ({ value }) => String(value)
  }
} satisfies Book<typeof RequestIssueText>

type RequestIssueText = typeof RequestIssueText.Type
type IssueWording = (issue: RequestIssueText) => string
const text = RequestIssueText.cases

/**
 * Tell the reader the server reached its limit while collecting issues.
 *
 * @category formatting
 */
export const additionalIssues = (reader: WordsShape): string => reader.say(text.More.make({}), requestIssueText)

/**
 * English notice for callers without a reader.
 *
 * @category constants
 */
export const moreRequestIssues = additionalIssues(English.words)

const labelOf = ({
  path,
  fields,
  say
}: {
  readonly say: IssueWording
  readonly path: LocatedIssue["path"]
  readonly fields: Readonly<Record<string, string>>
}): string => {
  const within = A.drop(path, 1)
  const row = A.findFirst(within, Row.is)
  const key = A.findLast(within, Field.is)
  const named = O.flatMap(key, (key) => O.orElse(R.get(fields, key), () => ReadableField.decodeOption(key)))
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
  label,
  say
}: {
  readonly say: IssueWording
  readonly check: Issue.Check
  readonly label: string
}): string => {
  const bound = (key: string) => (render: (value: number) => string) =>
    P.hasProperty(payload, key) && S.is(S.Finite)(payload[key])
      ? render(payload[key])
      : say(text.InvalidValue.make({ label }))
  return Match.value(id).pipe(
    Match.when("inventory/import/setAndClear", () =>
      P.hasProperty(payload, "row") && Row.is(payload.row)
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

/**
 * Say the safe location and the check or leaf absent from the old problem documents.
 *
 * @category formatting
 */
export const locatedIssueFor =
  (reader: WordsShape) =>
  ({ path, issue, fields }: LocatedIssue & { readonly fields: Readonly<Record<string, string>> }): string => {
    const say = reader.say(requestIssueText)
    const label = labelOf({ path, fields, say })
    return Issue.match(issue, {
      Check: (check) => sayCheck({ check, label, say }),
      MissingKey: () => say(text.Missing.make({ label })),
      UnexpectedKey: () => say(text.Unexpected.make({ label })),
      InvalidType: () => say(text.InvalidType.make({ label })),
      InvalidValue: () => say(text.InvalidValue.make({ label })),
      Forbidden: () => say(text.Forbidden.make({ label })),
      OneOf: () => say(text.OneOf.make({ label })),
      AnyOf: () => say(text.AnyOf.make({ label }))
    })
  }

/**
 * Render a located request issue in English for callers without a reader.
 *
 * @category formatting
 */
export const sayLocatedIssue: {
  /**
   * Data-last. Reusing a form label for a missing field.
   *
   * **Example** (Reusing a form label for a missing field)
   *
   * ```ts
   * import { Issue, LocatedIssue } from "@beep/locale/Issue"
   * import { sayLocatedIssue } from "./RequestIssue.catalog.ts"
   *
   * const missing = LocatedIssue.make({ path: ["payload", "cost"], issue: Issue.cases.MissingKey.make({}) })
   *
   * sayLocatedIssue({ cost: "Unit cost" })(missing) // => "Unit cost is required."
   * ```
   */
  (fields: Readonly<Record<string, string>>): (issue: LocatedIssue) => string
  /**
   * Data-first. Naming the missing price.
   *
   * **Example** (Naming the missing price)
   *
   * ```ts
   * import { Issue, LocatedIssue } from "@beep/locale/Issue"
   * import { sayLocatedIssue } from "./RequestIssue.catalog.ts"
   *
   * const missing = LocatedIssue.make({ path: ["payload", "cost"], issue: Issue.cases.MissingKey.make({}) })
   *
   * sayLocatedIssue(missing, { cost: "Unit price" }) // => "Unit price is required."
   * ```
   */
  (issue: LocatedIssue, fields: Readonly<Record<string, string>>): string
} = dual(2, (issue: LocatedIssue, fields: Readonly<Record<string, string>>): string =>
  locatedIssueFor(English.words)(Struct.assign(issue, { fields }))
)
