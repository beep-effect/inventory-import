/**
 * Which proposals one acceptance can settle, with the existing group key on the wire.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { Field } from "../../values/Field.value.ts"

/**
 * Which proposals one acceptance can settle.
 *
 * @see {@link ProposalGroup.Encoded} for the cases tagged `Form` and `ValueForm` among others
 * @see {@link ProposalGroupKey} for how to read and write the group as a string key
 * @category models
 */
export const ProposalGroup = S.TaggedUnion({
  Form: { field: Field },
  ValueForm: { field: Field, value: S.String },
  CapitalSku: {},
  NearCategory: { value: S.String },
  Thousands: { field: Field },
  DecimalComma: {},
  DayFirst: { field: Field },
  MonthFirst: { field: Field },
  Ask: { field: Field, text: S.String },
  Suggested: { field: Field, row: S.String },
  Discontinued: { row: S.String },
  Preferred: { row: S.String },
  Legacy: { key: S.String }
}).pipe($I.annotate("ProposalGroup", { description: "Which proposals one acceptance can settle." }))
export type ProposalGroup = typeof ProposalGroup.Type
export declare namespace ProposalGroup {
  /**
   * The tagged group before it is written as its key.
   *
   * @see {@link ProposalGroup} for the schema that checks the cases tagged `Form` and `ValueForm` among others
   * @see {@link ProposalGroupKey} for how to read and write the group as a string key
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Form"; readonly field: Field.Encoded }
    | { readonly _tag: "ValueForm"; readonly field: Field.Encoded; readonly value: string }
    | { readonly _tag: "CapitalSku" }
    | { readonly _tag: "NearCategory"; readonly value: string }
    | { readonly _tag: "Thousands"; readonly field: Field.Encoded }
    | { readonly _tag: "DecimalComma" }
    | { readonly _tag: "DayFirst"; readonly field: Field.Encoded }
    | { readonly _tag: "MonthFirst"; readonly field: Field.Encoded }
    | { readonly _tag: "Ask"; readonly field: Field.Encoded; readonly text: string }
    | { readonly _tag: "Suggested"; readonly field: Field.Encoded; readonly row: string }
    | { readonly _tag: "Discontinued"; readonly row: string }
    | { readonly _tag: "Preferred"; readonly row: string }
    | { readonly _tag: "Legacy"; readonly key: string }
}

/**
 * The stable string key used when grouping fixes on the review screen.
 *
 * @category converting
 */
export const proposalGroupKey = ProposalGroup.match({
  Form: ({ field }) => `${field}:form`,
  ValueForm: ({ field, value }) => `${field}:${value}:form`,
  CapitalSku: () => "sku:capitals",
  NearCategory: ({ value }) => `category:${value}:near`,
  Thousands: ({ field }) => `${field}:thousands`,
  DecimalComma: () => "unitCost:decimal-comma",
  DayFirst: ({ field }) => `${field}:day-first`,
  MonthFirst: ({ field }) => `${field}:month-first`,
  Ask: ({ field, text }) => `${field}:ask:${text}`,
  Suggested: ({ field, row }) => `${field}:suggested:${row}`,
  Discontinued: ({ row }) => `discontinued:ask:${row}`,
  Preferred: ({ row }) => `vendors:preferred:${row}`,
  Legacy: ({ key }) => key
})

const g = ProposalGroup.cases
const GroupParts = S.Tuple([S.String, Field, S.String]).pipe(
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)
const discontinued = "discontinued:ask:"
const preferred = "vendors:preferred:"

type FieldGroupKey = { readonly key: string; readonly field: Field; readonly tail: string }

/** Keys carrying a category, a question, a suggested row or a value with its own colons. */
const readQualifiedGroup = ({ key, field, tail }: FieldGroupKey): ProposalGroup => {
  if (Field.is.category(field) && Str.endsWith(":near")(tail)) {
    return g.NearCategory.make({ value: Str.slice(0, -5)(tail) })
  }
  if (Str.startsWith("ask:")(tail)) return g.Ask.make({ field, text: Str.slice(4)(tail) })
  if (Str.startsWith("suggested:")(tail)) return g.Suggested.make({ field, row: Str.slice(10)(tail) })
  if (Str.endsWith(":form")(tail)) return g.ValueForm.make({ field, value: Str.slice(0, -5)(tail) })
  return g.Legacy.make({ key })
}

const readFieldGroup = (parts: FieldGroupKey): ProposalGroup => {
  const { field, tail } = parts
  if (tail === "form") return g.Form.make({ field })
  if (tail === "thousands") return g.Thousands.make({ field })
  if (tail === "day-first") return g.DayFirst.make({ field })
  if (tail === "month-first") return g.MonthFirst.make({ field })
  return readQualifiedGroup(parts)
}

const readGroup = (key: string): ProposalGroup => {
  if (key === "sku:capitals") return g.CapitalSku.make({})
  if (key === "unitCost:decimal-comma") return g.DecimalComma.make({})
  if (Str.startsWith(discontinued)(key)) return g.Discontinued.make({ row: Str.slice(discontinued.length)(key) })
  if (Str.startsWith(preferred)(key)) return g.Preferred.make({ row: Str.slice(preferred.length)(key) })
  const parts = O.flatMap(Str.match(/^([^:]+):(.*)$/s)(key), GroupParts.decodeUnknownOption)
  return O.match(parts, {
    onNone: () => g.Legacy.make({ key }),
    onSome: ([, field, tail]) => readFieldGroup({ key, field, tail })
  })
}

/**
 * A proposal's group read from its original string key.
 *
 * **Details**
 *
 * Older keys outside the known formats remain readable.
 *
 * @see {@link ProposalGroupKey.Encoded} for the proposal group key supplied as a string
 * @see {@link ProposalGroup} for the group decoded from a key
 * @category models
 */
export const ProposalGroupKey = S.String.pipe(
  S.decodeTo(ProposalGroup, SchemaTransformation.transform({ decode: readGroup, encode: proposalGroupKey })),
  $I.annotate("ProposalGroupKey", { description: "A proposal's group read from its original string key." })
)
export type ProposalGroupKey = typeof ProposalGroupKey.Type
export declare namespace ProposalGroupKey {
  /**
   * The original group key on the wire.
   *
   * @see {@link ProposalGroupKey} for the schema that checks the proposal group key supplied as a string
   * @category models
   */
  export type Encoded = string
}
