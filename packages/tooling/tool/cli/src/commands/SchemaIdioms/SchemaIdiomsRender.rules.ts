/**
 * Render the schema index as Markdown slices, and render schema idiom hints
 * as the advisory message the hook and `beep schema-idioms hint` print.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, flow, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as SemVer from "effect/SemVer"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { IdiomIndexFile } from "../IdiomIndex/IdiomIndex.schema.ts"
import type { SchemaIdiomHint } from "./SchemaIdiomHints.schema.ts"
import { SchemaIdiomKind } from "./SchemaIdiomHints.schema.ts"
import type { SchemaIndex } from "./SchemaIdioms.schema.ts"
import { SchemaIdiomsLookupTopic, SchemaIndexEntry, SchemaIndexSlice } from "./SchemaIdioms.schema.ts"

/**
 * Directory, relative to the repository root, that holds the generated slices.
 *
 * @category configuration
 */
export const SCHEMA_INDEX_DIRECTORY = ".agents/skills/schema-first-development/references/schema-index"

/**
 * Most hints one message lists before it summarises the rest.
 *
 * @category configuration
 */
export const SCHEMA_IDIOM_HINT_LIMIT = 8

const TYPE_TEXT_LIMIT = 60

const TAKES_A_SCHEMA_CATEGORIES = HashSet.make(
  "constructors",
  "schemas",
  "combinators",
  "transforming",
  "branding",
  "filtering"
)

const SKIPPED_GETTER_CATEGORIES = HashSet.make("models", "guards")

const SINGLE_MEMBER = /^\{ readonly ([A-Za-z_$][\w$]*): [^;]+;? \}$/

/** The checker's text of the encoded types that have a slice of their own. */
// literal-case: the TypeScript checker's text of an encoded type
const WireType = LiteralKit(["string", "number", "bigint", "Date"])

/** The slice of each encoded type that has one. */
const wireSliceOf = WireType.match({
  string: () => SchemaIndexSlice.Enum["wire-string"],
  number: () => SchemaIndexSlice.Enum["wire-number"],
  bigint: () => SchemaIndexSlice.Enum["wire-bigint"],
  Date: () => SchemaIndexSlice.Enum["wire-date"]
})

const SLICE_TITLES: Readonly<Record<SchemaIndexSlice, string>> = {
  "wire-string": "string on the wire",
  "wire-number": "number on the wire",
  "wire-bigint": "bigint on the wire",
  "wire-date": "Date on the wire",
  "wire-other": "other wire shapes",
  "checks-collections": "checks on collections and other inputs",
  "takes-a-schema": "constructors and combinators that take a schema",
  getters: "named getters and transformations"
}

const SLICE_HOLDS: Readonly<Record<SchemaIndexSlice, string>> = {
  "wire-string": "Schemas that read a string, and checks on strings.",
  "wire-number": "Schemas that read a number, and checks on numbers.",
  "wire-bigint": "Schemas that read a bigint, and checks on bigints.",
  "wire-date": "Schemas that read a JavaScript Date, and checks on Dates.",
  "wire-other": "Schemas whose encoded side is any other shape, with that shape shown.",
  "checks-collections": "Checks whose input is a collection, a sized or lengthed value, or another non-primitive.",
  "takes-a-schema": "Constructors and combinators whose result depends on the schema passed in.",
  getters: "Named `effect/SchemaGetter` and `effect/SchemaTransformation` values for `S.decodeTo` and friends."
}

/** Where each kind of entry sorts: codecs, then checks, then combinators. */
const kindRank: (entry: SchemaIndexEntry) => number = SchemaIndexEntry.match({
  Codec: () => 0,
  Check: () => 1,
  Combinator: () => 2
})

const byKindThenName: Order.Order<SchemaIndexEntry> = Order.combine(
  Order.mapInput(Order.Number, kindRank),
  Order.mapInput(Order.String, (entry: SchemaIndexEntry) => entry.name)
)

/**
 * Shorten type text for one index line: a single-member object type reads as
 * `has .member`, and text over 60 characters is cut with an ellipsis.
 *
 * **Details**
 *
 * `text` — Normalized checker type text.
 *
 * Returns at most 60 characters of text for one index line.
 *
 *
 * @category formatting
 */
export const shortTypeText = (text: string): string => {
  const member = pipe(
    O.fromNullishOr(SINGLE_MEMBER.exec(text)),
    O.flatMap((match) => A.get(match, 1))
  )
  const shown = O.match(member, { onNone: () => text, onSome: (name) => `has .${name}` })
  return Str.length(shown) > TYPE_TEXT_LIMIT ? `${Str.slice(0, TYPE_TEXT_LIMIT - 3)(shown)}…` : shown
}

