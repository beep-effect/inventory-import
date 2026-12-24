/**
 * The NTIA minimum elements, as a report.
 *
 * **Details**
 *
 * Three design choices, each with a reason:
 *
 * - `id` is a stable literal, not a display string. Consumers branch on the identifier; rendering a display name is
 *   presentation and belongs at the edge.
 * - No `suggestion` field. A library cannot know a consumer's config format, so remediation advice naming a particular
 *   file would couple a kit package to one repository.
 * - A report, not a failure. Compliance is a question: a caller may legitimately emit a non-compliant SBOM and warn.
 *   `compliant` is a derived getter, so a caller wanting a hard gate writes its own `Effect.fail`.
 *
 * Reference: [NTIA Minimum Elements Report](https://www.ntia.gov/files/ntia/publications/sbom_minimum_elements_report.pdf).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { SbomDocument } from "./SbomDocument.ts"
import { $I } from "./internal/identity.ts"
import { codecEffectStatics } from "./internal/statics.ts"

/**
 * The seven NTIA minimum elements, by stable identifier.
 *
 * **Details**
 *
 * A literal union rather than free text: this is what a consumer branches on, and a display name is what it renders
 * afterwards.
 *
 * **Example** (Validate a stable NTIA element identifier)
 *
 * ```ts
 * import { NtiaElementId } from "@beep/sbom/NtiaReport"
 *
 * NtiaElementId.is("supplierName") // => true
 * ```
 *
 * @see {@link NtiaElementId.Encoded} for the input alternatives including `"supplierName"` and `"componentName"`
 * @category models
 */
// literal-case: NTIA minimum element identifiers kept as camelCase keys across the wire contract
export const NtiaElementId = LiteralKit([
  "supplierName",
  "componentName",
  "componentVersion",
  "uniqueIdentifier",
  "dependencyRelationship",
  "sbomAuthor",
  "timestamp"
]).pipe(
  $I.annotate("NtiaElementId", { description: "The seven NTIA minimum elements, by stable identifier." }),
  withStatics(codecEffectStatics)
)

export type NtiaElementId = typeof NtiaElementId.Type

export declare namespace NtiaElementId {
  /**
   * `NtiaElementId` as it is encoded.
   *
   * @see {@link NtiaElementId} for the schema that distinguishes the cases including `"supplierName"` and `"componentName"`
   * @category models
   */
  export type Encoded =
    | "supplierName"
    | "componentName"
    | "componentVersion"
    | "uniqueIdentifier"
    | "dependencyRelationship"
    | "sbomAuthor"
    | "timestamp"
}

/**
 * One element's verdict.
 *
 * **Example** (Record a satisfied component name)
 *
 * ```ts
 * import { NtiaElement } from "@beep/sbom/NtiaReport"
 *
 * const verdict = NtiaElement.make({ id: "componentName", satisfied: true, value: "lib" })
 * verdict.value // => "lib"
 * ```
 *
 * @see {@link NtiaElement.Encoded} for fields such as `id` and `satisfied`
 * @category models
 */
export class NtiaElement extends S.Opaque<NtiaElement, { readonly brand: unique symbol }>()(
  S.Struct({
    /** Which element this is. */
    id: NtiaElementId.pipe(S.annotateKey({ description: "Which element this is." })),
    /** Whether the document satisfies it. */
    satisfied: S.Boolean.pipe(S.annotateKey({ description: "Whether the document satisfies it." })),
    /** The value that satisfied it, when one did. */
    value: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The value that satisfied it, when one did." }))
  }).pipe($I.annotate("NtiaElement", { description: "One element's verdict." }))
) {
  static readonly is = S.is(NtiaElement)
  static readonly decodeEffect = S.decodeEffect(NtiaElement)
  static readonly encodeEffect = S.encodeEffect(NtiaElement)
  static readonly equivalence = S.toEquivalence(NtiaElement)
}

