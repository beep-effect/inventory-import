/**
 * The English evidence and choice labels in an import review.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"

import { $I } from "../internal/identity.ts"
import { Field, fieldWords } from "../values/Field.value.ts"
import { englishWords, excerpt, fieldBook } from "./RowReason.catalog.ts"
import { ProposalEvidence } from "./values/ProposalEvidence.value.ts"

/**
 * Field names in the grammatical form used within proposal explanations.
 *
 * @category constants
 */
export const fieldInSentence = {
  cases: Field,
  en: fieldWords,
  es: {
    sku: modelEntry({
      text: "SKU",
      sourceHash: "f88ba99c9b342767aca28a216f553424e3c8c1c0e9266808a592e5c46835fbf6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    name: modelEntry({
      text: "nombre",
      sourceHash: "82a3537ff0dbce7eec35d69edc3a189ee6f17d82f353a553f9aa96cb0be3ce89",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    description: modelEntry({
      text: "descripción",
      sourceHash: "c9046f7a37ad0ea7cee73355984fa5428982f8b37c8f7bcec91f7ac71a7cd104",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    category: modelEntry({
      text: "categoría",
      sourceHash: "edb2cd3b74c999af70f0b7054990f2072dc6e10a847af6ed05954b8994b730fe",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    uom: modelEntry({
      text: "unidad de medida",
      sourceHash: "a2a67d8dc466109a8e31d900a5e24c49f7f03a817413b40becc072d09cb6ce81",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    unitCost: modelEntry({
      text: "costo unitario",
      sourceHash: "060683de7652eee28909bec174cfa0140869403cb801283134bfaf7851915f0b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    quantityOnHand: modelEntry({
      text: "cantidad disponible",
      sourceHash: "7ddacbe39218a0e5d1ed0d761656011c958d22413656346f0081e00a52808227",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    reorderPoint: modelEntry({
      text: "punto de reorden",
      sourceHash: "97b18769dc25831e3f95c71279073242610dbb1288a7c0862e0d369b7d2585c3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    isActive: modelEntry({
      text: "activo",
      sourceHash: "96879611650f80a81392a52e0db9b0237669087c4518e1c130e541a505e0eeef",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    lotTracked: modelEntry({
      text: "seguimiento por lote",
      sourceHash: "17c37a8c702741a3d824be10fe5438f52c69b70bd128d58548e818cf036e001f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    tags: modelEntry({
      text: "etiquetas",
      sourceHash: "978c2f8941354cf552831bb8b5b648bb3748e83f5d0a69e3301569af01e1de93",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    firstReceivedOn: modelEntry({
      text: "primera recepción",
      sourceHash: "7398ebbfa77c03fdffb4753a3f24c090ec9106868bf51550b2643eb60305132e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    discontinuedOn: modelEntry({
      text: "descontinuado el",
      sourceHash: "8dcaceab8de6003ddf2530b1ffa95f74fb86faca966ca39af86a4dae68f26d73",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    dimensions: modelEntry({
      text: "dimensiones",
      sourceHash: "70b27deb2ba84ace5eb4d26d1ee72971f59b69d86a0686f70fb58b894dace245",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    vendors: modelEntry({
      text: "proveedores",
      sourceHash: "e5812a10ae5b2cb03cd875c187e116bec38348c6687df3d7ae88736f8d9ad66a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof Field>

const Quantity = S.TaggedUnion({
  Rows: { count: S.Natural },
  Agreeing: { count: S.Natural },
  Writing: { count: S.Natural },
  Rivals: { count: S.Natural },
  Costs: { count: S.Natural },
  Dates: { count: S.Natural },
  Peers: { count: S.Natural }
}).pipe($I.annotate("Quantity", { description: "A count cited as evidence for a suggested change." }))
/**
 * Plural phrases for row counts and agreement in suggestion evidence.
 *
 * @category constants
 */
export const quantities = {
  cases: Quantity,
  en: {
    Rows: ".input {$count :integer useGrouping=never}\n.match $count\none {{{$count} row}}\n* {{{$count} rows}}",
    Agreeing:
      ".input {$count :integer useGrouping=never}\n.match $count\none {{{$count} row says}}\n* {{{$count} rows say}}",
    Writing:
      ".input {$count :integer useGrouping=never}\n.match $count\none {{{$count} row writes}}\n* {{{$count} rows write}}",
    Rivals:
      ".input {$count :integer useGrouping=never}\n.match $count\none {{{$count} other row already has}}\n* {{{$count} other rows already have}}",
    Costs: ".input {$count :integer useGrouping=never}\n.match $count\none {{{$count} cost}}\n* {{{$count} costs}}",
    Dates:
      ".input {$count :integer useGrouping=never}\n.match $count\none {{{$count} date in this column can}}\n* {{{$count} dates in this column can}}",
    Peers:
      ".input {$count :integer useGrouping=never}\n.match $count\none {{{$count} other row}}\n* {{{$count} other rows}}"
  },
  es: {
    Rows: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\none {{{$count} fila}}\n* {{{$count} filas}}",
      sourceHash: "90c7a633cf79e4ad78f7e95bbdbb49cef6b5934a43dfb787c0284c32f0e3fd72",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Agreeing: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\none {{{$count} fila dice}}\n* {{{$count} filas dicen}}",
      sourceHash: "175da40059da8d34191cba5fd6c52f9ce2a6ea59a741cba872631c05d0200fc0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Writing: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\none {{{$count} fila escribe}}\n* {{{$count} filas escriben}}",
      sourceHash: "bc45a7e906c5801ef8c9c0206243de64e0c7fc9269536a9af8c128277b4c2419",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Rivals: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\none {{{$count} otra fila ya tiene}}\n* {{{$count} otras filas ya tienen}}",
      sourceHash: "c78977cbb0794cd4ae8dc70dbe4459a8de805cad45ccf627f47ebe7e35566cf0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Costs: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\none {{{$count} coste}}\n* {{{$count} costes}}",
      sourceHash: "b976b2a88cd8522bbc1152e2004c09ebddbfa8b083efd7c4f026c693be2cb713",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Dates: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\none {{{$count} fecha en esta columna puede}}\n* {{{$count} fechas en esta columna pueden}}",
      sourceHash: "5960a850d8e05cce9251cc2b8f7bbbf2e25122f7eb7f74a5402f4987cba8e83c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Peers: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\none {{{$count} otra fila}}\n* {{{$count} otras filas}}",
      sourceHash: "d381d7e2eeafb47376dcf5572ddbd7b55491f73aca53392d1ccb71433fe9c5e0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof Quantity>

/**
 * The facts are rendered only when a reader or the English D1 writer needs words.
 *
 * @category constants
 */
export const proposalEvidence = {
  cases: ProposalEvidence,
  en: {
    TrimSpaces: "{$cell} has spaces around it on {$rows}; the text itself is kept.",
    EquivalentSpelling: "{$cell} on {$rows} is {$to} written another way; it has no other reading.",
    OtherRowsSay: "{$cell} on {$rows}; {$agreeing} {$to}.",
    DollarSign: '{$cell} on {$rows} carries a "$"; costs are in US dollars already, and {$writing} the digits alone.',
    CanonicalTags: "{$cell} on {$rows} becomes {$quotedTo}: tags are lower case, each once.",
    CapitalSku: "{$cell} is {$to} in capitals, the form a SKU has.",
    CapitalSkuShared:
      "{$cell} is {$to} in capitals, the form a SKU has; {$rivals} {$to}, so the two would then share it.",
    NearCategory: "{$cell} on {$rows} is close to {$to}, one of the {$count} categories; {$agreeing} {$to}.",
    PossibleCommaReadings:
      "{$cell} is {$digits} with a comma between thousands or {$decimal} with a decimal comma; the file does not say which.",
    ThousandsCost: "{$cell} reads as {$clippedDigits} with a comma between thousands.",
    DecimalCommaCost:
      "{$cell} reads as {$decimal} with a decimal comma: a comma between thousands is followed by three digits. {$costs} of {$filled} in this file write a point.",
    ThousandsCount:
      "{$cell} on {$rows} reads as {$clippedDigits} with a comma between thousands: {$field} is a whole number, so the comma is not a decimal one.",
    UnknownBoolean:
      "{$cell} on {$rows} is neither true nor false; {$agreeing} true and {$falseCount} false. Only you know which this is.",
    DayFirst: "{$dates} only be day first (as 13/04), and none can only be month first.",
    MonthFirst: "{$dates} only be month first (as 04/13), and none can only be day first.",
    AmbiguousDate:
      "{$cell} is {$monthFirst} with the month first or {$dayFirst} with the day first, and no other date in this column says which.",
    DiscontinuedImplicit:
      "The row is discontinued on {$date} and says nothing about Active, which means true; a discontinued item is not active. Either it is not active, or it has no discontinued date.",
    DiscontinuedActive:
      "The row is discontinued on {$date} and active; a discontinued item is not active. Either it is not active, or it has no discontinued date.",
    PreferredChoice: "{$count} vendors are marked preferred ({$names}); an item has at most one.",
    MonthFirstLabel: "{$date} (month first)",
    DayFirstLabel: "{$date} (day first)",
    NotActive: "Not active",
    NoDiscontinuedDate: "No discontinued date",
    PreferredLabel: "{$name} preferred",
    NameFirstWords:
      'Name is empty on row {$row}; its description says "{$description}", and the name is its first words.',
    NameFromDescription:
      'Name is empty on row {$row}; its description says "{$description}", and every word of the name is in it.',
    NameOtherWords:
      'Name is empty on row {$row}; its description says "{$description}", and the name uses words that are not in it.',
    CategoryNoPeers:
      '"{$written}" on row {$row} is not one of the {$count} categories, and no other row\'s name starts with the same word.',
    CategoryPeers:
      '.input {$agree :integer useGrouping=never}\n.match $agree\none {{"{$written}" on row {$row} is not one of the {$count} categories; {$agree} of {$peers} whose name starts with "{$first}" says {$to}.}}\n* {{"{$written}" on row {$row} is not one of the {$count} categories; {$agree} of {$peers} whose name starts with "{$first}" say {$to}.}}',
    ColumnEvidence: 'No heading matched {$fieldLabel}; "{$heading}" has a value on {$filled} of {$rows}.',
    ColumnExamples:
      'No heading matched {$fieldLabel}; "{$heading}" has a value on {$filled} of {$rows}, such as {$examples}.',
    Legacy: "{$text}"
  },
  es: {
    TrimSpaces: modelEntry({
      text: "{$cell} tiene espacios alrededor en {$rows}; el texto en sí se conserva.",
      sourceHash: "de9de06b3e02255057cf2375555db97d61ad12c549e1a4e1cedfad357e294cd2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    EquivalentSpelling: modelEntry({
      text: "{$cell} en {$rows} equivale a {$to} escrito de otra manera; no admite otra lectura.",
      sourceHash: "622dd0ff3025d8dd3e0ae15794b0b76316ddee23b12055f6b98eb8bba1a9d3a4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    OtherRowsSay: modelEntry({
      text: "{$cell} en {$rows}; {$agreeing} {$to}.",
      sourceHash: "d1dbdf58e54e102ec912870c7e7aa799a1603256c80370d5836a405a3a3768a9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    DollarSign: modelEntry({
      text: "{$cell} en {$rows} lleva un «$»; los costos ya están en dólares estadounidenses, y {$writing} solo los dígitos.",
      sourceHash: "cc9dcd2deab73821eadc610bafe0c11b41805a59f9d5784dcefd82c75d3b1c7b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    CanonicalTags: modelEntry({
      text: "{$cell} en {$rows} pasa a ser {$quotedTo}: las etiquetas van en minúsculas y cada una aparece una sola vez.",
      sourceHash: "a057222db0352b173cf8582e30450d5437ff31d2a7eb8316a494376543a4092f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    CapitalSku: modelEntry({
      text: "{$cell} es {$to} en mayúsculas, la forma que tiene un SKU.",
      sourceHash: "674855c30633eca6ec0f4fecc02ac6db86bed67813158e7bdea7158bf371eae1",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    CapitalSkuShared: modelEntry({
      text: "{$cell} es {$to} en mayúsculas, la forma que tiene un SKU; {$rivals} {$to}, así que los dos compartirían ese valor.",
      sourceHash: "d22955d4adb1a18ebe7946248938997c294e946e0521bceb8bb34130b90e1719",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NearCategory: modelEntry({
      text: "{$cell} en {$rows} se parece a {$to}, una de las {$count} categorías; {$agreeing} {$to}.",
      sourceHash: "0059890edadba4f233051e8812cfadb79b4b80c786d7c3ec51239e05a372819e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    PossibleCommaReadings: modelEntry({
      text: "{$cell} es {$digits} con una coma como separador de miles o {$decimal} con coma decimal; el archivo no indica cuál.",
      sourceHash: "4ac5927ac93def957ab391a3dc68b2e727d91f86dddbb149c815c002794d775a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ThousandsCost: modelEntry({
      text: "{$cell} se lee como {$clippedDigits} con una coma como separador de miles.",
      sourceHash: "2cabe5b2bd91a2712867a65c16698b5f5a437984a694a97ba029510810f7e708",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    DecimalCommaCost: modelEntry({
      text: "{$cell} se lee como {$decimal} con coma decimal: una coma de separador de miles va seguida de tres dígitos. {$costs} de {$filled} en este archivo usan punto.",
      sourceHash: "c2df9eaf9e7b862d56a03a87a4d2a5d669252604d08f5b06880a5d94f34299a9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ThousandsCount: modelEntry({
      text: "{$cell} en {$rows} se lee como {$clippedDigits} con una coma entre miles: {$field} es un número entero, así que la coma no es decimal.",
      sourceHash: "359f1b29971e86e7dcd5887e0560e622bb49db2b18e653e6e05f4a05b0b33c86",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),

    DayFirst: modelEntry({
      text: "{$dates} interpretarse solo con el día primero (como 13/04), y ninguna puede interpretarse solo con el mes primero.",
      sourceHash: "48978089fcba92d92baa25684168616dd9c76460f41d9ed1fde70cd74ca6b2c5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MonthFirst: modelEntry({
      text: "{$dates} interpretarse solo con el mes primero (como 04/13), y ninguna puede interpretarse solo con el día primero.",
      sourceHash: "af47364f9ff3adf66878d010fd257d2b86837779e070220d276a861323cee5c4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    AmbiguousDate: modelEntry({
      text: "{$cell} es {$monthFirst} con el mes primero o {$dayFirst} con el día primero, y ninguna otra fecha de esta columna lo aclara.",
      sourceHash: "a7bd88a5e57031c9d55592dc4c6360c8cd844959f87a7f629e33eb0284b1d0a9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),

    DiscontinuedActive: modelEntry({
      text: "La fila está descontinuada desde {$date} y activa; un artículo descontinuado no está activo. O bien no está activo, o no tiene fecha de descontinuación.",
      sourceHash: "1010de55fee56f383b3592df0a2277f58ab5907c6cd23225e5e51029cde419a9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    PreferredChoice: modelEntry({
      text: "{$count} proveedores están marcados como preferidos ({$names}); un artículo tiene como máximo uno.",
      sourceHash: "d6c048d3c3cce8f4a9c1b068cec55fe83c58b3d7324384caa8b6860464ce5685",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MonthFirstLabel: modelEntry({
      text: "{$date} (mes primero)",
      sourceHash: "9692e27060ab2b7835655a27d81472c86078f7d449cd19db822d69ff51e569bd",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    DayFirstLabel: modelEntry({
      text: "{$date} (día primero)",
      sourceHash: "fd4a46eb1897369dc01ced7dd93fd0656e638116054dad3e09833d7f511f7ef5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NotActive: modelEntry({
      text: "No activo",
      sourceHash: "4505af92e2834d733471602e2db33b715b778d2a8355ae20f41a02b7a8fcdf6a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NoDiscontinuedDate: modelEntry({
      text: "Sin fecha de descontinuación",
      sourceHash: "105b1c0a0cf0fb200147484a6f10bc0c9eb58cabf4cfb6192317999da23cd51d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    PreferredLabel: modelEntry({
      text: "{$name} preferido",
      sourceHash: "fc5fbcec7ad68ae6f990f319d5a338777353578b87f2a3323043f01efe24c476",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NameFirstWords: modelEntry({
      text: 'El nombre está vacío en la fila {$row}; su descripción dice "{$description}" y el nombre son sus primeras palabras.',
      sourceHash: "5430ed4115d35ccd7c41dbedc61d9bb933d51f419c1bb380f573535407fc2c0d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NameFromDescription: modelEntry({
      text: 'El nombre está vacío en la fila {$row}; su descripción dice "{$description}" y todas las palabras del nombre aparecen en ella.',
      sourceHash: "5fc6a73748755b69fc56b9c33776dfb150d611392da073e45081b98d8a1bcacb",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NameOtherWords: modelEntry({
      text: 'El nombre está vacío en la fila {$row}; su descripción dice "{$description}" y el nombre usa palabras que no aparecen en ella.',
      sourceHash: "04f6e8ac0fdc866d7bcce240b6f370dee77821f15d17d6cc06778fa4d6f53d3f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    CategoryNoPeers: modelEntry({
      text: '"{$written}" de la fila {$row} no es una de las {$count} categorías, y el nombre de ninguna otra fila empieza por la misma palabra.',
      sourceHash: "0816f1a6f78a08ca81361b342dc6d8cdef4400bb4407f5955aed0b64750dc30e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    CategoryPeers: modelEntry({
      text: '.input {$agree :integer useGrouping=never}\n.match $agree\none {{"{$written}" de la fila {$row} no es una de las {$count} categorías; {$agree} de {$peers} cuyo nombre empieza por "{$first}" dice {$to}.}}\n* {{"{$written}" de la fila {$row} no es una de las {$count} categorías; {$agree} de {$peers} cuyo nombre empieza por "{$first}" dicen {$to}.}}',
      sourceHash: "2b2d43401958f4c722b984e66d82f3adec97671cf9c0b356f6cc054d8aeabe13",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ColumnEvidence: modelEntry({
      text: 'Ningún encabezado coincidió con {$fieldLabel}; "{$heading}" tiene un valor en {$filled} de {$rows}.',
      sourceHash: "83e635e3b592d9246a97be1977f9c453976aa77f16106e8fc775ee38af05a66c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ColumnExamples: modelEntry({
      text: 'Ningún encabezado coincidió con {$fieldLabel}; "{$heading}" tiene un valor en {$filled} de {$rows}, por ejemplo {$examples}.',
      sourceHash: "0e076b62ba8f02137e53521b87ed9c447f2d9cd4cae3be2f9f07a45148923e27",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Legacy: modelEntry({
      text: "{$text}",
      sourceHash: "1c44a432614a750a42d55a8f0b8403d810c66207e5ece6e28cc1f6b03dbec397",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    UnknownBoolean: modelEntry({
      text: "{$cell} en {$rows} no es ni true ni false; {$agreeing} true y {$falseCount} false. Solo tú sabes cuál es.",
      sourceHash: "c17af09707d0f13fc9c1778b9f30b9cb9bb3891b0d595e51d57a0fd62bb44741",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    DiscontinuedImplicit: modelEntry({
      text: "La fila está descontinuada desde {$date} y no dice nada sobre Active, lo que significa true; un artículo descontinuado no está activo. O bien no está activo, o no tiene fecha de descontinuación.",
      sourceHash: "2a72972835fcb7c79a5798c058c94871ef42e79fcd33234aa2fec73c589cbeb0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    })
  },
  "es-MX": {},
  parameters: {
    rows: ({ value, say }) => say(Quantity.cases.Rows.make({ count: value }), quantities),
    agreeing: ({ value, say }) => say(Quantity.cases.Agreeing.make({ count: value }), quantities),
    writing: ({ value, say }) => say(Quantity.cases.Writing.make({ count: value }), quantities),
    rivals: ({ value, say }) => say(Quantity.cases.Rivals.make({ count: value }), quantities),
    costs: ({ value, say }) => say(Quantity.cases.Costs.make({ count: value }), quantities),
    dates: ({ value, say }) => say(Quantity.cases.Dates.make({ count: value }), quantities),
    peers: ({ value, say }) => say(Quantity.cases.Peers.make({ count: value }), quantities),
    written: (given) => excerpt({ ...given, quotes: ["", ""] }),
    first: (given) => excerpt({ ...given, quotes: ["", ""] }),
    heading: (given) => excerpt({ ...given, quotes: ["", ""] }),
    name: (given) => excerpt({ ...given, quotes: ["", ""] }),
    cell: (given) => excerpt({ ...given, quotes: ['"', '"'] }),
    quotedTo: (given) => excerpt({ ...given, quotes: ['"', '"'] }),
    clippedDigits: (given) => excerpt({ ...given, quotes: ["", ""] }),
    names: (given) =>
      A.join(
        A.map(given.value, (value) => excerpt({ ...given, value, quotes: ["", ""] })),
        ", "
      ),
    examples: ({ value }) => A.join(value, ", "),
    field: ({ value, say }) => say(value, fieldInSentence),
    fieldLabel: ({ value, say }) => say(value, fieldBook),
    row: ({ value }) => String(value),
    count: ({ value }) => String(value),
    filled: ({ value }) => String(value),
    falseCount: ({ value }) => String(value)
  }
} satisfies Book<typeof ProposalEvidence>

/**
 * A proposal said for today's English Review.
 *
 * @category formatting
 */
export const englishEvidence = englishWords.say(proposalEvidence)

/**
 * Existing D1 columns hold the original English until the storage step.
 *
 * @category formatting
 */
export const storedEvidence = englishEvidence

/**
 * The catalogs used when rendering this case and its nested parameters.
 *
 * @category constants
 */
export const proposalEvidenceBooks = { proposalEvidence, quantities, fieldInSentence }