const wireSlice = (encoded: string): O.Option<SchemaIndexSlice> =>
  O.map(O.filter(O.some(encoded), S.is(WireType)), wireSliceOf)

/**
 * The slice an index entry renders into, or none for a combinator outside the
 * schema-taking categories.
 *
 * **Details**
 *
 * `entry` — One index entry.
 *
 * Returns the slice that lists it.
 *
 *
 * @category formatting
 */
export const sliceOfEntry = (entry: SchemaIndexEntry): O.Option<SchemaIndexSlice> =>
  SchemaIndexEntry.match(entry, {
    Codec: (codec) => O.orElseSome(wireSlice(codec.encoded), () => SchemaIndexSlice.Enum["wire-other"]),
    Check: (check) => O.orElseSome(wireSlice(check.input), () => SchemaIndexSlice.Enum["checks-collections"]),
    Combinator: (combinator) =>
      O.exists(combinator.category, (category) => !HashSet.has(TAKES_A_SCHEMA_CATEGORIES, category))
        ? O.none()
        : O.some(SchemaIndexSlice.Enum["takes-a-schema"])
  })

const summarySuffix = (summary: O.Option<string>): string =>
  O.match(summary, { onNone: () => "", onSome: (text) => `: ${text}` })

const entryLine: {
  (slice: SchemaIndexSlice): (entry: SchemaIndexEntry) => string
  (entry: SchemaIndexEntry, slice: SchemaIndexSlice): string
} = dual(2, (entry: SchemaIndexEntry, slice: SchemaIndexSlice): string =>
  SchemaIndexEntry.match(entry, {
    Codec: (codec) => {
      const wire = SchemaIndexSlice.is["wire-other"](slice) ? ` (wire ${shortTypeText(codec.encoded)})` : ""
      const arrow = codec.decoded === codec.encoded ? "" : ` → ${shortTypeText(codec.decoded)}`
      return `- S.${codec.name}${wire}${arrow}${summarySuffix(codec.summary)}`
    },
    Check: (check) => {
      const input = SchemaIndexSlice.is["checks-collections"](slice) ? ` on ${shortTypeText(check.input)}` : ""
      return `- S.${check.name} (check${input})${summarySuffix(check.summary)}`
    },
    Combinator: (combinator) => `- S.${combinator.name}${summarySuffix(combinator.summary)}`
  })
)

const getterLine = (getter: SchemaIndex["getters"][number]): string =>
  `- ${getter.module}.${getter.name}${summarySuffix(getter.summary)}`

const isRenderedGetter = (getter: SchemaIndex["getters"][number]): boolean =>
  !O.exists(getter.category, (category) => HashSet.has(SKIPPED_GETTER_CATEGORIES, category))

const generatedNotice = (index: SchemaIndex): string =>
  `Generated from effect ${SemVer.format(index.effectVersion)} by \`bun run beep schema-idioms index --write\`. Do not edit by hand.`

const sliceFile: {
  (slice: SchemaIndexSlice, lines: ReadonlyArray<string>): (index: SchemaIndex) => IdiomIndexFile
  (index: SchemaIndex, slice: SchemaIndexSlice, lines: ReadonlyArray<string>): IdiomIndexFile
} = dual(3, (index: SchemaIndex, slice: SchemaIndexSlice, lines: ReadonlyArray<string>): IdiomIndexFile =>
  IdiomIndexFile.make({
    file: `${slice}.md`,
    entries: A.length(lines),
    content: A.join(
      [`# effect/Schema index: ${SLICE_TITLES[slice]}`, "", generatedNotice(index), "", ...lines, ""],
      "\n"
    )
  })
)

const readmeFile: {
  (slices: ReadonlyArray<IdiomIndexFile>): (index: SchemaIndex) => IdiomIndexFile
  (index: SchemaIndex, slices: ReadonlyArray<IdiomIndexFile>): IdiomIndexFile
} = dual(2, (index: SchemaIndex, slices: ReadonlyArray<IdiomIndexFile>): IdiomIndexFile =>
  IdiomIndexFile.make({
    file: "README.md",
    entries: 0,
    content: A.join(
      [
        "# effect/Schema index",
        "",
        generatedNotice(index),
        "",
        "What the installed `effect/Schema` ships, grouped by the wire (encoded) type a schema reads, so a field that arrives as a number is one lookup: `bun run beep schema-idioms lookup number`. Topics: `string`, `number`, `bigint`, `date`, `other`, `collections`, `constructors`, `getters`.",
        "",
        "`bun run beep schema-idioms index --check` fails when these files differ from what the installed effect would generate, and the repo-cli test `SchemaIdiomsIndex.test.ts` makes the same comparison. No CI lane runs `--check` itself: after an Effect bump, run `bun run beep schema-idioms index --write` and commit the result.",
        "",
        "| Slice | Entries | Holds |",
        "| --- | --- | --- |",
        ...A.map(
          A.zip(SchemaIndexSlice.literals, slices),
          ([slice, file]) => `| [${file.file}](${file.file}) | ${file.entries} | ${SLICE_HOLDS[slice]} |`
        ),
        ""
      ],
      "\n"
    )
  })
)

