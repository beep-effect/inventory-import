/**
 * The English a person reads for each reason on an import row.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { Book, Catalog, ParameterContext, ParameterGiven } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"
import { modelEntry } from "@beep/locale/Entry"
import type { WordsShape } from "@beep/locale/Words"

import { $I } from "../internal/identity.ts"
import { Field, fieldLabels } from "../values/Field.value.ts"
import { CaseText, CellExcerpt, storedText } from "./values/CellExcerpt.value.ts"
import { ComparedValue } from "./values/ComparedValue.value.ts"
import { MeasurementKey, RowLocation, RowReason } from "./values/RowReason.value.ts"

/**
 * Each reason in English, with the values its case supplies.
 *
 * @category constants
 */
export const english = {
  NoColumn: "The file has no column for {$field}.",
  Missing: "{$field} is empty.",
  DiscontinuedImplicit:
    "Discontinued on {$date}, yet Active is empty, which means true. A discontinued item is not active.",
  DiscontinuedActive: "Discontinued on {$date}, yet Active is true. A discontinued item is not active.",
  Spaces: "{$field} {$cell} has spaces around it.",
  InvalidSku: "SKU {$cell} is not three capital letters, a hyphen and four digits, like BLT-0042.",
  LongName: "Name is {$length} characters long. A name has at most {$maximum}.",
  InvalidCategory: "Category {$cell} is not one of the {$count :integer useGrouping=never} categories.",
  InvalidUnit: "Unit of measure {$cell} is not one of {$units}.",
  NegativeCost: "Unit cost {$cell} is below zero. A cost is 0 or more.",
  CostPrecision: "Unit cost {$cell} has more than 4 decimals.",
  InvalidCost: "Unit cost {$cell} is not an amount in dollars written as digits.",
  FractionalCount: "{$field} {$cell} is not a whole number.",
  NegativeCount: "{$field} {$cell} is below zero.",
  InvalidCount: "{$field} {$cell} is not a whole number written as digits.",
  InvalidBoolean: "{$field} {$cell} is not true or false.",
  InvalidTags: "Tags {$cell} are not lower case, each once.",
  ImpossibleDay: "{$field} {$cell} is not a day on the calendar.",
  ShortYear: "{$field} “{$raw}” has a two-digit year; type it as year-month-day.",
  InvalidDay: "{$field} {$cell} is not written as year-month-day.",
  UnreadableDimensions: "Dimensions cannot be read: the cell is cut off or is not length, width, height and unit.",
  MissingMeasurements: "Dimensions has no {$missing}. Give all three measurements together, or none.",
  NonpositiveMeasurement: "Dimensions has a measurement that is not above zero.",
  InvalidDimensionUnit: "Dimensions has the unit {$cell}, not cm or in.",
  UnreadableVendors: "Vendors cannot be read: the cell is cut off or is not a list of vendors.",
  TooManyVendors: "Vendors lists {$count :integer useGrouping=never} vendors. An item has at most 3.",
  VendorNameMissing: "Vendor {$position} has no name.",
  VendorCostMissing: "Vendor {$position} ({$name}) has no unit cost.",
  VendorCostInvalid: "Vendor {$position} ({$name}) has the unit cost {$written}, not 0 or more with up to 4 decimals.",
  VendorLeadInvalid: "Vendor {$position} ({$name}) has the lead time {$days}, not a whole number of days.",
  VendorLeadTooLong:
    "Vendors: Vendor {$position} ({$name}) has the lead time {$days} days. A lead time is at most {$maximum} days.",
  PreferredVendors: "{$names} An item has at most one.",
  SkuInUse: "SKU {$sku} is already there: an item your organization has uses it.",
  CopyOfRows: "This row is a copy of row {$rivals}.",
  ClashingRows: "SKU {$sku} is also on row {$rivals} with different values. Keep one row, or leave one out.",
  StoredDiffers:
    "SKU {$sku} is already there with other values: {$differences}. Keep the stored item, or replace it with this row.",
  LeftOut: "You left this row out.",
  KeptCopy: "This row is a copy of row {$kept}, which was kept. It is left out.",
  KeptClash: "SKU {$sku} is also on row {$kept} with different values. Row {$kept} was kept, so this row is left out.",
  PreviouslyImported: "This row was imported from this file earlier.",
  KeptStored: "SKU {$sku} is already there with other values. You kept the stored item.",
  AlreadyThere: "SKU {$sku} is already there. It is skipped, not changed.",
  UnreadableValue: "A value could not be read."
} satisfies Catalog<typeof RowReason>

