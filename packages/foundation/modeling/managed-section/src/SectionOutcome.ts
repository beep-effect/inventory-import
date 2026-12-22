/**
 * Tagged outcomes of syncing and checking a managed section.
 *
 * @packageDocumentation
 */

import * as Data from "effect/Data"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { Section, SectionId } from "./Section.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * The ambiguities refused by the managed-section scanner.
 *
 * **Example** (Validate a structural failure reason)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { ScanFailureReason } from "@beep/managed-section/SectionOutcome"
 *
 * S.is(ScanFailureReason)("OrphanedEnd") // => true
 * ```
 *
 * @see {@link ScanFailureReason.Encoded} for the input alternatives including `"UnterminatedSection"` and `"OrphanedEnd"`
 * @category models
 */
export const ScanFailureReason = LiteralKit([
  "UnterminatedSection",
  "OrphanedEnd",
  "OverlappingSections",
  "DuplicateSection"
]).pipe($I.annotate("ScanFailureReason", { description: "The ambiguities refused by the managed-section scanner." }))

export type ScanFailureReason = typeof ScanFailureReason.Type

export declare namespace ScanFailureReason {
  /**
   * `ScanFailureReason` as it is encoded.
   *
   * @see {@link ScanFailureReason} for the schema that distinguishes the cases including `"UnterminatedSection"` and `"OrphanedEnd"`
   * @category models
   */
  export type Encoded = "UnterminatedSection" | "OrphanedEnd" | "OverlappingSections" | "DuplicateSection"
}

type SyncOutcomeCases =
  | { readonly _tag: "Created"; readonly section: Section }
  | { readonly _tag: "Updated"; readonly before: Section; readonly after: Section }
  | { readonly _tag: "Unchanged"; readonly section: Section }

/**
 * What a sync did to one declared section.
 *
 * **Details**
 *
 * `Updated` carries both sides rather than a diff. Callers can compare
 * `before.content` and `after.content` with their preferred diff library.
 *
 * **Example** (Guarding an updated outcome)
 *
 * ```ts
 * import { SyncOutcome } from "@beep/managed-section/SectionOutcome"
 *
 * const isUpdated = SyncOutcome.$is("Updated")
 * isUpdated(undefined) // => false
 * ```
 *
 * @see {@link SyncOutcome.Encoded} for the cases tagged `Created` and `Updated` among others
 * @category models
 */
export const SyncOutcome = S.Union([
  S.TaggedStruct("Created", {
    section: S.suspend(() => Section).pipe(S.annotateKey({ description: "The section added to the document." }))
  }).pipe($I.annotate("SyncCreated", { description: "The section added to the document." })),
  S.TaggedStruct("Updated", {
    before: S.suspend(() => Section).pipe(S.annotateKey({ description: "The previous section." })),
    after: S.suspend(() => Section).pipe(S.annotateKey({ description: "The declared replacement." }))
  }).pipe($I.annotate("SyncUpdated", { description: "The section updated in the document." })),
  S.TaggedStruct("Unchanged", {
    section: S.suspend(() => Section).pipe(
      S.annotateKey({ description: "The section already matching the declaration." })
    )
  }).pipe($I.annotate("SyncUnchanged", { description: "The section already matching the declaration." }))
]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("SyncOutcome", { description: "What a sync did to one declared section." }),
  withStatics(() => {
    const syncConstructors = Data.taggedEnum<SyncOutcomeCases>()
    return {
      Created: syncConstructors.Created,
      Updated: syncConstructors.Updated,
      Unchanged: syncConstructors.Unchanged,
      $is: syncConstructors.$is,
      $match: syncConstructors.$match
    }
  })
)

export type SyncOutcome = typeof SyncOutcome.Type

export declare namespace SyncOutcome {
  /**
   * `SyncOutcome` as it is encoded.
   *
   * @see {@link SyncOutcome} for the schema that checks the cases tagged `Created` and `Updated` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Created"; readonly section: Section.Encoded }
    | { readonly _tag: "Updated"; readonly before: Section.Encoded; readonly after: Section.Encoded }
    | { readonly _tag: "Unchanged"; readonly section: Section.Encoded }
}

type CheckOutcomeCases =
  | { readonly _tag: "Absent"; readonly id: SectionId }
  | { readonly _tag: "UpToDate"; readonly section: Section }
  | { readonly _tag: "Drifted"; readonly onDisk: Section; readonly expected: Section }

/**
 * What a check found without changing the document.
 *
 * **Details**
 *
 * Three flat variants (`Absent`, `UpToDate`, `Drifted`) let callers branch
 * once on the tag rather than through nested checks.
 *
 * **Example** (Guarding a drifted outcome)
 *
 * ```ts
 * import { CheckOutcome } from "@beep/managed-section/SectionOutcome"
 *
 * const isDrifted = CheckOutcome.$is("Drifted")
 * isDrifted(undefined) // => false
 * ```
 *
 * @see {@link CheckOutcome.Encoded} for the cases tagged `Absent` and `UpToDate` among others
 * @category models
 */
export const CheckOutcome = S.Union([
  S.TaggedStruct("Absent", {
    id: S.suspend(() => SectionId).pipe(S.annotateKey({ description: "The absent section identity." }))
  }).pipe($I.annotate("CheckAbsent", { description: "The section is absent from the document." })),
  S.TaggedStruct("UpToDate", {
    section: S.suspend(() => Section).pipe(
      S.annotateKey({ description: "The section already matching the declaration." })
    )
  }).pipe($I.annotate("CheckUpToDate", { description: "The section already matches the declaration." })),
  S.TaggedStruct("Drifted", {
    onDisk: S.suspend(() => Section).pipe(S.annotateKey({ description: "The current section in the document." })),
    expected: S.suspend(() => Section).pipe(S.annotateKey({ description: "The expected declaration." }))
  }).pipe($I.annotate("CheckDrifted", { description: "The section on disk differs from the declaration." }))
]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("CheckOutcome", { description: "What a check found without changing the document." }),
  withStatics(() => {
    const checkConstructors = Data.taggedEnum<CheckOutcomeCases>()
    return {
      Absent: checkConstructors.Absent,
      UpToDate: checkConstructors.UpToDate,
      Drifted: checkConstructors.Drifted,
      $is: checkConstructors.$is,
      $match: checkConstructors.$match
    }
  })
)

export type CheckOutcome = typeof CheckOutcome.Type

export declare namespace CheckOutcome {
  /**
   * `CheckOutcome` as it is encoded.
   *
   * @see {@link CheckOutcome} for the schema that checks the cases tagged `Absent` and `UpToDate` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Absent"; readonly id: SectionId.Encoded }
    | { readonly _tag: "UpToDate"; readonly section: Section.Encoded }
    | { readonly _tag: "Drifted"; readonly onDisk: Section.Encoded; readonly expected: Section.Encoded }
}

/**
 * The resulting text, per-section outcomes and byte-change indicator.
 *
 * **Example** (Construct an unchanged reconciliation result)
 *
 * ```ts
 * import { SectionReconciliation } from "@beep/managed-section/SectionOutcome"
 *
 * const result = SectionReconciliation.make({ text: "hello", outcomes: [], changed: false })
 * result.changed // => false
 * ```
 *
 * @see {@link SectionReconciliation.Encoded} for fields such as `text` and `outcomes`
 * @category models
 */
export class SectionReconciliation extends S.Opaque<SectionReconciliation, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.pipe(S.annotateKey({ description: "The document as it should now read." })),
    outcomes: S.Array(S.suspend(() => SyncOutcome)).pipe(
      S.annotateKey({
        description: "One outcome per declared section, in declaration order."
      })
    ),
    changed: S.Boolean.pipe(S.annotateKey({ description: "Whether output text differs from the source." }))
  }).pipe(
    $I.annotate("SectionReconciliation", {
      description: "The resulting text, per-section outcomes and byte-change indicator."
    })
  )
) {}

export declare namespace SectionReconciliation {
  /**
   * `SectionReconciliation` as it is encoded.
   *
   * @see {@link SectionReconciliation} for the schema that checks fields such as `text` and `outcomes`
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly outcomes: ReadonlyArray<SyncOutcome.Encoded>
    readonly changed: boolean
  }
}