/**
 * Render the index into its slice files and a README, in a fixed order with
 * no timestamps or paths.
 *
 * **Details**
 *
 * `index` — The extracted index.
 *
 * Returns the eight slices, then `README.md`.
 *
 *
 * @category formatting
 */
export const renderSchemaIndexFiles = (index: SchemaIndex): ReadonlyArray<IdiomIndexFile> => {
  const sorted = A.sort(index.entries, byKindThenName)
  const slices = A.map(SchemaIndexSlice.literals, (slice) =>
    SchemaIndexSlice.is.getters(slice)
      ? sliceFile(index, slice, A.map(A.filter(index.getters, isRenderedGetter), getterLine))
      : sliceFile(
          index,
          slice,
          A.map(
            A.filter(sorted, (entry) => O.contains(sliceOfEntry(entry), slice)),
            (entry) => entryLine(entry, slice)
          )
        )
  )
  return A.append(slices, readmeFile(index, slices))
}

/**
 * The slice file a `beep schema-idioms lookup` topic prints.
 *
 * **Details**
 *
 * `topic` — A wire type or a role topic.
 *
 * Returns the slice file name inside {@link SCHEMA_INDEX_DIRECTORY}.
 *
 *
 * @category formatting
 */
export const lookupSliceFile = (topic: SchemaIdiomsLookupTopic): string =>
  `${SchemaIdiomsLookupTopic.match(topic, {
    string: () => "wire-string",
    number: () => "wire-number",
    bigint: () => "wire-bigint",
    date: () => "wire-date",
    other: () => "wire-other",
    collections: () => "checks-collections",
    constructors: () => "takes-a-schema",
    getters: () => "getters"
  })}.md`

const hintLine = (hint: SchemaIdiomHint): string => {
  const identifier = O.match(hint.schemaIdentifier, { onNone: () => "", onSome: (name) => ` (${name})` })
  const shipped = A.join(
    A.map(hint.shipped, (name) => `S.${name}`),
    " · "
  )
  const units = SchemaIdiomKind.is.CalendarDay(hint.kind)
    ? " Decode the wire unit to UTC midnight. An epoch day counts whole days since 1970-01-01."
    : SchemaIdiomKind.is.Duration(hint.kind)
      ? " Match the encoded unit. Seconds need a seconds codec."
      : ""
  return `L${hint.line} ${hint.field}${identifier}: the name reads as ${hint.readsAs} but the schema decodes to a primitive. Shipped: ${shipped}${units}`
}

/**
 * Render hints as the advisory message: a header, at most
 * {@link SCHEMA_IDIOM_HINT_LIMIT} hint lines, an "and N more" line when
 * capped, and the lookup command for each wire type involved.
 *
 * **Details**
 *
 * `hints` — Hints in line order; only the first {@link SCHEMA_IDIOM_HINT_LIMIT} are listed.
 *
 * Returns newline-joined text: the advisory header, the hint lines and one lookup command per wire type.
 *
 *
 * @category formatting
 */
export const renderSchemaIdiomHintMessage = (hints: A.NonEmptyReadonlyArray<SchemaIdiomHint>): string => {
  const shown = A.take(hints, SCHEMA_IDIOM_HINT_LIMIT)
  const hidden = A.length(hints) - A.length(shown)
  const wires = A.dedupe(A.map(hints, (hint) => hint.wire))
  return A.join(
    [
      "[schema-idiom] Advisory: effect/Schema may already ship these. Skip any line that does not fit the domain.",
      ...A.map(shown, hintLine),
      ...(hidden > 0 ? [`and ${hidden} more`] : []),
      `More by wire type: ${A.join(
        A.map(wires, (wire) => `bun run beep schema-idioms lookup ${wire}`),
        " · "
      )}`
    ],
    "\n"
  )
}

/**
 * Render hints as the advisory message, or none when there are no hints.
 *
 * **Details**
 *
 * `hints` — Hints in line order.
 *
 * Returns the message of {@link renderSchemaIdiomHintMessage}, or none.
 *
 *
 * @category formatting
 */
export const renderSchemaIdiomHints = (hints: ReadonlyArray<SchemaIdiomHint>): O.Option<string> =>
  A.match(hints, { onEmpty: O.none, onNonEmpty: flow(renderSchemaIdiomHintMessage, O.some) })
