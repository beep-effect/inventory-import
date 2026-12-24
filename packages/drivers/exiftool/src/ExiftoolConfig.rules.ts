/**
 * The Perl `-config` template that declares the XMP-beepQA namespace to exiftool, and the codecs that write QA
 * provenance into that namespace and read it back.
 *
 * **Details**
 *
 * The service writes the rendered config once per layer into a scoped temporary file and passes it as the FIRST
 * exiftool argument on every run. exiftool's `-j -G1` output keeps the group name's case (`XMP-beepQA`) but capitalizes
 * the first letter of each tag name, so `sessionId` reads back as `XMP-beepQA:SessionId`; {@link provenanceFromRawTags}
 * reads it that way.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { namespace } from "@beep/rdf/Registry"
import { Fn } from "@beep/schema/Fn"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { BeepQaProvenance, EpochMilliseconds, TagAssignment } from "./ExiftoolModels.rules.ts"
import { $I } from "./internal/identity.ts"
import { finiteNumberOf, textOf } from "./internal/tagValues.ts"

/**
 * The canonical XMP namespace URI of beep QA provenance.
 *
 * **Details**
 *
 * Read from the `beepQA` namespace of the identity registry, so the namespace follows the repository's identity
 * authority: the `qa/1.0` vocabulary IRI with a trailing slash.
 *
 * **Gotchas**
 *
 * exiftool binds the `beepQA` prefix to this URI through the rendered `-config`. A file stamped under an earlier
 * namespace URI reads back under a temporary prefix (`XMP-tmp0:*`), and its provenance decodes as `None`: stamp such a
 * file again instead of reading it.
 *
 * **Example** (Read the namespace URI)
 *
 * ```ts
 * import { BEEP_QA_XMP_NAMESPACE_URI } from "@beep/exiftool/ExiftoolConfig"
 *
 * BEEP_QA_XMP_NAMESPACE_URI // => "https://beep-effect.com/ns/qa/1.0/"
 * ```
 *
 * @category constants
 */
export const BEEP_QA_XMP_NAMESPACE_URI = namespace("beepQA").iri

/**
 * The XMP namespace prefix the rendered exiftool config registers.
 *
 * @category constants
 */
export const BEEP_QA_XMP_NAMESPACE_PREFIX = "beepQA"

/**
 * The family-1 group name exiftool gives beep QA tags in `-G1` output and in group-qualified tag assignments.
 *
 * **Example** (Read the group name)
 *
 * ```ts
 * import { BEEP_QA_XMP_GROUP } from "@beep/exiftool/ExiftoolConfig"
 *
 * BEEP_QA_XMP_GROUP // => "XMP-beepQA"
 * ```
 *
 * @category constants
 */
export const BEEP_QA_XMP_GROUP = `XMP-${BEEP_QA_XMP_NAMESPACE_PREFIX}`

/**
 * Tag names declared inside the XMP-beepQA namespace.
 *
 * **Example** (Check a tag name)
 *
 * ```ts
 * import { BeepQaTagName } from "@beep/exiftool/ExiftoolConfig"
 *
 * BeepQaTagName.is("sessionId") // => true
 * BeepQaTagName.is("SessionId") // => false
 * ```
 *
 * @see {@link BeepQaTagName.Encoded} for the input alternatives including `"sessionId"` and `"scenarioName"`
 * @category models
 */
// literal-case: XMP property names written into the file and read back by exiftool, as the beepQA vocabulary spells them
export const BeepQaTagName = LiteralKit([
  "sessionId",
  "scenarioName",
  "actionId",
  "commitSha",
  "capturedAtEpochMs",
  "sourceVideo",
  "clockOffsetMs",
  "toolVersions"
]).pipe($I.annotate("BeepQaTagName", { description: "Tag names declared inside the XMP-beepQA namespace." }))

export type BeepQaTagName = typeof BeepQaTagName.Type

export declare namespace BeepQaTagName {
  /**
   * {@link BeepQaTagName} as it is encoded.
   *
   * @see {@link BeepQaTagName} for the schema that distinguishes the cases including `"sessionId"` and `"scenarioName"`
   * @category models
   */
  export type Encoded =
    | "sessionId"
    | "scenarioName"
    | "actionId"
    | "commitSha"
    | "capturedAtEpochMs"
    | "sourceVideo"
    | "clockOffsetMs"
    | "toolVersions"
}

/**
 * XMP namespace prefix usable as a bare Perl identifier.
 *
 * **Example** (Check a prefix)
 *
 * ```ts
 * import { XmpNamespacePrefix } from "@beep/exiftool/ExiftoolConfig"
 *
 * XmpNamespacePrefix.is("beepQA") // => true
 * XmpNamespacePrefix.is("beep-QA") // => false
 * ```
 *
 * @see {@link XmpNamespacePrefix.Encoded} for the xmp namespace prefix supplied as a string
 * @category models
 */