export declare namespace NtiaElement {
  /**
   * `NtiaElement` as it is encoded.
   *
   * @see {@link NtiaElement} for the schema that checks fields such as `id` and `satisfied`
   * @category models
   */
  export interface Encoded {
    readonly id: NtiaElementId.Encoded
    readonly satisfied: boolean
    readonly value?: string
  }
}

const element: {
  (value: O.Option<string>): (id: NtiaElementId) => NtiaElement.Encoded
  (id: NtiaElementId, value: O.Option<string>): NtiaElement.Encoded
} = dual(2, (id: NtiaElementId, value: O.Option<string>): NtiaElement.Encoded =>
  O.match(value, {
    onNone: () => ({ id, satisfied: false }),
    onSome: (found) => ({ id, satisfied: true, value: found })
  })
)

const PresentText = S.String.pipe(
  S.decodeTo(S.Trimmed, SchemaTransformation.trim()),
  S.check(S.isNonEmpty()),
  $I.annotate("PresentText", { description: "Trimmed, non-empty text satisfying an NTIA element." }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

const PackageIdentifier = S.NonEmptyString.check(S.isStartingWith("pkg:")).pipe(
  $I.annotate("PackageIdentifier", { description: "Present NTIA identifier text with a package URL prefix." }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

const TimestampText = S.DateFromString.pipe(
  $I.annotate("TimestampText", { description: "A timestamp string that parses as a date." }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

const present = (value: string | undefined): O.Option<string> =>
  O.fromUndefinedOr(value).pipe(O.flatMap(PresentText.decodeOption))

const supplierName = (document: SbomDocument): NtiaElement.Encoded =>
  element("supplierName", present(document.metadata?.supplier?.name))

const componentName = (document: SbomDocument): NtiaElement.Encoded =>
  element("componentName", present(document.metadata?.component?.name))

const componentVersion = (document: SbomDocument): NtiaElement.Encoded =>
  element("componentVersion", present(document.metadata?.component?.version))

const uniqueIdentifier = (document: SbomDocument): NtiaElement.Encoded =>
  element("uniqueIdentifier", O.filter(present(document.metadata?.component?.purl), PackageIdentifier.is))

const dependencyRelationship = (document: SbomDocument): NtiaElement.Encoded => {
  const count = document.components.length
  return element(
    "dependencyRelationship",
    P.isUndefined(document.metadata?.component) ? O.none() : O.some(`${count} component${count === 1 ? "" : "s"}`)
  )
}

const sbomAuthor = (document: SbomDocument): NtiaElement.Encoded => {
  const author = O.fromUndefinedOr(document.metadata?.authors).pipe(
    O.flatMap((contacts) =>
      pipe(
        contacts,
        A.map((contact) => present(contact.name)),
        A.getSomes,
        A.head
      )
    )
  )
  return element(
    "sbomAuthor",
    author.pipe(
      O.orElse(() => present(document.metadata?.supplier?.name)),
      O.orElse(() => present(document.metadata?.component?.publisher))
    )
  )
}

const timestamp = (document: SbomDocument): NtiaElement.Encoded =>
  element(
    "timestamp",
    O.filter(present(document.metadata?.timestamp), (stamped) => O.isSome(TimestampText.decodeOption(stamped)))
  )

/**
 * A document's standing against the NTIA minimum elements.
 *
 * **Example** (Check an SBOM for missing NTIA elements)
 *
 * ```ts
 * import * as A from "effect/Array"
 *
 * import { NtiaReport } from "@beep/sbom/NtiaReport"
 * import { Sbom } from "@beep/sbom/Sbom"
 * import { Component } from "@beep/sbom/SbomDocument"
 *
 * const root = Component.make({ type: "library", name: "lib", version: "1.0.0" })
 * const report = NtiaReport.of(Sbom.generate({ root, components: [] }))
 * report.compliant // => false
 * A.join(report.missing, ", ") // => "supplierName, uniqueIdentifier, sbomAuthor, timestamp"
 * ```
 *
 * @see {@link NtiaReport.Encoded} for the `elements` field
 * @category models
 */
export class NtiaReport extends S.Class<NtiaReport, { readonly brand: unique symbol }>($I.id("NtiaReport"))(
  {
    /** One verdict per element, in the published order. */
    elements: S.Array(NtiaElement).pipe(
      S.annotateKey({ description: "One verdict per element, in the published order." })
    )
  },
  {
    description: "A document's standing against the NTIA minimum elements."
  }
) {
  static readonly is = S.is(NtiaReport)
  static readonly decodeEffect = S.decodeEffect(NtiaReport)
  static readonly encodeEffect = S.encodeEffect(NtiaReport)
  static readonly equivalence = S.toEquivalence(NtiaReport)

  /**
   * Whether every element is satisfied.
   *
   * **Example** (Inspect a report with no unsatisfied verdicts)
   *
   * ```ts
   * import { NtiaReport } from "@beep/sbom/NtiaReport"
   *
   * const report = NtiaReport.make({ elements: [] })
   * report.compliant // => true
   * ```
   *
   * @category predicates
   */
  get compliant(): boolean {
    return A.every(this.elements, (entry) => entry.satisfied)
  }

  /**
   * The elements the document does not satisfy, by id.
   *
   * **Example** (Find an unsatisfied supplier element)
   *
   * ```ts
   * import * as A from "effect/Array"
   *
   * import { NtiaElement, NtiaReport } from "@beep/sbom/NtiaReport"
   *
   * const report = NtiaReport.make({
   *   elements: [NtiaElement.make({ id: "supplierName", satisfied: false })]
   * })
   * A.join(report.missing, ", ") // => "supplierName"
   * ```
   *
   * @category getters
   */
  get missing(): ReadonlyArray<NtiaElementId> {
    return pipe(
      this.elements,
      A.filter((entry) => !entry.satisfied),
      A.map((entry) => entry.id)
    )
  }

  /**
   * Check a document against the seven NTIA minimum elements.
   *
   * **Details**
   *
   * **Total** — a report is the answer for every input, including a document that satisfies nothing.
   *
   * Present-and-non-empty is not always enough. `uniqueIdentifier` needs a `pkg:` package URL: a homepage URL in the
   * `purl` field identifies the component to nobody. `dependencyRelationship` needs a declared root component: a flat
   * component list plus that root is the relationship this version emits (the CycloneDX `dependencies` graph is
   * deferred until a consumer needs one), and an empty component list is compliant, since "no dependencies" is an
   * assertion, not a gap. `sbomAuthor` takes named authors first, then the supplier, then the publisher: each
   * identifies an entity that stood behind the document. `timestamp` must parse as a date, not merely be present.
   *
   * **Example** (Report missing elements for a minimal document)
   *
   * ```ts
   * import * as A from "effect/Array"
   *
   * import { NtiaReport } from "@beep/sbom/NtiaReport"
   * import { Sbom } from "@beep/sbom/Sbom"
   * import { Component } from "@beep/sbom/SbomDocument"
   *
   * const root = Component.make({ type: "library", name: "lib" })
   * const report = NtiaReport.of(Sbom.generate({ root, components: [] }))
   * A.contains(report.missing, "componentVersion") // => true
   * ```
   *
   * @category constructors
   */
  static of(document: SbomDocument): NtiaReport {
    return NtiaReport.make({
      elements: [
        supplierName(document),
        componentName(document),
        componentVersion(document),
        uniqueIdentifier(document),
        dependencyRelationship(document),
        sbomAuthor(document),
        timestamp(document)
      ]
    })
  }
}

export declare namespace NtiaReport {
  /**
   * `NtiaReport` as it is encoded.
   *
   * @see {@link NtiaReport} for the schema that checks the `elements` field
   * @category models
   */
  export interface Encoded {
    readonly elements: ReadonlyArray<NtiaElement.Encoded>
  }
}