/**
 * Names of inventory fields used in row explanations.
 *
 * @category constants
 */
export const fieldBook = {
  cases: Field,
  en: fieldLabels satisfies Catalog<typeof Field>,
  es: {
    sku: modelEntry({
      text: "SKU",
      sourceHash: "f88ba99c9b342767aca28a216f553424e3c8c1c0e9266808a592e5c46835fbf6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    name: modelEntry({
      text: "Nombre",
      sourceHash: "dcd1d5223f73b3a965c07e3ff5dbee3eedcfedb806686a05b9b3868a2c3d6d50",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    description: modelEntry({
      text: "Descripción",
      sourceHash: "526e0087cc3f254d9f86f6c7d8e23d954c4dfda2b312efc29194ae8a860106ba",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    category: modelEntry({
      text: "Categoría",
      sourceHash: "292c06f0045a45d044be282b132b7055ae224e18e02b523a451d8ea96fadfd24",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    uom: modelEntry({
      text: "Unidad de medida",
      sourceHash: "72d85474a77b2526575d1ca0cff5da9b8fe1562b78f08c1d8d3050eb523e611a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    unitCost: modelEntry({
      text: "Costo unitario",
      sourceHash: "3fe16d8944047a2158bcd29770d06faf625f200614a80cf25c80979835b968a6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    quantityOnHand: modelEntry({
      text: "Cantidad en existencia",
      sourceHash: "69c89d4117d083bfb0ee6f9c541c911502cbf02e4a58be81d5998578a5493bf4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    reorderPoint: modelEntry({
      text: "Punto de reorden",
      sourceHash: "00bafaf6da0eb5282d091e4143948bfef56e124fde9f313b11b9a2dff37085a2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    isActive: modelEntry({
      text: "Activo",
      sourceHash: "92340695899bd2d86223e4a007620e0d6502fc0e08809773634c7e0743764a9c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    lotTracked: modelEntry({
      text: "Seguimiento por lote",
      sourceHash: "d620eccb2063ba9e06d360637ac8e01fca1a6e82085b737921720c9ccd4b2a3b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    tags: modelEntry({
      text: "Etiquetas",
      sourceHash: "1331275bc537b4c2bf1e46f7275677967515342e30b572e6852fa6f51b831fe8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    firstReceivedOn: modelEntry({
      text: "Primera recepción",
      sourceHash: "f24027a60b43e07d44dd65a7e4b965f78a12e14af7b42464377875992325e566",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    discontinuedOn: modelEntry({
      text: "Descontinuado el",
      sourceHash: "160e49340788edeaec61103b2eb2b429ed2814d544494648549446501829a33e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    dimensions: modelEntry({
      text: "Dimensiones",
      sourceHash: "914182d5e25f69e140a41e919664e5d16d3a9f67414c8cb1494b8ead668cd906",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    vendors: modelEntry({
      text: "Proveedores",
      sourceHash: "720b6017f2e9067c4a77d277075a684a7d0e8e4c2445a772b2d1f3ce28d30e6b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof Field>

/**
 * Values displayed when comparing a file cell with an existing item.
 *
 * @category constants
 */
export const comparisonBook = {
  cases: ComparedValue,
  en: {
    Empty: "empty",
    Yes: "Yes",
    No: "No",
    Text: "{$text}",
    Dollars: "{$amount}",
    Quantity: "{$count} {$unit}"
  } satisfies Catalog<typeof ComparedValue>,
  es: {
    Empty: modelEntry({
      text: "vacío",
      sourceHash: "2e1cfa82b035c26cbbbdae632cea070514eb8b773f616aaeaf668e2f0be8f10d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Yes: modelEntry({
      text: "Sí",
      sourceHash: "85a39ab345d672ff8ca9b9c6876f3adcacf45ee7c1e2dbd2408fd338bd55e07e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    No: modelEntry({
      text: "No",
      sourceHash: "1ea442a134b2a184bd5d40104401f2a37fbc09ccf3f4bc9da161c6099be3691d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Text: modelEntry({
      text: "{$text}",
      sourceHash: "1c44a432614a750a42d55a8f0b8403d810c66207e5ece6e28cc1f6b03dbec397",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Dollars: modelEntry({
      text: "{$amount}",
      sourceHash: "c9232ef2904942b8a831a9cf81aa0231cf0c87d3622a29baad7434fd33bb0f89",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Quantity: modelEntry({
      text: "{$count} {$unit}",
      sourceHash: "167083bc7b8ee78fdac31a4c945d7a5e8e9d224bfc63824c2afa06323941f8cd",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    })
  },
  "es-MX": {},
  parameters: {
    amount: ({ value, formatters }) => formatters.money(value, "USD"),
    count: ({ value, formatters }) => formatters.count(value)
  }
} satisfies Book<typeof ComparedValue>

const Detail = S.TaggedUnion({
  Clipped: { excerpt: S.String, length: S.Natural },
  NotListed: { count: S.Natural },
  MoreRows: { first: S.String, remaining: S.Natural },
  UnlabeledRow: { rowNumber: S.Natural },
  LabeledRow: { rowNumber: S.Natural, label: S.String },
  Measurement: { key: MeasurementKey },
  AnotherMissing: { first: S.String, next: S.String },
  VendorNames: { count: S.Natural, names: S.String },
  Difference: { field: Field, stored: S.String, file: S.String }
}).pipe($I.annotate("RowReasonDetail", { description: "One part of a row reason" }))

/**
 * Phrases for omitted problems and cell excerpts in row reasons.
 *
 * @category constants
 */
export const details = {
  cases: Detail,
  en: {
    NotListed:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 more problem is not listed here.}}\n* {{{$count} more problems are not listed here.}}",
    Clipped: "{$excerpt} ({$length} characters)",
    MoreRows: "{$first} and {$remaining} more",
    UnlabeledRow: "{$rowNumber :integer useGrouping=never}",
    LabeledRow: "{$rowNumber :integer useGrouping=never} · {$label}",
    Measurement:
      ".input {$key :string}\n.match $key\nlength {{length}}\nwidth {{width}}\nheight {{height}}\n* {{measurement}}",
    AnotherMissing: "{$first} and no {$next}",
    VendorNames: "{$count :integer useGrouping=never} vendors are marked preferred ({$names}).",
    Difference: "{$field} is {$stored} in Items, {$file} in this file"
  } satisfies Catalog<typeof Detail>,
  es: {
    Clipped: modelEntry({
      text: "{$excerpt} ({$length} caracteres)",
      sourceHash: "0eda8356edcbbc062044bec8bd85a754058009c233aceb73b033c4962c7781a6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MoreRows: modelEntry({
      text: "{$first} y {$remaining} más",
      sourceHash: "185a8f1c55b6b9fd7268a21da3541e689b0a5b8f0b838ab3a706af4f016af490",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    UnlabeledRow: modelEntry({
      text: "{$rowNumber :integer useGrouping=never}",
      sourceHash: "f7488a129597144a98ff34d32f3653bd8b5d81bab0b231fe4d69c4d08f71baa2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    LabeledRow: modelEntry({
      text: "{$rowNumber :integer useGrouping=never} · {$label}",
      sourceHash: "800ae0683d20b2b62f57669215d60db3e573a6d7c0e40079f46791f54ef06510",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Measurement: modelEntry({
      text: ".input {$key :string}\n.match $key\nlength {{longitud}}\nwidth {{anchura}}\nheight {{altura}}\n* {{medida}}",
      sourceHash: "c26c457e5ea3752ecbf990d104ae0d6a29f8878d33cb210fab8218c7e80dd88d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    AnotherMissing: modelEntry({
      text: "{$first} y no hay {$next}",
      sourceHash: "0b7de23c365ac63bffe522fd4cbf9758e4fbfa2772c920f57941f4f29714c344",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    VendorNames: modelEntry({
      text: "{$count :integer useGrouping=never} proveedores están marcados como preferidos ({$names}).",
      sourceHash: "8a7b1496f4393ad3ea8812d2c39efc6b167c49991c07372b90cacae7237a9685",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Difference: modelEntry({
      text: "{$field} es {$stored} en Items, {$file} en este archivo",
      sourceHash: "d581e129f6603b7d75dae09d798ef1c8eaab5ea0bdf31ae1acb5ff3cb55c52da",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NotListed: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 problema más no aparece aquí.}}\n* {{{$count} problemas más no aparecen aquí.}}",
      sourceHash: "b9229c679e22cbdbe9414b0c7fc64850f4f626c439264e0b7dd0f7b74040751d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    })
  },
  "es-MX": {},
  parameters: {
    field: ({ value, say }) => say(value, fieldBook),
    length: ({ value, formatters }) => formatters.count(value),
    remaining: ({ value, formatters }) => formatters.count(value)
  }
} satisfies Book<typeof Detail>

const excerptStart = (value: string): string => {
  const head = Str.takeLeft(80)(value)
  return /[\uD800-\uDBFF]$/.test(head) ? Str.takeLeft(79)(value) : head
}

/**
 * A long value keeps its original length. The excerpt ends on a whole character.
 *
 * @category formatting
 */
export const excerpt = (input: ParameterGiven<CaseText> & { readonly quotes: readonly [string, string] }): string => {
  const { value, quotes, say } = input
  const text = storedText(value)
  if (typeof text === "string") return `${quotes[0]}${text}${quotes[1]}`
  return say(
    Detail.cases.Clipped.make({ excerpt: `${quotes[0]}${text.prefix}…${quotes[1]}`, length: text.length }),
    details
  )
}

const unquoted = (given: ParameterGiven<CaseText>): string => excerpt({ ...given, quotes: ["", ""] })
const location = (given: ParameterGiven<RowLocation>): string => {
  const { rowNumber, label } = given.value
  const value = O.match(label, {
    onNone: () => given.say(Detail.cases.UnlabeledRow.make({ rowNumber }), details),
    onSome: (label) => {
      const prefix = typeof label === "string" ? label : label.prefix
      const place = given.say(Detail.cases.LabeledRow.make({ rowNumber, label: prefix }), details)
      return typeof label === "string"
        ? place
        : CellExcerpt.make({ prefix: excerptStart(place), length: place.length - prefix.length + label.length })
    }
  })
  return unquoted({ ...given, value })
}
const compared = (given: ParameterContext & { readonly value: ComparedValue }): string => {
  if (ComparedValue.guards.Text(given.value)) return excerpt({ ...given, value: given.value.text, quotes: ["“", "”"] })
  return ComparedValue.guards.Empty(given.value)
    ? given.say(given.value, comparisonBook)
    : excerpt({ ...given, value: given.say(given.value, comparisonBook), quotes: ["“", "”"] })
}

/**
 * The reason catalog with the field labels, quoted cells and exact amounts its messages use.
 *
 * @category constants
 */
export const rowReasons = {
  cases: RowReason,
  en: english,
  es: {
    NoColumn: modelEntry({
      text: "El archivo no tiene una columna para {$field}.",
      sourceHash: "11690fe6e9e834d1b366b7079879c9d5480930b396601e6d121e1616b2285f73",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Missing: modelEntry({
      text: "{$field} está vacío.",
      sourceHash: "6d18715b9cf6e83c17cd53fd745253563b53269f008c7caa6e3429affd5fe538",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),

    Spaces: modelEntry({
      text: "{$field} {$cell} tiene espacios alrededor.",
      sourceHash: "b35728265acc1d977d9f9442a8f38b19f884b3b77868b4b4f75d0e981b637aa6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    InvalidSku: modelEntry({
      text: "El SKU {$cell} no tiene tres letras mayúsculas, un guion y cuatro dígitos, como BLT-0042.",
      sourceHash: "9f9b13fe0b7e30df361840a88b1d223161ca30dbf76a8d29c0dc2b6479c3a929",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    LongName: modelEntry({
      text: "El nombre tiene {$length} caracteres. Un nombre puede tener como máximo {$maximum}.",
      sourceHash: "c9b96006928efe3491890093d9dcc11e08a6d955c8fb88705c15938125cab447",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    InvalidCategory: modelEntry({
      text: "La categoría {$cell} no es una de las {$count :integer useGrouping=never} categorías.",
      sourceHash: "43e872c8e6f89ced760214a3912ad083c20035bc3b3f44540d43babac7cccf91",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    InvalidUnit: modelEntry({
      text: "La unidad de medida {$cell} no es una de {$units}.",
      sourceHash: "f423f6ebb38569583ff11a74a61ec517c143403964b2bf9aa3cfc622e3a52c2e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NegativeCost: modelEntry({
      text: "El costo unitario {$cell} es menor que cero. El costo debe ser 0 o más.",
      sourceHash: "bdce7d18fdcdf0ec879830f705d7399219691e87be8db50b30817ac89a568a84",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    CostPrecision: modelEntry({
      text: "El costo unitario {$cell} tiene más de 4 decimales.",
      sourceHash: "b1a5734d41cecddba67bce57a7d42424fbaa6874d4953937d380eca9db0234cb",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    InvalidCost: modelEntry({
      text: "El costo unitario {$cell} no es un importe en dólares escrito con cifras.",
      sourceHash: "7c5cb644d8f516e3c901d1968295066649ce20604eb2ca87537bba3a5271d451",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FractionalCount: modelEntry({
      text: "{$field} {$cell} no es un número entero.",
      sourceHash: "e9e9b641d3f9ad59113d3b1aa9db36598790ddde6e525f4236a83c7000bec016",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NegativeCount: modelEntry({
      text: "{$field} {$cell} es menor que cero.",
      sourceHash: "06ec80cec3fc8cd5f84093a73810942445fe2955307e7d9fa78c13f5a3f67229",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    InvalidCount: modelEntry({
      text: "{$field} {$cell} no es un número entero escrito con cifras.",
      sourceHash: "50de0bdcdf771d7dfc16aa97fa9c991d14da3454c04a7953b5b4e2680af34283",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),

    InvalidTags: modelEntry({
      text: "Las etiquetas {$cell} no están en minúsculas o cada una debe aparecer una sola vez.",
      sourceHash: "e609801c6dd6f60b6d623a5cfd83fd1f1c72ca4b17c9ce918661d41f1b44a68f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ImpossibleDay: modelEntry({
      text: "{$field} {$cell} no es un día del calendario.",
      sourceHash: "13278e8116af6c11ebd4da7f223592eff35660e103cc01365ffa4ba1646a07ca",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ShortYear: modelEntry({
      text: "{$field} “{$raw}” tiene un año de dos dígitos; escríbalo como año-mes-día.",
      sourceHash: "3668c82994617da09d7b44dfbbd75e45b1c389a6ef25f54e552e448d22bb8fbd",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    InvalidDay: modelEntry({
      text: "{$field} {$cell} no está escrito como año-mes-día.",
      sourceHash: "a7c1743889fde1970762a9f0f49483a7eaba76a9e6d7b8aaa0c6859da7f47ff5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    UnreadableDimensions: modelEntry({
      text: "No se pueden leer las dimensiones: la celda está cortada o no contiene largo, ancho, alto y unidad.",
      sourceHash: "ca43e93931f846d2e2ab7856dec50825e5e9f9933f5a97ee1bd87188c6195d7e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MissingMeasurements: modelEntry({
      text: "Dimensiones no tiene {$missing}. Indique las tres medidas juntas, o ninguna.",
      sourceHash: "a30b35bb48900da4a991b9f269874522b3cfc2ebb7e61bedacd392f59786399f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NonpositiveMeasurement: modelEntry({
      text: "Dimensiones tiene una medida que no es mayor que cero.",
      sourceHash: "07a5afafb6f263c95bd971c29ccbf59fbbe50856e174f122e2689fc2143f50df",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    InvalidDimensionUnit: modelEntry({
      text: "Dimensiones tiene la unidad {$cell}, no cm ni in.",
      sourceHash: "0cb17110ddb4ca3bded663fe451a90c5fbae3b2968acc02baf063c71779e87b2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    UnreadableVendors: modelEntry({
      text: "No se pueden leer los proveedores: la celda está cortada o no es una lista de proveedores.",
      sourceHash: "208825aa3ebb628ab2179447ac27e2bff2853d32e4e8d30da0a7d7f5a9356eee",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    TooManyVendors: modelEntry({
      text: "Proveedores enumera {$count :integer useGrouping=never} proveedores. Un artículo tiene como máximo 3.",
      sourceHash: "e92ff2571b731905342e90b9f56dbed1e160184998ca936748ff8b1e15ea0621",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    VendorNameMissing: modelEntry({
      text: "El proveedor {$position} no tiene nombre.",
      sourceHash: "f82cd93c6280d113af808722fa187e6bf443c4674f4b96f2ede8d600ed71810a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    VendorCostMissing: modelEntry({
      text: "El proveedor {$position} ({$name}) no tiene costo unitario.",
      sourceHash: "a58e49560ae02e6bfed272c9f349e36b4cec46b6f7000a1594aa79c929e961c1",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    VendorCostInvalid: modelEntry({
      text: "El proveedor {$position} ({$name}) tiene el costo unitario {$written}, que no es 0 o mayor con hasta 4 decimales.",
      sourceHash: "59debe16dadfec19a3dfc139bb70a2c245eb216a2907d09fbef3a8a9bb124fca",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    VendorLeadInvalid: modelEntry({
      text: "El proveedor {$position} ({$name}) tiene el plazo de entrega {$days}, que no es un número entero de días.",
      sourceHash: "e112ba33840555176f4da0d08532098e595d05e3514c17d10c78a3dd0924261a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    VendorLeadTooLong: modelEntry({
      text: "Proveedores: el proveedor {$position} ({$name}) tiene un plazo de entrega de {$days} días. Un plazo de entrega puede ser de como máximo {$maximum} días.",
      sourceHash: "6bb74a38ebdbf2c321a0549f1731410a8451a033351390495ee219b7e2f1a544",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    PreferredVendors: modelEntry({
      text: "{$names} Un artículo puede tener como máximo uno.",
      sourceHash: "8ecccc0fab2ec8c54594aa4c84f9a4cb0cb4fe613b539aa8e8ee791dc19be6a9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    SkuInUse: modelEntry({
      text: "El SKU {$sku} ya existe: un artículo de su organización lo utiliza.",
      sourceHash: "4ce0e04bc0fab25963c1ac8f980a81a52182461033281216a43a331e87c0ba30",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    CopyOfRows: modelEntry({
      text: "Esta fila es una copia de la fila {$rivals}.",
      sourceHash: "158e526c9a83c86c6fe1f2ff9187dbb3176f8db5d8b7689a5116bea1af4a55e2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ClashingRows: modelEntry({
      text: "El SKU {$sku} también aparece en la fila {$rivals} con valores diferentes. Conserve una fila o excluya una.",
      sourceHash: "3a0bff8787eea49bc90f51e6221600b959b85c168956331031fe2bd79730a025",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    StoredDiffers: modelEntry({
      text: "El SKU {$sku} ya existe con otros valores: {$differences}. Conserve el artículo guardado o reemplácelo con esta fila.",
      sourceHash: "c43c287e86fb433cabdd45ab61dbb875ea7741b99e3c32bd0cbb1e8b982eb4af",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    LeftOut: modelEntry({
      text: "Usted excluyó esta fila.",
      sourceHash: "0b10672e5eb11712386da593af933229112cb75d2aa0244b5d952a2c63ba46ab",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    KeptCopy: modelEntry({
      text: "Esta fila es una copia de la fila {$kept}, que se conservó. Se excluye.",
      sourceHash: "d8f0e63253d5d206bde59e7128a894cd3086447fa482b3d7719285e50a741bae",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    KeptClash: modelEntry({
      text: "El SKU {$sku} también aparece en la fila {$kept} con valores diferentes. Como se conservó la fila {$kept}, esta fila se excluye.",
      sourceHash: "6c478e4855499ecd6223fde61c054dcc74a12b171498a0880352621e60700e16",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    PreviouslyImported: modelEntry({
      text: "Esta fila se importó antes desde este archivo.",
      sourceHash: "529ceee950a85ba46b529467558b9fedfd4e8cb283249eb5818514c97e668b28",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    KeptStored: modelEntry({
      text: "El SKU {$sku} ya existe con otros valores. Usted conservó el artículo guardado.",
      sourceHash: "d9df58fdfeccfe0f63f222b98708a5dbee9d03430d49121e04fa2069db1f6789",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    AlreadyThere: modelEntry({
      text: "La referencia SKU {$sku} ya existe. Se omite, no se modifica.",
      sourceHash: "1284fd64455b09b62565ee0b006ee5e045570e8af534ada69639135868d08d52",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    UnreadableValue: modelEntry({
      text: "No se pudo leer un valor.",
      sourceHash: "287f4c596de0009e3c3657374bb3671e18c4c2c07a9158d5a818faabe0d9290f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    DiscontinuedImplicit: modelEntry({
      text: "Descontinuado el {$date}, pero Active está vacío, lo que significa true. Un artículo descontinuado no está activo.",
      sourceHash: "77560472299bf1df05b75e6803c71d4d4c457a354be3e1532a853a4d599d81af",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    DiscontinuedActive: modelEntry({
      text: "Descontinuado el {$date}, pero Active es true. Un artículo descontinuado no está activo.",
      sourceHash: "d117d3d65534cd54ed2659fbfffad0499660e00cd3073278a16de49211bdb8e3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    InvalidBoolean: modelEntry({
      text: "{$field} {$cell} no es true o false.",
      sourceHash: "d4f270a67c577b17a6952a4c2328a124ab2bdab12e19625fbec1eada7102386f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    })
  },
  "es-MX": {},
  parameters: {
    field: ({ value, say }) => say(value, fieldBook),
    cell: (given) => excerpt({ ...given, quotes: ['"', '"'] }),
    date: unquoted,
    name: unquoted,
    written: unquoted,
    sku: unquoted,
    kept: location,
    length: ({ value }) => String(value),
    maximum: ({ value }) => String(value),
    days: ({ value }) => String(value),
    units: ({ value }) => A.join(value, ", "),
    missing: ({ value, say }) => {
      const [first, ...rest] = A.map(value, (key) => say(Detail.cases.Measurement.make({ key }), details))
      return A.reduce(rest, first, (first, next) => say(Detail.cases.AnotherMissing.make({ first, next }), details))
    },
    names: (given) =>
      given.say(
        Detail.cases.VendorNames.make({
          count: given.value.length,
          names: A.join(
            A.map(given.value, (value) => unquoted({ ...given, value })),
            ", "
          )
        }),
        details
      ),
    rivals: (given) => {
      const first = A.join(
        A.map(given.value.places, (value) => location({ ...given, value })),
        ", "
      )
      return given.value.remaining > 0
        ? given.say(Detail.cases.MoreRows.make({ first, remaining: given.value.remaining }), details)
        : first
    },
    differences: (given) =>
      A.join(
        A.map(given.value, (difference) =>
          given.say(
            Detail.cases.Difference.make({
              field: difference.field,
              stored: compared({ ...given, value: difference.stored }),
              file: compared({ ...given, value: difference.file })
            }),
            details
          )
        ),
        "; "
      )
  }
} satisfies Book<typeof RowReason>

/**
 * Formatters for the English Review screen and its stored outcomes.
 *
 * @category constants
 */
export const englishReviewFormatters = English.formatters
/**
 * Words for the current English Review surface.
 *
 * @category constants
 */
export const englishWords = English.words

/**
 * Render a reason for the English review and for an outcome written as English.
 *
 * @category formatting
 */
export const englishReason = englishWords.say(rowReasons)

/**
 * The catalogs used when rendering this case and its nested parameters.
 *
 * @category constants
 */
export const rowReasonBooks = { rowReasons, fieldBook, comparisonBook, details }

/**
 * The maximum rendered length of a stored result reason, in UTF-16 units.
 *
 * @category constants
 */
export const maxReason = 4000

/**
 * The most characters of one sentence a reason keeps whole when its sentences do not all fit. Far under `maxReason`,
 * so the first sentence is always said, whole or by its start.
 *
 * @category constants
 */
export const maxSentence = 600

/**
 * A row's reasons as the one reason a plan holds: joined by a space, and never past `maxReason` nor blank, whatever
 * the review said. The review keeps each sentence short (`said` in `CellReading.rules.ts`), so in practice they all
 * fit and the reason is every one of them; this holds the bound where the plan is made, so a confirm cannot fail on
 * the length of a reason. Where they do not all fit, a sentence longer than `maxSentence` is said by its start, ending
 * "…" (the start of the sentence, not of a value, so no length is given), and a sentence that would then still pass the
 * bound is left off, with every one after it, and the reason ends by saying how many.
 *
 * **Example** (Joining two row reasons)
 *
 * ```ts
 * import { englishWords, fitReasonText } from "@inventory/catalog-contract/Import/RowReason.catalog"
 *
 * const fit = fitReasonText(englishWords)
 * fit(["Name is empty.", 'Category "Misc" is not one of the 5 categories.'])
 * // => 'Name is empty. Category "Misc" is not one of the 5 categories.'
 * ```
 *
 * @category formatting
 */
export const fitReasonText =
  (words: WordsShape) =>
  (reasons: ReadonlyArray<string>): string => {
    const notListed = (count: number): string => words.say(Detail.cases.NotListed.make({ count }), details)
    return A.match(
      A.filter(reasons, (text) => /\S/.test(text)),
      {
        onEmpty: () => words.say(RowReason.cases.UnreadableValue.make({}), rowReasons),
        onNonEmpty: (sentences) => {
          const whole = A.join(sentences, " ")
          if (whole.length <= maxReason) return whole
          const short = A.map(sentences, (sentence) =>
            sentence.length <= maxSentence ? sentence : `${excerptStart(sentence)}…`
          )
          const shortened = A.join(short, " ")
          if (shortened.length <= maxReason) return shortened
          // Some sentence is left off, so the reason ends with the count: its room is kept free of every sentence.
          const room = maxReason - notListed(short.length).length - 1
          const kept = A.reduce(short, { text: "", taken: 0, full: false }, (held, sentence, index) => {
            if (held.full) return held
            const next = Str.isEmpty(held.text) ? sentence : `${held.text} ${sentence}`
            return next.length <= room ? { text: next, taken: index + 1, full: false } : { ...held, full: true }
          })
          return `${kept.text} ${notListed(short.length - kept.taken)}`
        }
      }
    )
  }