export const XmpNamespacePrefix = S.String.check(
  S.isPattern(/^[A-Za-z][A-Za-z0-9]*$/, {
    title: "XMP Namespace Prefix Pattern",
    description: "Namespace prefixes must be alphanumeric Perl bareword identifiers."
  })
).pipe(
  $I.annotate("XmpNamespacePrefix", { description: "XMP namespace prefix usable as a bare Perl identifier." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

export type XmpNamespacePrefix = typeof XmpNamespacePrefix.Type

export declare namespace XmpNamespacePrefix {
  /**
   * {@link XmpNamespacePrefix} as it is encoded.
   *
   * @see {@link XmpNamespacePrefix} for the schema that checks the xmp namespace prefix supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * XMP property name usable as a bare Perl hash key.
 *
 * **Example** (Check a property name)
 *
 * ```ts
 * import { XmpPropertyName } from "@beep/exiftool/ExiftoolConfig"
 *
 * XmpPropertyName.is("sessionId") // => true
 * XmpPropertyName.is("session id") // => false
 * ```
 *
 * @see {@link XmpPropertyName.Encoded} for the xmp property name supplied as a string
 * @category models
 */
export const XmpPropertyName = S.String.check(
  S.isPattern(/^[A-Za-z_][A-Za-z0-9_]*$/, {
    title: "XMP Property Name Pattern",
    description: "Property names must be Perl bareword identifiers."
  })
).pipe(
  $I.annotate("XmpPropertyName", { description: "XMP property name usable as a bare Perl hash key." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

export type XmpPropertyName = typeof XmpPropertyName.Type

export declare namespace XmpPropertyName {
  /**
   * {@link XmpPropertyName} as it is encoded.
   *
   * @see {@link XmpPropertyName} for the schema that checks the xmp property name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * XMP namespace URI safe to inline inside a single-quoted Perl string.
 *
 * **Example** (Check a namespace URI)
 *
 * ```ts
 * import { BEEP_QA_XMP_NAMESPACE_URI, XmpNamespaceUri } from "@beep/exiftool/ExiftoolConfig"
 *
 * XmpNamespaceUri.is(BEEP_QA_XMP_NAMESPACE_URI) // => true
 * XmpNamespaceUri.is("https://example.com/it's") // => false
 * ```
 *
 * @see {@link XmpNamespaceUri.Encoded} for the xmp namespace uri supplied as a string
 * @category models
 */
export const XmpNamespaceUri = S.String.check(
  S.isPattern(/^[^'\\]+$/, {
    title: "XMP Namespace URI Pattern",
    description: "Namespace URIs must not contain single quotes or backslashes."
  })
).pipe(
  $I.annotate("XmpNamespaceUri", {
    description: "XMP namespace URI safe to inline inside a single-quoted Perl string."
  }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

export type XmpNamespaceUri = typeof XmpNamespaceUri.Type

export declare namespace XmpNamespaceUri {
  /**
   * {@link XmpNamespaceUri} as it is encoded.
   *
   * @see {@link XmpNamespaceUri} for the schema that checks the xmp namespace uri supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Options for rendering the exiftool user-defined XMP namespace config.
 *
 * **Details**
 *
 * {@link XmpNamespacePrefix} and {@link XmpNamespaceUri} identify the namespace.
 * {@link XmpPropertyName} constrains each property name. {@link BeepQaTagName} lists the built-in names.
 *
 * **Example** (Take the beepQA defaults)
 *
 * ```ts
 * import { RenderBeepQaConfigOptions } from "@beep/exiftool/ExiftoolConfig"
 *
 * RenderBeepQaConfigOptions.make({}).namespacePrefix // => "beepQA"
 * ```
 *
 * @see {@link RenderBeepQaConfigOptions.Encoded} for fields such as `namespacePrefix` and `namespaceUri`
 * @category models
 */
export class RenderBeepQaConfigOptions extends S.Opaque<RenderBeepQaConfigOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    namespacePrefix: XmpNamespacePrefix.pipe(
      S.annotateKey({ description: "XMP namespace prefix registered by the rendered config." }),
      S.withConstructorDefault(Effect.succeed(BEEP_QA_XMP_NAMESPACE_PREFIX)),
      S.withDecodingDefaultTypeKey(Effect.succeed(BEEP_QA_XMP_NAMESPACE_PREFIX))
    ),
    namespaceUri: XmpNamespaceUri.pipe(
      S.annotateKey({ description: "XMP namespace URI registered by the rendered config." }),
      S.withConstructorDefault(Effect.succeed(BEEP_QA_XMP_NAMESPACE_URI)),
      S.withDecodingDefaultTypeKey(Effect.succeed(BEEP_QA_XMP_NAMESPACE_URI))
    ),
    propertyNames: S.Array(XmpPropertyName).pipe(
      S.annotateKey({ description: "String-writable property names declared inside the namespace." }),
      S.withConstructorDefault(Effect.succeed(BeepQaTagName.literals)),
      S.withDecodingDefaultTypeKey(Effect.succeed(BeepQaTagName.literals))
    )
  }).pipe(
    $I.annotate("RenderBeepQaConfigOptions", {
      description: "Options for rendering the exiftool user-defined XMP namespace config."
    })
  )
) {}

export declare namespace RenderBeepQaConfigOptions {
  /**
   * {@link RenderBeepQaConfigOptions} as it is encoded: each option may be left out.
   *
   * @see {@link RenderBeepQaConfigOptions} for the schema that checks fields such as `namespacePrefix` and `namespaceUri`
   * @category models
   */
  export interface Encoded {
    readonly namespacePrefix?: string
    readonly namespaceUri?: string
    readonly propertyNames?: ReadonlyArray<string>
  }
}

/** The function schema the config source is rendered through: its input is decoded and its output checked. */
const RenderBeepQaExiftoolConfig = Fn({ input: RenderBeepQaConfigOptions, output: S.String }).pipe(
  $I.annotate("RenderBeepQaExiftoolConfig", {
    description: "Schema-backed renderer for the exiftool user-defined XMP namespace config."
  })
)

/**
 * Render the Perl `-config` source that declares the XMP-beepQA namespace to exiftool.
 *
 * **Details**
 *
 * The source declares one user-defined tag table for the prefix, with every property name string-writable, and hangs
 * it under exiftool's XMP main table.
 *
 * **Example** (Render the beepQA config)
 *
 * ```ts
 * import * as Str from "effect/String"
 *
 * import { RenderBeepQaConfigOptions, renderBeepQaExiftoolConfig } from "@beep/exiftool/ExiftoolConfig"
 *
 * const source = renderBeepQaExiftoolConfig(RenderBeepQaConfigOptions.make({}))
 * Str.includes("%Image::ExifTool::UserDefined::beepQA = (")(source) // => true
 * ```
 *
 * @category formatting
 */
export const renderBeepQaExiftoolConfig: (options: RenderBeepQaConfigOptions) => string =
  RenderBeepQaExiftoolConfig.implementSync((options) => {
    const table = `Image::ExifTool::UserDefined::${options.namespacePrefix}`
    const properties = A.map(options.propertyNames, (name) => `    ${name} => { },`)
    const propertyLines = A.join(properties, "\n")

    return `%${table} = (
    GROUPS => { 0 => 'XMP', 1 => 'XMP-${options.namespacePrefix}', 2 => 'Image' },
    NAMESPACE => { '${options.namespacePrefix}' => '${options.namespaceUri}' },
    WRITABLE => 'string',
${propertyLines}
);

%Image::ExifTool::UserDefined = (
    'Image::ExifTool::XMP::Main' => {
        ${options.namespacePrefix} => {
            SubDirectory => {
                TagTable => '${table}',
            },
        },
    },
);

1;  # end
`
  })

/** The tool-name to version map, written into its tag as JSON text. */
const ToolVersionsJson = S.fromJsonString(S.Record(S.String, S.String)).pipe(
  $I.annotate("ToolVersionsJson", { description: "The tool-name to version map written as JSON text." }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema), encodeOption: S.encodeOption(schema) }))
)

/** The group-qualified name a beep QA tag is written under. */
const qualifiedTagName = (name: BeepQaTagName): string => `${BEEP_QA_XMP_GROUP}:${name}`

/**
 * The group-qualified `-j -G1` JSON key a beep QA tag reads back under.
 *
 * **Details**
 *
 * exiftool capitalizes the first letter of each tag name in its output, so `sessionId` reads back as
 * `XMP-beepQA:SessionId`.
 *
 * **Example** (Spell the key of a tag)
 *
 * ```ts
 * import { beepQaRawTagKey } from "@beep/exiftool/ExiftoolConfig"
 *
 * beepQaRawTagKey("capturedAtEpochMs") // => "XMP-beepQA:CapturedAtEpochMs"
 * ```
 *
 * @category converting
 */
export const beepQaRawTagKey = (name: BeepQaTagName): string => `${BEEP_QA_XMP_GROUP}:${Str.capitalize(name)}`

/**
 * Encode a provenance payload into ordered XMP-beepQA tag assignments.
 *
 * **Details**
 *
 * The required fields come first, in the order `sessionId`, `scenarioName`, `actionId`, `capturedAtEpochMs`; an
 * optional field that is `None` is left out, and `toolVersions` is written as JSON text.
 *
 * **Example** (Encode the required fields)
 *
 * ```ts
 * import * as A from "effect/Array"
 *
 * import { provenanceTagAssignments } from "@beep/exiftool/ExiftoolConfig"
 * import { BeepQaProvenance } from "@beep/exiftool/ExiftoolModels"
 *
 * const assignments = provenanceTagAssignments(
 *   BeepQaProvenance.make({
 *     actionId: "act-9",
 *     capturedAtEpochMs: 1753900000000,
 *     scenarioName: "sash-drag",
 *     sessionId: "qa-round-1"
 *   })
 * )
 * A.map(assignments, (assignment) => assignment.tagName)
 * // => ["XMP-beepQA:sessionId", "XMP-beepQA:scenarioName", "XMP-beepQA:actionId", "XMP-beepQA:capturedAtEpochMs"]
 * ```
 *
 * @category converting
 */
export const provenanceTagAssignments = (provenance: BeepQaProvenance): ReadonlyArray<TagAssignment> => {
  const required = [
    TagAssignment.make({ tagName: qualifiedTagName("sessionId"), value: provenance.sessionId }),
    TagAssignment.make({ tagName: qualifiedTagName("scenarioName"), value: provenance.scenarioName }),
    TagAssignment.make({ tagName: qualifiedTagName("actionId"), value: provenance.actionId }),
    TagAssignment.make({ tagName: qualifiedTagName("capturedAtEpochMs"), value: `${provenance.capturedAtEpochMs}` })
  ]
  const optional = A.getSomes([
    O.map(provenance.commitSha, (value) => TagAssignment.make({ tagName: qualifiedTagName("commitSha"), value })),
    O.map(provenance.sourceVideo, (value) => TagAssignment.make({ tagName: qualifiedTagName("sourceVideo"), value })),
    O.map(provenance.clockOffsetMs, (value) =>
      TagAssignment.make({ tagName: qualifiedTagName("clockOffsetMs"), value: `${value}` })
    ),
    provenance.toolVersions.pipe(
      O.flatMap(ToolVersionsJson.encodeOption),
      O.map((value) => TagAssignment.make({ tagName: qualifiedTagName("toolVersions"), value }))
    )
  ])

  return A.appendAll(required, optional)
}

/** The raw value of a beep QA tag in an exiftool record, when the record has it. */
const rawAt =
  (name: BeepQaTagName) =>
  (raw: R.ReadonlyRecord<string, unknown>): O.Option<unknown> =>
    R.get(raw, beepQaRawTagKey(name))

/** The text of a beep QA tag in an exiftool record. */
const rawTextAt =
  (name: BeepQaTagName) =>
  (raw: R.ReadonlyRecord<string, unknown>): O.Option<string> =>
    O.flatMap(rawAt(name)(raw), textOf)

/** The finite number of a beep QA tag in an exiftool record, written as a JSON number or as text. */
const rawNumberAt =
  (name: BeepQaTagName) =>
  (raw: R.ReadonlyRecord<string, unknown>): O.Option<number> =>
    O.flatMap(rawAt(name)(raw), finiteNumberOf)

/**
 * Decode a provenance payload back out of a raw `-j -G1` exiftool record.
 *
 * **Details**
 *
 * Reads the capitalized `XMP-beepQA:*` keys exiftool writes, a number accepted as a JSON number or as text, and is
 * `None` when any required field is missing.
 *
 * **Example** (Decode provenance from tags)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { provenanceFromRawTags } from "@beep/exiftool/ExiftoolConfig"
 *
 * const provenance = provenanceFromRawTags({
 *   "XMP-beepQA:ActionId": "act-9",
 *   "XMP-beepQA:CapturedAtEpochMs": 1753900000000,
 *   "XMP-beepQA:ScenarioName": "sash-drag",
 *   "XMP-beepQA:SessionId": "qa-round-1"
 * })
 * O.isSome(provenance) // => true
 * ```
 *
 * @category converting
 */
export const provenanceFromRawTags = (raw: R.ReadonlyRecord<string, unknown>): O.Option<BeepQaProvenance> =>
  pipe(
    O.all({
      actionId: rawTextAt("actionId")(raw),
      capturedAtEpochMs: O.flatMap(rawNumberAt("capturedAtEpochMs")(raw), EpochMilliseconds.decodeOption),
      scenarioName: rawTextAt("scenarioName")(raw),
      sessionId: rawTextAt("sessionId")(raw)
    }),
    O.map((required) =>
      BeepQaProvenance.make({
        actionId: required.actionId,
        capturedAtEpochMs: required.capturedAtEpochMs,
        clockOffsetMs: rawNumberAt("clockOffsetMs")(raw),
        commitSha: rawTextAt("commitSha")(raw),
        scenarioName: required.scenarioName,
        sessionId: required.sessionId,
        sourceVideo: rawTextAt("sourceVideo")(raw),
        toolVersions: O.flatMap(rawTextAt("toolVersions")(raw), ToolVersionsJson.decodeOption)
      })
    )
  )
